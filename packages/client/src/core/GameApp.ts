import {
  DIFFICULTIES,
  getLevelDefinition,
  ITEM_DEFINITIONS,
  LEVEL_CATALOG,
  type DifficultyConfig,
  type DifficultyId,
  type ItemDefinition,
  type ItemTypeId,
  type LevelId,
  type PlayerState,
} from '@backrooms/shared';
import * as THREE from 'three';
import { AmbientAudio } from '../audio/AmbientAudio';
import { MusicPlaylist } from '../audio/MusicPlaylist';
import { EnemyManager } from '../entities/EnemyManager';
import { InventoryManager, type InventoryItem } from '../inventory/InventoryManager';
import { setPlushTextureMode } from '../inventory/ItemArt';
import { NetworkClient } from '../network/NetworkClient';
import { buildHazmatPlayerAvatar, type HazmatRig } from '../player/HazmatAvatar';
import { PlayerController } from '../player/PlayerController';
import { RemotePlayerManager } from '../player/RemotePlayerManager';
import { BagModal } from '../ui/BagModal';
import { BackupCodeModal } from '../ui/BackupCodeModal';
import { BasketQuickModal } from '../ui/BasketQuickModal';
import {
  AdminWarpModal,
  BatteryCaseModal,
  BatteryUseModal,
  LightCaseModal,
  MiniContainerModal,
  PencilCaseModal,
} from '../ui/BatteryAndAdminModals';
import { CoinPusherModal } from '../ui/CoinPusherModal';
import { CraneGameModal } from '../ui/CraneGameModal';
import { CutsceneModal } from '../ui/CutsceneModal';
import { EncyclopediaModal } from '../ui/EncyclopediaModal';
import { EntityBreedingModal } from '../ui/EntityBreedingModal';
import { GameHud } from '../ui/GameHud';
import {
  BirdMessageModal,
  KeypadModal,
  TransceiverModal,
  WallImageModal,
  WallPenModal,
  WorldBasketModal,
} from '../ui/HelperModals';
import { HeadphoneModal } from '../ui/HeadphoneModal';
import { MainMenu } from '../ui/MainMenu';
import { MapViewerModal } from '../ui/MapViewerModal';
import {
  CookingLabModal,
  ExchangeModal,
  PlayHubModal,
  SerialCodeModal,
  WeaponLabModal,
} from '../ui/PlayRoomsModal';
import { SettingsModal } from '../ui/SettingsModal';
import { SewingModal } from '../ui/SewingModal';
import { ShopModal } from '../ui/ShopModal';
import { fetchLatestUpdateInfo, UpdateNotesModal } from '../ui/UpdateNotesModal';
import { LevelManager } from '../world/LevelManager';
import { SettingsManager } from './SettingsManager';
import { Time } from './Time';

type AppMode = 'menu' | 'playing' | 'ended';

const RESUME_AFTER_UPDATE_KEY = 'backrooms_resume_after_update_v1';

/**
 * 各レベルのマップ構造バージョン（特定のレベルのマップを更新した時にそのレベルだけ番号を上げると、
 * そのレベルにいるプレイヤーのみ入ってきたときの状態に戻る！）
 */
const LEVEL_MAP_VERSIONS: Record<string, number> = {
  'level-0': 2,
  'level-1:1': 2,
  'level-1:2': 3,
  'level-1:3': 2,
  'level-1:4': 3,
  'level-2': 2,
  'level-3': 3,
  'level-5': 2,
  'level-7': 2,
  'level-8': 2,
  'level-11': 2,
  'level-37': 2,
  'level-40': 2,
  'level-399': 2,
  'level-3999': 2,
};

function getLevelMapVersion(levelId: string, level1Stage: number): number {
  const key = levelId === 'level-1' ? `level-1:${level1Stage}` : levelId;
  return LEVEL_MAP_VERSIONS[key] ?? 1;
}

interface ResumeAfterUpdateState {
  difficultyId: DifficultyId;
  stepIndex: number;
  levelId: LevelId;
  level1Stage: 1 | 2 | 3 | 4;
  isTestRoomMode: boolean;
  playerPos: { x: number; y: number; z: number };
  playerYaw: number;
  sanity: number;
  stamina: number;
  isDowned?: boolean;
  downedElapsedSec?: number;
  selfReviveTimer?: number;
  flashlightOn?: boolean;
  level1KeysHeld?: number;
  level1KeyholesInserted?: number;
  exitUnlocked?: boolean;
  mapVersion: number;
}

export class GameApp {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly levels: LevelManager;
  readonly enemies: EnemyManager;
  readonly remotePlayers: RemotePlayerManager;
  readonly inventory: InventoryManager;
  readonly settings: SettingsManager;
  readonly playlist: MusicPlaylist;
  readonly player: PlayerController;
  readonly audio: AmbientAudio;
  readonly network: NetworkClient;

  private readonly container: HTMLElement;
  private readonly time = new Time();
  private animationFrameId: number | null = null;
  private elapsed = 0;
  private netSyncAccum = 0;
  private enemySyncAccum = 0;
  private myServerPlayerId: string | null = null;
  private isEnemySyncHost = true;
  private lastServerPlayers: PlayerState[] = [];

  private mode: AppMode = 'menu';
  private activeDifficulty: DifficultyConfig = DIFFICULTIES.easy;
  private currentStepIndex = 0;
  private levelTransitionLock = false;
  private lastIsChased = false;
  private lastBlackoutState = false;
  private shelterCalmTimer = 0;
  private otterFetchTimer = 0;
  private isSpectating = false;
  private spectateTargetId: string | null = null;
  private updateNotified = false;
  private updatePollTimer: number | null = null;

  private readonly mainMenu: MainMenu;
  private readonly hud: GameHud;
  private readonly bagModal: BagModal;
  private readonly basketQuickModal: BasketQuickModal;
  private readonly craneModal: CraneGameModal;
  private readonly entityBreedingModal: EntityBreedingModal;
  private readonly coinPusherModal: CoinPusherModal;
  private readonly exchangeModal: ExchangeModal;
  private readonly weaponLabModal: WeaponLabModal;
  private readonly cookingLabModal: CookingLabModal;
  private readonly playHubModal: PlayHubModal;
  private readonly serialCodeModal: SerialCodeModal;
  private readonly shopModal: ShopModal;
  private readonly mapViewerModal: MapViewerModal;
  private readonly encyclopediaModal: EncyclopediaModal;
  private readonly backupCodeModal: BackupCodeModal;
  private readonly batteryUseModal: BatteryUseModal;
  private readonly batteryCaseModal: BatteryCaseModal;
  private readonly lightCaseModal: LightCaseModal;
  private readonly pencilCaseModal: PencilCaseModal;
  private readonly miniContainerModal: MiniContainerModal;
  private readonly adminWarpModal: AdminWarpModal;
  private readonly sewingModal: SewingModal;
  private readonly headphoneModal: HeadphoneModal;
  private readonly settingsModal: SettingsModal;
  private readonly transceiverModal: TransceiverModal;
  private readonly penModal: WallPenModal;
  private readonly wallImageModal: WallImageModal;
  private readonly birdMessageModal: BirdMessageModal;
  private readonly keypadModal: KeypadModal;
  private readonly worldBasketModal: WorldBasketModal;
  private readonly updateNotesModal: UpdateNotesModal;
  private readonly cutsceneModal: CutsceneModal;
  private readonly birdMailChannel: BroadcastChannel | null;
  private isTestRoomMode = false;
  private wasInPool = false;
  private greetedFriendlySet = new Set<string>();
  private selfReviveTimer = 0;
  private downedElapsedSec = 0;
  private revivingAllyId: string | null = null;
  private revivingAllyTimer = 0;
  private miniMapSyncAccum = 0.2;
  private lastMiniMapOwned = false;
  private maxDpr = 1.5;
  private currentDpr = 1.5;
  private footstepAccum = 0;
  private readonly lastFootPos = new THREE.Vector3();

  // メインメニュー背景用：複数人の防護服プレイヤーチームが探索・アイテム獲得・敵襲撃・ステージ移動するライブ3Dムービー
  private readonly menuSquadRoot = new THREE.Group();
  private readonly menuExplorers: Array<{
    name: string;
    personality: 'calm' | 'scared' | 'slang' | 'hot' | 'curious';
    group: THREE.Group;
    rig: HazmatRig;
    pos: THREE.Vector3;
    target: THREE.Vector3;
    lastGrid: { gx: number; gz: number };
    yaw: number;
    walkPhase: number;
    downedTimer: number;
    panicTimer: number;
    itemFlashTimer: number;
    itemUseAnimTimer: number;
    itemUseAnimKind: 'none' | 'drink' | 'heal' | 'plush' | 'battery' | 'organize' | 'play';
    itemUseBottleColor: number;
    revivingTargetName: string | null;
    speedBoostTimer: number;
    sanity: number;
    stamina: number;
    bag: ItemTypeId[];
  }> = [];
  private readonly menuCamGoal = new THREE.Vector3();
  private readonly menuLeaderWorld = new THREE.Vector3();
  private menuExplorerInitialized = false;
  private menuStageIndex = 0;
  private menuLevel1Stage: 1 | 2 | 3 | 4 = 1;
  private menuStageTimer = 0;
  private menuStageInitialDist = 24;
  private menuSpokenMidpoint = false;
  private menuSpokenNearExit = false;
  private menuLastAnnouncedFloor = 0;
  private menuStatusBanner = '';
  private menuStatusHoldTimer = 0;
  private menuPovCycleTimer = 0;
  private menuIsPov = false;
  private menuCamMode: 'auto' | 'overview' | 'p0' | 'p1' | 'p2' = 'auto';
  private menuPovMemberIdx = 0;
  private menuCamOrbitYaw = 0;
  private menuCamOrbitPitch = 0.72;
  private menuCamOrbitYawTarget = 0;
  private menuCamOrbitPitchTarget = 0.72;
  private menuPovLookYawOffset = 0;
  private menuPovLookPitchOffset = 0;
  private menuPovLookYawTarget = 0;
  private menuPovLookPitchTarget = 0;
  private menuChatTimer = 1.6;
  private menuPanicSpokenCooldown = 0;
  private menuCaughtCooldown = 0;
  private menuSpeechHardTimeout = 0;
  private menuPersonalityShiftTimer = 18;
  private menuItemUseCooldown = 4;
  private menuSafeRestTimer = 0;
  private menuSafeRestCooldown = 14;
  private menuCloserTargetCheckTimer = 0;
  private menuLockedGoalPos: THREE.Vector3 | null = null;
  private menuGoalSwitchCooldown = 0;
  private menuStuckCheckTimer = 0;
  private readonly menuStuckLastPos = new THREE.Vector3();
  /** 狭い通路で縦一列になるためのリーダーの移動軌跡 */
  private menuLeaderTrail: THREE.Vector3[] = [];
  /** 出口到達後、「突入するぞ！」を言い切ってから次ステージへ切り替える遷移タイマー */
  private menuStageTransitionPending = false;
  private menuStageTransitionTimer = 0;
  /** メインメニューのシネマティックフェーズ：開始ムービー → 通常探索 → 終わりの大喜びムービー */
  private menuMoviePhase: 'intro' | 'explore' | 'outro' = 'intro';
  private menuMoviePhaseTimer = 0;
  /** 3人が別れて手分け探索するモード */
  private menuSplitExploreTimer = 0;
  private menuSplitExploreCooldown = 16;
  private menuConversationQueue: Array<{
    speaker: string;
    text: string;
    tone: 'normal' | 'alert' | 'item';
    emotion?: 'normal' | 'question' | 'scared' | 'excited' | 'calm' | 'alert';
  }> = [];
  private menuConversationIsChatter = false;
  private menuConversationActive = false;
  private menuNextTurnTimer = 0;
  private menuConversationToken = 0;
  private menuRecentConversationIds: number[] = [];
  private menuSpeakingName: string | null = null;
  private menuSpeakingEmotion: 'normal' | 'question' | 'scared' | 'excited' | 'calm' | 'alert' = 'normal';
  private menuRenderAccum = 0;
  private menuLightCullTimer = 0;
  private menuAllyBfsTimer = 0;

  constructor(container: HTMLElement) {
    this.container = container;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0a0a);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 82);
    this.camera.position.set(4, 1.6, 4);

    const isMobileLike = window.innerWidth <= 960 || 'ontouchstart' in window;
    this.maxDpr = Math.min(window.devicePixelRatio || 1, isMobileLike ? 1.5 : 2);
    this.currentDpr = this.maxDpr;
    this.renderer = new THREE.WebGLRenderer({ antialias: !isMobileLike, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.currentDpr);
    this.renderer.setSize(width, height);
    this.container.appendChild(this.renderer.domElement);

    this.levels = new LevelManager(this.scene);
    this.enemies = new EnemyManager(this.scene);
    this.remotePlayers = new RemotePlayerManager(this.scene);
    this.inventory = new InventoryManager();
    this.settings = new SettingsManager();
    // 起動直後から保存済みのぬいぐるみテクスチャ（普通／リアル／旧）を全UI・全ぬいぐるみに適用する
    setPlushTextureMode(this.settings.current.plushTextureMode);
    this.playlist = new MusicPlaylist();
    this.player = new PlayerController(this.camera, this.scene, this.renderer.domElement);
    this.audio = new AmbientAudio();
    const unlockMobileVoice = () => this.audio.unlockRadioVoice();
    window.addEventListener('touchstart', unlockMobileVoice, { passive: true });
    window.addEventListener('pointerdown', unlockMobileVoice, { passive: true });
    window.addEventListener('click', unlockMobileVoice, { passive: true });
    this.player.setOnJump(() => this.audio.playJump(this.player.jumpBoostTimer > 0));
    this.network = new NetworkClient();

    this.mainMenu = new MainMenu(this.inventory, {
      onStartGame: (difficulty) => this.startRun(difficulty),
      onStartTestRoom: () => this.startTestRoom(),
      onOpenBag: () => this.openBag(),
      onOpenCrane: () => this.openCrane(),
      onOpenEntityBreeding: () => this.entityBreedingModal.open(),
      onOpenCoinPusher: () => this.coinPusherModal.open(),
      onOpenExchange: () => this.exchangeModal.open(),
      onOpenWeaponLab: () => this.weaponLabModal.open(),
      onOpenCookingLab: () => this.cookingLabModal.open(),
      onOpenShop: () => this.openShop(),
      onOpenMaps: () => this.openMaps(),
      onOpenEncyclopedia: () => this.openEncyclopedia(),
      onOpenBackupCode: () => this.backupCodeModal.open(),
      onOpenSerialCode: () => this.serialCodeModal.open(),
      onOpenAdminWarp: () => this.adminWarpModal.open(),
      onOpenSettings: () => this.openSettings(),
      onMenuCamModeChange: (mode) => {
        this.menuCamMode = mode;
        if (mode === 'p0') this.menuPovMemberIdx = 0;
        else if (mode === 'p1') this.menuPovMemberIdx = 1;
        else if (mode === 'p2') this.menuPovMemberIdx = 2;
        this.menuPovLookYawOffset = 0;
        this.menuPovLookPitchOffset = 0;
        this.menuPovLookYawTarget = 0;
        this.menuPovLookPitchTarget = 0;
      },
      onMenuCamDrag: (dx, dy) => {
        // 勢いよく回らず、少しゆっくり滑らかに回転する落ち着いた感度に設定
        if (this.menuIsPov) {
          this.menuPovLookYawTarget -= dx * 0.0032;
          this.menuPovLookPitchTarget = Math.max(
            -0.85,
            Math.min(0.85, this.menuPovLookPitchTarget - dy * 0.0024),
          );
        } else {
          this.menuCamOrbitYawTarget -= dx * 0.0032;
          this.menuCamOrbitPitchTarget = Math.max(
            0.22,
            Math.min(1.28, this.menuCamOrbitPitchTarget + dy * 0.0024),
          );
        }
      },
      onUnlockVoice: () => {
        this.audio.unlockRadioVoice('無線オン！探索チームの声が聞こえるようになったぞ！');
      },
      onShowUpdateModal: (hasUpdate, changelog) => {
        this.updateNotesModal.open({
          hasUpdate,
          changelog,
          onApplyReload: () => {
            this.inventory.save();
            window.location.reload();
          },
          onClose: () => {
            // Back to main menu
          },
        });
      },
      onProfileChange: (playerName, roomId, serverUrl) => {
        this.remotePlayers.setContext(roomId, this.levels.levelId ?? 'level-0');
        if (serverUrl && (serverUrl.startsWith('ws://') || serverUrl.startsWith('wss://'))) {
          this.network.disconnect();
          try {
            this.network.connect(serverUrl);
          } catch {
            // Ignore invalid URL
          }
        } else if (this.network.isConnected) {
          this.network.send({ type: 'join', roomId, playerName });
        }
      },
    });

    this.hud = new GameHud(this.inventory, {
      onOpenBag: () => this.openBag(),
      onOpenQuickBasket: () => this.openQuickBasket(),
      onOpenShop: () => this.openShop(),
      onOpenCrane: () => this.openCrane(),
      onOpenPlayHub: () => {
        if (this.mode === 'playing') this.player.setActive(false);
        this.playHubModal.open();
      },
      onOpenMaps: () => this.openMaps(),
      onOpenEncyclopedia: () => this.openEncyclopedia(),
      onCheckUpdate: () => void this.handleInGameUpdateCheck(),
      onOpenSettings: () => this.openSettings(),
      onExitToMenu: () => this.exitToMenuMidRun(),
      onToggleFlashlight: () => this.handleToggleFlashlight(),
      onUseMainHand: () => {
        if (this.inventory.mainHand) {
          this.useItem(this.inventory.mainHand);
        }
      },
      onUseSubHand: () => {
        if (this.inventory.subHand) {
          this.useItem(this.inventory.subHand);
        }
      },
      onUseCombined: () => this.handleUseCombined(),
      onSelectHandItem: (instanceId, hand) => this.handleSelectHandItem(instanceId, hand),
      onInspectWorldBasket: () => this.openWorldBasket(),
      onInspectArrivedBird: () => this.openArrivedBirdMessage(),
      onOpenKeypad: () => this.openLevel1Keypad(),
      onPressElevatorBtn: () => this.handlePressElevatorButton(),
      onToggleShelterDoor: () => this.handleToggleShelterDoor(),
      onInsertKeyhole: () => this.handleInsertKeyhole(),
      onTryRandomDoor: () => this.handleTryRandomDoor(),
      onOpenCardboardBox: () => this.handleOpenCardboardBox(),
      onFixBreaker: () => this.handleFixBreaker(),
      onToggleBoat: () => this.handleToggleBoat(),
      onToggleDiveHelmet: () => this.handleToggleDiveHelmet(),
      onDiveUnderwater: () => this.handleDiveUnderwater(),
      onUseHeadphones: () => this.openHeadphones(),
      onRemoveHeadphones: () => {
        this.playlist.removeHeadphones();
        this.hud.setHeadphonesWorn(false);
        this.applyAudioSettings();
        this.hud.showToast('🎧 ヘッドホンを外しました（音楽停止）', 2000);
      },
      onMoveVector: (x, y) => this.player.setTouchMove(x, y),
      onLookDelta: (dx, dy) => this.player.addLookDelta(dx, dy),
      onSprintChange: (sprinting) => this.player.setTouchSprint(sprinting),
      onJump: () => this.player.triggerJump(),
      onSpectateStep: (dir) => this.cycleSpectateTarget(dir),
      onSelfRevive: () => this.startSelfRevive(),
      onUseMedkitSelf: () => this.useMedkitOnSelfFromHud(),
      onReviveAlly: () => this.startReviveNearestAlly(),
    });

    this.bagModal = new BagModal(this.inventory, {
      onUseItem: (item) => this.useItem(item),
      onDropItemsToWorld: (item, count) => this.dropItemsFromPlayer(item, count),
      onDropBasketToWorld: () => this.dropBasketFromPlayer(),
      onClose: () => {
        if (this.mode === 'playing') {
          this.player.setActive(true);
        }
      },
    });

    this.basketQuickModal = new BasketQuickModal(this.inventory, {
      onDropBasketToWorld: () => this.dropBasketFromPlayer(),
      onClose: () => {
        if (this.mode === 'playing') {
          this.player.setActive(true);
        }
      },
    });

    this.craneModal = new CraneGameModal(this.inventory, () => {
      if (this.mode === 'playing') {
        this.player.setActive(true);
      } else {
        this.mainMenu.show();
      }
    });

    const onPlayModalClose = () => {
      if (this.mode === 'playing') {
        this.player.setActive(true);
      } else {
        this.mainMenu.show();
      }
    };
    this.entityBreedingModal = new EntityBreedingModal(this.inventory, onPlayModalClose);
    this.coinPusherModal = new CoinPusherModal(this.inventory, onPlayModalClose);
    this.exchangeModal = new ExchangeModal(this.inventory, onPlayModalClose);
    this.weaponLabModal = new WeaponLabModal(this.inventory, onPlayModalClose);
    this.cookingLabModal = new CookingLabModal(this.inventory, onPlayModalClose);
    this.serialCodeModal = new SerialCodeModal(this.inventory, onPlayModalClose);
    this.playHubModal = new PlayHubModal({
      onOpenCrane: () => this.openCrane(),
      onOpenBreeding: () => {
        if (this.mode === 'playing') this.player.setActive(false);
        this.entityBreedingModal.open();
      },
      onOpenCoinPusher: () => {
        if (this.mode === 'playing') this.player.setActive(false);
        this.coinPusherModal.open();
      },
      onOpenExchange: () => {
        if (this.mode === 'playing') this.player.setActive(false);
        this.exchangeModal.open();
      },
      onOpenWeaponLab: () => {
        if (this.mode === 'playing') this.player.setActive(false);
        this.weaponLabModal.open();
      },
      onOpenCookingLab: () => {
        if (this.mode === 'playing') this.player.setActive(false);
        this.cookingLabModal.open();
      },
      onOpenShop: () => this.openShop(),
      onClose: onPlayModalClose,
    });

    this.shopModal = new ShopModal(this.inventory, () => {
      if (this.mode === 'playing') {
        this.player.setActive(true);
      }
    });

    this.mapViewerModal = new MapViewerModal(this.inventory, () => {
      if (this.mode === 'playing') {
        this.player.setActive(true);
      }
    });

    this.encyclopediaModal = new EncyclopediaModal(() => {
      if (this.mode === 'playing') {
        this.player.setActive(true);
      }
    });

    this.backupCodeModal = new BackupCodeModal(this.inventory, {
      onSaveToServer: (code, payload) => {
        if (this.network.isConnected) {
          this.network.send({ type: 'save_backup', code, payload });
        }
      },
      onLoadFromServer: (code) => {
        if (!this.network.isConnected) {
          this.backupCodeModal.setStatus(
            '⚠ サーバー未接続のため短いコードは読み込めません（完全オフラインコード BKSAVE1:... ならオフラインでも読み込み可能！）',
          );
          return;
        }
        this.network.send({ type: 'load_backup', code });
      },
      onClose: () => {
        // Closed
      },
    });

    this.batteryUseModal = new BatteryUseModal(this.inventory, {
      onUseForFlashlight: (batteryItem) => {
        this.inventory.rechargeFlashlight();
        this.inventory.removeItem(batteryItem.instanceId);
        this.audio.playUseItem();
        this.hud.showToast('🔋 懐中電灯に電池を使用！満タン（1時間分）になりました！', 2800);
      },
      onInsertedIntoPlush: (plushId, activated, remaining) => {
        const pDef = ITEM_DEFINITIONS[plushId];
        this.audio.playPickup();
        if (activated) {
          this.audio.playLevelClear();
          this.hud.showToast(
            `⚡ 「${pDef.name}」の電池が溜まりました！今すぐ使えます！`,
            3400,
          );
        } else {
          this.hud.showToast(
            `🔋 「${pDef.name}」に電池を入れました！（あと ${remaining}個 で動きます）`,
            2800,
          );
        }
      },
      onClose: () => {
        if (this.mode === 'playing' && !this.bagModal.opened) {
          this.player.setActive(true);
        }
      },
    });

    this.batteryCaseModal = new BatteryCaseModal(this.inventory, {
      onUseForFlashlight: () => {
        this.audio.playUseItem();
        this.hud.showToast('🔋 電池ケースから懐中電灯に電池を使用！満タン（1時間分）になりました！', 2800);
      },
      onInsertedIntoPlush: (plushId, activated, remaining) => {
        const pDef = ITEM_DEFINITIONS[plushId];
        this.audio.playPickup();
        if (activated) {
          this.audio.playLevelClear();
          this.hud.showToast(
            `⚡ 電池ケースから「${pDef.name}」の電池が溜まりました！今すぐ使えます！`,
            3400,
          );
        } else {
          this.hud.showToast(
            `🔋 電池ケースから「${pDef.name}」に電池を入れました！（あと ${remaining}個 で動きます）`,
            2800,
          );
        }
      },
      onClose: () => {
        if (this.mode === 'playing' && !this.bagModal.opened) {
          this.player.setActive(true);
        }
      },
    });

    this.lightCaseModal = new LightCaseModal(this.inventory, {
      onAttachedLightToPlush: (plushName) => {
        this.audio.playPickup();
        this.hud.showToast(
          `🔦 ライトケースから「${plushName}」にライトを装着しました！持ったまま懐中電灯が使えます！`,
          3400,
        );
      },
      onClose: () => {
        if (this.mode === 'playing' && !this.bagModal.opened) {
          this.player.setActive(true);
        }
      },
    });

    this.pencilCaseModal = new PencilCaseModal(this.inventory, {
      onClose: () => {
        if (this.mode === 'playing' && !this.bagModal.opened) {
          this.player.setActive(true);
        }
      },
    });

    this.miniContainerModal = new MiniContainerModal(this.inventory, {
      onUseContainerItem: (typeId, kind) => this.useItemFromMiniContainer(typeId, kind),
      onClose: () => {
        if (this.mode === 'playing' && !this.bagModal.opened) {
          this.player.setActive(true);
        }
      },
    });

    this.adminWarpModal = new AdminWarpModal(
      (levelId, stage) => this.startAdminWarp(levelId, stage ?? 1),
      () => {
        // Closed
      },
    );

    this.sewingModal = new SewingModal(this.inventory, () => {
      if (this.mode === 'playing') {
        this.player.setActive(true);
      }
    });

    this.headphoneModal = new HeadphoneModal(this.playlist, this.settings, () => {
      this.hud.setHeadphonesWorn(this.playlist.headphonesWorn);
      this.applyAudioSettings();
      if (this.mode === 'playing') {
        this.player.setActive(true);
      }
    });

    this.settingsModal = new SettingsModal(this.settings, this.playlist, () => {
      if (this.mode === 'playing') {
        this.player.setActive(true);
      }
    });

    this.transceiverModal = new TransceiverModal({
      getPlayerName: () => this.inventory.playerName,
      onSend: (mode, target, text) => {
        this.network.send({
          type: 'transceiver',
          mode,
          target,
          sender: this.inventory.playerName,
          text,
        });
      },
      onSendVoiceChunk: (mode, target, sampleRate, pcm16Base64) => {
        this.network.send({
          type: 'voice_chunk',
          mode,
          target,
          sender: this.inventory.playerName,
          sampleRate,
          pcm16Base64,
        });
      },
      onIncomingVoice: (sender, target) => {
        if (this.mode === 'playing') {
          this.hud.showToast(`📻 [通話受信 / ${target}] ${sender} が話しています`, 2400);
        }
      },
      onClose: () => {
        if (this.mode === 'playing') {
          this.player.setActive(true);
        }
      },
    });

    this.penModal = new WallPenModal(() => {
      if (this.mode === 'playing') {
        this.player.setActive(true);
      }
    });

    this.wallImageModal = new WallImageModal(() => {
      if (this.mode === 'playing') {
        this.player.setActive(true);
      }
    });

    this.birdMessageModal = new BirdMessageModal(() => {
      this.levels.clearArrivedBird();
      if (this.mode === 'playing') {
        this.player.setActive(true);
      }
    });

    this.keypadModal = new KeypadModal(() => {
      if (this.mode === 'playing') {
        this.player.setActive(true);
      }
    });

    this.worldBasketModal = new WorldBasketModal(this.inventory, {
      onPickupBasket: () => {
        this.levels.removeWorldBasket();
        this.inventory.setBasketDropped(false);
        if (this.network.isConnected) {
          this.network.send({
            type: 'basket_sync',
            levelKey: this.getCurrentLevelKey(),
            action: 'pickup',
          });
        }
        this.audio.playPickup();
        this.hud.showToast('🧺 アイテムのかごを回収しました（カバン整理に復活）', 2400);
      },
      onClose: () => {
        if (this.mode === 'playing') {
          this.player.setActive(true);
        }
      },
    });

    this.updateNotesModal = new UpdateNotesModal();
    this.cutsceneModal = new CutsceneModal();

    this.container.appendChild(this.hud.root);
    this.container.appendChild(this.mainMenu.root);
    this.container.appendChild(this.bagModal.root);
    this.container.appendChild(this.basketQuickModal.root);
    this.container.appendChild(this.craneModal.root);
    this.container.appendChild(this.entityBreedingModal.root);
    this.container.appendChild(this.coinPusherModal.root);
    this.container.appendChild(this.exchangeModal.root);
    this.container.appendChild(this.weaponLabModal.root);
    this.container.appendChild(this.cookingLabModal.root);
    this.container.appendChild(this.playHubModal.root);
    this.container.appendChild(this.serialCodeModal.root);
    this.container.appendChild(this.shopModal.root);
    this.container.appendChild(this.mapViewerModal.root);
    this.container.appendChild(this.encyclopediaModal.root);
    this.container.appendChild(this.backupCodeModal.root);
    this.container.appendChild(this.batteryUseModal.root);
    this.container.appendChild(this.batteryCaseModal.root);
    this.container.appendChild(this.lightCaseModal.root);
    this.container.appendChild(this.pencilCaseModal.root);
    this.container.appendChild(this.miniContainerModal.root);
    this.container.appendChild(this.adminWarpModal.root);
    this.container.appendChild(this.sewingModal.root);
    this.container.appendChild(this.headphoneModal.root);
    this.container.appendChild(this.settingsModal.root);
    this.container.appendChild(this.transceiverModal.root);
    this.container.appendChild(this.penModal.root);
    this.container.appendChild(this.wallImageModal.root);
    this.container.appendChild(this.birdMessageModal.root);
    this.container.appendChild(this.keypadModal.root);
    this.container.appendChild(this.worldBasketModal.root);
    this.container.appendChild(this.updateNotesModal.root);
    this.container.appendChild(this.cutsceneModal.root);

    this.birdMailChannel =
      typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('backrooms_bird_mail') : null;
    if (this.birdMailChannel) {
      this.birdMailChannel.onmessage = (event) => {
        const mail = event.data as {
          roomId: string;
          sender: string;
          recipient: string;
          message: string;
          delayMs: number;
        };
        if (!mail || mail.roomId !== this.inventory.roomId) return;
        this.scheduleBirdArrival(mail.sender, mail.recipient, mail.message, mail.delayMs);
      };
    }

    this.applyAudioSettings();
    this.settings.onChange(() => this.applyAudioSettings());
    this.inventory.onBasketSync((itemsJson) => {
      if (this.network.isConnected) {
        this.network.send({
          type: 'basket_sync',
          levelKey: this.getCurrentLevelKey(),
          action: 'items',
          itemsJson,
        });
      }
    });
    this.playlist.onChange(() => {
      this.hud.setHeadphonesWorn(this.playlist.headphonesWorn);
      this.applyAudioSettings();
    });

    // メインメニュー背景ムービー用の防護服探索チーム（3人）を構築
    const squadSpecs = [
      { name: 'Hazmat-1', seed: 'LeaderAlpha' },
      { name: 'Hazmat-2', seed: 'ScoutBravo' },
      { name: 'Hazmat-3', seed: 'MedicCharlie' },
    ];
    for (let spIdx = 0; spIdx < squadSpecs.length; spIdx++) {
      const sp = squadSpecs[spIdx];
      const av = buildHazmatPlayerAvatar({
        seedName: sp.seed,
        // 動的SpotLightはリーダー1本のみにしてメインメニューのGPU負荷を大幅に軽減
        withFlashlight: spIdx === 0,
      });
      this.menuSquadRoot.add(av.group);
      const defaultPersonalities: Array<'calm' | 'scared' | 'slang'> = ['calm', 'scared', 'slang'];
      const starterBags: ItemTypeId[][] = [
        ['almond_water', 'juice_small', 'energy_bar', 'battery'],
        ['medkit', 'almond_water', 'juice_medium'],
        ['energy_bar', 'medkit', 'lion_plush', 'almond_water'],
      ];
      const idxInit = this.menuExplorers.length % 3;
      this.menuExplorers.push({
        name: sp.name,
        personality: defaultPersonalities[idxInit],
        group: av.group,
        rig: av.rig,
        pos: new THREE.Vector3(4, 0, 4),
        target: new THREE.Vector3(4, 0, 4),
        lastGrid: { gx: 1, gz: 1 },
        yaw: 0,
        walkPhase: Math.random() * 6,
        downedTimer: 0,
        panicTimer: 0,
        itemFlashTimer: 0,
        itemUseAnimTimer: 0,
        itemUseAnimKind: 'none',
        itemUseBottleColor: 0x38bdf8,
        revivingTargetName: null,
        speedBoostTimer: 0,
        sanity: 92,
        stamina: 95,
        bag: [...starterBags[idxInit]],
      });
    }
    this.scene.add(this.menuSquadRoot);

    this.levels.load('level-0', 1);
    this.remotePlayers.setContext(this.inventory.roomId, 'menu');
    this.tryResumeAfterInGameUpdate();

    // プレイ中に最新版へ更新できるようになったら自動で通知する（30秒ごとにバックグラウンド確認）
    this.updatePollTimer = window.setInterval(() => {
      void this.pollForInGameUpdate();
    }, 30000);
    window.setTimeout(() => {
      void this.pollForInGameUpdate();
    }, 10000);

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    // プレイ画面で3D空間のアイテムのかごを直接クリック/タップしても中身を見れるようにする
    window.addEventListener('click', this.handleWorldClick);

    this.network.onOpen(() => {
      this.mainMenu.setOnlineStatus(`🌐 サーバー接続済 (${this.inventory.roomId})`);
      this.network.send({
        type: 'join',
        roomId: this.inventory.roomId,
        playerName: this.inventory.playerName,
      });
    });

    this.network.onClose(() => {
      this.mainMenu.setOnlineStatus(`🌐 再接続待機中... (${this.inventory.roomId})`);
    });

    this.network.onMessage((msg) => {
      if (msg.type === 'welcome') {
        this.myServerPlayerId = msg.playerId;
        this.lastServerPlayers = msg.players;
        this.updateEnemyHostRole(msg.players);
        this.remotePlayers.syncFromServerSnapshot(msg.players, this.myServerPlayerId);
        // Send our actual position & level immediately upon joining
        this.network.send({
          type: 'state',
          position: {
            x: this.player.position.x,
            y: this.player.position.y,
            z: this.player.position.z,
          },
          rotationY: this.player.yaw,
          levelKey: this.getCurrentLevelKey(),
        });
      } else if (msg.type === 'state_snapshot') {
        this.lastServerPlayers = msg.players;
        this.updateEnemyHostRole(msg.players);
        this.remotePlayers.syncFromServerSnapshot(msg.players, this.myServerPlayerId);
      } else if (msg.type === 'player_joined') {
        if (msg.player.id !== this.myServerPlayerId) {
          this.remotePlayers.syncFromServerSnapshot([msg.player], this.myServerPlayerId);
        }
      } else if (msg.type === 'player_left') {
        this.remotePlayers.removePlayer(msg.playerId);
      } else if (msg.type === 'transceiver_msg') {
        this.transceiverModal.appendLog(
          `[通信/${msg.mode === 'group' ? `#${msg.target}` : msg.target}] ${msg.sender}: ${msg.text}`,
          'incoming',
        );
      } else if (msg.type === 'voice_chunk') {
        this.transceiverModal.receiveVoiceChunk(
          msg.mode,
          msg.target,
          msg.sender,
          msg.sampleRate,
          msg.pcm16Base64,
        );
      } else if (msg.type === 'enemy_sync') {
        if (this.mode === 'playing' && msg.levelKey === this.getCurrentLevelKey()) {
          this.enemies.applySyncStates(msg.enemies);
        }
      } else if (msg.type === 'pickup_sync') {
        if (this.mode === 'playing' && msg.levelKey === this.getCurrentLevelKey()) {
          if (msg.action === 'remove' && msg.pickupId) {
            this.levels.removePickup(msg.pickupId);
          } else if (
            msg.action === 'drop' &&
            msg.typeId &&
            typeof msg.x === 'number' &&
            typeof msg.y === 'number' &&
            typeof msg.z === 'number'
          ) {
            this.levels.dropItemInWorld(
              msg.typeId as ItemTypeId,
              new THREE.Vector3(msg.x, msg.y, msg.z),
              msg.pickupId,
            );
          }
        }
      } else if (msg.type === 'world_event') {
        this.handleIncomingWorldEvent(msg);
      } else if (msg.type === 'wall_sync') {
        if (this.mode === 'playing' && msg.levelKey === this.getCurrentLevelKey()) {
          if (msg.action === 'add_note' && msg.text && msg.pos && msg.normal) {
            this.levels.applyRemoteWallNote(msg.noteId, msg.text, msg.pos, msg.normal);
          } else if (msg.action === 'add_image' && msg.imageUrl && msg.pos && msg.normal) {
            this.levels.applyRemoteWallImage(msg.noteId, msg.imageUrl, msg.pos, msg.normal);
          } else if (msg.action === 'erase_note') {
            this.levels.applyRemoteWallErase(msg.noteId);
          }
        }
      } else if (msg.type === 'basket_sync') {
        if (msg.action === 'items' && msg.itemsJson) {
          this.inventory.applyRemoteBasketJson(msg.itemsJson);
        } else if (
          msg.action === 'place' &&
          this.mode === 'playing' &&
          msg.levelKey === this.getCurrentLevelKey() &&
          typeof msg.x === 'number' &&
          typeof msg.y === 'number' &&
          typeof msg.z === 'number'
        ) {
          this.levels.placeWorldBasket(new THREE.Vector3(msg.x, msg.y, msg.z));
        } else if (
          msg.action === 'pickup' &&
          this.mode === 'playing' &&
          msg.levelKey === this.getCurrentLevelKey()
        ) {
          this.levels.removeWorldBasket();
        }
      } else if (msg.type === 'bird_mail') {
        this.scheduleBirdArrival(msg.sender, msg.recipient, msg.message, msg.delayMs);
      } else if (msg.type === 'backup_saved') {
        if (msg.ok) {
          this.backupCodeModal.setStatus(`✅ バックアップコード「${msg.code}」をクラウドへ保存しました！`);
        }
      } else if (msg.type === 'backup_loaded') {
        this.backupCodeModal.handleServerLoaded(msg.ok, msg.payload, msg.error);
      } else if (msg.type === 'party_advance') {
        this.handleIncomingPartyAdvance(msg);
      }
    });

    this.mainMenu.setOnlineStatus(`🌐 サーバー接続中... (${this.inventory.roomId})`);
    if (
      this.inventory.serverUrl &&
      (this.inventory.serverUrl.startsWith('ws://') || this.inventory.serverUrl.startsWith('wss://'))
    ) {
      try {
        this.network.connect(this.inventory.serverUrl);
      } catch {
        // Ignore
      }
    }
  }

  start(): void {
    if (this.animationFrameId !== null) return;
    this.time.reset(performance.now());
    this.animationFrameId = requestAnimationFrame(this.loop);
  }

  stop(): void {
    if (this.animationFrameId === null) return;
    cancelAnimationFrame(this.animationFrameId);
    this.animationFrameId = null;
  }

  dispose(): void {
    this.stop();
    if (this.updatePollTimer !== null) {
      clearInterval(this.updatePollTimer);
      this.updatePollTimer = null;
    }
    this.network.disconnect();
    this.player.dispose();
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('click', this.handleWorldClick);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private startRun(difficultyId: DifficultyId): void {
    this.isTestRoomMode = false;
    this.activeDifficulty = DIFFICULTIES[difficultyId];
    this.currentStepIndex = 0;
    this.mode = 'playing';
    this.levelTransitionLock = false;
    this.lastIsChased = false;
    this.inventory.setBasketDropped(false);

    this.mainMenu.hide();
    this.hud.show();
    this.player.resetRunStats();
    this.loadCurrentRouteLevel();
    this.player.setActive(false);
    // 来るときのVHSイントロビデオ（現実世界からBackroomsへのノークリップ落下）を再生！
    this.cutsceneModal.play('intro', () => {
      if (this.mode === 'playing') {
        this.player.setActive(true);
      }
    });

    if (this.inventory.overflowCompensationNotice) {
      this.inventory.overflowCompensationNotice = false;
      this.hud.showToast(
        '🎁 カバンサイズ変更で入りきらなかったアイテムがあったため、お詫びとして各アイテムを最大30個まで補充しました！',
        5500,
      );
    }
    this.hud.showToast(
      `難易度「${this.activeDifficulty.label}」開始！Level 3999 を目指して出口を探そう`,
      3600,
    );
  }

  private startTestRoom(): void {
    this.startAdminWarp('test-room', 1);
  }

  private startAdminWarp(levelId: string, level1Stage: 1 | 2 | 3 | 4 = 1): void {
    this.isTestRoomMode = levelId === 'test-room';
    this.activeDifficulty = DIFFICULTIES.brutal;
    const idxInRoute = this.activeDifficulty.route.indexOf(levelId);
    this.currentStepIndex = idxInRoute >= 0 ? idxInRoute : 0;
    this.mode = 'playing';
    this.levelTransitionLock = false;
    this.lastIsChased = false;
    this.inventory.setBasketDropped(false);

    this.mainMenu.hide();
    this.hud.show();
    this.player.resetRunStats();

    if (idxInRoute >= 0) {
      this.loadCurrentRouteLevel(level1Stage);
    } else {
      this.levels.load(levelId, level1Stage, level1Stage, this.inventory.roomId);
      const def = this.levels.definition!;
      this.syncUnlockedMapIfOwned();
      this.player.resetForLevel(this.levels.getSpawnPosition());
      this.remotePlayers.setContext(this.inventory.roomId, this.getCurrentLevelKey());
      this.pushNetworkStateNow();
      const isL1S4 = levelId === 'level-1' && level1Stage === 4;
      const isL3HoundOnly = levelId === 'level-3';
      const enemyCount =
        def.isGoal ||
        def.isSafeLevel ||
        levelId === 'level-7' ||
        levelId === 'level-2' ||
        levelId === 'test-room' ||
        (levelId === 'level-1' && level1Stage === 1)
          ? 0
          : isL1S4
            ? 6
            : def.enemyCount;
      this.enemies.spawnForLevel(
        this.levels,
        enemyCount,
        def.enemySpeed,
        isL1S4 ? 'smiler' : isL3HoundOnly ? 'hound' : def.enemyStyle,
        isL1S4 || isL3HoundOnly,
      );
      this.hud.setLevelInfo(def, 0, 1);
      this.playlist.startLevelMusic(levelId === 'test-room' ? 'level-37' : levelId);
    }

    this.player.setActive(true);
    if (levelId === 'test-room') {
      this.hud.showToast(
        '🧪 お試しルームへようこそ！アイテム・ぬいぐるみ・壁イラスト・鳥の手紙を自由に試せます',
        3800,
      );
    } else {
      this.hud.showToast(`🔐 管理者ワープで ${levelId.replace('level-', 'Level ')} へ移動しました！`, 3000);
    }
  }

  private loadCurrentRouteLevel(
    level1Stage: 1 | 2 | 3 | 4 = 1,
    arrival?: { kind: 'elevator' | 'door'; fromLabel: string },
  ): void {
    const levelId = this.activeDifficulty.route[this.currentStepIndex];
    this.lastBlackoutState = false;
    this.shelterCalmTimer = 0;
    this.player.sprintingIntoWallTimer = 0;
    this.levels.load(levelId, level1Stage, level1Stage, this.inventory.roomId);
    if (arrival) {
      this.levels.spawnArrivalPortal(arrival.kind, arrival.fromLabel);
    }
    const def = this.levels.definition!;
    this.syncUnlockedMapIfOwned();

    this.inventory.setBasketDropped(false);
    this.player.resetForLevel(this.levels.getSpawnPosition());
    this.remotePlayers.setContext(this.inventory.roomId, this.getCurrentLevelKey());
    this.pushNetworkStateNow();

    // Level 1 Stage 1（パスワード）と Level 2（暗闇を抜けるまで）は初期敵 0！
    // Level 1 Stage 4（停電する2階建て駐車場）はスマイラーのみを多数出現させる！
    const isL1S4 = levelId === 'level-1' && level1Stage === 4;
    const isL3HoundOnly = levelId === 'level-3';
    const enemyCount =
      def.isGoal ||
      def.isSafeLevel ||
      levelId === 'level-7' ||
      levelId === 'level-2' ||
      (levelId === 'level-1' && level1Stage === 1)
        ? 0
        : isL1S4
          ? 6 + this.activeDifficulty.enemyCountBonus
          : levelId === 'level-1'
            ? 1 + this.activeDifficulty.enemyCountBonus
            : def.enemyCount + this.activeDifficulty.enemyCountBonus;
    const enemySpeed = def.enemySpeed * this.activeDifficulty.enemySpeedMultiplier;
    const enemyStyle =
      levelId === 'level-1'
        ? level1Stage === 4
          ? 'smiler'
          : 'skin_stealer'
        : isL3HoundOnly
          ? 'hound'
          : def.enemyStyle;
    this.enemies.spawnForLevel(
      this.levels,
      enemyCount,
      enemySpeed,
      enemyStyle,
      isL1S4 || isL3HoundOnly,
    );
    this.greetedFriendlySet.clear();
    if (levelId === 'level-974') {
      this.enemies.spawnFriendlyEntities(this.levels, [{ style: 'kitty', count: 1, speed: 1.4 }]);
    } else if (levelId === 'level-906') {
      this.enemies.spawnFriendlyEntities(this.levels, [{ style: 'blanche', count: 1, speed: 1.3 }]);
    } else if (levelId === 'level-11') {
      this.enemies.spawnFriendlyEntities(this.levels, [
        { style: 'faceling', count: 2, speed: 1.5 },
        { style: 'partypooper', count: 2, speed: 1.6 },
        { style: 'jerry', count: 1, speed: 2.3 },
      ]);
    } else if (levelId === 'level-4') {
      this.enemies.spawnFriendlyEntities(this.levels, [
        { style: 'faceling', count: 2, speed: 1.4 },
        { style: 'partypooper', count: 1, speed: 1.5 },
      ]);
    } else if (levelId === 'level-37') {
      this.enemies.spawnFriendlyEntities(this.levels, [{ style: 'jerry', count: 1, speed: 2.2 }]);
    } else if (levelId === 'level-40' || levelId === 'level-399' || levelId === 'level-3999') {
      this.enemies.spawnFriendlyEntities(this.levels, [
        { style: 'partypooper', count: 1, speed: 1.55 },
        { style: 'game_master', count: 1, speed: 1.35 },
      ]);
    }

    this.hud.setLevelInfo(def, this.currentStepIndex, this.activeDifficulty.route.length);
    this.hud.setLevel7Ui({
      showBoatBtn: false,
      inBoat: false,
      showHelmetBtn: false,
      wearingHelmet: false,
      showDiveBtn: false,
      submerged: false,
    });
    this.hud.setLevel1Prompts({
      showElevatorBtn: false,
      showShelterDoorBtn: false,
      shelterClosed: false,
      showKeyholeBtn: false,
      keyholesInserted: 0,
      keysOwned: 0,
      showRandomDoorBtn: false,
    });
    this.playlist.startLevelMusic(levelId);
    this.lastFootPos.copy(this.player.position);
    this.footstepAccum = 0;
    // 先にライトプールを初期化してから事前シェーダーコンパイルを行うことで、プレイ中の再コンパイルラグをゼロにする
    this.levels.updateLightCulling(this.player.position, 1.0);
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch {
      // Ignore WebGL compile fallback
    }
    this.time.reset(performance.now());

    if (levelId === 'level-0') {
      this.hud.showToast(
        '🌀 Level 0: 出口を探すか、ダッシュで壁に走り込むとノークリップして Level 1 へ抜けられます！',
        4500,
      );
    } else if (levelId === 'level-3') {
      this.hud.showToast(
        '⚡ Level 3: 9つの配電盤をすべて修理するとエレベーターが直る！ハウンドは光（懐中電灯）を3回当てると逃げます！',
        5200,
      );
    } else if (levelId === 'level-7') {
      this.hud.showToast(
        '🌊 Level 7: 桟橋のボートか泳ぎで進もう！途中の家に潜水用ヘルメットあり（濃霧の海で泳ぐと魚に丸呑み！）',
        5000,
      );
    } else if (def.isSafeLevel && def.safeFeatureNote) {
      this.hud.showToast(`🛡 ${def.safeFeatureNote}`, 4200);
    } else if (levelId === 'level-1') {
      if (level1Stage === 1) {
        this.hud.showToast(
          '🎨 Level 1 [1/4 パスワード]: 色紙と番号の紙を探して色パスワードを入力→エレベーターへ！',
          4800,
        );
      } else if (level1Stage === 2) {
        this.hud.showToast(
          '🔑 Level 1 [2/4 鍵集め]: 各避難部屋の棚の中にある4つの鍵を集めて扉の4鍵穴に差そう！避難部屋の扉を閉めると敵を締出せる！',
          5000,
        );
      } else if (level1Stage === 3) {
        this.hud.showToast(
          '🚗 Level 1 [3/4 暗闇の立体駐車場]: どこかの部屋のエレベーターを探してボタンを押そう！',
          4600,
        );
      } else {
        this.hud.showToast(
          '⚡ Level 1 [4/4 停電する駐車場]: 明るい物資安全部屋を活用し、4つの扉から当たりを開けて Level 2 へ！',
          5000,
        );
      }
    } else if (this.levels.isDarkPhysicsLevel()) {
      this.hud.showToast('🌑 暗闇の階層！懐中電灯（空手＋Fキー/ライト）で壁を照らそう！', 3800);
    }
  }

  private exitToMenuMidRun(): void {
    this.isSpectating = false;
    this.spectateTargetId = null;
    this.hud.setSpectatorUi(false);
    this.playlist.stopLevelMusic();
    this.inventory.setBasketDropped(false);
    this.inventory.save();
    this.mode = 'menu';
    this.player.setActive(false);
    this.hud.hide();
    this.bagModal.close();
    this.enemies.clear();
    this.levels.load('level-0', 1);
    this.menuExplorerInitialized = false;
    this.remotePlayers.setContext(this.inventory.roomId, 'menu');
    this.pushNetworkStateNow();
    this.mainMenu.show();
  }

  private syncUnlockedMapIfOwned(): void {
    const snap = this.levels.exportCurrentMapSnapshot();
    if (snap && this.inventory.unlockedMaps[snap.levelId]) {
      this.inventory.unlockLevelMap(snap);
    }
  }

  private updateEnemyHostRole(players: Array<{ id: string; levelKey?: string }>): void {
    if (!this.myServerPlayerId) {
      this.isEnemySyncHost = true;
      return;
    }
    const myKey = this.getCurrentLevelKey();
    const sameLevelIds = players
      .filter((p) => (p.levelKey ?? 'menu') === myKey)
      .map((p) => p.id)
      .sort();
    this.isEnemySyncHost = sameLevelIds.length === 0 || sameLevelIds[0] === this.myServerPlayerId;
  }

  private getCurrentLevelKey(): string {
    if (this.mode !== 'playing') return 'menu';
    const id = this.levels.levelId ?? 'level-0';
    return id === 'level-1' ? `level-1:${this.levels.level1Stage}` : id;
  }

  private pushNetworkStateNow(): void {
    if (!this.network.isConnected) return;
    this.network.send({
      type: 'state',
      position: {
        x: this.player.position.x,
        y: this.player.position.y,
        z: this.player.position.z,
      },
      rotationY: this.player.yaw,
      levelKey: this.getCurrentLevelKey(),
    });
  }

  private openBag(): void {
    if (this.mode === 'playing') {
      this.player.setActive(false);
    }
    this.bagModal.open();
  }

  private openQuickBasket(): void {
    if (this.inventory.basketDroppedInWorld) {
      this.hud.showToast('🧺 アイテムのかごは地面に設置中です！近づいて回収してください。', 2400);
      return;
    }
    if (this.mode === 'playing') {
      this.player.setActive(false);
    }
    this.basketQuickModal.open();
  }

  private openCrane(): void {
    if (this.mode === 'playing') {
      this.player.setActive(false);
    } else {
      this.mainMenu.hide();
    }
    this.craneModal.open();
  }

  private parseMapKey(mapKey: string): { levelId: LevelId; stage: 1 | 2 | 3 | 4 } {
    if (mapKey.startsWith('level-1:')) {
      const st = parseInt(mapKey.split(':')[1] ?? '1', 10);
      const clamped = (st >= 1 && st <= 4 ? st : 1) as 1 | 2 | 3 | 4;
      return { levelId: 'level-1', stage: clamped };
    }
    return { levelId: mapKey as LevelId, stage: 1 };
  }

  private openMaps(): void {
    // 昔の古い地図（統合前の 'level-1' や古い地形キャッシュ等）を完全削除し、すべて最新の最新地形へ刷新する！
    const currentSnap = this.mode === 'playing' ? this.levels.exportCurrentMapSnapshot() : null;
    const rebuilt: Record<string, ReturnType<typeof this.levels.buildLiveMapSnapshot>> = {};
    for (const mapKey of Object.keys(this.inventory.unlockedMaps)) {
      if (mapKey === 'level-1' || mapKey === 'test-room') continue;
      const { levelId, stage } = this.parseMapKey(mapKey);
      if (!LEVEL_CATALOG[levelId]) continue;
      const fresh =
        currentSnap && currentSnap.levelId === mapKey
          ? currentSnap
          : this.levels.buildLiveMapSnapshot(levelId, stage, this.inventory.roomId);
      rebuilt[fresh.levelId] = fresh;
    }
    this.inventory.replaceAllUnlockedMaps(rebuilt);
    if (this.mode === 'playing') {
      this.player.setActive(false);
    }
    const playerMapPos =
      this.mode === 'playing' ? this.levels.getPlayerMapGridPos(this.player.position) : null;
    const allyMarkers = this.mode === 'playing' ? this.getAllyMapMarkers() : [];
    this.mapViewerModal.open(playerMapPos, allyMarkers);
  }

  private getAllyMapMarkers(): Array<{
    levelKey: string;
    gx: number;
    gz: number;
    floorIndex?: number;
    name: string;
  }> {
    const curKey = this.getCurrentLevelKey();
    const result: Array<{
      levelKey: string;
      gx: number;
      gz: number;
      floorIndex?: number;
      name: string;
    }> = [];
    for (const p of this.lastServerPlayers) {
      if (p.id === this.myServerPlayerId) continue;
      if ((p.levelKey ?? 'menu') !== curKey) continue;
      const g = this.levels.getPlayerMapGridPos(
        new THREE.Vector3(p.position.x, p.position.y, p.position.z),
      );
      if (g) {
        result.push({
          levelKey: g.levelKey,
          gx: g.gx,
          gz: g.gz,
          floorIndex: g.floorIndex,
          name: p.name,
        });
      }
    }
    return result;
  }

  private openShop(): void {
    if (this.mode === 'playing') {
      this.player.setActive(false);
    }
    this.shopModal.open();
  }

  private openHeadphones(): void {
    if (!this.inventory.headphonesOwned) {
      this.hud.showToast('🎧 売店でヘッドホンを購入すると使えます！', 2400);
      return;
    }
    if (this.mode === 'playing') {
      this.player.setActive(false);
    }
    this.headphoneModal.open();
  }

  private applyAudioSettings(): void {
    const s = this.settings.current;
    this.hud.setHintMode(s.hintMode);
    this.enemies.setAppearanceMode(s.enemyAppearance);
    this.player.setMotionSicknessMode(s.motionSicknessMode);
    setPlushTextureMode(s.plushTextureMode);
    this.hud.renderQuickHandBar();
    this.levels.refreshPlushSprites();
    if (this.bagModal.opened) this.bagModal.render();
    this.playlist.setAudioMix(s.masterVolume, s.headphoneRatio);
    this.audio.setVolume(s.masterVolume * s.sfxVolume * this.playlist.getGameAudioFactor());
  }

  /**
   * プレイ画面からの更新チェック＆リロード：
   * ・更新時は現在の進行状況とマップバージョンを保存して再読み込みする
   * ・再読み込み後、今いるレベルのマップ自体が更新されていた場合のみ「入ってきたときの状態」に戻す
   * ・それ以外の更新ではそのままの座標・ステータスで再開する
   */
  private async pollForInGameUpdate(): Promise<void> {
    if (this.updateNotified) return;
    const { hasUpdate, changelog } = await fetchLatestUpdateInfo();
    if (!hasUpdate) return;
    this.updateNotified = true;
    this.hud.setUpdateAvailable(true);
    if (this.mode === 'playing' || this.isSpectating) {
      this.audio.playPickup();
      const ver = changelog?.version ? ` (${changelog.version})` : '';
      this.hud.showToast(
        `✨ 最新版${ver}に更新できるようになりました！右上の「✨ 更新あり！」ボタンから内容を確認して更新できます！`,
        6500,
      );
    }
  }

  private async handleInGameUpdateCheck(): Promise<void> {
    this.hud.showToast('🔄 更新内容を確認しています...', 1800);
    const saveResumeState = () => {
      try {
        const lvlId = this.levels.levelId ?? 'level-0';
        const state: ResumeAfterUpdateState = {
          difficultyId: this.activeDifficulty.id,
          stepIndex: this.currentStepIndex,
          levelId: lvlId,
          level1Stage: this.levels.level1Stage,
          isTestRoomMode: this.isTestRoomMode,
          playerPos: {
            x: this.player.position.x,
            y: this.player.position.y,
            z: this.player.position.z,
          },
          playerYaw: this.player.yaw,
          sanity: this.player.sanity,
          stamina: this.player.stamina,
          isDowned: this.player.isDowned,
          downedElapsedSec: this.downedElapsedSec,
          selfReviveTimer: this.selfReviveTimer,
          flashlightOn: this.player.flashlightOn,
          level1KeysHeld: this.levels.level1KeysHeld,
          level1KeyholesInserted: this.levels.level1KeyholesInserted,
          exitUnlocked: !this.levels.exitLocked,
          mapVersion: getLevelMapVersion(lvlId, this.levels.level1Stage),
        };
        sessionStorage.setItem(RESUME_AFTER_UPDATE_KEY, JSON.stringify(state));
        this.inventory.save();
      } catch {
        // Ignore storage error
      }
    };

    const { hasUpdate, changelog } = await fetchLatestUpdateInfo();
    if (this.mode === 'playing') {
      this.player.setActive(false);
    }
    this.updateNotesModal.open({
      hasUpdate,
      changelog,
      onApplyReload: () => {
        saveResumeState();
        window.location.reload();
      },
      onClose: () => {
        if (this.mode === 'playing') {
          this.player.setActive(true);
        }
      },
    });
  }

  private tryResumeAfterInGameUpdate(): void {
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem(RESUME_AFTER_UPDATE_KEY);
      if (raw) sessionStorage.removeItem(RESUME_AFTER_UPDATE_KEY);
    } catch {
      return;
    }
    if (!raw) return;

    try {
      const saved = JSON.parse(raw) as ResumeAfterUpdateState;
      this.activeDifficulty = DIFFICULTIES[saved.difficultyId] ?? DIFFICULTIES.easy;
      this.currentStepIndex = Math.max(
        0,
        Math.min(this.activeDifficulty.route.length - 1, saved.stepIndex ?? 0),
      );
      this.isTestRoomMode = Boolean(saved.isTestRoomMode);
      this.mode = 'playing';
      this.mainMenu.hide();
      this.hud.show();

      if (this.isTestRoomMode) {
        this.startTestRoom();
        return;
      }

      const stage = saved.level1Stage ?? 1;
      this.loadCurrentRouteLevel(stage);

      const currentMapVersion = getLevelMapVersion(saved.levelId, stage);
      if (currentMapVersion !== saved.mapVersion) {
        // このレベルのマップが更新されたため、入ってきたときの状態（スポーン地点・初期状態）に戻す！
        this.hud.showToast(
          '🔄 更新完了！このレベルのマップが更新されたため、入ってきたときの状態に戻しました。',
          4200,
        );
      } else {
        // マップ未変更の更新なので、そのままの座標・向き・うずくまり状態・ステータスを完全に元の状態で再開！
        const wasDowned = Boolean(saved.isDowned);
        const restoredY = wasDowned
          ? saved.playerPos.y
          : this.levels.isLevel1MultiStoryParking
            ? Math.max(0, Math.round((saved.playerPos.y - 1.0) / 4.2)) * 4.2 + 1.6
            : 1.6;
        this.player.position.set(saved.playerPos.x, restoredY, saved.playerPos.z);
        this.player.yaw = saved.playerYaw;
        this.player.sanity = saved.sanity;
        this.player.stamina = saved.stamina;
        this.player.isDowned = wasDowned;
        this.downedElapsedSec = wasDowned ? Math.max(0, saved.downedElapsedSec ?? 0) : 0;
        this.selfReviveTimer = wasDowned ? Math.max(0, saved.selfReviveTimer ?? 0) : 0;
        if (typeof saved.flashlightOn === 'boolean') {
          this.player.flashlightOn = saved.flashlightOn;
        }
        if (typeof saved.level1KeysHeld === 'number') {
          this.levels.level1KeysHeld = saved.level1KeysHeld;
        }
        if (typeof saved.level1KeyholesInserted === 'number') {
          this.levels.level1KeyholesInserted = saved.level1KeyholesInserted;
        }
        if (saved.exitUnlocked && this.levels.exitLocked) {
          this.levels.unlockExit();
        }
        if (wasDowned) {
          const myId = this.myServerPlayerId || this.inventory.playerName;
          this.broadcastWorldEvent('player_downed', `${myId}|${this.inventory.playerName}`, true, {
            x: this.player.position.x,
            y: this.player.position.y,
            z: this.player.position.z,
          });
          this.hud.showToast('🔄 更新完了！うずくまり状態をそのまま引き継いで再開しました。', 3600);
        } else {
          this.hud.showToast('🔄 最新版へ更新完了！そのままの状態で再開します。', 3200);
        }
      }
      this.player.setActive(true);
    } catch {
      // Fallback to menu
    }
  }

  private openEncyclopedia(): void {
    if (this.mode === 'playing') {
      this.player.setActive(false);
    }
    this.encyclopediaModal.open();
  }

  private openSettings(): void {
    if (this.mode === 'playing') {
      this.player.setActive(false);
    }
    this.settingsModal.open();
  }

  private openWorldBasket(): void {
    if (this.mode !== 'playing' || !this.levels.worldBasket) return;
    this.player.setActive(false);
    this.worldBasketModal.open();
  }

  private openArrivedBirdMessage(): void {
    if (this.mode !== 'playing' || !this.levels.arrivedBird) return;
    const bird = this.levels.arrivedBird;
    this.player.setActive(false);
    this.birdMessageModal.open(bird.sender, bird.recipient, bird.message);
  }

  private scheduleBirdArrival(
    sender: string,
    recipient: string,
    message: string,
    delayMs: number,
  ): void {
    window.setTimeout(() => {
      if (this.mode !== 'playing') return;
      const arrivalPos = this.getForwardDropPosition(2.1);
      this.levels.spawnArrivedBird(arrivalPos, sender, recipient, message);
      this.audio.playPickup();
      this.hud.showToast(
        `🐦 ${sender} からの手紙を運んだ鳥のぬいぐるみが近くに来ました！触れて読もう！`,
        4200,
      );
    }, delayMs);
  }

  private openLevel1Keypad(): void {
    if (this.mode !== 'playing' || !this.levels.exitLocked || this.levels.level1Stage !== 1) return;
    this.player.setActive(false);
    this.keypadModal.open(
      this.levels.colorPassword,
      this.levels.getFoundColorCluesText(),
      () => {
        this.levels.unlockExit();
        this.broadcastWorldEvent('exit_unlocked');
        this.audio.playElevatorDoor(false, 'ドアが開きます。お乗りください。');
        this.hud.showToast('🔓 色パスワード認証成功！エレベーターの扉が開いた！乗ってボタンを押そう！', 3400);
      },
    );
  }

  /**
   * エレベーターの中に入ってボタンを押す → 同じレベルのプレイヤー（最大4人）が全員入っていれば扉が閉まって3秒後に移動！
   */
  private handlePressElevatorButton(): void {
    if (this.levelTransitionLock) return;
    if (!this.levels.hasWalkInElevator() || this.levels.exitLocked) return;

    const myKey = this.getCurrentLevelKey();
    const nearestElevPos = this.levels.getNearestExitPosition(this.player.position);
    const inParty = Boolean(this.inventory.partyName.trim());
    if (!inParty) {
      const sameLevelPeers = this.lastServerPlayers.filter(
        (p) => p.id !== this.myServerPlayerId && (p.levelKey ?? 'menu') === myKey,
      );
      const totalSameLevel = 1 + sameLevelPeers.length;
      const requiredPlayers = Math.min(4, totalSameLevel);
      let insideCount = 1;
      for (const p of sameLevelPeers) {
        const d = Math.hypot(p.position.x - nearestElevPos.x, p.position.z - nearestElevPos.z);
        const dy = Math.abs(p.position.y - nearestElevPos.y);
        if (d <= 3.2 && dy <= 2.4) {
          insideCount += 1;
        }
      }
      if (insideCount < requiredPlayers) {
        this.hud.showToast(
          `🛗 エレベーター待機中（${insideCount} / ${requiredPlayers}人）— 同じレベルのプレイヤー（最大4人）が入ると動かせます！`,
          3200,
        );
        return;
      }
    }

    this.levelTransitionLock = true;
    this.levels.closeElevatorDoors();
    const goingDown = this.levels.levelId === 'level-1' && this.levels.level1Stage === 1;
    this.audio.playElevatorDoor(
      true,
      goingDown ? 'ドアが閉まります。下にまいります。' : 'ドアが閉まります。上にまいります。',
    );
    this.hud.showToast('🛗 エレベーターの扉が閉まっている…（3秒後に移動します）', 3000);

    const isL1 = this.levels.levelId === 'level-1';
    if (isL1 && (this.levels.level1Stage === 1 || this.levels.level1Stage === 3)) {
      const nextStage = (this.levels.level1Stage + 1) as 2 | 4;
      const narrative =
        nextStage === 2
          ? '🛗 エレベーターが動き出し、4つの鍵が眠る20×20駐車場へ到着した…'
          : '🛗 エレベーターが軋みながら止まり、停電する2階建て駐車場へ出た…';
      const title =
        nextStage === 2
          ? 'Level 1 [2/4] — 鍵集め＆窓付き安全地帯'
          : 'Level 1 [4/4] — 停電する2階建て駐車場';

      this.broadcastPartyAdvance(this.currentStepIndex, nextStage, narrative, title, true);
      const fromStageLabel = nextStage === 2 ? 'Level 1 [1/4]' : 'Level 1 [3/4]';
      window.setTimeout(() => {
        this.hud.playLevelTransition(narrative, title, () => {
          this.loadCurrentRouteLevel(nextStage, { kind: 'elevator', fromLabel: fromStageLabel });
          this.audio.playElevatorArrival(nextStage === 2 ? '地下駐車場' : '停電駐車場');
        });
        window.setTimeout(() => {
          this.levelTransitionLock = false;
        }, 1900);
      }, 3000);
      return;
    }

    const fromId = this.levels.levelId ?? 'level-3';
    const fromLabel = fromId.replace('level-', 'Level ');
    const nextStep = this.currentStepIndex + 1;
    const nextLevelId = this.activeDifficulty.route[nextStep];
    if (nextLevelId) {
      const narrative = this.getTransitionNarrative(fromId, nextLevelId);
      const nextLabel = nextLevelId.replace('level-', 'Level ');
      this.broadcastPartyAdvance(nextStep, 1, narrative, nextLabel, true);
    }
    window.setTimeout(() => {
      if (!nextLevelId) {
        this.triggerVictory();
        return;
      }
      const narrative = this.getTransitionNarrative(fromId, nextLevelId);
      const nextLabel = nextLevelId.replace('level-', 'Level ');
      const arrivalVoiceLabel = nextLevelId.replace('level-', 'レベル');
      this.hud.playLevelTransition(narrative, nextLabel, () => {
        this.currentStepIndex = nextStep;
        this.loadCurrentRouteLevel(1, { kind: 'elevator', fromLabel });
        this.audio.playElevatorArrival(arrivalVoiceLabel);
      });
      window.setTimeout(() => {
        this.levelTransitionLock = false;
      }, 1900);
    }, 3000);
  }

  private handleToggleShelterDoor(): void {
    const shelter = this.levels.getNearestShelter(this.player.position, 4.6);
    if (!shelter) return;
    const idx = this.levels.shelterRooms.indexOf(shelter);
    shelter.closed = !shelter.closed;
    this.broadcastWorldEvent('shelter_door', String(idx), shelter.closed);
    this.audio.playShelterDoor(shelter.closed);
    this.hud.showToast(
      shelter.closed
        ? '🚪 避難部屋の扉を閉めた！敵は入ってこられない（しばらく待つと襲いが解除されます）'
        : '🚪 避難部屋の扉を開けた',
      2800,
    );
  }

  private handleInsertKeyhole(): void {
    if (this.levels.levelId !== 'level-1' || this.levels.level1Stage !== 2) return;
    if (this.levels.level1KeysHeld <= 0) {
      this.hud.showToast('🔑 鍵を持っていません！各避難部屋の棚の中にある4つの鍵を探そう！', 2600);
      this.audio.playDoorLocked();
      return;
    }
    while (this.levels.level1KeysHeld > 0 && this.levels.level1KeyholesInserted < 4) {
      this.levels.level1KeysHeld -= 1;
      this.levels.level1KeyholesInserted += 1;
    }
    this.broadcastWorldEvent('keyhole_inserted', undefined, this.levels.level1KeyholesInserted);
    if (this.levels.level1KeyholesInserted >= 4) {
      this.levels.unlockExit();
      this.broadcastWorldEvent('exit_unlocked');
      this.audio.playDoorUnlock();
      this.hud.showToast('🔓 4つの鍵穴すべてに差した！扉が開き、暗闇の立体駐車場へ進める！', 3400);
    } else {
      this.audio.playKeyInsert();
      this.hud.showToast(
        `🔑 鍵穴に差した！（${this.levels.level1KeyholesInserted}/4）残り ${4 - this.levels.level1KeyholesInserted} 個の鍵を探そう`,
        2600,
      );
    }
  }

  private handleTryRandomDoor(): void {
    if (this.levelTransitionLock) return;
    const door = this.levels.getNearestUntriedRandomDoor(this.player.position, 2.6);
    if (!door) return;

    door.tried = true;
    this.broadcastWorldEvent('random_door_tried', door.id, door.isRealExit);
    if (door.isRealExit) {
      this.levelTransitionLock = true;
      this.audio.playLevelClear();
      const nextStep = this.currentStepIndex + 1;
      const nextLevelId = this.activeDifficulty.route[nextStep];
      const narrative = this.getTransitionNarrative('level-1', nextLevelId);
      const nextLabel = nextLevelId.replace('level-', 'Level ');
      this.broadcastPartyAdvance(nextStep, 1, narrative, nextLabel);
      this.hud.playLevelTransition(narrative, nextLabel, () => {
        this.currentStepIndex = nextStep;
        this.loadCurrentRouteLevel(1, { kind: 'door', fromLabel: 'Level 1 [4/4]' });
      });
      window.setTimeout(() => {
        this.levelTransitionLock = false;
      }, 1900);
    } else {
      const mat = door.doorMesh.material as THREE.MeshStandardMaterial;
      mat.color.setHex(0x475569);
      mat.emissive.setHex(0x1e293b);
      this.audio.playFlashlightClick();
      this.hud.showToast('🚪 この扉はハズレ（行き止まり）だった…別の扉を探そう！', 2600);
    }
  }

  private handleFixBreaker(): void {
    const breaker = this.levels.getNearestBrokenBreaker(this.player.position, 2.8);
    if (!breaker) return;
    const allFixed = this.levels.fixBreakerPanel(breaker);
    this.broadcastWorldEvent('breaker_fixed', breaker.id);
    if (allFixed) {
      this.audio.playLevelClear();
      this.audio.playElevatorDoor(false, 'エレベーターが復旧しました。ドアが開きます。');
      this.hud.showToast(
        '⚡🔓 9つの配電盤をすべて修理完了！エレベーターが直った！',
        4200,
      );
    } else {
      this.audio.playPickup();
      this.hud.showToast(
        `⚡ 配電盤を修理した！（${this.levels.level3BreakersFixed} / 9）残り ${9 - this.levels.level3BreakersFixed} 個`,
        2600,
      );
    }
  }

  private handleOpenCardboardBox(): void {
    const box = this.levels.getNearestUnopenedCardboardBox(this.player.position, 2.8);
    if (!box) return;
    this.broadcastWorldEvent('cardboard_opened', box.id);
    this.audio.playCardboardOpen();
    const res = this.levels.openCardboardBox(box);
    if (res.isRareWarp) {
      if (this.levelTransitionLock) return;
      this.levelTransitionLock = true;
      this.audio.playLevelClear();
      const targetStep = Math.min(this.activeDifficulty.route.length - 1, this.currentStepIndex + 5);
      const nextLevelId = this.activeDifficulty.route[targetStep];
      const narrative = '✨ 幻の黄金段ボールを開けた！！時空が歪み、一気に5ステージ先へワープする…！';
      const title = nextLevelId.replace('level-', 'Level ');
      this.broadcastPartyAdvance(targetStep, 1, narrative, title);
      this.hud.playLevelTransition(narrative, title, () => {
        this.currentStepIndex = targetStep;
        this.loadCurrentRouteLevel(1);
      });
      window.setTimeout(() => {
        this.levelTransitionLock = false;
      }, 1900);
      return;
    }

    const itemId = res.itemId!;
    const added = this.inventory.addItem(itemId);
    const name = ITEM_DEFINITIONS[itemId].name;
    this.audio.playPickup();
    if (added) {
      this.hud.showToast(`📦 段ボールから「${name}」を手に入れた！`, 2800);
    } else {
      const dropPos = this.getForwardDropPosition(1.4);
      const pid = this.levels.dropItemInWorld(itemId, dropPos);
      this.broadcastPickupSync('drop', pid, itemId, dropPos);
      this.hud.showToast(`📦 段ボールから「${name}」が出た！（カバン満杯のため足元へ配置）`, 3000);
    }
  }

  private broadcastWorldEvent(
    event:
      | 'key_picked'
      | 'keyhole_inserted'
      | 'exit_unlocked'
      | 'shelter_door'
      | 'random_door_tried'
      | 'cardboard_opened'
      | 'enemy_devoured'
      | 'enemy_slowed'
      | 'hound_fled'
      | 'color_clue_found'
      | 'blackout_state'
      | 'level2_pursuer'
      | 'map_unlocked'
      | 'level7_boat'
      | 'breaker_fixed'
      | 'player_corpse'
      | 'player_downed'
      | 'player_revived',
    targetId?: string,
    value?: number | boolean,
    pos?: { x: number; y: number; z: number },
  ): void {
    if (!this.network.isConnected) return;
    this.network.send({
      type: 'world_event',
      levelKey: this.getCurrentLevelKey(),
      event,
      targetId,
      value,
      x: pos?.x,
      y: pos?.y,
      z: pos?.z,
    });
  }

  private handleIncomingWorldEvent(msg: {
    levelKey: string;
    event:
      | 'key_picked'
      | 'keyhole_inserted'
      | 'exit_unlocked'
      | 'shelter_door'
      | 'random_door_tried'
      | 'cardboard_opened'
      | 'enemy_devoured'
      | 'enemy_slowed'
      | 'hound_fled'
      | 'color_clue_found'
      | 'blackout_state'
      | 'level2_pursuer'
      | 'map_unlocked'
      | 'level7_boat'
      | 'breaker_fixed'
      | 'player_corpse'
      | 'player_downed'
      | 'player_revived';
    targetId?: string;
    value?: number | boolean;
    x?: number;
    y?: number;
    z?: number;
  }): void {
    if (msg.event === 'map_unlocked' && msg.targetId) {
      const { levelId, stage } = this.parseMapKey(msg.targetId);
      const snap = this.levels.buildLiveMapSnapshot(levelId, stage, this.inventory.roomId);
      this.inventory.unlockLevelMap(snap);
      if (this.mode === 'playing') {
        this.hud.showToast(`🗺️ 仲間が「${snap.levelNumber}」の地図を発見し共有しました！`, 3000);
      }
      return;
    }

    if (this.mode !== 'playing' || msg.levelKey !== this.getCurrentLevelKey()) return;

    if (msg.event === 'key_picked') {
      this.levels.level1KeysHeld += 1;
      const total = this.levels.level1KeysHeld + this.levels.level1KeyholesInserted;
      this.hud.showToast(`🔑 仲間が鍵を拾った！（共有合計 ${total}/4個）`, 2400);
    } else if (msg.event === 'keyhole_inserted' && typeof msg.value === 'number') {
      const diff = Math.max(0, msg.value - this.levels.level1KeyholesInserted);
      this.levels.level1KeysHeld = Math.max(0, this.levels.level1KeysHeld - diff);
      this.levels.level1KeyholesInserted = msg.value;
      this.hud.showToast(`🔑 仲間が鍵穴に鍵を差した！（${msg.value}/4）`, 2400);
    } else if (msg.event === 'exit_unlocked') {
      this.levels.unlockExit();
      this.audio.playLevelClear();
      this.hud.showToast('🔓 仲間が出口を解錠した！', 2800);
    } else if (msg.event === 'shelter_door' && msg.targetId !== undefined) {
      const idx = parseInt(msg.targetId, 10);
      const s = this.levels.shelterRooms[idx];
      if (s && typeof msg.value === 'boolean') {
        s.closed = msg.value;
        this.audio.playShelterDoor(msg.value);
      }
    } else if (msg.event === 'random_door_tried' && msg.targetId) {
      const door = this.levels.randomDoors.find((d) => d.id === msg.targetId);
      if (door) {
        if (!door.isRealExit) {
          door.tried = true;
          const mat = door.doorMesh.material as THREE.MeshStandardMaterial;
          mat.color.setHex(0x475569);
          mat.emissive.setHex(0x1e293b);
        } else {
          // 当たり扉は誰かが先に入っても他のプレイヤーが入れるまま維持＆緑に光らせて分かりやすくする！
          const mat = door.doorMesh.material as THREE.MeshStandardMaterial;
          mat.color.setHex(0x22c55e);
          mat.emissive.setHex(0x16a34a);
          this.hud.showToast('🚪 当たりの出口扉が見つかりました！緑に光る扉から次のステージへ進めます！', 3400);
        }
      }
    } else if (msg.event === 'cardboard_opened' && msg.targetId) {
      const box = this.levels.cardboardBoxes.find((b) => b.id === msg.targetId);
      if (box && !box.opened) {
        box.opened = true;
        box.mesh.scale.set(1, 0.55, 1);
      }
    } else if (msg.event === 'enemy_devoured' && msg.targetId) {
      if (this.enemies.removeEnemyById(msg.targetId)) {
        this.audio.playAxolotlRescue();
        this.hud.showToast('🐊 仲間がワニのぬいぐるみで敵を捕食した！', 2800);
      }
    } else if (msg.event === 'enemy_slowed' && msg.targetId) {
      if (this.enemies.slowEnemyById(msg.targetId, 15)) {
        this.hud.showToast('🦁 仲間がライオンのぬいぐるみで敵の速度を下げた！', 2400);
      }
    } else if (msg.event === 'hound_fled') {
      this.enemies.fleeHoundsNear();
      this.hud.showToast('🔦 仲間がハウンドに光を3回当てて追い払った！', 2600);
    } else if (msg.event === 'color_clue_found' && typeof msg.value === 'number') {
      const clue = this.levels.colorClues.find((c) => c.order === msg.value);
      if (clue && !clue.discovered) {
        clue.discovered = true;
        const colorJp: Record<string, string> = { red: '赤', blue: '青', yellow: '黄', green: '緑' };
        this.hud.showToast(
          `📄 仲間が手がかり共有！【 ${clue.order}番目 ＝ ${colorJp[clue.color]} 】`,
          2800,
        );
      }
    } else if (msg.event === 'blackout_state' && typeof msg.value === 'boolean') {
      this.levels.setBlackoutState(msg.value);
    } else if (msg.event === 'level2_pursuer') {
      if (!this.levels.level2DarkPassed) {
        this.levels.level2DarkPassed = true;
        this.enemies.spawnLevel2Pursuer(41, 4.35);
        this.audio.playDanger();
        this.hud.showToast('⚠ 仲間が暗闇ゾーンを突破！背後から敵が迫ってくる！！', 3400);
      }
    } else if (msg.event === 'breaker_fixed' && msg.targetId) {
      const panel = this.levels.breakerPanels.find((b) => b.id === msg.targetId);
      if (panel && !panel.fixed) {
        const allFixed = this.levels.fixBreakerPanel(panel);
        if (allFixed) {
          this.audio.playLevelClear();
          this.audio.playElevatorDoor(false, 'エレベーターが復旧しました。ドアが開きます。');
          this.hud.showToast('⚡🔓 仲間が最後の配電盤を修理！エレベーターが直った！', 4000);
        } else {
          this.hud.showToast(
            `⚡ 仲間が配電盤を修理した！（${this.levels.level3BreakersFixed} / 9）`,
            2400,
          );
        }
      }
    } else if (
      msg.event === 'player_corpse' &&
      typeof msg.x === 'number' &&
      typeof msg.y === 'number' &&
      typeof msg.z === 'number'
    ) {
      const name = msg.targetId || 'Wanderer';
      this.levels.spawnPlayerCorpse(new THREE.Vector3(msg.x, msg.y, msg.z), name);
      this.hud.showToast(`💀 ${name} が倒れてしまった…`, 3200);
    } else if (
      msg.event === 'player_downed' &&
      msg.targetId &&
      typeof msg.x === 'number' &&
      typeof msg.y === 'number' &&
      typeof msg.z === 'number'
    ) {
      const [pid, pname] = msg.targetId.split('|');
      const resolvedId = pid || msg.targetId;
      this.remotePlayers.setPlayerDowned(resolvedId, true);
      this.levels.setDownedAlly(resolvedId, pname || '仲間', new THREE.Vector3(msg.x, msg.y, msg.z));
      this.hud.showToast(`🩹 ${pname || '仲間'} がうずくまっています！近づいて蘇生しよう！`, 3400);
    } else if (msg.event === 'player_revived' && msg.targetId) {
      this.remotePlayers.setPlayerDowned(msg.targetId, false);
      this.levels.removeDownedAlly(msg.targetId);
      const myId = this.myServerPlayerId || this.inventory.playerName;
      if (msg.targetId === myId && this.player.isDowned) {
        this.completeReviveSelf('💖 仲間に蘇生してもらった！');
      }
    } else if (
      msg.event === 'level7_boat' &&
      this.levels.level7 &&
      typeof msg.x === 'number' &&
      typeof msg.z === 'number'
    ) {
      this.levels.level7.boatPos.set(msg.x, 0.12, msg.z);
      this.levels.level7.boatMesh.position.set(msg.x, this.levels.level7.boatMesh.position.y, msg.z);
    }
  }

  private broadcastPartyAdvance(
    nextStepIndex: number,
    nextLevel1Stage: 1 | 2 | 3 | 4,
    narrative: string,
    title: string,
    forElevatorCoop = false,
  ): void {
    if (!this.network.isConnected) return;
    const party = this.inventory.partyName.trim();

    // 1. 全難易度でパーティーの誰か1人が次のステージへ進むとパーティー全員が一緒に進む！
    if (party) {
      this.network.send({
        type: 'party_advance',
        partyName: party,
        difficultyId: this.activeDifficulty.id,
        nextStepIndex,
        nextLevel1Stage,
        narrative,
        title,
      });
    } else if (forElevatorCoop) {
      // 2. 同じエレベーターに同乗している仲間を一緒に移動させる
      this.network.send({
        type: 'party_advance',
        partyName: `__ELEVATOR__:${this.getCurrentLevelKey()}`,
        difficultyId: this.activeDifficulty.id,
        nextStepIndex,
        nextLevel1Stage,
        narrative,
        title,
      });
    }
  }

  private handleIncomingPartyAdvance(msg: {
    partyName: string;
    difficultyId: string;
    nextStepIndex: number;
    nextLevel1Stage: 1 | 2 | 3 | 4;
    narrative: string;
    title: string;
  }): void {
    if ((this.mode !== 'playing' && !this.isSpectating) || this.levelTransitionLock) return;

    const isElevatorSync = msg.partyName === `__ELEVATOR__:${this.getCurrentLevelKey()}`;
    const myParty = this.inventory.partyName.trim();
    const isPartyMatch = Boolean(myParty) && myParty === msg.partyName;

    if (!isElevatorSync && !isPartyMatch) return;

    // ダウン中・観戦中でもパーティー進行で次のステージへ復帰！
    if (this.player.isDowned) {
      this.player.isDowned = false;
      this.selfReviveTimer = 0;
      this.downedElapsedSec = 0;
      this.hud.setDownedUi({ isDowned: false, canSelfRevive: false, reviveProgress: 0, revivingNow: false });
    }
    if (this.isSpectating) {
      this.isSpectating = false;
      this.spectateTargetId = null;
      this.hud.setSpectatorUi(false);
      this.mode = 'playing';
      this.player.setActive(true);
    }

    this.levelTransitionLock = true;
    if (isElevatorSync) {
      this.levels.closeElevatorDoors();
      this.audio.playElevatorDoor(true, 'ドアが閉まります。ご注意ください。');
    } else {
      this.audio.playLevelClear();
    }
    this.hud.showToast(
      isElevatorSync
        ? '🛗 エレベーターが作動！仲間と一緒に次のエリアへ移動します！'
        : '🤝 パーティーメンバーが次のステージへ進んだため、一緒に移動します！',
      3000,
    );

    const delay = isElevatorSync ? 3000 : 120;
    window.setTimeout(() => {
      const clampedStep = Math.max(
        0,
        Math.min(this.activeDifficulty.route.length - 1, msg.nextStepIndex),
      );
      const fromLabelSync = (this.levels.levelId ?? 'level-0').replace('level-', 'Level ');
      this.hud.playLevelTransition(msg.narrative, msg.title, () => {
        this.currentStepIndex = clampedStep;
        this.loadCurrentRouteLevel(msg.nextLevel1Stage, {
          kind: isElevatorSync ? 'elevator' : 'door',
          fromLabel: fromLabelSync,
        });
        if (isElevatorSync) {
          this.audio.playElevatorArrival();
        }
      });
      window.setTimeout(() => {
        this.levelTransitionLock = false;
      }, 1900);
    }, delay);
  }

  private broadcastPickupSync(
    action: 'remove' | 'drop',
    pickupId: string,
    typeId?: ItemTypeId,
    pos?: THREE.Vector3,
  ): void {
    if (!this.network.isConnected) return;
    this.network.send({
      type: 'pickup_sync',
      levelKey: this.getCurrentLevelKey(),
      action,
      pickupId,
      typeId,
      x: pos?.x,
      y: pos?.y,
      z: pos?.z,
    });
  }

  private getForwardDropPosition(distance = 1.65): THREE.Vector3 {
    const forward = new THREE.Vector3(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
    return this.player.position.clone().addScaledVector(forward, distance);
  }

  private dropItemsFromPlayer(item: InventoryItem, count: number): void {
    if (this.mode !== 'playing') {
      this.hud.showToast('⚠ 地面に落とすのは探索中のみ可能です（消去は「捨てる」を使用）', 2600);
      return;
    }
    const def = ITEM_DEFINITIONS[item.typeId];
    const removed = this.inventory.removeMultipleOfType(item.typeId, count, item.instanceId);
    const basePos = this.getForwardDropPosition(1.7);
    removed.forEach((r, idx) => {
      const angle = (idx / Math.max(1, removed.length)) * Math.PI * 2;
      const spread = removed.length > 1 ? 0.35 : 0;
      const dropPos = basePos.clone();
      dropPos.x += Math.cos(angle) * spread;
      dropPos.z += Math.sin(angle) * spread;
      const pid = this.levels.dropItemInWorld(r.typeId, dropPos);
      this.broadcastPickupSync('drop', pid, r.typeId, dropPos);
    });
    if (removed.length > 0) {
      this.audio.playUseItem();
      this.hud.showToast(`⬇ 「${def.name}」を ${removed.length}個 足元に落としました！`, 2200);
    }
  }

  private dropBasketFromPlayer(): void {
    if (this.mode !== 'playing') {
      this.hud.showToast('⚠ アイテムのかごを落とすのは探索中のみ可能です！', 2400);
      return;
    }
    const dropPos = this.getForwardDropPosition(1.8);
    this.levels.placeWorldBasket(dropPos);
    this.inventory.setBasketDropped(true);
    if (this.network.isConnected) {
      this.network.send({
        type: 'basket_sync',
        levelKey: this.getCurrentLevelKey(),
        action: 'place',
        x: dropPos.x,
        y: dropPos.y,
        z: dropPos.z,
      });
    }
    this.bagModal.close();
    this.audio.playUseItem();
    this.hud.showToast('🧺 アイテムのかごを設置しました！近づいて触れると中身を見れます。', 3200);
  }

  private handleToggleFlashlight(): void {
    const res = this.player.toggleFlashlight(this.inventory);
    if (res.ok) {
      this.audio.playFlashlightClick();
    } else if (res.reason) {
      this.hud.showToast(res.reason, 2800);
    }
  }

  private handleSelectHandItem(instanceId: string | null, hand: 'main' | 'sub'): void {
    if (instanceId === null) {
      const ok =
        hand === 'main' ? this.inventory.unequipMainHand() : this.inventory.unequipSubHand();
      if (!ok) {
        this.hud.showToast('カバンにもかごにも空きがないため手を空にできません', 2400);
        return;
      }
      this.hud.showToast(
        hand === 'main'
          ? 'メインハンドを空にしました（懐中電灯が使用可能）'
          : 'サブハンドを空にしました',
        1800,
      );
      return;
    }

    const ok =
      hand === 'main'
        ? this.inventory.equipToMainHand(instanceId)
        : this.inventory.equipToSubHand(instanceId);

    if (ok) {
      const equipped = hand === 'main' ? this.inventory.mainHand : this.inventory.subHand;
      if (equipped) {
        const def = ITEM_DEFINITIONS[equipped.typeId];
        if (!this.inventory.canUseFlashlight()) this.player.flashlightOn = false;
        this.hud.showToast(
          `「${def.name}」を${hand === 'main' ? 'メインハンド' : 'サブハンド'}に持ちました`,
          1800,
        );
      }
    } else {
      this.hud.showToast('手持ちと入れ替える空きスペースがカバンにありません', 2400);
    }
  }

  private handleUseCombined(): void {
    if (this.inventory.isHoldingPaperAndPen()) {
      if (this.mode !== 'playing') {
        this.hud.showToast('🖼️ 紙＋ペンは探索中に壁に向かって使えます！', 2400);
        return;
      }
      this.player.setActive(false);
      this.wallImageModal.open(
        this.currentStepIndex,
        (imgUrl) => {
          const placed = this.levels.addWallImageAtRay(this.camera, imgUrl);
          if (placed) {
            const last = this.levels.getLastMountedWallNote();
            if (last && this.network.isConnected) {
              this.network.send({
                type: 'wall_sync',
                levelKey: this.getCurrentLevelKey(),
                action: 'add_image',
                noteId: last.id,
                imageUrl: imgUrl,
                pos: last.pos,
                normal: last.normal,
              });
            }
            this.audio.playUseItem();
            this.hud.showToast('🖼️ 壁に画像を貼り付けました！', 2600);
          } else {
            this.hud.showToast('⚠ 目の前に壁がありません。壁に近づいて向いてください。', 2600);
          }
        },
        (recipient, targetLevelStep, message) => {
          const letter = this.inventory.addLetterItem({ recipient, targetLevelStep, message });
          if (letter) {
            this.audio.playUseItem();
            this.hud.showToast(
              `✉️ 「${recipient}」宛ての手紙(2×3)を作成しました！鳥のぬいぐるみで送ろう！`,
              3200,
            );
          } else {
            this.hud.showToast('⚠ カバンがいっぱいで手紙を入れられません！', 2400);
          }
        },
      );
      return;
    }

    // Other combinations: use both Main Hand and Sub Hand together
    if (this.inventory.mainHand) this.useItem(this.inventory.mainHand);
    if (this.inventory.subHand) this.useItem(this.inventory.subHand);
  }

  private handleToggleBoat(): void {
    const l7 = this.levels.level7;
    if (!l7 || l7.submerged) return;
    l7.inBoat = !l7.inBoat;
    if (l7.inBoat) {
      this.player.position.x = l7.boatPos.x;
      this.player.position.z = l7.boatPos.z;
      this.player.position.y = 1.75;
      this.hud.showToast('🚣 ボートに乗りました！濃霧の海も魚に襲われず安全に進めます！', 2800);
    } else {
      this.player.position.y = 1.45;
      this.hud.showToast('🌊 ボートから降りました（泳ぎ移動）', 2000);
    }
  }

  private handleToggleDiveHelmet(): void {
    const l7 = this.levels.level7;
    if (!l7) return;
    if (l7.submerged && l7.wearingHelmet) {
      this.hud.showToast('⚠ 水中では潜水用ヘルメットを外せません！', 2200);
      return;
    }
    l7.wearingHelmet = !l7.wearingHelmet;
    if (l7.wearingHelmet && l7.helmetMesh) {
      l7.helmetMesh.visible = false;
      this.audio.playPickup();
      this.hud.showToast('🤿 潜水用ヘルメット装着！海に潜れるようになりました（装着中は飲食不可）', 3400);
    } else {
      this.hud.showToast('🤿 潜水用ヘルメットを外しました（飲食可能）', 2200);
    }
  }

  private handleDiveUnderwater(): void {
    const l7 = this.levels.level7;
    if (!l7 || !l7.wearingHelmet) return;
    l7.inBoat = false;
    l7.submerged = true;
    this.player.position.y = -3.2;
    this.audio.playUseItem();
    this.hud.showToast('🤿 海に潜った！水中洞窟を進み、水に満たされていない乾いた空間を目指そう！', 4000);
  }

  private applyConsumableItemEffects(def: ItemDefinition, fromContainer: boolean): void {
    const eff = def.effects;
    if (!eff) return;

    this.player.applyConsumable({
      sanity: eff.sanity,
      stamina: eff.stamina,
      speedBoost: eff.speedBoost,
      speedDuration: eff.speedDuration,
      isJuice: eff.isJuice,
      invincibleSeconds: eff.invincibleSeconds,
      jumpBoostDuration: eff.jumpBoostDuration,
      sanityShieldDuration: eff.sanityShieldDuration,
    });

    if (eff.rechargeFlashlightFull) {
      this.inventory.rechargeFlashlight();
    }
    if (eff.bonusCoins && eff.bonusCoins > 0) {
      this.inventory.addCraneCredits(eff.bonusCoins);
    }
    if (eff.reviveSelfIfDowned && this.player.isDowned) {
      this.completeReviveSelf(`🍲 ${def.name}の温かさでうずくまり状態から即復活した！`);
    }

    this.audio.playUseItem();

    const prefix = fromContainer ? '📦 入れ物から' : '';
    if (eff.isEntityDish) {
      const bonusNotes: string[] = [];
      if (eff.invincibleSeconds) bonusNotes.push(`${eff.invincibleSeconds}秒無敵`);
      if (eff.speedBoost && eff.speedDuration) {
        bonusNotes.push(`${eff.speedDuration}秒 速度+${Math.round(eff.speedBoost * 100)}%`);
      }
      if (eff.isJuice) bonusNotes.push('スタミナ無限');
      if (eff.rechargeFlashlightFull) bonusNotes.push('懐中電灯フル充電');
      if (eff.bonusCoins) bonusNotes.push(`🪙+${eff.bonusCoins}コイン`);
      if (eff.jumpBoostDuration) bonusNotes.push(`${eff.jumpBoostDuration}秒ジャンプ力UP`);
      if (eff.sanityShieldDuration) bonusNotes.push(`${eff.sanityShieldDuration}秒正気度保護`);
      const noteStr = bonusNotes.length > 0 ? `（${bonusNotes.join(' / ')}）` : '（正気度＆スタミナ全回復）';
      this.hud.showToast(`🍽️ ${prefix}「${def.name}」を食べた！${noteStr} ※安全性に問題はない！`, 3600);
      return;
    }

    this.hud.showToast(
      eff.isJuice
        ? `🍊 ${prefix}ジュースを使用！効果中はスタミナが減らず、回復中でもジュース速度で走れます！`
        : `${prefix}${def.name}を使用！ 正気度+${eff.sanity ?? 0} / スタミナ+${eff.stamina ?? 0}${eff.speedBoost ? ' / 速度UP!' : ''}`,
      2800,
    );
  }

  private useItem(item: InventoryItem): void {
    const def = ITEM_DEFINITIONS[item.typeId];
    const eff = def.effects;
    if (!eff) return;

    if (eff.isMedkit) {
      // 近くにうずくまっている仲間がいれば医療キットで即座に治療＆蘇生！
      const nearDowned = this.levels.getNearestDownedAlly(this.player.position, 4.0);
      if (nearDowned && !this.player.isDowned) {
        this.inventory.removeItem(item.instanceId);
        this.remotePlayers.setPlayerDowned(nearDowned.id, false);
        this.levels.removeDownedAlly(nearDowned.id);
        this.broadcastWorldEvent('player_revived', nearDowned.id);
        this.revivingAllyId = null;
        this.revivingAllyTimer = 0;
        this.audio.playLevelClear();
        this.hud.showToast(`🏥 医療キットで ${nearDowned.name} を即座に完治させた！`, 3400);
        return;
      }
      // 自分自身に使用（うずくまり中でも即座に完全復活！通常時は正気度＆スタミナ全回復！）
      this.inventory.removeItem(item.instanceId);
      if (this.player.isDowned) {
        this.completeReviveSelf('🏥 医療キットで自分の傷を即座に治して復活した！');
        this.player.sanity = 100;
        this.player.stamina = 100;
      } else {
        this.player.sanity = 100;
        this.player.stamina = 100;
        this.audio.playLevelClear();
        this.hud.showToast('🏥 医療キットを使用！正気度＆スタミナが全回復した！', 3000);
      }
      return;
    }

    if (def.category === 'consumable') {
      if (this.levels.level7?.wearingHelmet) {
        this.hud.showToast('🤿 潜水用ヘルメット装着中は食べ物を食べられません！外してから使ってください。', 3000);
        return;
      }
      this.inventory.removeItem(item.instanceId);
      this.applyConsumableItemEffects(def, false);
      return;
    }

    if (eff.rechargeFlashlight) {
      // 電池に触れて「懐中電灯に使う」と「ぬいぐるみに使う」に分ける！
      if (this.mode === 'playing') this.player.setActive(false);
      this.batteryUseModal.open(item);
      return;
    }

    if (eff.isBatteryCase) {
      if (this.mode === 'playing') this.player.setActive(false);
      this.batteryCaseModal.open();
      return;
    }

    if (eff.isLightCase) {
      if (this.mode === 'playing') this.player.setActive(false);
      this.lightCaseModal.open();
      return;
    }

    if (eff.isPencilCase) {
      if (this.mode === 'playing') this.player.setActive(false);
      this.pencilCaseModal.open();
      return;
    }

    if (eff.isMiniContainer) {
      if (this.mode === 'playing') this.player.setActive(false);
      this.miniContainerModal.open('4');
      return;
    }

    if (eff.isMiniContainer3) {
      if (this.mode === 'playing') this.player.setActive(false);
      this.miniContainerModal.open('3');
      return;
    }

    if (eff.isPlushLight) {
      this.hud.showToast(
        '🔦 カバン整理で「ライト」をぬいぐるみにドラッグ＆ドロップすると装着でき、持ったまま懐中電灯が使えます！',
        3600,
      );
      return;
    }

    if (eff.unlockSmallBag) {
      if (!this.inventory.unlockSmallBag()) {
        this.hud.showToast('小さいカバンは最大5つまで解放済みです！');
        return;
      }
      this.inventory.removeItem(item.instanceId);
      this.audio.playLevelClear();
      this.hud.showToast(
        `🎒 小さいカバン ${this.inventory.smallBagCount}/5（25×25）が解放されました！`,
      );
      return;
    }

    if (eff.unlockLargeBag) {
      if (!this.inventory.unlockLargeBag()) {
        this.hud.showToast('大きいカバンは最大3つまで解放済みです！');
        return;
      }
      this.inventory.removeItem(item.instanceId);
      this.audio.playLevelClear();
      this.hud.showToast(
        `🎒 大きいカバン ${this.inventory.largeBagCount}/3（50×50）が解放されました！`,
      );
      return;
    }

    if (eff.preventDeathInMainHand) {
      if (this.inventory.mainHand?.instanceId !== item.instanceId) {
        this.inventory.equipToMainHand(item.instanceId);
      }
      this.hud.showToast('🩷 ウーパールーパーをメインハンドにセット中！敵に捕まっても1回助かります。');
      return;
    }

    if (eff.dogStaminaPlush) {
      if (this.inventory.mainHand?.instanceId !== item.instanceId) {
        this.inventory.equipToMainHand(item.instanceId);
      }
      const gain = item.isMiniPlush ? 50 : 100;
      this.player.stamina = Math.min(100, this.player.stamina + gain);
      this.player.staminaExhausted = false;
      this.audio.playUseItem();
      this.hud.showToast(
        item.isMiniPlush
          ? '🐶 小さい犬ぬい（効果半減・気配軽減）！スタミナ+50＆敵に気づかれにくくなります！'
          : '🐶 犬のぬいぐるみの癒やし！スタミナ全回復＆持っている間スタミナ回復UP！',
      );
      return;
    }

    if (eff.catSpeedPlush) {
      if (this.inventory.mainHand?.instanceId !== item.instanceId) {
        this.inventory.equipToMainHand(item.instanceId);
      }
      this.hud.showToast('🐱 猫のぬいぐるみを装備中！移動速度UP（スタミナ消費が増えます）');
      return;
    }

    if (eff.turtleSaveChance) {
      if (this.inventory.mainHand?.instanceId !== item.instanceId) {
        this.inventory.equipToMainHand(item.instanceId);
      }
      this.hud.showToast('🐢 亀のぬいぐるみを装備中！捕まった時 40% の確率で死亡を免れます（1回消費）');
      return;
    }

    if (eff.dolphinSwimPlush) {
      if (this.inventory.mainHand?.instanceId !== item.instanceId) {
        this.inventory.equipToMainHand(item.instanceId);
      }
      const remCharge = this.inventory.getPlushChargeSeconds('dolphin_plush');
      if (remCharge <= 0) {
        const needed = this.inventory.getPlushRemainingBatteriesNeeded('dolphin_plush');
        this.hud.showToast(
          `🐬 イルカのぬいぐるみは電池があと ${needed}個 必要です！電池の「ぬいぐるみに使う」から入れてください。`,
          3400,
        );
        return;
      }
      if (this.levels.levelId === 'level-37') {
        this.audio.playUseItem();
        this.hud.showToast(
          `🐬 Level 37 のプールでイルカのぬいぐるみが高速稼働中！（残り約${Math.ceil(remCharge / 60)}分）`,
          3200,
        );
      } else if (this.levels.levelId === 'level-7' || this.levels.levelId === 'level-66') {
        this.hud.showToast(
          `🐬 水中でイルカのぬいぐるみが高速稼働中！（残り約${Math.ceil(remCharge / 60)}分）`,
          3000,
        );
      } else {
        this.hud.showToast(
          `🐬 電池満タン（残り約${Math.ceil(remCharge / 60)}分）！Level 37 のプールや Level 7 の海で超高速移動できます！`,
          3200,
        );
      }
      return;
    }

    if (eff.lionAttackPlush) {
      if (this.inventory.mainHand?.instanceId !== item.instanceId) {
        this.inventory.equipToMainHand(item.instanceId);
      }
      const rem = this.inventory.getPlushChargeSeconds('lion_plush');
      if (rem <= 0) {
        const needed = this.inventory.getPlushRemainingBatteriesNeeded('lion_plush');
        this.hud.showToast(
          `🦁 ライオンのぬいぐるみは電池があと ${needed}個 必要です！電池の「ぬいぐるみに使う」から入れてください。`,
          3400,
        );
        return;
      }
      if (this.mode === 'playing') {
        const slowSec = item.isMiniPlush ? 7.5 : 15;
        const hitId = this.enemies.slowNearestEnemy(this.player.position, 11, slowSec);
        if (hitId) {
          this.inventory.removeItem(item.instanceId);
          this.broadcastWorldEvent('enemy_slowed', hitId);
          this.audio.playDanger();
          this.hud.showToast(
            item.isMiniPlush
              ? '🦁 小さいライオンが敵を攻撃して速度を下げた（効果半減・7.5秒）！'
              : '🦁 ライオンが敵を攻撃して速度を下げた！（ライオンのぬいぐるみは消えました）',
            3200,
          );
        } else {
          this.hud.showToast('🦁 近くに攻撃できる敵がいません（11m以内で使用）');
        }
      }
      return;
    }

    if (eff.crocodileDevourPlush) {
      if (this.inventory.mainHand?.instanceId !== item.instanceId) {
        this.inventory.equipToMainHand(item.instanceId);
      }
      const rem = this.inventory.getPlushChargeSeconds('crocodile_plush');
      if (rem <= 0) {
        const needed = this.inventory.getPlushRemainingBatteriesNeeded('crocodile_plush');
        this.hud.showToast(
          `🐊 ワニのぬいぐるみは電池があと ${needed}個 必要です！電池の「ぬいぐるみに使う」から入れてください。`,
          3400,
        );
        return;
      }
      if (this.mode === 'playing') {
        const eatenId = this.enemies.devourNearestEnemy(this.player.position, 9);
        if (eatenId) {
          this.inventory.removeItem(item.instanceId);
          this.broadcastWorldEvent('enemy_devoured', eatenId);
          this.audio.playAxolotlRescue();
          this.hud.showToast('🐊 ワニが敵を丸ごと捕食した！！（ワニのぬいぐるみは消えました）', 3400);
        } else {
          this.hud.showToast('🐊 近くに捕食できる敵がいません（9m以内で使用）');
        }
      }
      return;
    }

    if (eff.otterFetchPlush) {
      if (this.inventory.mainHand?.instanceId !== item.instanceId) {
        this.inventory.equipToMainHand(item.instanceId);
      }
      if (this.otterFetchTimer > 0) {
        this.hud.showToast(
          `🦦 カワウソはジュースを探しに行っています！（あと約 ${Math.ceil(this.otterFetchTimer)} 秒で帰ってきます）`,
          2800,
        );
        return;
      }
      const rem = this.inventory.getPlushChargeSeconds('otter_plush');
      if (rem <= 0) {
        const needed = this.inventory.getPlushRemainingBatteriesNeeded('otter_plush');
        this.hud.showToast(
          `🦦 カワウソのぬいぐるみは電池があと ${needed}個 必要です！電池の「ぬいぐるみに使う」から入れてください。`,
          3400,
        );
        return;
      }
      this.inventory.plushChargeSeconds['otter_plush'] = 0;
      this.inventory.save();
      this.otterFetchTimer = 30;
      this.audio.playUseItem();
      this.hud.showToast(
        '🦦 カワウソのぬいぐるみが動き出した！30秒後にジュース（小）・ジュース（大）を最大3つ持ってきてくれます！',
        3800,
      );
      return;
    }

    if (eff.birdMailPlush) {
      if (this.inventory.mainHand?.instanceId !== item.instanceId) {
        this.inventory.equipToMainHand(item.instanceId);
      }
      const rem = this.inventory.getPlushChargeSeconds('bird_plush');
      if (rem <= 0) {
        const needed = this.inventory.getPlushRemainingBatteriesNeeded('bird_plush');
        this.hud.showToast(
          `🐦 鳥のぬいぐるみは電池があと ${needed}個 必要です！電池の「ぬいぐるみに使う」から入れてください。`,
          3400,
        );
        return;
      }

      const letters = this.inventory.getItemsOfType('letter');
      if (letters.length === 0) {
        this.hud.showToast(
          `🐦 鳥ぬい稼働中（残り${Math.ceil(rem / 60)}分）！紙＋ペンで手紙を書くと相手に届けられます！`,
          3200,
        );
        return;
      }

      const letterItem = letters[0];
      const meta = letterItem.letterMeta ?? {
        recipient: this.inventory.playerName,
        targetLevelStep: this.currentStepIndex,
        message: 'こんにちは！Backroomsから手紙を送りました！',
      };
      this.inventory.removeItem(letterItem.instanceId);

      // 配達時間: 同じレベルなら4秒、違うレベルなら1レベルにつき10秒！
      const levelDiff = Math.abs(meta.targetLevelStep - this.currentStepIndex);
      const delaySeconds = levelDiff === 0 ? 4 : levelDiff * 10;

      this.birdMailChannel?.postMessage({
        roomId: this.inventory.roomId,
        sender: this.inventory.playerName,
        recipient: meta.recipient,
        message: meta.message,
        delayMs: delaySeconds * 1000,
      });
      if (this.network.isConnected) {
        this.network.send({
          type: 'bird_mail',
          sender: this.inventory.playerName,
          recipient: meta.recipient,
          message: meta.message,
          delayMs: delaySeconds * 1000,
        });
      }
      // ソロ・試し部屋でも動作確認できるよう自分側にも到着スケジュール
      this.scheduleBirdArrival(
        this.inventory.playerName,
        meta.recipient,
        meta.message,
        delaySeconds * 1000,
      );
      this.audio.playUseItem();
      this.hud.showToast(
        `🐦 鳥のぬいぐるみが「${meta.recipient}」へ手紙を運びに出発！（到着まで約${delaySeconds}秒）`,
        3800,
      );
      return;
    }

    if (eff.isLetter) {
      const m = item.letterMeta;
      this.hud.showToast(
        m
          ? `✉️ 宛先: ${m.recipient} / 内容:「${m.message}」（鳥のぬいぐるみを使うと配達できます）`
          : '✉️ 手紙です。鳥のぬいぐるみを使うと相手へ配達できます！',
        3400,
      );
      return;
    }

    if (eff.sewingCraft) {
      if (this.bagModal.opened) {
        // 整理画面で使用すると、メインカバンの下に裁縫画面が出る！
        this.bagModal.openInlineSewing();
      } else {
        if (this.mode === 'playing') this.player.setActive(false);
        this.sewingModal.open();
      }
      return;
    }

    if (eff.commsMode) {
      if (this.inventory.mainHand?.instanceId !== item.instanceId) {
        this.inventory.equipToMainHand(item.instanceId);
      }
      if (this.bagModal.opened) this.bagModal.close();
      this.player.setActive(false);
      this.transceiverModal.open(eff.commsMode);
      return;
    }

    if (eff.wallPen) {
      if (this.mode !== 'playing') {
        this.hud.showToast('🖊️ ペンは3D空間の探索中に壁に向かって使用できます！');
        return;
      }
      if (this.inventory.mainHand?.instanceId !== item.instanceId) {
        this.inventory.equipToMainHand(item.instanceId);
      }
      if (this.bagModal.opened) this.bagModal.close();
      this.player.setActive(false);
      this.penModal.open((text) => {
        const placed = this.levels.addWallNoteAtRay(this.camera, text);
        if (placed) {
          const last = this.levels.getLastMountedWallNote();
          if (last && this.network.isConnected) {
            this.network.send({
              type: 'wall_sync',
              levelKey: this.getCurrentLevelKey(),
              action: 'add_note',
              noteId: last.id,
              text: last.text,
              pos: last.pos,
              normal: last.normal,
            });
          }
          this.audio.playUseItem();
          this.hud.showToast(`🖊️ 壁に「${text}」と書き残しました！`, 2600);
        } else {
          this.hud.showToast('⚠ 目の前に壁がありません。壁に近づいて向いてください。', 2600);
        }
      });
      return;
    }

    if (eff.wallEraser) {
      if (this.mode !== 'playing') {
        this.hud.showToast('🧽 消しゴムは3D空間の探索中に壁の文字に向かって使用できます！');
        return;
      }
      if (this.inventory.mainHand?.instanceId !== item.instanceId) {
        this.inventory.equipToMainHand(item.instanceId);
      }
      if (this.bagModal.opened) this.bagModal.close();
      const erasedText = this.levels.eraseWallNoteAtRay(this.camera);
      if (erasedText !== null) {
        if (this.levels.lastErasedNoteId && this.network.isConnected) {
          this.network.send({
            type: 'wall_sync',
            levelKey: this.getCurrentLevelKey(),
            action: 'erase_note',
            noteId: this.levels.lastErasedNoteId,
          });
        }
        this.audio.playUseItem();
        this.hud.showToast(`🧽 壁の文字「${erasedText}」を消しゴムで消しました！`, 2600);
      } else {
        this.hud.showToast('⚠ 目の前に消せる文字が見つかりません。壁の文字に近づいて向いてください。', 2600);
      }
    }
  }

  private useItemFromMiniContainer(typeId: ItemTypeId, kind: '4' | '3'): void {
    const def = ITEM_DEFINITIONS[typeId];
    const stock =
      kind === '3'
        ? this.inventory.getMiniContainer3Count(typeId)
        : this.inventory.getMiniContainerCount(typeId);
    if (!def || stock <= 0) return;

    const consumeOne = () =>
      kind === '3'
        ? this.inventory.consumeOneFromMiniContainer3(typeId)
        : this.inventory.consumeOneFromMiniContainer(typeId);

    if (def.category === 'consumable' && def.effects) {
      if (this.levels.level7?.wearingHelmet) {
        this.hud.showToast('🤿 潜水用ヘルメット装着中は食べ物を食べられません！', 2800);
        return;
      }
      if (!consumeOne()) return;
      this.applyConsumableItemEffects(def, true);
      return;
    }

    if (typeId === 'battery') {
      if (!consumeOne()) return;
      this.inventory.rechargeFlashlight();
      this.audio.playUseItem();
      this.hud.showToast('🔋 入れ物から電池を使用！懐中電灯が満タン（1時間分）になりました！', 2800);
      return;
    }

    if (typeId === 'plush_light') {
      const targetPlush = [
        ...(this.inventory.mainHand ? [this.inventory.mainHand] : []),
        ...(this.inventory.subHand ? [this.inventory.subHand] : []),
        ...this.inventory.items,
        ...this.inventory.basket,
      ].find((it) => ITEM_DEFINITIONS[it.typeId].category === 'plush' && !it.hasLightAttached);
      if (!targetPlush) {
        this.hud.showToast('🔦 ライト未装着のぬいぐるみがありません！', 2600);
        return;
      }
      if (!consumeOne()) return;
      targetPlush.hasLightAttached = true;
      this.inventory.save();
      this.audio.playPickup();
      this.hud.showToast(
        `🔦 入れ物のライトを「${ITEM_DEFINITIONS[targetPlush.typeId].name}」に装着しました！`,
        3000,
      );
      return;
    }

    if (typeId === 'needle') {
      if (!consumeOne()) return;
      this.inventory.sewingStoredNeedle += 1;
      this.inventory.save();
      this.audio.playPickup();
      this.hud.showToast('🪡 入れ物の針を1本、裁縫セットへ補充しました！', 2600);
      return;
    }

    if (typeId === 'small_bag') {
      if (!this.inventory.unlockSmallBag()) {
        this.hud.showToast('小さいカバンは最大3つまで解放済みです！');
        return;
      }
      consumeOne();
      this.audio.playLevelClear();
      this.hud.showToast(
        `🎒 入れ物から小さいカバン ${this.inventory.smallBagCount}/3（15×15）を解放しました！`,
      );
      return;
    }

    if (typeId === 'battery_case') {
      this.miniContainerModal.close();
      this.batteryCaseModal.open();
      return;
    }

    if (typeId === 'light_case') {
      this.miniContainerModal.close();
      this.lightCaseModal.open();
      return;
    }

    if (typeId === 'pencil_case') {
      this.miniContainerModal.close();
      this.pencilCaseModal.open();
      return;
    }

    if (typeId === 'sewing_kit') {
      this.miniContainerModal.close();
      this.sewingModal.open();
      return;
    }

    if (typeId === 'transceiver' || typeId === 'group_transceiver') {
      this.miniContainerModal.close();
      this.transceiverModal.open(typeId === 'group_transceiver' ? 'group' : 'direct');
      return;
    }

    if (typeId === 'pen') {
      if (this.mode !== 'playing') {
        this.hud.showToast('🖊️ ペンは探索中に壁に向かって使用できます！');
        return;
      }
      this.miniContainerModal.close();
      this.player.setActive(false);
      this.penModal.open((text) => {
        const placed = this.levels.addWallNoteAtRay(this.camera, text);
        if (placed) {
          this.audio.playUseItem();
          this.hud.showToast(`🖊️ 入れ物のペンで壁に「${text}」と書き残しました！`, 2600);
        } else {
          this.hud.showToast('⚠ 目の前に壁がありません。壁に近づいて向いてください。', 2600);
        }
      });
      return;
    }

    if (typeId === 'paper') {
      this.hud.showToast('📄 紙は取り出してペンと一緒に両手に持つと壁に画像を貼れます！', 2800);
    }
  }

  private readonly handleWorldClick = (e: MouseEvent): void => {
    if (this.mode !== 'playing') return;
    if (!this.levels.worldBasket && !this.levels.arrivedBird) return;
    const target = e.target as HTMLElement | null;
    if (target && target.closest('button, input, .modal-card, .joystick-base')) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, this.camera);
    raycaster.far = 6.0;

    if (this.levels.arrivedBird) {
      const birdHits = raycaster.intersectObject(this.levels.arrivedBird.sprite, false);
      if (birdHits.length > 0) {
        this.openArrivedBirdMessage();
        return;
      }
    }
    if (this.levels.worldBasket) {
      const hits = raycaster.intersectObject(this.levels.worldBasket.sprite, false);
      if (hits.length > 0) {
        this.openWorldBasket();
      }
    }
  };

  private isFullscreenModalCovering3D(): boolean {
    return (
      !this.cutsceneModal.root.classList.contains('hidden') ||
      !this.entityBreedingModal.root.classList.contains('hidden') ||
      !this.coinPusherModal.root.classList.contains('hidden') ||
      !this.craneModal.root.classList.contains('hidden') ||
      !this.encyclopediaModal.root.classList.contains('hidden') ||
      !this.bagModal.root.classList.contains('hidden') ||
      !this.shopModal.root.classList.contains('hidden') ||
      !this.mapViewerModal.root.classList.contains('hidden') ||
      !this.exchangeModal.root.classList.contains('hidden') ||
      !this.weaponLabModal.root.classList.contains('hidden') ||
      !this.cookingLabModal.root.classList.contains('hidden') ||
      !this.playHubModal.root.classList.contains('hidden') ||
      !this.serialCodeModal.root.classList.contains('hidden')
    );
  }

  private readonly loop = (now: number): void => {
    this.animationFrameId = requestAnimationFrame(this.loop);
    if (document.hidden) {
      this.time.reset(now);
      return;
    }
    // 動画（カットシーン）再生中は裏のゲーム更新と3D描画を完全に停止し、CPU/GPUを100%動画に専念させてラグゼロにする
    if (!this.cutsceneModal.root.classList.contains('hidden')) {
      this.time.reset(now);
      return;
    }
    const dtRaw = this.time.tick(now);
    // メインメニュー時は更新・描画を約30fpsに間引いてCPU/GPU負荷を大幅に軽減
    if (this.mode === 'menu') {
      this.menuRenderAccum += dtRaw;
      if (this.menuRenderAccum < 0.032) {
        return;
      }
      const dtMenu = Math.min(0.08, this.menuRenderAccum);
      this.menuRenderAccum = 0;
      this.elapsed += dtMenu;
      this.update(dtMenu);
      if (!this.isFullscreenModalCovering3D()) {
        this.renderer.render(this.scene, this.camera);
      }
      return;
    }
    const dt = dtRaw;
    this.elapsed += dt;
    this.update(dt);
    // 全画面モーダル（育成2Dバトル・コインプッシャー・図鑑・カバン等）の裏側での無駄な二重3Dレンダリングを停止してラグを解消
    if (!this.isFullscreenModalCovering3D()) {
      this.renderer.render(this.scene, this.camera);
    }
  };

  private update(dt: number): void {
    this.levels.update(dt, this.elapsed);

    // カワウソのぬいぐるみ：30秒タイマー完了でジュース（リンゴ小/マスカット中/オレンジ大）を最大3つお届け！
    if (this.otterFetchTimer > 0) {
      this.otterFetchTimer = Math.max(0, this.otterFetchTimer - dt);
      if (this.otterFetchTimer <= 0) {
        const count = 1 + Math.floor(Math.random() * 3); // 1〜3個
        let smallCount = 0;
        let mediumCount = 0;
        let largeCount = 0;
        let droppedCount = 0;
        for (let i = 0; i < count; i++) {
          const r = Math.random();
          const typeId: ItemTypeId = r < 0.65 ? 'juice_small' : r < 0.9 ? 'juice_medium' : 'juice';
          if (typeId === 'juice_small') smallCount += 1;
          else if (typeId === 'juice_medium') mediumCount += 1;
          else largeCount += 1;
          const added = this.inventory.addItem(typeId);
          if (!added && this.mode === 'playing') {
            const dropPos = this.getForwardDropPosition(1.4 + i * 0.25);
            const pid = this.levels.dropItemInWorld(typeId, dropPos);
            this.broadcastPickupSync('drop', pid, typeId, dropPos);
            droppedCount += 1;
          }
        }
        const parts: string[] = [];
        if (smallCount > 0) parts.push(`リンゴジュース（小）×${smallCount}`);
        if (mediumCount > 0) parts.push(`シャインマスカット（中）×${mediumCount}`);
        if (largeCount > 0) parts.push(`オレンジジュース（大）×${largeCount}`);
        const dropNote = droppedCount > 0 ? `（カバン満杯のため${droppedCount}個は足元に置きました）` : '';
        this.audio.playLevelClear();
        this.hud.showToast(`🦦 カワウソが帰ってきた！${parts.join('・')}を持ってきてくれた！${dropNote}`, 4500);
      }
    }

    if (this.mode === 'menu') {
      this.audio.setStaticNoiseLevel(0);
      this.levels.setCeilingVisible(this.menuIsPov);
      this.menuSquadRoot.visible = true;
      this.updateMenuExplorerMovie(dt);
      return;
    }

    if (this.menuSquadRoot.visible) {
      this.menuSquadRoot.visible = false;
      this.levels.setCeilingVisible(true);
      this.audio.stopRadioVoice();
      this.camera.up.set(0, 1, 0);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.z = 0;
    }

    if (this.isSpectating) {
      this.audio.setStaticNoiseLevel(0);
      this.remotePlayers.update(
        dt,
        this.inventory.playerName,
        this.player.position,
        this.player.yaw,
      );
      const peers = this.getSpectatablePeers();
      if (peers.length === 0) {
        this.isSpectating = false;
        this.spectateTargetId = null;
        this.hud.setSpectatorUi(false);
        this.hud.showResultScreen({
          victory: false,
          title: 'ENTITY CAUGHT YOU...',
          subtitle: '観戦できるパーティーメンバーがいなくなりました。アイテムは次回に持ち越されます。',
          onReturnToMenu: () => this.exitToMenuMidRun(),
        });
        return;
      }
      const target = peers.find((p) => p.id === this.spectateTargetId) ?? peers[0];
      this.spectateTargetId = target.id;
      this.hud.setSpectatorUi(true, target.name);
      this.camera.position.lerp(
        new THREE.Vector3(target.position.x, target.position.y + 0.08, target.position.z),
        Math.min(1, dt * 12),
      );
      this.camera.up.set(0, 1, 0);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = target.rotationY;
      this.camera.rotation.x = 0;
      this.camera.rotation.z = 0;
      return;
    }

    if (this.mode !== 'playing') return;

    const def = this.levels.definition;
    if (!def) return;

    const isLevel1Stage4 = def.id === 'level-1' && this.levels.level1Stage === 4;
    // 安全地帯は扉が開いていれば敵が入ってこられる（扉を閉めた避難部屋のみ完全に防げる！）
    const playerInRefuge = this.levels.isPlayerProtectedInClosedShelter(this.player.position);

    // Level 2: 途中の真っ暗ゾーン（Z=30〜48）を抜けると、背後から敵が出現してずっと前へ迫ってくる！
    if (
      def.id === 'level-2' &&
      !this.levels.level2DarkPassed &&
      this.player.position.z >= 49
    ) {
      this.levels.level2DarkPassed = true;
      this.enemies.spawnLevel2Pursuer(41, 4.35);
      this.broadcastWorldEvent('level2_pursuer');
      this.audio.playDanger();
      this.hud.showToast('⚠ 真っ暗な通路を抜けた背後から敵が現れた！！前へ走り続けろ！！', 3800);
    }

    // 避難部屋で扉を閉めて一定時間（3.5秒）待つと敵の襲い（追跡）が解除される！
    if (this.levels.isPlayerProtectedInClosedShelter(this.player.position)) {
      this.shelterCalmTimer += dt;
      if (this.shelterCalmTimer >= 3.5) {
        this.shelterCalmTimer = 0;
        this.enemies.disengageAllEnemies(this.levels);
        this.hud.showToast('😌 敵の気配が遠ざかり、襲いが解除された！', 2600);
      }
    } else {
      this.shelterCalmTimer = 0;
    }

    if (isLevel1Stage4 && this.levels.level1Blackout !== this.lastBlackoutState) {
      this.lastBlackoutState = this.levels.level1Blackout;
      if (this.isEnemySyncHost) {
        this.broadcastWorldEvent('blackout_state', undefined, this.levels.level1Blackout);
      }
      this.hud.showToast(
        this.levels.level1Blackout
          ? '⚡ 停電発生！スマイラーが出現した！壁の明るい安全部屋へ逃げろ！'
          : '💡 照明復旧！スマイラーが消えた！今のうちに当たりの扉を探そう！',
        3200,
      );
    }

    // Level 1 Stage 1: 色紙＋番号の紙に近づくと手がかりを自動メモ！
    if (def.id === 'level-1' && this.levels.level1Stage === 1) {
      const colorJp: Record<string, string> = { red: '赤', blue: '青', yellow: '黄', green: '緑' };
      for (const clue of this.levels.colorClues) {
        if (!clue.discovered && Math.hypot(this.player.position.x - clue.position.x, this.player.position.z - clue.position.z) < 2.2) {
          clue.discovered = true;
          this.broadcastWorldEvent('color_clue_found', undefined, clue.order);
          this.audio.playPickup();
          this.hud.showToast(`📄 手がかり発見！【 ${clue.order}番目 ＝ ${colorJp[clue.color]} 】`, 3200);
        }
      }
    }

    const { caughtBy, nearestDist, isChasing, houndLightEvent, nearFriendlyArchetype } =
      this.enemies.update(
      dt,
      this.elapsed,
      this.player.position,
      this.levels,
      {
        blackoutOnlySmiler: isLevel1Stage4,
        blackoutActive: this.levels.level1Blackout,
        playerInSafeRefuge: playerInRefuge || this.player.isDowned,
        flashlightOn: this.player.flashlightOn,
        playerYaw: this.player.yaw,
        stealthMultiplier: this.inventory.hasMiniPlushEquipped() ? 0.55 : 1.0,
      },
    );

    if (nearFriendlyArchetype) {
      this.player.sanity = Math.min(100, this.player.sanity + 6 * dt);
      if (!this.greetedFriendlySet.has(nearFriendlyArchetype)) {
        this.greetedFriendlySet.add(nearFriendlyArchetype);
        const msg =
          nearFriendlyArchetype === 'kitty'
            ? '🎀 キティが優しく見守ってくれている…（正気度回復中）'
            : nearFriendlyArchetype === 'blanche'
              ? '📚 ブランチが穏やかに微笑んでいる…（正気度回復中）'
              : nearFriendlyArchetype === 'jerry'
                ? '🦜 青い鳥ジェリーが楽しそうに羽ばたいている！（正気度回復中）'
                : nearFriendlyArchetype === 'partypooper'
                  ? '😢 パーティープーパー「パーティーゴアーには気をつけて… =(」（正気度回復中）'
                  : nearFriendlyArchetype === 'game_master'
                    ? '🎩 ゲームマスターが静かに見守っている…（正気度回復中）'
                    : '👤 友好なフェイスリングが静かにすれ違った（正気度回復中）';
        this.hud.showToast(msg, 3200);
      }
    }

    if (houndLightEvent) {
      if (houndLightEvent.fled) {
        this.broadcastWorldEvent('hound_fled');
        this.audio.playLevelClear();
        this.hud.showToast(
          '🔦✨ ハウンドに苦手な光を3回当てた！ハウンドは怯えて逃げていった！',
          3600,
        );
      } else {
        this.audio.playFlashlightClick();
        this.hud.showToast(
          `🔦 ハウンドに光を当てた！（${houndLightEvent.hits} / 3回 — あと${3 - houndLightEvent.hits}回で逃げる！）`,
          2200,
        );
      }
    }

    // Level 0: 固定された「荒くバグったノークリップ壁」の中に入るか、向かって走るとゴールの前へ飛べる！
    if (
      def.id === 'level-0' &&
      !this.levelTransitionLock &&
      (this.levels.isInsideWarpNoclipPocket(this.player.position) ||
        (this.player.sprintingIntoWallTimer >= 0.35 &&
          this.levels.isNearNoclipWall(this.player.position, 2.75)))
    ) {
      this.player.sprintingIntoWallTimer = 0;
      const pocket = this.levels.getNoclipPocketEntry();
      if (pocket) {
        this.player.position.copy(pocket.pos);
        this.player.yaw = pocket.yaw;
        this.audio.playUseItem();
        this.hud.showToast(
          '🌀 バグった壁をノークリップで突き抜けた！目の前のゴールへ進もう！',
          3200,
        );
      }
    }

    const sanityDrain =
      def.sanityDrainPerSec < 0
        ? def.sanityDrainPerSec
        : def.sanityDrainPerSec * this.activeDifficulty.sanityDrainMultiplier;

    this.player.update(dt, this.levels, this.inventory, sanityDrain, isChasing);

    // 歩行・ダッシュ時の自然な足音効果音
    const stepDist = Math.hypot(
      this.player.position.x - this.lastFootPos.x,
      this.player.position.z - this.lastFootPos.z,
    );
    this.lastFootPos.copy(this.player.position);
    if (stepDist > 0.005 && !this.player.isDowned && !this.levels.level7?.inBoat) {
      this.footstepAccum += stepDist;
      const isFast = dt > 0.001 && stepDist / dt > 5.0;
      const strideLen = isFast ? 1.75 : 1.55;
      if (this.footstepAccum >= strideLen) {
        this.footstepAccum = 0;
        this.audio.playFootstep(isFast);
      }
    }

    if (isChasing && !this.lastIsChased) {
      this.audio.playDanger();
      this.hud.showToast('🔥 敵に発見された！逃走中はスタミナ無限！', 2400);
    }
    this.lastIsChased = isChasing;

    const onlinePeers = this.remotePlayers.update(
      dt,
      this.inventory.playerName,
      this.player.position,
      this.player.yaw,
      this.player.isDowned,
    );

    this.netSyncAccum += dt;
    if (this.netSyncAccum >= 0.1 && this.network.isConnected) {
      this.netSyncAccum = 0;
      this.pushNetworkStateNow();
    }

    this.enemySyncAccum += dt;
    if (
      this.enemySyncAccum >= 0.18 &&
      this.network.isConnected &&
      this.isEnemySyncHost &&
      this.enemies.enemies.length > 0
    ) {
      this.enemySyncAccum = 0;
      this.network.send({
        type: 'enemy_sync',
        levelKey: this.getCurrentLevelKey(),
        enemies: this.enemies.exportSyncStates(),
      });
    }

    // Check pickups (items, coins, Level 1 key)
    const pickup = this.levels.checkPickup(this.player.position);
    if (pickup) {
      if (pickup.kind === 'coin') {
        this.levels.removePickup(pickup.id);
        this.broadcastPickupSync('remove', pickup.id);
        this.inventory.addCraneCredits(1);
        this.audio.playCoin();
        this.hud.showToast(
          `🪙 クレーンコインを拾った！（所持コイン: ${this.inventory.craneCredits}枚）`,
          2200,
        );
      } else if (pickup.kind === 'key') {
        this.levels.removePickup(pickup.id);
        this.broadcastPickupSync('remove', pickup.id);
        this.broadcastWorldEvent('key_picked', pickup.id);
        this.levels.level1KeysHeld += 1;
        this.audio.playKeyPickup();
        const total = this.levels.level1KeysHeld + this.levels.level1KeyholesInserted;
        this.hud.showToast(
          `🔑 鍵を拾った！（合計 ${total}/4個）出口の4つの鍵穴に差し込もう！`,
          3000,
        );
      } else if (pickup.kind === 'map') {
        this.levels.removePickup(pickup.id);
        this.broadcastPickupSync('remove', pickup.id);
        const snap = this.levels.exportCurrentMapSnapshot();
        if (snap) {
          this.inventory.unlockLevelMap(snap);
        }
        this.audio.playLevelClear();
        this.hud.showToast(
          `🗺️ 「${snap?.levelNumber ?? def.levelNumber}」の地図を発見！地図ボタンから確認できます！`,
          3800,
        );
        this.broadcastWorldEvent('map_unlocked', snap?.levelId ?? def.id);
      } else if (pickup.typeId) {
        const added = this.inventory.addItem(pickup.typeId);
        if (added) {
          this.levels.removePickup(pickup.id);
          this.broadcastPickupSync('remove', pickup.id);
          this.audio.playPickup();
          this.hud.showToast(`✨ 「${ITEM_DEFINITIONS[pickup.typeId].name}」を拾った！`, 2200);
        } else {
          this.hud.showToast('⚠ カバンもかごもいっぱいで拾えません！', 1800);
        }
      }
    }

    if (caughtBy && this.player.invincibleTimer <= 0) {
      if (this.inventory.hasAxolotlInMainHand()) {
        const axo = this.inventory.getEquippedPlushByType('axolotl_plush');
        const isMini = Boolean(axo?.isMiniPlush);
        this.inventory.consumeAxolotlInMainHand();
        if (!isMini || Math.random() < 0.5) {
          this.enemies.repelEnemy(caughtBy, this.levels);
          this.player.invincibleTimer = isMini ? 2.5 : 4.5;
          this.audio.playAxolotlRescue();
          this.hud.showToast(
            isMini
              ? '🩷 小さいウーパールーパーが身代わりになった（50%成功）！死亡を免れた！'
              : '🩷 ウーパールーパーのぬいぐるみが身代わりになった！死亡を免れた！',
            4000,
          );
        } else {
          this.audio.playDanger();
          this.handlePlayerHit();
          return;
        }
      } else if (this.inventory.hasTurtleInMainHand()) {
        // 亀のぬいぐるみ：メイン・サブどちらの手でも発動（通常40% / 小さいぬい20%）
        const turtle = this.inventory.getEquippedPlushByType('turtle_plush');
        const isMini = Boolean(turtle?.isMiniPlush);
        const saveChance = isMini ? 0.2 : 0.4;
        this.inventory.consumeMainHandPlush();
        if (Math.random() < saveChance) {
          this.enemies.repelEnemy(caughtBy, this.levels);
          this.player.invincibleTimer = isMini ? 2.5 : 4.5;
          this.audio.playAxolotlRescue();
          this.hud.showToast(
            `🐢 ${isMini ? '小さい' : ''}亀のぬいぐるみが甲羅で守ってくれた（${Math.round(saveChance * 100)}%成功）！`,
            4000,
          );
        } else {
          this.audio.playDanger();
          this.handlePlayerHit();
          return;
        }
      } else {
        this.audio.playDanger();
        this.handlePlayerHit();
        return;
      }
    }

    // 正気度が 0 になったら死亡／ダウン！
    if (this.player.sanity <= 0 && !this.levelTransitionLock && !this.player.isDowned) {
      this.audio.playDanger();
      this.handlePlayerHit(
        'SANITY DEPLETED...',
        '正気度が尽きて闇に呑み込まれてしまった…。正気度が1/4以下（スマイラーの顔が出始めたら）アーモンドウォーターを飲んで回復しよう！',
      );
      return;
    }

    // ダウン（うずくまり）中および味方蘇生の進行更新
    if (this.player.isDowned) {
      this.downedElapsedSec += dt;
      const remainingSeconds = Math.max(0, 300 - this.downedElapsedSec);

      // うずくまって5分（300秒）経過：低確率（20%）で自然回復、高確率（80%）で力尽きて死亡！
      if (this.downedElapsedSec >= 300) {
        this.downedElapsedSec = 0;
        if (Math.random() < 0.2) {
          this.completeReviveSelf('✨ 5分耐え抜き、奇跡的に傷が治って立ち上がった！');
          return;
        }
        this.player.isDowned = false;
        this.selfReviveTimer = 0;
        this.hud.setDownedUi({ isDowned: false, canSelfRevive: false, reviveProgress: 0, revivingNow: false });
        const pos = this.player.position.clone();
        this.levels.spawnPlayerCorpse(pos, this.inventory.playerName);
        this.broadcastWorldEvent('player_corpse', this.inventory.playerName, true, {
          x: pos.x,
          y: pos.y,
          z: pos.z,
        });
        this.audio.playDanger();
        this.triggerGameOver(
          'TIME EXPIRED...',
          'うずくまったまま5分が経過し、力尽きてしまった…（低確率で5分後に自然回復することもあります）。',
        );
        return;
      }

      const sameLevelAllies = this.getAllyMapMarkers();
      const hasPartyAlliesHere = Boolean(this.inventory.partyName.trim()) && sameLevelAllies.length > 0;
      const canSelfRevive = !hasPartyAlliesHere;
      const hasMedkit = this.findAnyMedkitItem() !== null;
      if (this.selfReviveTimer > 0) {
        this.selfReviveTimer += dt;
        const prog = Math.min(1, this.selfReviveTimer / 8.0);
        this.hud.setDownedUi({
          isDowned: true,
          canSelfRevive,
          reviveProgress: prog,
          revivingNow: true,
          remainingSeconds,
          hasMedkit,
        });
        if (this.selfReviveTimer >= 8.0) {
          this.completeReviveSelf('🩹 時間をかけて自力で立ち上がった！');
        }
      } else {
        this.hud.setDownedUi({
          isDowned: true,
          canSelfRevive,
          reviveProgress: 0,
          revivingNow: false,
          remainingSeconds,
          hasMedkit,
        });
      }
      this.hud.setReviveAllyPrompt(null);
    } else {
      this.hud.setDownedUi({ isDowned: false, canSelfRevive: false, reviveProgress: 0, revivingNow: false });
      const nearDowned = this.levels.getNearestDownedAlly(this.player.position, 3.2);
      const hasMedkit = this.findAnyMedkitItem() !== null;
      if (nearDowned) {
        if (this.revivingAllyId === nearDowned.id) {
          this.revivingAllyTimer += dt;
          const prog = Math.min(1, this.revivingAllyTimer / 6.0);
          this.hud.setReviveAllyPrompt(nearDowned.name, prog, hasMedkit);
          if (this.revivingAllyTimer >= 6.0) {
            this.remotePlayers.setPlayerDowned(nearDowned.id, false);
            this.levels.removeDownedAlly(nearDowned.id);
            this.broadcastWorldEvent('player_revived', nearDowned.id);
            this.revivingAllyId = null;
            this.revivingAllyTimer = 0;
            this.audio.playPickup();
            this.hud.showToast(`💖 ${nearDowned.name} を蘇生した！`, 3000);
          }
        } else {
          this.revivingAllyId = null;
          this.revivingAllyTimer = 0;
          this.hud.setReviveAllyPrompt(nearDowned.name, 0, hasMedkit);
        }
      } else {
        this.revivingAllyId = null;
        this.revivingAllyTimer = 0;
        this.hud.setReviveAllyPrompt(null);
      }
    }

    // Level 3 配電盤の残り数HUD表示
    this.hud.setBreakerProgress(
      this.levels.level3BreakersFixed,
      this.levels.breakerPanels.length,
    );

    // プレイ画面の小さいミニ地図を一定間隔（0.18秒）で更新（毎フレームの30×30配列コピーによるGCラグを解消！）
    this.miniMapSyncAccum += dt;
    const curMapKey = this.getCurrentLevelKey();
    const ownedCurrentMap = this.inventory.unlockedMaps[curMapKey] ?? null;
    if (Boolean(ownedCurrentMap) !== this.lastMiniMapOwned || this.miniMapSyncAccum >= 0.18) {
      this.miniMapSyncAccum = 0;
      this.lastMiniMapOwned = Boolean(ownedCurrentMap);
      if (ownedCurrentMap) {
        const liveSnap = this.levels.exportCurrentMapSnapshot();
        const playerMapPos = this.levels.getPlayerMapGridPos(this.player.position);
        const allyMarkers = this.getAllyMapMarkers();
        this.hud.updateMiniMap(liveSnap ?? ownedCurrentMap, playerMapPos, this.player.yaw, allyMarkers);
      } else {
        this.hud.updateMiniMap(null, null, this.player.yaw);
      }
    }

    // オンライン同期：Level 3 で修理済み配電盤がある場合は途中参加の仲間にも定期共有する
    if (
      this.network.isConnected &&
      this.levels.breakerPanels.length > 0 &&
      this.levels.level3BreakersFixed > 0 &&
      this.netSyncAccum >= 0.08 &&
      Math.floor(this.elapsed) !== Math.floor(this.elapsed - dt) &&
      Math.floor(this.elapsed) % 3 === 0
    ) {
      for (const b of this.levels.breakerPanels) {
        if (b.fixed) {
          this.broadcastWorldEvent('breaker_fixed', b.id);
        }
      }
    }

    // Level 37 などのプール入水検知＆トースト案内
    if (this.player.inPool && !this.wasInPool) {
      this.wasInPool = true;
      this.audio.playUseItem();
      this.hud.showToast('💧 プールに入りました！泳いで移動できます（イルカのぬいぐるみで超高速！）', 2800);
    } else if (!this.player.inPool && this.wasInPool) {
      this.wasInPool = false;
    }

    // Level 7（Thalassophobia）専用のボート・濃霧・巨大魚・潜水用ヘルメット・水中洞窟更新
    if (this.levels.level7) {
      const l7 = this.levels.level7;
      if (l7.inBoat) {
        l7.boatPos.set(this.player.position.x, 0.12, this.player.position.z);
        l7.boatMesh.position.set(l7.boatPos.x, l7.boatMesh.position.y, l7.boatPos.z);
        l7.boatMesh.rotation.y = this.player.yaw;
        if (this.netSyncAccum >= 0.08) {
          this.broadcastWorldEvent('level7_boat', undefined, true, {
            x: l7.boatPos.x,
            y: l7.boatPos.y,
            z: l7.boatPos.z,
          });
        }
      }

      // ゴール(z=62+)に近づくほど霧が濃くなる！
      const fogFactor = Math.max(0, Math.min(1, (this.player.position.z - 22) / 40));
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.density = l7.inDryCave ? 0.035 : 0.024 + fogFactor * 0.105;
      }

      // 途中の家の潜水用ヘルメットに触れたら自動装着
      const distHelmet = Math.hypot(
        this.player.position.x - l7.helmetPos.x,
        this.player.position.z - l7.helmetPos.z,
      );
      if (distHelmet < 1.8 && !l7.wearingHelmet && l7.helmetMesh?.visible) {
        this.handleToggleDiveHelmet();
      }

      // 濃霧の海(z > 46)でボートに乗らず泳ぐと巨大深海魚に丸呑みされる！
      const inThickFogSwimming =
        this.player.position.z > 46 && !l7.inBoat && !l7.submerged && !l7.inDryCave;
      if (inThickFogSwimming) {
        l7.fogDangerTimer += dt;
        if (l7.fogDangerTimer > 0.6 && !l7.fishMesh.visible) {
          l7.fishMesh.visible = true;
          this.hud.showToast('🦈 濃霧の海の下から巨大な魚が迫ってくる！！ボートに乗れ！', 2400);
        }
        l7.fishMesh.position.set(
          this.player.position.x,
          -6 + Math.min(6.2, l7.fogDangerTimer * 3.1),
          this.player.position.z + 2.2,
        );
        l7.fishMesh.lookAt(this.player.position);

        if (l7.fogDangerTimer >= 2.2 && this.player.invincibleTimer <= 0) {
          if (this.inventory.hasAxolotlInMainHand()) {
            this.inventory.consumeAxolotlInMainHand();
            this.player.invincibleTimer = 4.5;
            l7.fogDangerTimer = 0;
            l7.fishMesh.visible = false;
            this.audio.playAxolotlRescue();
            this.hud.showToast('🩷 ウーパールーパーが巨大魚から守ってくれた！', 3800);
          } else {
            this.audio.playDanger();
            this.triggerGameOver();
            return;
          }
        }
      } else {
        l7.fogDangerTimer = Math.max(0, l7.fogDangerTimer - dt * 2);
        if (l7.fogDangerTimer <= 0) l7.fishMesh.visible = false;
      }

      // 水中洞窟から「水に満たされていない乾いた空間」(z >= 73)へ到達！
      if (l7.submerged && this.player.position.z >= 73) {
        l7.submerged = false;
        l7.inDryCave = true;
        this.audio.playLevelClear();
        this.hud.showToast('✨ 水に満たされていない乾いた洞窟に到達！緑の出口から Level 8 へ！', 3800);
      }

      const distBoat = Math.hypot(
        this.player.position.x - l7.boatPos.x,
        this.player.position.z - l7.boatPos.z,
      );
      const distDive = Math.hypot(
        this.player.position.x - l7.diveZonePos.x,
        this.player.position.z - l7.diveZonePos.z,
      );
      this.hud.setLevel7Ui({
        showBoatBtn: !l7.submerged && !l7.inDryCave && (l7.inBoat || distBoat < 4.2),
        inBoat: l7.inBoat,
        showHelmetBtn: l7.wearingHelmet || distHelmet < 3.6,
        wearingHelmet: l7.wearingHelmet,
        showDiveBtn: l7.wearingHelmet && !l7.submerged && !l7.inDryCave && distDive < 9.5,
        submerged: l7.submerged,
      });
    }

    const nearBasket = this.levels.isNearWorldBasket(this.player.position);
    const nearArrivedBird = this.levels.isNearArrivedBird(this.player.position);
    const nearExit = this.levels.isNearExit(this.player.position);
    const nearShelter = this.levels.getNearestShelter(this.player.position, 4.4);
    const nearRandomDoor = this.levels.getNearestUntriedRandomDoor(this.player.position, 2.6);
    const nearCardboard = this.levels.getNearestUnopenedCardboardBox(this.player.position, 2.8);
    const nearBreaker = this.levels.getNearestBrokenBreaker(this.player.position, 2.8);

    const isL1 = def.id === 'level-1';
    const hasWalkInElev = this.levels.hasWalkInElevator();

    this.hud.setWorldInteractPrompts({
      nearBasket,
      nearLockedElevator: nearExit && this.levels.exitLocked && isL1 && this.levels.level1Stage === 1,
      nearArrivedBird,
    });

    this.hud.setLevel1Prompts({
      showElevatorBtn: nearExit && !this.levels.exitLocked && hasWalkInElev,
      showShelterDoorBtn: Boolean(nearShelter),
      shelterClosed: Boolean(nearShelter?.closed),
      showKeyholeBtn: nearExit && this.levels.exitLocked && isL1 && this.levels.level1Stage === 2,
      keyholesInserted: this.levels.level1KeyholesInserted,
      keysOwned: this.levels.level1KeysHeld,
      showRandomDoorBtn: Boolean(nearRandomDoor),
      showCardboardBtn: Boolean(nearCardboard),
      showBreakerBtn: Boolean(nearBreaker),
      breakersFixed: this.levels.level3BreakersFixed,
    });

    if (!this.levelTransitionLock && nearExit) {
      if (this.isTestRoomMode) {
        this.exitToMenuMidRun();
        return;
      }
      // エレベーター階層は中に入ってボタンを押す操作で移動する / Stage 4 はランダム扉を使用
      if (hasWalkInElev || (isL1 && this.levels.level1Stage === 4)) {
        // Handled by elevator button / random door button
      } else if (this.levels.exitLocked) {
        // Locked
      } else {
        this.levelTransitionLock = true;
        this.audio.playLevelClear();

        if (def.isGoal || this.currentStepIndex >= this.activeDifficulty.route.length - 1) {
          this.triggerVictory();
          return;
        }

        // Level 1 Stage 2 (4-keyhole door unlocked) -> Stage 3 (暗闇の立体駐車場)
        if (isL1 && this.levels.level1Stage === 2) {
          const narrative = '🚪 4つの鍵で重い扉を開け、暗闇の地下3階立体駐車場へ入った…';
          const title = 'Level 1 [3/4] — 暗闇の地下3階立体駐車場';
          this.broadcastPartyAdvance(this.currentStepIndex, 3, narrative, title);
          this.hud.playLevelTransition(narrative, title, () => {
            this.loadCurrentRouteLevel(3, { kind: 'door', fromLabel: 'Level 1 [2/4]' });
          });
          window.setTimeout(() => {
            this.levelTransitionLock = false;
          }, 1900);
          return;
        }

        const nextStep = this.currentStepIndex + 1;
        const nextLevelId = this.activeDifficulty.route[nextStep];
        const narrative = this.getTransitionNarrative(def.id, nextLevelId);
        const nextLabel = nextLevelId.replace('level-', 'Level ');
        const fromDoorLabel = def.id.replace('level-', 'Level ');
        this.broadcastPartyAdvance(nextStep, 1, narrative, nextLabel);
        this.hud.playLevelTransition(narrative, nextLabel, () => {
          this.currentStepIndex = nextStep;
          this.loadCurrentRouteLevel(1, { kind: 'door', fromLabel: fromDoorLabel });
        });
        window.setTimeout(() => {
          this.levelTransitionLock = false;
        }, 1900);
      }
    }

    // プレイヤーから遠い光源を自動カリングして見た目を落とさずGPUシェーダー負荷を大幅削減
    this.levels.updateLightCulling(this.player.position, dt);

    // ノークリップ壁の近くにいる時だけノイズ音を鳴らす（プレイ画面全体にはノイズを被せず、ノークリップ壁自体が荒いノイズ表示になる）
    const noclipDist = this.levels.getDistanceToNoclipWall(this.player.position);
    const noclipAudioNoise = noclipDist < 9 ? (1 - noclipDist / 9) * 0.85 : 0;
    this.audio.setStaticNoiseLevel(noclipAudioNoise);

    this.hud.updateStats({
      sanity: this.player.sanity,
      stamina: this.player.stamina,
      speedBoostTimer: this.player.speedBoostTimer,
      juiceEffectTimer: this.player.juiceEffectTimer,
      flashlightOn: this.player.flashlightOn,
      nearestEnemyDist: nearestDist,
      isChased: isChasing,
      staminaExhausted: this.player.staminaExhausted,
      onlinePeers,
    });
  }

  private getTransitionNarrative(fromId: string, toId: string): string {
    if (fromId === 'level-0') return '🌀 ノークリップで壁の裂け目を抜け、湿ったコンクリート駐車場へ辿り着いた…';
    if (fromId === 'level-1') return '🚪 駐車場の非常扉を開けると、熱い蒸気が漂う長い配管通路へ出た…';
    if (fromId === 'level-2') return '🚪 配管通路の解錠された非常扉をくぐり、次の階層へ足を踏み入れた…';
    if (fromId === 'level-3') return '🛗 修理したエレベーターが動き出し、静かな次階層へ到着した…';
    if (fromId === 'level-4') return '🛗 無人オフィスのエレベーターで移動し、次の階層へ出た…';
    if (fromId === 'level-5') return '🪜 ホテルのボイラー室階段を降り、さらなる深層へ足を踏み入れた…';
    if (fromId === 'level-6') return '🌊 漆黒の階段を降り続けると、冷たい海と廃屋が広がっていた…';
    if (fromId === 'level-7') return '🪨 水に満たされていない乾いた洞窟の奥から、暗い地下洞窟網へ繋がった…';
    if (fromId === 'level-8') return '🌃 洞窟の亀裂を抜けると、永遠の真夜中が続く郊外へ出た…';
    if (fromId === 'level-9') return '🌾 矢印標識を辿って進むと、曇天の麦畑と舗装路が見えてきた…';
    if (fromId === 'level-10') return '🏙️ 麦畑の舗装路を進み続けると、無限の無人大都市が広がっていた…';
    if (fromId === 'level-11') return '🚪 紫のガラス扉をくぐり、新たな階層へ転移した…';
    if (fromId === 'level-37') return '💧 水路の奥の明るいタイルアーチを抜けると、次の階層へ出た…';
    if (fromId === 'level-52') return '🪜 学校の非常階段を降り、次の階層へ進んだ…';
    if (fromId === 'level-66') return '🌉 古びた木橋の先のポータルをくぐり、次の階層へ移動した…';
    if (fromId === 'level-94') return '🏰 城へ続く白いゲートを抜け、新たな階層へ辿り着いた…';
    if (fromId === 'level-797' || fromId === 'level-2000') return '🔩 重い円形エアロックハッチを開き、次の階層へ進んだ…';
    if (fromId === 'level-1500') return '💎 輝く結晶の割れ目を抜けると、次の階層が広がっていた…';
    if (fromId === 'level-3000') return '✨ 黒曜石の黄金の亀裂をくぐり、最終盤の階層へ進んだ…';
    if (toId === 'level-3999') return '✨ まばゆい紫のガラス扉を抜けると、約束の最終階層 Level 3999 が広がっていた…';
    return '🚪 出口をくぐり、新たな階層へ移動した…';
  }

  private getSpectatablePeers(): PlayerState[] {
    const myKey = this.levels.levelId
      ? this.levels.levelId === 'level-1'
        ? `level-1:${this.levels.level1Stage}`
        : this.levels.levelId
      : 'level-0';
    const sameLevel = this.lastServerPlayers.filter(
      (p) => p.id !== this.myServerPlayerId && (p.levelKey ?? 'menu') === myKey,
    );
    if (sameLevel.length > 0) return sameLevel;
    return this.lastServerPlayers.filter(
      (p) => p.id !== this.myServerPlayerId && (p.levelKey ?? 'menu') !== 'menu',
    );
  }

  private cycleSpectateTarget(dir: -1 | 1): void {
    const peers = this.getSpectatablePeers();
    if (peers.length === 0) return;
    const idx = peers.findIndex((p) => p.id === this.spectateTargetId);
    const nextIdx = idx === -1 ? 0 : (idx + dir + peers.length) % peers.length;
    this.spectateTargetId = peers[nextIdx].id;
    this.hud.setSpectatorUi(true, peers[nextIdx].name);
  }

  private handlePlayerHit(customTitle?: string, customSubtitle?: string): void {
    // 低確率（20%）で即死して死体を地面に置く ／ 高確率（80%）で地面にうずくまり敵に襲われなくなる！
    if (Math.random() < 0.2) {
      const pos = this.player.position.clone();
      this.levels.spawnPlayerCorpse(pos, this.inventory.playerName);
      this.broadcastWorldEvent('player_corpse', this.inventory.playerName, true, {
        x: pos.x,
        y: pos.y,
        z: pos.z,
      });
      this.triggerGameOver(customTitle, customSubtitle);
      return;
    }

    this.player.isDowned = true;
    this.selfReviveTimer = 0;
    this.downedElapsedSec = 0;
    const myId = this.myServerPlayerId || this.inventory.playerName;
    this.broadcastWorldEvent('player_downed', `${myId}|${this.inventory.playerName}`, true, {
      x: this.player.position.x,
      y: this.player.position.y,
      z: this.player.position.z,
    });
    this.hud.showToast(
      '🩹 地面にうずくまった！5分経つと高確率で死亡（低確率で自然回復）します！',
      4200,
    );
  }

  private startSelfRevive(): void {
    if (!this.player.isDowned || this.selfReviveTimer > 0) return;
    this.selfReviveTimer = 0.01;
    this.hud.showToast('🩹 自力蘇生を開始しました…（8秒かかります）', 2400);
  }

  private findAnyMedkitItem(): InventoryItem | null {
    if (this.inventory.mainHand?.typeId === 'medkit') return this.inventory.mainHand;
    if (this.inventory.subHand?.typeId === 'medkit') return this.inventory.subHand;
    return this.inventory.items.find((i) => i.typeId === 'medkit') ?? null;
  }

  private useMedkitOnSelfFromHud(): void {
    if (!this.player.isDowned) return;
    const kit = this.findAnyMedkitItem();
    if (!kit) return;
    this.inventory.removeItem(kit.instanceId);
    this.completeReviveSelf('🏥 医療キットで自分の傷を即座に治して復活した！');
    this.player.sanity = 100;
    this.player.stamina = 100;
  }

  private startReviveNearestAlly(): void {
    if (this.player.isDowned) return;
    const nearDowned = this.levels.getNearestDownedAlly(this.player.position, 3.2);
    if (!nearDowned) return;
    // 医療キットがあれば誰でも即座に完治させられる！
    const kit = this.findAnyMedkitItem();
    if (kit) {
      this.inventory.removeItem(kit.instanceId);
      this.remotePlayers.setPlayerDowned(nearDowned.id, false);
      this.levels.removeDownedAlly(nearDowned.id);
      this.broadcastWorldEvent('player_revived', nearDowned.id);
      this.revivingAllyId = null;
      this.revivingAllyTimer = 0;
      this.audio.playLevelClear();
      this.hud.showToast(`🏥 医療キットで ${nearDowned.name} を即座に治した！`, 3200);
      return;
    }
    if (this.revivingAllyId === nearDowned.id) return;
    this.revivingAllyId = nearDowned.id;
    this.revivingAllyTimer = 0.01;
    this.hud.showToast(`💖 ${nearDowned.name} の蘇生を開始！（6秒間そばにいてください）`, 2600);
  }

  private completeReviveSelf(message: string): void {
    this.player.standUp(this.levels);
    this.selfReviveTimer = 0;
    this.downedElapsedSec = 0;
    this.player.sanity = Math.max(45, this.player.sanity);
    this.player.invincibleTimer = 4.0;
    this.hud.setDownedUi({ isDowned: false, canSelfRevive: false, reviveProgress: 0, revivingNow: false });
    const myId = this.myServerPlayerId || this.inventory.playerName;
    this.broadcastWorldEvent('player_revived', myId);
    this.pushNetworkStateNow();
    this.audio.playPickup();
    this.hud.showToast(message, 3200);
  }

  private triggerGameOver(
    customTitle = 'ENTITY CAUGHT YOU...',
    customSubtitle = '徘徊するエンティティに捕まってしまった…。カバン・かごのアイテムは次回に持ち越されます。ウーパールーパーのぬいぐるみをメインハンドに持つと1回助かります！',
  ): void {
    this.mode = 'ended';
    this.player.setActive(false);
    this.inventory.setBasketDropped(false);
    this.inventory.save();

    // パーティー参加中で他の仲間がプレイ中なら、自動で仲間の視点（観戦モード）に切り替え！
    const inParty = Boolean(this.inventory.partyName.trim());
    const peers = inParty ? this.getSpectatablePeers() : [];
    if (inParty && peers.length > 0) {
      this.isSpectating = true;
      this.spectateTargetId = peers[0].id;
      this.hud.setSpectatorUi(true, peers[0].name);
      this.hud.showToast(
        `💀 やられてしまった！パーティーの仲間（${peers[0].name}）の視点を観戦中（◀▶で切替可）`,
        4500,
      );
      return;
    }

    this.hud.showResultScreen({
      victory: false,
      title: customTitle,
      subtitle: customSubtitle,
      onReturnToMenu: () => this.exitToMenuMidRun(),
    });
  }

  private triggerVictory(): void {
    this.mode = 'ended';
    this.player.setActive(false);
    this.inventory.setBasketDropped(false);
    this.inventory.addCraneCredits(5);
    this.inventory.markDifficultyCleared(this.activeDifficulty.id);
    // 帰った時のVHSエンディングビデオ（Level 3999から青空の現実世界へ帰還！）を再生！
    this.cutsceneModal.play('ending', () => {
      this.hud.showResultScreen({
        victory: true,
        title: '🎉 LEVEL 3999 REACHED — THE TRUE ENDING!',
        subtitle: `難易度「${this.activeDifficulty.label}」（全${this.activeDifficulty.route.length}階層）を踏破し、現実世界（Frontrooms）へ帰還した！ボーナスでクレーンコイン+5枚獲得！`,
        onReturnToMenu: () => this.exitToMenuMidRun(),
      });
    });
  }

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (this.mode !== 'playing') return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

    if (e.code === 'KeyB' || e.code === 'Tab') {
      e.preventDefault();
      if (this.bagModal.opened) {
        this.bagModal.close();
      } else {
        this.openBag();
      }
    } else if (e.code === 'KeyF') {
      this.handleToggleFlashlight();
    } else if (e.code === 'KeyE') {
      if (this.inventory.mainHand) {
        this.useItem(this.inventory.mainHand);
      }
    } else if (e.code === 'Escape') {
      if (this.bagModal.opened) {
        this.bagModal.close();
      }
    }
  };

  private getMenuPersonalityLabel(p: 'calm' | 'scared' | 'slang' | 'hot' | 'curious'): string {
    switch (p) {
      case 'calm':
        return '冷静';
      case 'scared':
        return 'ビビり';
      case 'slang':
        return '略語系';
      case 'hot':
        return '熱血';
      case 'curious':
        return '疑問系';
    }
  }

  private formatMenuSpeakerName(baseName: string): string {
    const member = this.menuExplorers.find((m) => m.name === baseName);
    if (!member) return baseName;
    return `${member.name}(${this.getMenuPersonalityLabel(member.personality)})`;
  }

  private shiftRandomMemberPersonality(): {
    memberName: string;
    newPersonality: 'calm' | 'scared' | 'slang' | 'hot' | 'curious';
    line: string;
    emotion: 'normal' | 'question' | 'scared' | 'excited' | 'calm';
  } | null {
    if (this.menuExplorers.length === 0) return null;
    const member = this.menuExplorers[Math.floor(Math.random() * this.menuExplorers.length)];
    const pool: Array<'calm' | 'scared' | 'slang' | 'hot' | 'curious'> = [
      'calm',
      'scared',
      'slang',
      'hot',
      'curious',
    ].filter((p) => p !== member.personality) as Array<'calm' | 'scared' | 'slang' | 'hot' | 'curious'>;
    const nextP = pool[Math.floor(Math.random() * pool.length)];
    member.personality = nextP;

    const shiftLines: Record<
      'calm' | 'scared' | 'slang' | 'hot' | 'curious',
      { line: string; emotion: 'normal' | 'question' | 'scared' | 'excited' | 'calm' }
    > = {
      calm: {
        line: 'ふぅ…ちょっと深呼吸したわ。ここからは冷静に攻略していこう',
        emotion: 'calm',
      },
      scared: {
        line: 'うぅ…なんか急にめっちゃ怖くなってきたんだけど…みんな離れないでよ？',
        emotion: 'scared',
      },
      slang: {
        line: 'なんか急にテンション上がってきたわｗ サクッとクリアしてこーぜ！',
        emotion: 'excited',
      },
      hot: {
        line: 'よし、気合入れ直すぞ！！どんな階層だろうが全員で突破してやる！！',
        emotion: 'excited',
      },
      curious: {
        line: 'あれ…ちょっと待って？この空間の仕組みってどうなってるんだろ、気になってきた',
        emotion: 'question',
      },
    };
    return {
      memberName: member.name,
      newPersonality: nextP,
      ...shiftLines[nextP],
    };
  }

  /**
   * メインメニュー背景用：複数人の防護服プレイヤーチームが「熟練コース」と同じレベル順（Level 1 は Stage 1〜4 すべて！）で攻略・探索するライブ3Dムービー
   */
  private advanceMenuMovieStage(): void {
    const skilledRoute = DIFFICULTIES.skilled.route;
    const curLevelId = skilledRoute[this.menuStageIndex % skilledRoute.length];
    if (curLevelId === 'level-1' && this.menuLevel1Stage < 4) {
      this.menuLevel1Stage = (this.menuLevel1Stage + 1) as 1 | 2 | 3 | 4;
      this.initMenuMovieStage(this.menuStageIndex);
      return;
    }
    // 熟練コース最終階層をクリアしたら「終わりの大喜びムービー（outro）」へ！
    if (this.menuStageIndex + 1 >= skilledRoute.length) {
      this.startMenuOutroMovie();
      return;
    }
    this.menuLevel1Stage = 1;
    this.initMenuMovieStage(this.menuStageIndex + 1);
  }

  /** 始まりのオープニングムービー：3人がバックルームに落ちて立ち上がり、気合を入れて探索開始！ */
  private startMenuIntroMovie(): void {
    this.menuMoviePhase = 'intro';
    this.menuMoviePhaseTimer = 6.2;
    this.menuStatusBanner = `🎬 OPENING MOVIE // BACKROOMS 3999 — 迷宮への落下`;
    this.menuStatusHoldTimer = 6.2;
    this.mainMenu.setMovieStatus(this.menuStatusBanner);
    this.startMenuConversation(
      [
        { speaker: 'Hazmat-2', text: 'うわっ…ここどこ！？ 黄色い壁紙がずっと続いてるんだけど…', tone: 'alert', emotion: 'scared' },
        { speaker: 'Hazmat-1', text: '落ち着け、これがバックルームか…3人で協力して絶対に脱出するぞ！', tone: 'item', emotion: 'excited' },
        { speaker: 'Hazmat-3', text: 'りょ！よし、全員ライト点けて探索スタートだー！！', tone: 'normal', emotion: 'excited' },
      ],
      false,
      true,
    );
  }

  /** 終わりのエンディングムービー：3人が並んで「やったー！！」とバンザイジャンプで大喜び！ */
  private startMenuOutroMovie(): void {
    this.menuMoviePhase = 'outro';
    this.menuMoviePhaseTimer = 7.5;
    this.menuStageTransitionPending = false;
    const leader = this.menuExplorers[0];
    if (leader) {
      // 3人が横一列に綺麗に並んでカメラの方を向き大喜びする
      const base = leader.pos.clone();
      this.menuExplorers.forEach((m, i) => {
        const offsetX = (i - 1) * 1.15;
        m.pos.set(base.x + offsetX, base.y, base.z);
        m.yaw = 0;
        m.downedTimer = 0;
        m.panicTimer = 0;
      });
    }
    this.menuStatusBanner = `🎉 ENDING MOVIE // 全階層踏破！！ 3人が「やったー！！」と大喜び！`;
    this.menuStatusHoldTimer = 7.5;
    this.mainMenu.setMovieStatus(this.menuStatusBanner);
    this.startMenuConversation(
      [
        { speaker: 'Hazmat-2', text: 'やったー！！ついに全部クリアして脱出できたよ！！最高ー！！', tone: 'item', emotion: 'excited' },
        { speaker: 'Hazmat-3', text: 'マジでやり切ったぜ！！3人とも最高に頑張ったな！！', tone: 'item', emotion: 'excited' },
        { speaker: 'Hazmat-1', text: 'よくやったなみんな！よし、また次の冒険もこのチームでいこうぜ！', tone: 'normal', emotion: 'excited' },
      ],
      false,
      true,
    );
  }

  private initMenuMovieStage(stageIdx: number): void {
    const skilledRoute = DIFFICULTIES.skilled.route;
    this.menuStageIndex = stageIdx % skilledRoute.length;
    const levelId = skilledRoute[this.menuStageIndex];
    const def = getLevelDefinition(levelId);
    const l1Stage: 1 | 2 | 3 | 4 = levelId === 'level-1' ? this.menuLevel1Stage : 1;
    const l1StageNames: Record<1 | 2 | 3 | 4, string> = {
      1: '1/4 色パスワード駐車場',
      2: '2/4 鍵集め駐車場',
      3: '3/4 暗闇の地下3階立体駐車場',
      4: '4/4 停電2階建て駐車場',
    };
    const stageSuffix = levelId === 'level-1' ? ` [${l1StageNames[l1Stage]}]` : '';
    const label = `${def.levelNumber}${stageSuffix} (${this.menuStageIndex + 1}/${skilledRoute.length})`;
    this.menuStageTimer = 0;

    this.levels.load(levelId, this.menuStageIndex + 1, l1Stage, 'menu_demo');
    this.levels.setCeilingVisible(this.menuIsPov);

    // 実際のプレイと完全に同じ敵設定を使用！（本来敵がいない階層には絶対に敵を出さない）
    const isL1S4 = levelId === 'level-1' && l1Stage === 4;
    const actualEnemyCount =
      (levelId === 'level-1' && l1Stage === 1) || levelId === 'level-2' || levelId === 'level-7'
        ? 0
        : isL1S4
          ? 6
          : def.enemyCount;
    const actualEnemyStyle =
      levelId === 'level-1'
        ? isL1S4
          ? 'smiler'
          : 'skin_stealer'
        : levelId === 'level-3'
          ? 'hound'
          : def.enemyStyle;
    this.enemies.spawnForLevel(
      this.levels,
      actualEnemyCount,
      def.enemySpeed,
      actualEnemyStyle,
      false,
    );

    const spawn = this.levels.getSpawnPosition();
    const spawnFloorY = Math.max(0, spawn.y - 1.6);
    const exitInit = this.levels.getExitPosition();
    this.menuStageInitialDist = Math.max(
      10,
      Math.hypot(spawn.x - exitInit.x, spawn.z - exitInit.z),
    );
    this.menuSpokenMidpoint = false;
    this.menuSpokenNearExit = false;
    this.menuSafeRestTimer = 0;
    this.menuSafeRestCooldown = 12;
    this.menuStageTransitionPending = false;
    this.menuStageTransitionTimer = 0;
    this.menuSplitExploreTimer = 0;
    this.menuSplitExploreCooldown = 14;
    this.menuCaughtCooldown = 4.0;
    this.menuLockedGoalPos = null;
    this.menuGoalSwitchCooldown = 0;
    this.menuStuckCheckTimer = 1.6;
    this.menuStuckLastPos.set(spawn.x, spawnFloorY, spawn.z);
    this.menuLeaderTrail = [new THREE.Vector3(spawn.x, spawnFloorY, spawn.z)];
    this.menuLastAnnouncedFloor = Math.round(spawnFloorY / 4.2);
    const offsets: Array<[number, number]> = [
      [0, 0],
      [-0.85, 0.75],
      [0.85, 0.85],
    ];
    this.menuExplorers.forEach((m, idx) => {
      const [ox, oz] = offsets[idx] ?? [0, 0];
      m.pos.set(spawn.x + ox, spawnFloorY, spawn.z + oz);
      m.target.copy(m.pos);
      m.lastGrid = this.levels.worldToGrid(m.pos.x, m.pos.z);
      m.downedTimer = 0;
      m.panicTimer = 0;
      m.itemFlashTimer = 0;
      if (idx === 0) {
        this.pickMenuObjectiveTarget(m, null);
      }
    });
    this.menuLeaderWorld.set(spawn.x, spawnFloorY + 1.6, spawn.z);
    this.levels.updateLightCulling(this.menuLeaderWorld, 1.0);
    this.menuStatusBanner = `🎥 熟練 ${this.menuStageIndex + 1}/${skilledRoute.length} // ${label}`;
    this.menuStatusHoldTimer = 2.6;
    this.mainMenu.setMovieStatus(this.menuStatusBanner);

    const hasEnemies = actualEnemyCount > 0;
    const objectiveHint =
      this.levels.colorClues.length > 0
        ? '色紙4枚を見つけてパスポ解除するステージだね'
        : this.levels.isLevel1Stage2Parking
          ? '4つの鍵を集めて中央の鍵穴扉を開ける駐車場だね'
          : this.levels.isLevel1MultiStoryParking && this.levels.randomDoors.length > 0
            ? '停電に気をつけながら当たり扉を探す2階建て駐車場だね'
            : this.levels.isLevel1MultiStoryParking
              ? 'スロープを使って地下3階からエレベ階まで登る暗闇駐車場だね'
              : this.levels.breakerPanels.length > 0
                ? `ブレーカー${this.levels.breakerPanels.length}個全部直さないとエレベ開かないやつだ！`
                : '出口を見つけて自力で脱出するエリアだね';

    const enterConvos: Array<
      Array<{
        speaker: string;
        text: string;
        tone: 'normal' | 'alert' | 'item';
        emotion?: 'normal' | 'question' | 'scared' | 'excited' | 'calm' | 'alert';
      }>
    > = [
      [
        { speaker: 'Hazmat-1', text: `「${def.levelNumber}」に入ったぞ！${objectiveHint}`, tone: 'normal', emotion: 'calm' },
        {
          speaker: 'Hazmat-2',
          text: hasEnemies
            ? 'えっ、ここってエンティティいるんだっけ…？ちょっと緊張するな'
            : 'ここは敵いない安全エリアだよね？なら落ち着いて攻略できるね！',
          tone: 'normal',
          emotion: hasEnemies ? 'question' : 'excited',
        },
        {
          speaker: 'Hazmat-3',
          text: hasEnemies
            ? 'りょ！もし見つけたら絶対突っ込まずに反対側へダッシュな！'
            : 'それな〜！サクッとギミック解いて次の階層行こっ！',
          tone: 'normal',
          emotion: 'normal',
        },
      ],
      [
        { speaker: 'Hazmat-2', text: `わっ、ここが「${def.levelNumber}」か…ちゃんとクリアできるかな？`, tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-1', text: `${objectiveHint}。順番にこなせば絶対いけるさ`, tone: 'normal', emotion: 'calm' },
        { speaker: 'Hazmat-3', text: '了解っす！ライトとスタミナ管理しつつ行こうぜ！', tone: 'normal', emotion: 'excited' },
      ],
    ];
    this.startMenuConversation(
      enterConvos[Math.floor(Math.random() * enterConvos.length)],
      false,
      this.menuConversationIsChatter,
    );
    this.menuChatTimer = 3.2;
    const firstBoot = !this.menuExplorerInitialized;
    this.menuExplorerInitialized = true;
    if (firstBoot && this.menuStageIndex === 0) {
      this.startMenuIntroMovie();
    }
  }

  /** 出口・当たり扉に到達した時、まず「突入するぞ！」（別れて探索中なら褒め言葉！）を言い切ってから次ステージへ遷移する */
  private triggerMenuStageClear(finderName: string, clearText: string): void {
    if (this.menuStageTransitionPending) return;
    this.menuStageTransitionPending = true;
    this.menuStageTransitionTimer = 2.6;
    const wasSplit = this.menuSplitExploreTimer > 0;
    this.menuSplitExploreTimer = 0;
    const others = this.menuExplorers.filter((m) => m.name !== finderName);
    const m1 = others[0]?.name ?? 'Hazmat-1';
    const m2 = others[1]?.name ?? 'Hazmat-3';

    if (wasSplit) {
      this.menuStatusBanner = `🏆 手分け探索で大成功！${finderName} がクリア地点を発見！`;
      this.menuStatusHoldTimer = 3.2;
      this.startMenuConversation(
        [
          { speaker: finderName, text: clearText, tone: 'item', emotion: 'excited' },
          {
            speaker: m1,
            text: `おおっ、${finderName}すげぇ！！手分けして大正解だったな！ナイス！！`,
            tone: 'item',
            emotion: 'excited',
          },
          {
            speaker: m2,
            text: `さすが${finderName}！見つけてくれてマジありがとう！よし、次のステージへ突入するぞ！`,
            tone: 'normal',
            emotion: 'excited',
          },
        ],
        false,
        true,
      );
    } else {
      this.menuStatusBanner = `🎉 ステージクリア！次のエリアへ突入準備中…`;
      this.menuStatusHoldTimer = 2.8;
      this.startMenuConversation(
        [
          { speaker: finderName, text: clearText, tone: 'item', emotion: 'excited' },
          { speaker: m1, text: 'よし、全員揃ったな！次のステージへ突入するぞ！', tone: 'normal', emotion: 'excited' },
        ],
        false,
        true,
      );
    }
  }

  /** 手分け探索中に仲間2人が別の目標（色紙・鍵・ブレーカー・扉・別ルート）へ向かうターゲットを選ぶ */
  private pickMenuSplitTargetForAlly(
    member: { pos: THREE.Vector3; target: THREE.Vector3; lastGrid: { gx: number; gz: number } },
    allyIdx: number,
  ): void {
    const unfoundClues = this.levels.colorClues.filter((c) => !c.discovered);
    let altGoal: THREE.Vector3 | null = null;
    if (unfoundClues.length > allyIdx) {
      altGoal = unfoundClues[allyIdx].position;
    } else if (this.levels.isLevel1Stage2Parking && this.levels.exitLocked) {
      const keys = this.levels.pickups.filter((p) => p.kind === 'key');
      if (keys.length > allyIdx) altGoal = keys[allyIdx].position;
    } else if (this.levels.breakerPanels.some((b) => !b.fixed)) {
      const unfixed = this.levels.breakerPanels.filter((b) => !b.fixed);
      if (unfixed.length > allyIdx) altGoal = unfixed[allyIdx].position;
    } else if (this.levels.isLevel1MultiStoryParking && this.levels.randomDoors.length > 0) {
      const untried = this.levels.randomDoors.filter((d) => !d.tried);
      if (untried.length > allyIdx) altGoal = untried[allyIdx].position;
    }

    if (altGoal) {
      if (this.levels.isLevel1Stage2Parking || this.levels.isLevel1MultiStoryParking) {
        const routed = this.routeThroughShelterDoors(member.pos, altGoal);
        member.target.set(routed.x, member.pos.y, routed.z);
      } else {
        const step = this.findNextGridStepBFS(member.pos, altGoal);
        if (step) {
          const w = this.levels.gridToWorld(step.gx, step.gz, 0);
          member.target.set(w.x, member.pos.y, w.z);
        } else {
          this.pickNextMenuExplorerTarget(member);
        }
      }
      return;
    }
    this.pickNextMenuExplorerTarget(member);
  }

  private startMenuConversation(
    turns: Array<{
      speaker: string;
      text: string;
      tone: 'normal' | 'alert' | 'item';
      emotion?: 'normal' | 'question' | 'scared' | 'excited' | 'calm' | 'alert';
    }>,
    isChatter: boolean,
    interruptCurrent: boolean,
  ): void {
    if (turns.length === 0) return;
    const isPriority = turns.some((t) => t.tone === 'alert' || t.tone === 'item');
    const copyTurns = turns.map((t) => ({ ...t }));

    // 赤色(alert)・黄色(item)の文は何があっても最優先！雑談中なら自然なつなぎで即座に切り替える！
    if (isPriority) {
      if (this.menuConversationActive && this.menuConversationIsChatter) {
        const first = copyTurns[0];
        const bridge =
          first.tone === 'alert' ? 'あっ、ちょっと待って！' : 'あっ、話の途中だけど！';
        if (!first.text.startsWith('あっ') && !first.text.startsWith('うわ')) {
          copyTurns[0] = { ...first, text: `${bridge}${first.text}` };
        }
        this.menuConversationToken += 1;
        this.menuConversationQueue = copyTurns;
        this.menuConversationIsChatter = false;
        this.speakNextMenuConversationTurn(true);
        return;
      }
      if (this.menuConversationActive) {
        const onlyPriority = this.menuConversationQueue.filter(
          (q) => q.tone === 'alert' || q.tone === 'item',
        );
        this.menuConversationQueue = [...copyTurns, ...onlyPriority].slice(0, 5);
        this.menuConversationIsChatter = false;
        this.syncMenuUpcomingDialogueUI();
        return;
      }
    }

    if (this.menuConversationActive) {
      if (interruptCurrent && this.menuConversationIsChatter) {
        this.menuConversationQueue = copyTurns;
        this.menuConversationIsChatter = isChatter;
        this.syncMenuUpcomingDialogueUI();
        return;
      }
      if (!isChatter && this.menuConversationQueue.length < 5) {
        this.menuConversationQueue.push(...copyTurns);
        this.syncMenuUpcomingDialogueUI();
      }
      return;
    }

    this.menuConversationToken += 1;
    this.menuConversationQueue = copyTurns;
    this.menuConversationIsChatter = isChatter;
    this.menuConversationActive = true;
    this.speakNextMenuConversationTurn(false);
  }

  private syncMenuUpcomingDialogueUI(): void {
    const upcoming = this.menuConversationQueue.map((q) => ({
      speaker: this.formatMenuSpeakerName(q.speaker),
      text: q.text,
    }));
    // 待機1件（次の話あり）= 少し早口(1)、待機2件以上（次の話の次の話あり）= しっかり早口(2)
    const speedTier: 0 | 1 | 2 = upcoming.length >= 2 ? 2 : upcoming.length === 1 ? 1 : 0;
    this.mainMenu.setUpcomingMovieDialogue(upcoming, speedTier);
  }

  private speakNextMenuConversationTurn(interruptAudio: boolean): void {
    const next = this.menuConversationQueue.shift();
    this.syncMenuUpcomingDialogueUI();
    if (!next) {
      this.menuConversationActive = false;
      this.menuConversationIsChatter = false;
      this.menuNextTurnTimer = 0;
      this.menuSpeakingName = null;
      this.menuChatTimer = 2.6 + Math.random() * 2.0;
      return;
    }

    const token = this.menuConversationToken;
    const displaySpeaker = this.formatMenuSpeakerName(next.speaker);
    this.mainMenu.pushMovieDialogue(displaySpeaker, next.text, next.tone);

    // 段階スピード制御：
    // 待機0件 = 通常 ／ 待機1件（次の話あり）= 少し早く(+0.25) ／ 待機2件以上（次の話の次の話あり）= しっかり早く(+0.52〜+0.68)
    const queuedCount = this.menuConversationQueue.length;
    const rateBoost =
      queuedCount >= 2
        ? Math.min(0.68, 0.52 + (queuedCount - 2) * 0.08)
        : queuedCount === 1
          ? 0.25
          : 0;
    const speedFactor = 1 / (1 + rateBoost);
    const estSec = Math.max(1.1, Math.min(7.0, (next.text.length * 0.13 + 0.85) * speedFactor));
    this.menuNextTurnTimer = estSec;
    this.menuSpeechHardTimeout = 12.0;

    const member = this.menuExplorers.find((m) => m.name === next.speaker);
    const resolvedEmotion =
      next.emotion ??
      (next.text.includes('？') || next.text.includes('?')
        ? 'question'
        : member?.personality === 'scared'
          ? 'scared'
          : member?.personality === 'hot' || member?.personality === 'slang'
            ? 'excited'
            : member?.personality === 'calm'
              ? 'calm'
              : 'normal');
    this.menuSpeakingName = next.speaker;
    this.menuSpeakingEmotion = resolvedEmotion;

    if (this.mode === 'menu' && !this.isFullscreenModalCovering3D()) {
      this.audio.speakRadioLine(next.speaker, next.text, next.tone, {
        interrupt: interruptAudio,
        emotion: resolvedEmotion,
        personality: member?.personality,
        rateBoost,
        onEnd: () => {
          if (this.menuConversationToken !== token) return;
          this.menuSpeakingName = null;
          const postGap = queuedCount >= 2 ? 0.04 : queuedCount === 1 ? 0.1 : 0.25;
          this.menuNextTurnTimer = Math.min(this.menuNextTurnTimer, postGap);
        },
      });
    }
  }

  /** 現在のレベルの攻略具合（0.0〜1.0）とフェーズを計算 */
  private getMenuStageProgress(leaderPos: THREE.Vector3): {
    ratio: number;
    phase: 'early' | 'mid' | 'late';
    distToExit: number;
    summary: string;
  } {
    const exitPos = this.levels.getExitPosition();
    const distToExit = Math.hypot(leaderPos.x - exitPos.x, leaderPos.z - exitPos.z);

    if (this.levels.colorClues.length > 0) {
      const found = this.levels.colorClues.filter((c) => c.discovered).length;
      const unlockPart = this.levels.exitLocked ? 0 : 0.2;
      const exitPart = this.levels.exitLocked
        ? 0
        : Math.max(0, Math.min(0.2, (1 - distToExit / 18) * 0.2));
      const ratio = Math.min(0.99, (found / 4) * 0.6 + unlockPart + exitPart);
      return {
        ratio,
        phase: ratio < 0.35 ? 'early' : ratio < 0.75 ? 'mid' : 'late',
        distToExit,
        summary: this.levels.exitLocked ? `色紙 ${found}/4` : 'エレベ解錠済み',
      };
    }

    if (this.levels.isLevel1Stage2Parking) {
      const remKeys = this.levels.pickups.filter((p) => p.kind === 'key').length;
      const gotKeys = Math.max(0, 4 - remKeys);
      const unlockPart = this.levels.exitLocked ? 0 : 0.2;
      const ratio = Math.min(0.99, (gotKeys / 4) * 0.65 + unlockPart + (this.levels.exitLocked ? 0 : Math.max(0, 1 - distToExit / 20) * 0.15));
      return {
        ratio,
        phase: ratio < 0.35 ? 'early' : ratio < 0.75 ? 'mid' : 'late',
        distToExit,
        summary: this.levels.exitLocked ? `鍵 ${gotKeys}/4` : '4鍵穴解錠済み',
      };
    }

    if (this.levels.breakerPanels.length > 0) {
      const total = this.levels.breakerPanels.length;
      const fixed = this.levels.level3BreakersFixed;
      const ratio = Math.min(
        0.99,
        (fixed / total) * 0.8 + (this.levels.exitLocked ? 0 : Math.max(0, 1 - distToExit / 20) * 0.2),
      );
      return {
        ratio,
        phase: ratio < 0.35 ? 'early' : ratio < 0.75 ? 'mid' : 'late',
        distToExit,
        summary: this.levels.exitLocked ? `ブレーカー ${fixed}/${total}` : 'エレベ解錠済み',
      };
    }

    if (this.levels.isLevel1MultiStoryParking && this.levels.randomDoors.length > 0) {
      const tried = this.levels.randomDoors.filter((d) => d.tried).length;
      const total = Math.max(1, this.levels.randomDoors.length);
      const ratio = Math.min(0.95, tried / total);
      return {
        ratio,
        phase: ratio < 0.35 ? 'early' : ratio < 0.75 ? 'mid' : 'late',
        distToExit,
        summary: `扉調査 ${tried}/${total}`,
      };
    }

    const ratio = Math.max(0.05, Math.min(0.98, 1 - distToExit / Math.max(10, this.menuStageInitialDist)));
    return {
      ratio,
      phase: ratio < 0.35 ? 'early' : ratio < 0.75 ? 'mid' : 'late',
      distToExit,
      summary: `出口まで約${Math.max(1, Math.round(distToExit))}m`,
    };
  }

  /** 今のレベルの攻略具合（序盤・中盤・終盤＆ギミック進捗）に完全に合わせた掛け合い会話を生成 */
  private pickProgressSyncedConversation(
    leaderPos: THREE.Vector3,
    forcedPhase?: 'early' | 'mid' | 'late',
  ): Array<{
    speaker: string;
    text: string;
    tone: 'normal' | 'alert' | 'item';
    emotion?: 'normal' | 'question' | 'scared' | 'excited' | 'calm' | 'alert';
  }> {
    const prog = this.getMenuStageProgress(leaderPos);
    const phase = forcedPhase ?? prog.phase;
    const pct = Math.round(prog.ratio * 100);
    const lvlDef = this.levels.levelId ? getLevelDefinition(this.levels.levelId) : null;
    const lvlName = lvlDef ? lvlDef.levelNumber : 'この階層';

    const roles = ['Hazmat-1', 'Hazmat-2', 'Hazmat-3'];
    for (let i = roles.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [roles[i], roles[j]] = [roles[j], roles[i]];
    }
    const [a, b, c] = roles;

    if (this.levels.colorClues.length > 0 && this.levels.exitLocked) {
      const found = this.levels.colorClues.filter((x) => x.discovered).length;
      if (found === 0) {
        return [
          { speaker: a, text: 'まずは色紙を1枚目見つけないとパスポ分かんないよね？', tone: 'normal', emotion: 'question' },
          { speaker: b, text: 'そうだな、壁や床の色紙と番号の紙をセットで探そう！', tone: 'normal', emotion: 'calm' },
          { speaker: c, text: 'りょ！敵いないから落ち着いて4枚サクッと回収しよっ！', tone: 'normal', emotion: 'excited' },
        ];
      }
      if (found < 4) {
        return [
          { speaker: a, text: `今色紙${found}枚見つかったね！あと${4 - found}枚どこにあるかな？`, tone: 'normal', emotion: 'question' },
          { speaker: b, text: 'まだ通ってない通路の奥にありそうだぞ、地図見ながら回ろう', tone: 'normal', emotion: 'calm' },
          { speaker: c, text: 'この調子ならすぐパスポ揃えられそうっすね！', tone: 'normal', emotion: 'excited' },
        ];
      }
      return [
        { speaker: a, text: '色紙4枚揃ったし、今エレベ横のキーパッド向かってるところだね！', tone: 'item', emotion: 'excited' },
        { speaker: b, text: 'パスポ打ち込めばすぐ扉開くぞ、もう一息だ！', tone: 'normal', emotion: 'calm' },
      ];
    }

    if (this.levels.isLevel1Stage2Parking && this.levels.exitLocked) {
      const rem = this.levels.pickups.filter((p) => p.kind === 'key').length;
      return rem > 0
        ? [
            { speaker: a, text: `鍵あと${rem}個だよね？ 駐車場広すぎて目が回りそうなんだけど…`, tone: 'normal', emotion: 'question' },
            { speaker: b, text: '四隅の棚の中にあるから順番に回れば確実に見つかるぞ', tone: 'normal', emotion: 'calm' },
            { speaker: c, text: 'スキンスティーラーに気をつけつつ全部回収しちゃおうぜ！', tone: 'normal', emotion: 'excited' },
          ]
        : [
            { speaker: a, text: '鍵4つ全部揃ったぞ！中央の4鍵穴扉に差し込みに行くぞ！', tone: 'item', emotion: 'excited' },
            { speaker: b, text: 'やったー！もうすぐこの駐車場抜けられるね！', tone: 'normal', emotion: 'excited' },
          ];
    }

    if (this.levels.breakerPanels.length > 0 && this.levels.exitLocked) {
      const fixed = this.levels.level3BreakersFixed;
      const total = this.levels.breakerPanels.length;
      return [
        { speaker: a, text: `ブレーカー今${fixed}個直したね！残り${total - fixed}個、あとどれくらいかな？`, tone: 'normal', emotion: 'question' },
        { speaker: b, text: fixed >= 5 ? 'もう半分以上終わったぞ！ハウンドに気をつけてこのまま押し切ろう' : 'まだ序盤だな、焦らず近くのブレーカーから1個ずつ片付けようぜ', tone: 'normal', emotion: 'calm' },
        { speaker: c, text: '了解っす！全部直してエレベ開いたら一気に脱出しよ！', tone: 'normal', emotion: 'excited' },
      ];
    }

    if (phase === 'early') {
      const earlySets = [
        [
          { speaker: a, text: `${lvlName}、まだ始まったばっかだね。出口までどれくらいあるんだろ？`, tone: 'normal' as const, emotion: 'question' as const },
          { speaker: b, text: `まだ序盤（${pct}パー）だ。ライトとアイテム確認しながら慎重に進もう`, tone: 'normal' as const, emotion: 'calm' as const },
          { speaker: c, text: 'りょ！まずは道なりに進んで手がかり探そうぜ！', tone: 'normal' as const, emotion: 'excited' as const },
        ],
        [
          { speaker: a, text: `このエリア入ったばっかりだけど、なんか空気独特じゃない？`, tone: 'normal' as const, emotion: 'question' as const },
          { speaker: b, text: 'だな、油断するとすぐ迷うから3人固まって攻略していこう', tone: 'normal' as const, emotion: 'calm' as const },
        ],
      ];
      return earlySets[Math.floor(Math.random() * earlySets.length)];
    }

    if (phase === 'mid') {
      const midSets = [
        [
          { speaker: a, text: `おっ、${lvlName}もだいたい半分くらい進んだんじゃない？`, tone: 'normal' as const, emotion: 'question' as const },
          { speaker: b, text: `ああ、攻略${pct}パーってところだな！いいペースで進んでるぞ`, tone: 'normal' as const, emotion: 'excited' as const },
          { speaker: c, text: 'この調子でサクッと出口まで突っ走ろうぜ！', tone: 'normal' as const, emotion: 'excited' as const },
        ],
        [
          { speaker: a, text: 'だいぶ奥まで来たね〜、みんなサニティとかスタミナまだ平気？', tone: 'normal' as const, emotion: 'question' as const },
          { speaker: b, text: 'まだ余裕あるよ！ヤバくなったらすぐアーモンド水かエネバー使うわ', tone: 'normal' as const, emotion: 'calm' as const },
          { speaker: c, text: 'ナイス！折り返し地点過ぎたし後半も気抜かずいこっ！', tone: 'normal' as const, emotion: 'normal' as const },
        ],
      ];
      return midSets[Math.floor(Math.random() * midSets.length)];
    }

    const lateSets = [
      [
        { speaker: a, text: `あっ！！もう出口めっちゃ近くない！？ あと${Math.max(2, Math.round(prog.distToExit))}メートルくらいだよ！`, tone: 'item' as const, emotion: 'excited' as const },
        { speaker: b, text: 'マジか！！最後まで油断すんなよ、このまま一気に抜け切るぞ！！', tone: 'normal' as const, emotion: 'excited' as const },
        { speaker: c, text: 'よし、クリア目前だ！全員そのまま出口へ飛び込めー！', tone: 'normal' as const, emotion: 'excited' as const },
      ],
      [
        { speaker: a, text: `${lvlName}、もうゴール目の前じゃん！ここまで長かった〜！`, tone: 'item' as const, emotion: 'excited' as const },
        { speaker: b, text: 'だな！後ろの気配だけ確認して、そのまま次の階層へ行こうぜ！', tone: 'normal' as const, emotion: 'calm' as const },
      ],
    ];
    return lateSets[Math.floor(Math.random() * lateSets.length)];
  }

  private pickRandomChatterConversation(): Array<{
    speaker: string;
    text: string;
    tone: 'normal' | 'alert' | 'item';
    emotion?: 'normal' | 'question' | 'scared' | 'excited' | 'calm' | 'alert';
  }> {
    const conversations: Array<
      Array<{
        speaker: string;
        text: string;
        tone: 'normal' | 'alert' | 'item';
        emotion?: 'normal' | 'question' | 'scared' | 'excited' | 'calm' | 'alert';
      }>
    > = [
      [
        { speaker: 'Hazmat-2', text: 'ねえ、さっきの角って前にも通らなかったっけ？ ちょっと迷ってない？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-1', text: '大丈夫、地図と方向をちゃんと覚えてる。あと少しで目標地点に着くぞ', tone: 'normal', emotion: 'calm' },
        { speaker: 'Hazmat-3', text: 'りょ！もし不安ならペンで壁に目印書いとくのもアリっすね', tone: 'normal', emotion: 'normal' },
        { speaker: 'Hazmat-2', text: 'あーそれいいね！迷子になるのマジで怖いから助かるよ', tone: 'normal', emotion: 'excited' },
      ],
      [
        { speaker: 'Hazmat-2', text: 'てかさ、料理開発室の特料って本当に安全性に問題ないの？ 敵から作ってるんだよ？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-3', text: 'それな〜俺も最初マジかよって思ったけど、食べたらサニティもスタミナも全快したわ', tone: 'normal', emotion: 'excited' },
        { speaker: 'Hazmat-1', text: 'しかもステーキは無敵、シチューは正気度保護、激辛ラーメンはフルバフだからな', tone: 'normal', emotion: 'calm' },
        { speaker: 'Hazmat-2', text: 'えっ、そんなに種類と効果あるの！？ じゃあ帰ったら絶対作ろうよ！', tone: 'normal', emotion: 'question' },
      ],
      [
        { speaker: 'Hazmat-3', text: 'そういえば、パーティープーパーに特料あげるとヤバい進化するって知ってた？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-2', text: 'えっ、なに！？ あの悲しげな子がパワーアップすんの？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-1', text: 'パーティーデストロイヤーになって攻撃力が13から34まで跳ね上がるんだ', tone: 'normal', emotion: 'calm' },
        { speaker: 'Hazmat-3', text: 'マジで最強クラスじゃん！育成ゲームのリーダーにしたら無双できるっすね！', tone: 'normal', emotion: 'excited' },
      ],
      [
        { speaker: 'Hazmat-2', text: 'ちょっと待って、ライトの電池あと何パー残ってる？ 暗くなったらマジ無理なんだけど…', tone: 'normal', emotion: 'scared' },
        { speaker: 'Hazmat-1', text: '確認した、まだ余裕あるぞ。電池ケースにも予備がたっぷり入ってる', tone: 'normal', emotion: 'calm' },
        { speaker: 'Hazmat-3', text: 'あとスマイラーの漆黒カレー食べれば懐中電灯フル充電できるからワンチャンそれもアリだな', tone: 'normal', emotion: 'normal' },
        { speaker: 'Hazmat-2', text: 'カレーで電池充電できるの不思議すぎるｗ でもそれなら安心だね！', tone: 'normal', emotion: 'excited' },
      ],
      [
        { speaker: 'Hazmat-3', text: 'ぬい（ぬいぐるみ）って、ぶっちゃけどれ持つのが一番強いと思う？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-1', text: '1回だけ死亡を防いでくれるウーパーは鉄板だな。保険として最高だ', tone: 'normal', emotion: 'calm' },
        { speaker: 'Hazmat-2', text: '猫ぬいは爆速だけどスタミナ一気に溶けるから、私的には犬ぬいと併用したいな〜', tone: 'normal', emotion: 'normal' },
        { speaker: 'Hazmat-3', text: 'なるほどね！ぬいにライト装着すれば手ぶらじゃなくても照らせるし神仕様っすね', tone: 'normal', emotion: 'excited' },
      ],
      [
        { speaker: 'Hazmat-2', text: 'あ、シリアルコードって使った？ 最初から1000コインもらえるやつ！', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-3', text: 'えっ、マジ！？ 何て入力すれば1000コインもらえるの？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-1', text: 'BACKROOMS1000だ。メインメニュー右のシリアルコードボタンから一発で受け取れるぞ', tone: 'normal', emotion: 'calm' },
        { speaker: 'Hazmat-3', text: 'うわ神特典じゃん！それでクレーンとプッシャー回しまくれるな！', tone: 'normal', emotion: 'excited' },
      ],
      [
        { speaker: 'Hazmat-1', text: '誰かメディキット（医療キット）はカバンにちゃんと入ってるか？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-2', text: 'うん、入ってるよ！てかうずくまった時ってほっとくとどうなるんだっけ？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-3', text: '5分経つと高確率でやられちゃうから、メディキットで即治すのが一番安全っすよ', tone: 'normal', emotion: 'scared' },
        { speaker: 'Hazmat-1', text: '自分にも仲間にも使えるからな。見つけたら絶対確保しておこう', tone: 'normal', emotion: 'calm' },
      ],
      [
        { speaker: 'Hazmat-2', text: 'ねえ、ジャンプできるようになったのめっちゃ快適じゃない？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-3', text: 'それな！スペースキーでも左下ボタンでもぴょんぴょん跳べて気持ちいいわ', tone: 'normal', emotion: 'excited' },
        { speaker: 'Hazmat-1', text: 'しかも羽チップや特製ケーキを食べるとジャンプ力がさらに上がるから面白いぞ', tone: 'normal', emotion: 'calm' },
      ],
      [
        { speaker: 'Hazmat-3', text: 'コインプッシャーで青いコイン落とすの、あれ重たくて難しくない？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-1', text: '確かに重いが、落とせば赤コイン12枚、つまり600コイン分だから見返りがデカいぞ', tone: 'normal', emotion: 'calm' },
        { speaker: 'Hazmat-2', text: '600コインはヤバいね！育成の冒険で青コイン拾ってきたら絶対チャレンジしよ！', tone: 'normal', emotion: 'excited' },
      ],
      [
        { speaker: 'Hazmat-2', text: 'てか真の攻略者コースって298階層もあるんでしょ？ 本当にクリアできる人いるの？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-1', text: '大カバンや入れ物にアーモンド水とエネバーと特料を詰め込めば、きっと制覇できるさ', tone: 'normal', emotion: 'calm' },
        { speaker: 'Hazmat-3', text: 'まずは熟練・ベテラン・ラスボスと順に慣れてくのが現実的っすね！燃えてきた！', tone: 'normal', emotion: 'excited' },
      ],
      [
        { speaker: 'Hazmat-1', text: '武器開発室のフェイスリング、無言だけど頼りになるよな', tone: 'normal', emotion: 'calm' },
        { speaker: 'Hazmat-2', text: 'ねえ、どのアイテム渡すのが一番強い武器になるのかな？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-3', text: 'ライトケースとか電池ケース、あとはぬいぐるみを渡すと攻も運も爆上がりっすよ！', tone: 'normal', emotion: 'excited' },
      ],
      [
        { speaker: 'Hazmat-2', text: 'うう、蛍光灯のジーッて音ずっと聞いてるとサニティ減ってきそう…', tone: 'normal', emotion: 'scared' },
        { speaker: 'Hazmat-1', text: '無理するなよ。アーモンド水飲めばすぐ回復するから早めに使っていいんだぞ', tone: 'normal', emotion: 'calm' },
        { speaker: 'Hazmat-3', text: 'りょ！もし切れそうでも育成でリーダー負けた時にアーモンド水もらえるし安心だなｗ', tone: 'normal', emotion: 'normal' },
      ],
      [
        { speaker: 'Hazmat-2', text: 'ねえ、Level 0 の壁ってたまにすり抜けられる場所ない？ あれ何なの？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-1', text: 'ノークリップ壁だな。当たりを抜けると次の階層、ワープ壁だと別の場所へ飛ばされるんだ', tone: 'normal', emotion: 'calm' },
        { speaker: 'Hazmat-3', text: 'うわ、知らずに壁突っ込んだらビックリするやつじゃん！気をつけよ〜', tone: 'normal', emotion: 'excited' },
      ],
      [
        { speaker: 'Hazmat-3', text: 'Level 1 の地下立体駐車場って、スロープ登り降りするの迷わない？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-2', text: 'めっちゃ迷う！しかも停電すると真っ暗でスマイラー出てくるからマジ怖いよ…', tone: 'normal', emotion: 'scared' },
        { speaker: 'Hazmat-1', text: '各フロアに安全地帯が6個あるからな。停電したらすぐ近くのトの字シェルターに逃げ込めば平気だ', tone: 'normal', emotion: 'calm' },
      ],
      [
        { speaker: 'Hazmat-2', text: 'Level 2 の配管通路、蒸し暑くて長いよね〜。あそこって敵いるんだっけ？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-1', text: 'あそこは一直線の保守通路だから、落ち着いて進めば非常扉まで行けるぞ', tone: 'normal', emotion: 'calm' },
        { speaker: 'Hazmat-3', text: 'りょ！たまには敵なしの休憩ステージないとサニティ持たないっすよねｗ', tone: 'normal', emotion: 'normal' },
      ],
      [
        { speaker: 'Hazmat-1', text: '電気ステーションはブレーカー9個全部直さないとエレベが開かないからな', tone: 'normal', emotion: 'calm' },
        { speaker: 'Hazmat-2', text: '9個って多くない！？ しかもハウンドうろついてるんでしょ？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-3', text: '地図に未修理の場所が出るから、みんなで位置見ながら回ればワンチャン爆速で終わるぜ！', tone: 'normal', emotion: 'excited' },
      ],
      [
        { speaker: 'Hazmat-2', text: 'ねえ、Level 7 の海のステージって泳ぐの遅くならない？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-3', text: 'ボートに乗るか、電池2つ入れたイルカぬい持てばスイスイ進めるっすよ！', tone: 'normal', emotion: 'excited' },
        { speaker: 'Hazmat-1', text: '潜水用ヘルメット被ってる間は飲食アイテム食べられないから、そこだけ注意な', tone: 'normal', emotion: 'calm' },
      ],
      [
        { speaker: 'Hazmat-2', text: 'プールルームって綺麗でちょっと癒やされるよね〜。ずっとここにいたいな', tone: 'normal', emotion: 'excited' },
        { speaker: 'Hazmat-3', text: 'わかる！でも水の中は動き遅くなるから、やっぱりイルカぬいあると快適っすね', tone: 'normal', emotion: 'normal' },
        { speaker: 'Hazmat-1', text: '癒やされるのはいいが、探索のことは忘れるなよｗ', tone: 'normal', emotion: 'calm' },
      ],
      [
        { speaker: 'Hazmat-3', text: 'ワニのぬいぐるみって、マジで敵を丸呑みしちゃうのヤバくない？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-1', text: '電池4つ必要だが、目の前の敵を一撃で片付けられる最強の切り札だぞ', tone: 'normal', emotion: 'calm' },
        { speaker: 'Hazmat-2', text: 'ライオンぬいは敵を遅くするんだっけ？ どっちもクレーンで絶対ゲットしたいな！', tone: 'normal', emotion: 'excited' },
      ],
      [
        { speaker: 'Hazmat-2', text: '鳥のぬいぐるみに手紙を持たせると、本当に他のプレイヤーへ届けてくれるの？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-1', text: 'ああ、同じ階層なら4秒、別階層でも1階層10秒でちゃんと届けてくれるぞ', tone: 'normal', emotion: 'calm' },
        { speaker: 'Hazmat-3', text: 'カワウソぬいは30秒後にジュース持ってきてくれるし、モーターぬい有能すぎるっすね！', tone: 'normal', emotion: 'excited' },
      ],
      [
        { speaker: 'Hazmat-2', text: '裁縫セットで小さいぬいぐるみ作れるって聞いたけど、普通のとどう違うの？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-1', text: 'サイズが2×2になってカバンに入りやすい上に、敵に気づかれにくくなるんだ', tone: 'normal', emotion: 'calm' },
        { speaker: 'Hazmat-3', text: 'ステルス性能アップってこと！？ 針が20パーで折れるのだけ気をつけて量産しよ！', tone: 'normal', emotion: 'excited' },
      ],
      [
        { speaker: 'Hazmat-3', text: 'ペンと紙を両手に持つと、壁に好きな画像を貼れるってマジ？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-2', text: 'マジだよ！あと間違えても消しゴムで消せるし、筆箱に無限にしまえるのも便利だよね', tone: 'normal', emotion: 'excited' },
        { speaker: 'Hazmat-1', text: '迷路の分かれ道に矢印を書いておけば、オンラインの仲間も迷わず進めるぞ', tone: 'normal', emotion: 'calm' },
      ],
      [
        { speaker: 'Hazmat-2', text: 'カバンがすぐパンパンになっちゃうんだけど、整理のコツってある？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-1', text: '電池ケース・ライトケース・万能入れ物を活用すれば、一気に数十個圧縮できるぞ', tone: 'normal', emotion: 'calm' },
        { speaker: 'Hazmat-3', text: 'しかも入れ物の中から直接アイテム使えるから、探索中も開くだけで超ラクっすよ！', tone: 'normal', emotion: 'excited' },
      ],
      [
        { speaker: 'Hazmat-3', text: 'かごって地面に置いて仲間とアイテム共有できるの知ってた？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-2', text: 'えっ、3種類2個ずつ入れられるやつだよね！ オンラインでアーモンド水とか渡し合えるの最高じゃん', tone: 'normal', emotion: 'excited' },
        { speaker: 'Hazmat-1', text: 'ただし置きっぱなしにして忘れないようにな。ちゃんと回収して進もうぜ', tone: 'normal', emotion: 'calm' },
      ],
      [
        { speaker: 'Hazmat-2', text: '両替機って通常コイン何枚で赤いコイン1枚になるんだっけ？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-3', text: '50枚っすよ！いつでも相互両替できるからプッシャー前の調整に便利っすね', tone: 'normal', emotion: 'normal' },
        { speaker: 'Hazmat-1', text: '赤いコインは少し重いから、プッシャーでは狙う位置をしっかり見て落とすのがコツだ', tone: 'normal', emotion: 'calm' },
      ],
      [
        { speaker: 'Hazmat-1', text: '無線機とグループ無線、使い分けできてるか？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-2', text: '個人に連絡したい時は普通の無線機で、チーム全員ならグループ無線だよね！', tone: 'normal', emotion: 'normal' },
        { speaker: 'Hazmat-3', text: '売店でヘッドホン買っておくと音もクリアだし、探索の没入感ヤバいっすよね', tone: 'normal', emotion: 'excited' },
      ],
      [
        { speaker: 'Hazmat-2', text: '育成ゲームで特殊な段ボールと青い箱って、どう違うの？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-3', text: '段ボールは今いる仲間と同じ子が出やすくて、青い箱は好きなエンティティを自分で選べる神アイテムっす！', tone: 'normal', emotion: 'excited' },
        { speaker: 'Hazmat-1', text: '仲間が増えるほど1回の冒険で持ち帰るアイテムも増えるからな、どんどん増やそうぜ', tone: 'normal', emotion: 'calm' },
      ],
      [
        { speaker: 'Hazmat-2', text: 'スキンスティーラーとバクテリアって、どっちが怖いと思う？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-3', text: '俺は暗闇から光るスマイルで迫ってくるスマイラーが一番トラウマっすわ…', tone: 'normal', emotion: 'scared' },
        { speaker: 'Hazmat-1', text: 'どれが出ても慌てず距離を取れば大丈夫だ。ジュースと角の曲がり方が命綱だな', tone: 'normal', emotion: 'calm' },
      ],
      [
        { speaker: 'Hazmat-3', text: 'パーティーゴアーって黄色くてニコニコしてるのに、追いかけてくるの怖すぎない？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-2', text: 'わかる！アーケードで見かけると心臓止まりそうになるよ…', tone: 'normal', emotion: 'scared' },
        { speaker: 'Hazmat-1', text: 'だからこそ育成ゲームで倒して特製ケーキにしてやるのが一番のスカッとする方法だなｗ', tone: 'normal', emotion: 'excited' },
      ],
      [
        { speaker: 'Hazmat-2', text: 'ちょっと聞いてよ、この防護服めっちゃ丈夫だけど少し蒸れない？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-3', text: 'それな〜！でもこれ着てないとバックルームのホコリとかカビ吸い込みそうで無理っすわ', tone: 'normal', emotion: 'normal' },
        { speaker: 'Hazmat-1', text: '安全第一だ。脱出したら冷たいオレンジ大で乾杯しようぜ', tone: 'normal', emotion: 'excited' },
      ],
      [
        { speaker: 'Hazmat-3', text: 'ねえ、セーブデータって別端末にも引き継げるの知ってた？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-1', text: '設定の中のバックアップコードを使えば、アイテムもコインも育成データも全部引き継げるぞ', tone: 'normal', emotion: 'calm' },
        { speaker: 'Hazmat-2', text: 'それ安心だね！せっかく集めたレアぬいや特料が消えたら泣いちゃうもん', tone: 'normal', emotion: 'excited' },
      ],
      [
        { speaker: 'Hazmat-2', text: 'あれ、今なんか上からカメラで撮られてる気がしない？ たまに私の視点にも切り替わってない？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-3', text: 'えっマジ！？ じゃあ変なこと言えないじゃん！カッコよく探索しよ！', tone: 'normal', emotion: 'excited' },
        { speaker: 'Hazmat-1', text: 'はは、見られてる時ほど慌てずしっかり攻略して見せてやろうぜ', tone: 'normal', emotion: 'calm' },
      ],
      [
        { speaker: 'Hazmat-2', text: 'ねえ、みんなバックルームから完全に脱出したら最初に何したい？', tone: 'normal', emotion: 'question' },
        { speaker: 'Hazmat-3', text: '俺はまずふかふかのベッドで12時間爆睡したいっすね…蛍光灯のない部屋で！', tone: 'normal', emotion: 'normal' },
        { speaker: 'Hazmat-1', text: 'いいなそれ。じゃあ実現させるためにも、このまま全階層突破して帰るぞ！', tone: 'normal', emotion: 'excited' },
      ],
    ];

    // 直近5件と被らないように完全ランダム選択し、さらに3人の発話担当も毎回ランダムにシャッフル！
    const candidates = conversations
      .map((_, i) => i)
      .filter((i) => !this.menuRecentConversationIds.includes(i));
    const pool = candidates.length > 0 ? candidates : conversations.map((_, i) => i);
    const idx = pool[Math.floor(Math.random() * pool.length)];
    this.menuRecentConversationIds.push(idx);
    if (this.menuRecentConversationIds.length > 5) {
      this.menuRecentConversationIds.shift();
    }

    const roles = ['Hazmat-1', 'Hazmat-2', 'Hazmat-3'];
    for (let i = roles.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [roles[i], roles[j]] = [roles[j], roles[i]];
    }
    const roleMap: Record<string, string> = {
      'Hazmat-1': roles[0],
      'Hazmat-2': roles[1],
      'Hazmat-3': roles[2],
    };
    return conversations[idx].map((turn) => ({
      ...turn,
      speaker: roleMap[turn.speaker] ?? turn.speaker,
    }));
  }

  /** グリッド上のBFS最短経路で、fromPosからgoalPosへ向かう次の1マスを返す */
  private findNextGridStepBFS(
    fromPos: THREE.Vector3,
    goalPos: THREE.Vector3,
  ): { gx: number; gz: number } | null {
    const start = this.levels.worldToGrid(fromPos.x, fromPos.z);
    let goal = this.levels.worldToGrid(goalPos.x, goalPos.z);

    // ゴールが出口壁（ノークリップ壁やエレベーターかご）などの grid===1 セルなら、上下左右に隣接する歩行可能セルをゴール手前地点にする
    if (!this.levels.isWalkableGrid(goal.gx, goal.gz)) {
      const adj: Array<[number, number]> = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      let bestAdj: { gx: number; gz: number } | null = null;
      let bestDist = Infinity;
      for (const [dx, dz] of adj) {
        const nx = goal.gx + dx;
        const nz = goal.gz + dz;
        if (this.levels.isWalkableGrid(nx, nz)) {
          const d = Math.hypot(nx - start.gx, nz - start.gz);
          if (d < bestDist) {
            bestDist = d;
            bestAdj = { gx: nx, gz: nz };
          }
        }
      }
      if (!bestAdj) return null;
      goal = bestAdj;
    }

    // すでにゴール手前のセルに到着している場合は null ではなくゴール座標そのものへ踏み込む合図としてそのまま返す
    if (start.gx === goal.gx && start.gz === goal.gz) return goal;

    const key = (gx: number, gz: number) => `${gx},${gz}`;
    const queue: Array<{ gx: number; gz: number }> = [start];
    const parent = new Map<string, { gx: number; gz: number } | null>();
    parent.set(key(start.gx, start.gz), null);

    const dirs: Array<[number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    let found = false;
    let expanded = 0;
    while (queue.length > 0 && expanded < 2500) {
      const cur = queue.shift()!;
      expanded++;
      if (cur.gx === goal.gx && cur.gz === goal.gz) {
        found = true;
        break;
      }
      for (const [dx, dz] of dirs) {
        const nx = cur.gx + dx;
        const nz = cur.gz + dz;
        const k = key(nx, nz);
        if (parent.has(k) || !this.levels.isWalkableGrid(nx, nz)) continue;
        parent.set(k, cur);
        queue.push({ gx: nx, gz: nz });
      }
    }

    if (!found) return null;
    let step = goal;
    let guard = 0;
    while (guard < 400) {
      guard++;
      const p = parent.get(key(step.gx, step.gz));
      if (!p) break;
      if (p.gx === start.gx && p.gz === start.gz) {
        return step;
      }
      step = p;
    }
    return step;
  }

  /** 敵から最も遠ざかる安全な隣接セルを選んで逃走ターゲットにする（絶対に敵に突き進まない！） */
  private pickMenuFleeTarget(
    member: { pos: THREE.Vector3; target: THREE.Vector3; lastGrid: { gx: number; gz: number } },
    enemyPos: THREE.Vector3,
  ): void {
    const cur = this.levels.worldToGrid(member.pos.x, member.pos.z);
    const dirs: Array<[number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    let bestCell: { gx: number; gz: number } | null = null;
    let bestScore = -Infinity;

    for (const [dx, dz] of dirs) {
      const nx = cur.gx + dx;
      const nz = cur.gz + dz;
      if (!this.levels.isWalkableGrid(nx, nz)) continue;
      const w = this.levels.gridToWorld(nx, nz, 0);
      const distFromEnemy = Math.hypot(w.x - enemyPos.x, w.z - enemyPos.z);
      // 行き止まりを避けるため、さらに先の逃げ道数も加点
      let exits = 0;
      for (const [dx2, dz2] of dirs) {
        if (this.levels.isWalkableGrid(nx + dx2, nz + dz2)) exits++;
      }
      const score = distFromEnemy * 2.2 + exits * 0.9;
      if (score > bestScore) {
        bestScore = score;
        bestCell = { gx: nx, gz: nz };
      }
    }

    if (bestCell) {
      member.lastGrid = cur;
      const w = this.levels.gridToWorld(bestCell.gx, bestCell.gz, 0);
      member.target.set(w.x, 0, w.z);
    }
  }

  /**
   * 安全地帯（小部屋）の中に鍵や目標がある／自分が中にいる／途中に別の安全地帯がある場合に、
   * 壁や扉枠に絶対に引っかからず「扉の正面から真っ直ぐ出入り＆途中の安全地帯を綺麗に回り込む」ための経由地点を返す
   */
  private routeThroughShelterDoors(
    fromPos: THREE.Vector3,
    goalPos: THREE.Vector3,
  ): THREE.Vector3 {
    const rooms = this.levels.shelterRooms;
    if (rooms.length === 0) return goalPos;

    // 各安全地帯の正確な半幅・半奥行を doorPos から算出（中央9.2×8.6 / 四隅7.0×6.4等すべて自動対応！）
    const getRoomDims = (s: { center: THREE.Vector3; doorPos: THREE.Vector3 }) => {
      const dx = s.doorPos.x - s.center.x;
      const dz = s.doorPos.z - s.center.z;
      const dLen = Math.hypot(dx, dz) || 3.2;
      const nx = dx / dLen;
      const nz = dz / dLen;
      // doorPos は壁面上にあるので、dLen が壁までの距離（半奥行）。半幅はそれより少し広め
      const halfAlong = dLen;
      const halfAcross = dLen + 0.35;
      const halfX = Math.abs(nx) > 0.5 ? halfAlong : halfAcross;
      const halfZ = Math.abs(nz) > 0.5 ? halfAlong : halfAcross;
      return { nx, nz, halfX, halfZ };
    };

    const isInsideRoom = (p: THREE.Vector3, s: { center: THREE.Vector3; doorPos: THREE.Vector3 }) => {
      if (Math.abs(p.y - Math.max(0, s.center.y - 1.3)) >= 2.4) return false;
      const { halfX, halfZ } = getRoomDims(s);
      return (
        Math.abs(p.x - s.center.x) < halfX - 0.15 &&
        Math.abs(p.z - s.center.z) < halfZ - 0.15
      );
    };

    const getDoorPoint = (s: { center: THREE.Vector3; doorPos: THREE.Vector3 }, offsetAlongNormal: number) => {
      const { nx, nz } = getRoomDims(s);
      return new THREE.Vector3(
        s.doorPos.x + nx * offsetAlongNormal,
        fromPos.y,
        s.doorPos.z + nz * offsetAlongNormal,
      );
    };

    const curRoom = rooms.find((s) => isInsideRoom(fromPos, s)) ?? null;
    const destRoom = rooms.find((s) => isInsideRoom(goalPos, s)) ?? null;

    // 同じ部屋の中にいるなら、そのまま部屋内の目標（鍵やゴール扉）へ直進してOK！
    if (curRoom && destRoom && curRoom === destRoom) {
      return goalPos;
    }

    // 1. 自分が小部屋の中にいて、目標が外にある → まず扉の内側正面に揃えてから、真っ直ぐ扉を通って外へ出る！
    if (curRoom && curRoom !== destRoom) {
      if (curRoom.closed) curRoom.closed = false;
      const insideDoor = getDoorPoint(curRoom, -1.1);
      const outsideDoor = getDoorPoint(curRoom, 2.5);
      const { nx, nz } = getRoomDims(curRoom);
      // 扉の中心軸からの横ズレを計算：横ズレが大きい場合はまず扉内側正面へ向かい、扉枠に引っかからないようにする！
      const relX = fromPos.x - curRoom.doorPos.x;
      const relZ = fromPos.z - curRoom.doorPos.z;
      const lateralErr = Math.abs(relX * -nz + relZ * nx);
      if (lateralErr > 0.55) {
        return insideDoor;
      }
      return outsideDoor;
    }

    // 2. 自分が外にいて、目標が小部屋（鍵部屋・中央ゴール部屋など）の中にある → 必ず扉の外側正面に揃えてから真っ直ぐ中に入る！
    if (!curRoom && destRoom) {
      if (destRoom.closed) destRoom.closed = false;
      const { nx, nz, halfX, halfZ } = getRoomDims(destRoom);
      const outsideDoor = getDoorPoint(destRoom, 2.4);
      const insideDoor = getDoorPoint(destRoom, -1.2);
      const relX = fromPos.x - destRoom.doorPos.x;
      const relZ = fromPos.z - destRoom.doorPos.z;
      const along = relX * nx + relZ * nz;
      const lateralErr = Math.abs(relX * -nz + relZ * nx);

      // すでに扉の外側正面（横ズレ 0.65m 以内＆正面側 0〜3.0m）に立っているなら、真っ直ぐ中へ入る！
      if (along >= -0.3 && along <= 3.0 && lateralErr <= 0.65) {
        return insideDoor;
      }

      // 小部屋の「裏側・横側」にいる場合は、小部屋の壁にぶつからないよう外側へ大きく回り込んでから扉正面へ向かう！
      const fromCx = fromPos.x - destRoom.center.x;
      const fromCz = fromPos.z - destRoom.center.z;
      const dotFromCenter = fromCx * nx + fromCz * nz;
      const latFromCenter = fromCx * -nz + fromCz * nx;
      const marginAcross = Math.max(halfX, halfZ) + 2.1;
      if (dotFromCenter < Math.max(halfX, halfZ) + 0.4 && Math.abs(latFromCenter) < marginAcross - 0.3) {
        const sideSign = latFromCenter >= 0 ? 1 : -1;
        return new THREE.Vector3(
          destRoom.center.x + -nz * marginAcross * sideSign + nx * (Math.max(halfX, halfZ) + 1.8),
          fromPos.y,
          destRoom.center.z + nx * marginAcross * sideSign + nz * (Math.max(halfX, halfZ) + 1.8),
        );
      }
      return outsideDoor;
    }

    // 3. 自分も目標も小部屋の外にあるが、途中の直線上に「別の安全地帯（中央安全地帯など）」が立ちはだかっている場合は角の外側へ迂回！
    const segDx = goalPos.x - fromPos.x;
    const segDz = goalPos.z - fromPos.z;
    const segLen = Math.hypot(segDx, segDz);
    if (segLen > 1.5) {
      for (const s of rooms) {
        if (Math.abs(fromPos.y - Math.max(0, s.center.y - 1.3)) >= 2.4) continue;
        const { halfX, halfZ } = getRoomDims(s);
        const padX = halfX + 1.1;
        const padZ = halfZ + 1.1;
        // 線分が安全地帯の拡張バウンディングボックスと交差するか簡易サンプリング判定
        let hits = false;
        const steps = Math.min(18, Math.max(4, Math.ceil(segLen / 2.2)));
        for (let i = 1; i < steps; i++) {
          const t = i / steps;
          const px = fromPos.x + segDx * t;
          const pz = fromPos.z + segDz * t;
          if (Math.abs(px - s.center.x) < padX && Math.abs(pz - s.center.z) < padZ) {
            hits = true;
            break;
          }
        }
        if (hits) {
          // 進行方向に対して左右どちらの角が近いか選んで安全地帯の外側を迂回！
          const ux = segDx / segLen;
          const uz = segDz / segLen;
          const cross = (s.center.x - fromPos.x) * uz - (s.center.z - fromPos.z) * ux;
          const sideSign = cross >= 0 ? 1 : -1;
          const detourR = Math.max(padX, padZ) + 1.4;
          return new THREE.Vector3(
            s.center.x + -uz * detourR * sideSign,
            fromPos.y,
            s.center.z + ux * detourR * sideSign,
          );
        }
      }
    }

    return goalPos;
  }

  /** 狭い通路（迷路廊下・扉付近・Level 2配管・スロープ等）にいるか判定し、縦一列フォーメーションへ切り替える */
  private isMenuInNarrowPassage(pos: THREE.Vector3, yaw: number): boolean {
    if (this.levels.isLevel2Corridor) return true;
    // 安全地帯の扉のすぐ近くは必ず縦一列で抜ける
    for (const s of this.levels.shelterRooms) {
      if (Math.hypot(pos.x - s.doorPos.x, pos.z - s.doorPos.z) < 3.4) {
        return true;
      }
    }
    // 多層駐車場のスロープ上は縦一列
    if (this.levels.isLevel1MultiStoryParking) {
      const onRamp =
        ((pos.x >= 15.5 && pos.x <= 26.5) || (pos.x >= -26.5 && pos.x <= -15.5)) &&
        pos.z >= -13 &&
        pos.z <= 16;
      return onRamp;
    }
    if (this.levels.isLevel1Stage2Parking || Boolean(this.levels.level7)) {
      return false;
    }
    // 迷路グリッド：進行方向の左右どちらか1マス隣が壁なら狭い通路と判定！
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const leftG = this.levels.worldToGrid(pos.x - rightX * 3.0, pos.z - rightZ * 3.0);
    const rightG = this.levels.worldToGrid(pos.x + rightX * 3.0, pos.z + rightZ * 3.0);
    return !this.levels.isWalkableGrid(leftG.gx, leftG.gz) || !this.levels.isWalkableGrid(rightG.gx, rightG.gz);
  }

  /** リーダーの移動軌跡から、指定距離だけ後ろの座標を取り出す（縦一列追従用） */
  private getMenuTrailPointBehind(distBehind: number, fallback: THREE.Vector3): THREE.Vector3 {
    if (this.menuLeaderTrail.length === 0) return fallback;
    let accum = 0;
    for (let i = this.menuLeaderTrail.length - 1; i > 0; i--) {
      const a = this.menuLeaderTrail[i];
      const b = this.menuLeaderTrail[i - 1];
      const seg = Math.hypot(a.x - b.x, a.z - b.z);
      if (accum + seg >= distBehind && seg > 0.001) {
        const t = (distBehind - accum) / seg;
        return new THREE.Vector3(
          a.x + (b.x - a.x) * t,
          a.y + (b.y - a.y) * t,
          a.z + (b.z - a.z) * t,
        );
      }
      accum += seg;
    }
    return this.menuLeaderTrail[0];
  }

  /** 実際のプレイと同じ攻略目標（色紙→パスワード→ブレーカー→出口／Level 0はワープ壁もゴールと同じ候補！）へ向かう次のターゲットを設定 */
  private pickMenuObjectiveTarget(
    member: { pos: THREE.Vector3; target: THREE.Vector3; lastGrid: { gx: number; gz: number } },
    nearestEnemyPos: THREE.Vector3 | null,
  ): void {
    if (nearestEnemyPos && Math.hypot(member.pos.x - nearestEnemyPos.x, member.pos.z - nearestEnemyPos.z) < 8.5) {
      this.pickMenuFleeTarget(member, nearestEnemyPos);
      return;
    }

    // 1. 未発見の色紙（Level 1 Stage 1）
    const unfoundClues = this.levels.colorClues.filter((c) => !c.discovered);
    let goalPos: THREE.Vector3 | null = null;
    if (unfoundClues.length > 0) {
      let best = unfoundClues[0];
      let bestD = Infinity;
      for (const c of unfoundClues) {
        const d = Math.hypot(c.position.x - member.pos.x, c.position.z - member.pos.z);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      goalPos = best.position;
    } else if (this.levels.isLevel1Stage2Parking && this.levels.exitLocked) {
      // 1.5 Level 1 Stage 2（鍵集め 20×20駐車場）：未取得の鍵を4つ集めてから中央扉へ！
      const keys = this.levels.pickups.filter((p) => p.kind === 'key');
      if (keys.length > 0) {
        let best = keys[0];
        let bestD = Infinity;
        for (const k of keys) {
          const d = Math.hypot(k.position.x - member.pos.x, k.position.z - member.pos.z);
          if (d < bestD) {
            bestD = d;
            best = k;
          }
        }
        goalPos = best.position;
      } else {
        goalPos = this.levels.getExitPosition();
      }
    } else if (this.levels.isLevel1MultiStoryParking) {
      // 1.6 Level 1 Stage 3（地下3階立体駐車場）＆ Stage 4（停電2階建て駐車場）
      const targetPos =
        this.levels.randomDoors.length > 0
          ? (this.levels.randomDoors.find((d) => !d.tried) ?? this.levels.randomDoors.find((d) => d.isRealExit))?.position ??
            this.levels.getExitPosition()
          : this.levels.getExitPosition();
      const curFloor = Math.round(member.pos.y / 4.2);
      const targetFloor = Math.round(Math.max(0, targetPos.y - 0.5) / 4.2);
      if (curFloor < targetFloor) {
        // 上の階へ行くため、まずスロープ入口の正面に立ってから真っ直ぐ登る（横の壁・ガードレールに突っ込まない！）
        if (curFloor === 0) {
          const insideEastRamp = member.pos.x >= 17.5 && member.pos.x <= 24.5 && member.pos.z >= -13.5 && member.pos.z <= 15.5;
          const atEastEntrance = Math.hypot(member.pos.x - 21, member.pos.z - -13) < 2.2;
          goalPos = insideEastRamp || atEastEntrance ? new THREE.Vector3(21, 4.2, 16.5) : new THREE.Vector3(21, 0, -13);
        } else {
          const insideWestRamp = member.pos.x >= -24.5 && member.pos.x <= -17.5 && member.pos.z >= -13.5 && member.pos.z <= 15.5;
          const atWestEntrance = Math.hypot(member.pos.x - -21, member.pos.z - 16.5) < 2.2;
          goalPos = insideWestRamp || atWestEntrance ? new THREE.Vector3(-21, 8.4, -13) : new THREE.Vector3(-21, 4.2, 16.5);
        }
      } else if (curFloor > targetFloor) {
        // 下の階へ降りる時も、スロープ入口の正面から真っ直ぐ降りる
        if (curFloor === 2) {
          const insideWestRamp = member.pos.x >= -24.5 && member.pos.x <= -17.5 && member.pos.z >= -13.5 && member.pos.z <= 15.5;
          const atWestTop = Math.hypot(member.pos.x - -21, member.pos.z - -13) < 2.2;
          goalPos = insideWestRamp || atWestTop ? new THREE.Vector3(-21, 4.2, 16.5) : new THREE.Vector3(-21, 8.4, -13);
        } else {
          const insideEastRamp = member.pos.x >= 17.5 && member.pos.x <= 24.5 && member.pos.z >= -13.5 && member.pos.z <= 15.5;
          const atEastTop = Math.hypot(member.pos.x - 21, member.pos.z - 16.5) < 2.2;
          goalPos = insideEastRamp || atEastTop ? new THREE.Vector3(21, 0, -13) : new THREE.Vector3(21, 4.2, 16.5);
        }
      } else {
        goalPos = this.routeThroughShelterDoors(member.pos, targetPos);
      }
      this.menuLockedGoalPos = targetPos.clone();
      member.target.set(goalPos.x, goalPos.y, goalPos.z);
      return;
    } else if (this.levels.breakerPanels.some((b) => !b.fixed)) {
      // 2. 未修理のブレーカー（Level 3）
      let best = this.levels.breakerPanels.find((b) => !b.fixed)!;
      let bestD = Infinity;
      for (const b of this.levels.breakerPanels) {
        if (b.fixed) continue;
        const d = Math.hypot(b.position.x - member.pos.x, b.position.z - member.pos.z);
        if (d < bestD) {
          bestD = d;
          best = b;
        }
      }
      goalPos = best.position;
    } else {
      // 3. 出口（解錠済みまたはキーパッド位置）。Level 0 はワープ壁（そこに飛ぶところ）もゴールと同じ目的地候補として一番近い方へ向かう！
      const candidates: THREE.Vector3[] = [this.levels.getExitPosition()];
      if (this.levels.levelId === 'level-0') {
        candidates.push(...this.levels.getLevel0WarpWallPositions());
      }
      let bestGoal = candidates[0];
      let bestD = Infinity;
      for (const c of candidates) {
        const d = Math.hypot(c.x - member.pos.x, c.z - member.pos.z);
        if (d < bestD) {
          bestD = d;
          bestGoal = c;
        }
      }
      goalPos = bestGoal;
    }

    this.menuLockedGoalPos = goalPos.clone();

    // Level 2（一直線配管）・Level 7（海）・Level 1 Stage 2（オープン駐車場）は迷路グリッドではないため直接目標へ進む
    // ただし安全地帯（小部屋）内の鍵やゴール扉へ行く時は必ず扉を経由する！
    if (
      this.levels.isLevel2Corridor ||
      Boolean(this.levels.level7) ||
      this.levels.isLevel1Stage2Parking
    ) {
      const routed = this.levels.isLevel1Stage2Parking
        ? this.routeThroughShelterDoors(member.pos, goalPos)
        : goalPos;
      member.target.set(routed.x, 0, routed.z);
      return;
    }

    const nextCell = this.findNextGridStepBFS(member.pos, goalPos);
    if (nextCell) {
      const cur = this.levels.worldToGrid(member.pos.x, member.pos.z);
      // すでにゴールの手前セル（ノークリップ壁やエレベーター扉の目の前）に到達していたら、壁・扉の中（goalPos）へ直接踏み込む！
      if (nextCell.gx === cur.gx && nextCell.gz === cur.gz) {
        member.target.set(goalPos.x, 0, goalPos.z);
        return;
      }
      member.lastGrid = cur;
      const w = this.levels.gridToWorld(nextCell.gx, nextCell.gz, 0);
      member.target.set(w.x, 0, w.z);
      return;
    }

    // BFSで見つからない場合のみ隣接セルへフォールバック
    this.pickNextMenuExplorerTarget(member);
  }

  private updateMenuExplorerMovie(dt: number): void {
    if (!this.menuExplorerInitialized) {
      this.initMenuMovieStage(this.menuStageIndex);
    }
    this.menuStageTimer += dt;
    this.menuPovCycleTimer += dt;
    if (this.menuLightCullTimer > 0) {
      this.menuLightCullTimer = Math.max(0, this.menuLightCullTimer - dt);
    }
    if (this.menuAllyBfsTimer > 0) {
      this.menuAllyBfsTimer = Math.max(0, this.menuAllyBfsTimer - dt);
    }
    const canRunAllyBfs = this.menuAllyBfsTimer <= 0;
    if (canRunAllyBfs) {
      this.menuAllyBfsTimer = 0.45;
    }
    if (this.menuStatusHoldTimer > 0) {
      this.menuStatusHoldTimer = Math.max(0, this.menuStatusHoldTimer - dt);
    }
    if (this.menuPanicSpokenCooldown > 0) {
      this.menuPanicSpokenCooldown = Math.max(0, this.menuPanicSpokenCooldown - dt);
    }
    if (this.menuCaughtCooldown > 0) {
      this.menuCaughtCooldown = Math.max(0, this.menuCaughtCooldown - dt);
    }
    if (this.menuItemUseCooldown > 0) {
      this.menuItemUseCooldown = Math.max(0, this.menuItemUseCooldown - dt);
    }
    if (this.menuSafeRestCooldown > 0) {
      this.menuSafeRestCooldown = Math.max(0, this.menuSafeRestCooldown - dt);
    }
    if (this.menuSafeRestTimer > 0) {
      this.menuSafeRestTimer = Math.max(0, this.menuSafeRestTimer - dt);
    }
    if (this.menuCloserTargetCheckTimer > 0) {
      this.menuCloserTargetCheckTimer = Math.max(0, this.menuCloserTargetCheckTimer - dt);
    }
    if (this.menuGoalSwitchCooldown > 0) {
      this.menuGoalSwitchCooldown = Math.max(0, this.menuGoalSwitchCooldown - dt);
    }
    if (this.menuSplitExploreCooldown > 0) {
      this.menuSplitExploreCooldown = Math.max(0, this.menuSplitExploreCooldown - dt);
    }
    if (this.menuSplitExploreTimer > 0) {
      this.menuSplitExploreTimer = Math.max(0, this.menuSplitExploreTimer - dt);
      if (this.menuSplitExploreTimer <= 0) {
        this.startMenuConversation(
          [
            { speaker: 'Hazmat-1', text: 'よし、手分け探索はここまで！いったんみんな合流しよう！', tone: 'normal', emotion: 'calm' },
          ],
          false,
          false,
        );
      }
    }

    // シネマティック「始まりムービー (intro)」＆「終わりの大喜びムービー (outro)」の専用演出！
    if (this.menuMoviePhase === 'intro' || this.menuMoviePhase === 'outro') {
      this.menuMoviePhaseTimer -= dt;
      const leader = this.menuExplorers[0];
      if (leader) {
        this.menuExplorers.forEach((m, idx) => {
          m.group.visible = true;
          const r = m.rig;
          if (r.reviveHalo) r.reviveHalo.visible = false;
          if (r.drinkBottle) r.drinkBottle.visible = false;
          if (r.medkitBox) r.medkitBox.visible = false;
          if (r.playPad) r.playPad.visible = false;

          if (this.menuMoviePhase === 'intro') {
            // 始まりムービー：前半はしゃがみからゆっくり立ち上がって周囲確認→後半は拳を突き上げて気合入れ！
            const prog = 1 - Math.max(0, this.menuMoviePhaseTimer) / 6.2;
            const standT = Math.min(1, prog / 0.38);
            m.group.position.copy(m.pos);
            m.group.rotation.y = m.yaw;
            r.bodyPivot.position.y = 0.52 + standT * 0.34;
            r.bodyPivot.rotation.set(-0.45 * (1 - standT), 0, 0);
            r.leftLeg.rotation.x = 0.9 * (1 - standT);
            r.rightLeg.rotation.x = 0.9 * (1 - standT);
            r.leftShin.rotation.x = -1.5 * (1 - standT);
            r.rightShin.rotation.x = -1.5 * (1 - standT);
            if (prog > 0.58) {
              // 気合入れガッツポーズ！
              const cheer = Math.abs(Math.sin(this.elapsed * 9 + idx)) * 0.22;
              r.bodyPivot.position.y = 0.86 + cheer;
              r.leftArm.rotation.x = 2.45 + Math.sin(this.elapsed * 10 + idx) * 0.2;
              r.leftArm.rotation.z = -0.25;
              r.leftForearm.rotation.x = 0.2;
              r.rightArm.rotation.x = 0.45;
              r.rightForearm.rotation.x = 1.1;
              r.headGroup.rotation.set(-0.15, Math.sin(this.elapsed * 3 + idx) * 0.25, 0);
            } else {
              // キョロキョロ周囲を見回す
              r.leftArm.rotation.x = 0.3;
              r.leftArm.rotation.z = 0;
              r.leftForearm.rotation.x = 0.4;
              r.rightArm.rotation.x = 0.4;
              r.rightForearm.rotation.x = 1.1;
              r.headGroup.rotation.set(0, Math.sin(this.elapsed * 3.8 + idx * 1.3) * 0.72, 0);
            }
          } else {
            // 終わりのムービー：3人が「やったー！！」と両手バンザイ＆ぴょんぴょんジャンプで大喜び！！
            const jump = Math.abs(Math.sin(this.elapsed * 8.5 + idx * 0.8)) * 0.45;
            const wave = Math.sin(this.elapsed * 12 + idx) * 0.28;
            m.group.position.set(m.pos.x, m.pos.y + jump, m.pos.z);
            m.group.rotation.y = Math.sin(this.elapsed * 2.5 + idx) * 0.2;
            r.bodyPivot.position.y = 0.86;
            r.bodyPivot.rotation.set(-0.08, 0, Math.sin(this.elapsed * 7 + idx) * 0.08);
            r.leftLeg.rotation.x = jump > 0.15 ? 0.35 : 0;
            r.rightLeg.rotation.x = jump > 0.15 ? -0.25 : 0;
            r.leftShin.rotation.x = jump > 0.15 ? -0.55 : 0;
            r.rightShin.rotation.x = jump > 0.15 ? -0.45 : 0;
            r.leftArm.rotation.x = 2.7 + wave;
            r.leftArm.rotation.z = -0.35;
            r.leftForearm.rotation.x = 0.15;
            r.rightArm.rotation.x = 2.7 - wave;
            r.rightArm.rotation.z = 0.35;
            r.rightForearm.rotation.x = 0.15;
            r.headGroup.rotation.set(-0.2 + Math.sin(this.elapsed * 9) * 0.12, Math.sin(this.elapsed * 4 + idx) * 0.25, 0);
          }
        });

        // シネマティックカメラ（ゆっくり回り込む映画風アングル）
        const angle = this.elapsed * (this.menuMoviePhase === 'outro' ? 0.45 : 0.32);
        const radius = this.menuMoviePhase === 'outro' ? 4.8 : 5.8;
        const camH = this.menuMoviePhase === 'outro' ? 2.15 : 2.9;
        this.camera.position.set(
          leader.pos.x + Math.sin(angle) * radius,
          leader.pos.y + camH,
          leader.pos.z + Math.cos(angle) * radius,
        );
        this.camera.lookAt(leader.pos.x, leader.pos.y + 1.15, leader.pos.z);
        this.mainMenu.setMovieStatus(this.menuStatusBanner);
        this.mainMenu.setMoviePovMode(false, 100, 100);
        if (this.menuLightCullTimer <= 0) {
          this.menuLightCullTimer = 0.2;
          this.levels.updateLightCulling(this.menuLeaderWorld, 0.2);
        }
      }

      if (this.menuMoviePhaseTimer <= 0) {
        if (this.menuMoviePhase === 'intro') {
          this.menuMoviePhase = 'explore';
        } else {
          // 終わりのムービー終了後、また最初から（オープニングムービー）ループ！
          this.menuMoviePhase = 'intro';
          this.menuLevel1Stage = 1;
          this.menuExplorerInitialized = false;
          this.initMenuMovieStage(0);
        }
      }
      return;
    }

    // ステージ遷移待ち中（「突入するぞ！」や褒め言葉を言い切ってから次のステージへ切り替える！）
    if (this.menuStageTransitionPending) {
      this.menuStageTransitionTimer -= dt;
      const finishedSaying = !this.audio.isRadioSpeaking() && this.menuConversationQueue.length === 0;
      if ((this.menuStageTransitionTimer <= 0 && finishedSaying) || this.menuStageTransitionTimer <= -3.0) {
        this.menuStageTransitionPending = false;
        this.advanceMenuMovieStage();
        return;
      }
    }

    // 時々3人の誰かの性格が自然に変化する！
    this.menuPersonalityShiftTimer -= dt;
    if (this.menuPersonalityShiftTimer <= 0 && !this.menuConversationActive) {
      this.menuPersonalityShiftTimer = 20 + Math.random() * 14;
      const shifted = this.shiftRandomMemberPersonality();
      if (shifted) {
        const mate = this.menuExplorers.find((m) => m.name !== shifted.memberName)?.name ?? 'Hazmat-1';
        const reactMap: Record<typeof shifted.newPersonality, string> = {
          calm: 'おお、頼もしいじゃん！じゃあリード頼んだぞ',
          scared: 'えっ、急にどうしたのｗ 大丈夫、みんな一緒にいるから！',
          slang: '急なノリの良さで草ｗ でもそのテンション助かるわ',
          hot: 'うおっ、急に熱血になったな！その意気だぜ！',
          curious: '確かに言われてみると気になるね…探索しながら調べてみよっか',
        };
        this.startMenuConversation(
          [
            { speaker: shifted.memberName, text: shifted.line, tone: 'normal', emotion: shifted.emotion },
            { speaker: mate, text: reactMap[shifted.newPersonality], tone: 'normal', emotion: 'normal' },
          ],
          true,
          false,
        );
      }
    }

    // 会話（掛け合い）の進行：実際の音声が喋り終わるまで絶対に次のテキストへ進まず、声と画面を100%同期させる！
    if (this.menuConversationActive) {
      this.menuNextTurnTimer -= dt;
      this.menuSpeechHardTimeout = Math.max(0, this.menuSpeechHardTimeout - dt);
      const stillSpeaking = this.audio.isRadioSpeaking() && this.menuSpeechHardTimeout > 0;
      if (this.menuNextTurnTimer <= 0 && !stillSpeaking) {
        if (this.menuConversationIsChatter && this.menuConversationQueue.length >= 2 && Math.random() < 0.22) {
          const nextTopic = this.pickRandomChatterConversation();
          const pivotSpeaker = nextTopic[0]?.speaker ?? 'Hazmat-2';
          const pivotPrefix = [
            'あっ、ごめん話の途中だけど別の話していい？',
            'あ、そういえば急に思い出したんだけどさ！',
            'ちょっと話変えていい？さっき気になったことがあってさ',
          ];
          const bridge = pivotPrefix[Math.floor(Math.random() * pivotPrefix.length)];
          this.startMenuConversation(
            [{ speaker: pivotSpeaker, text: bridge, tone: 'normal', emotion: 'question' }, ...nextTopic],
            true,
            true,
          );
        } else {
          this.speakNextMenuConversationTurn(false);
        }
      }
    }

    // カメラモード（自動：俯瞰⇄1視点→2視点→3視点ローテーション ／ 手動：俯瞰・1視点・2視点・3視点）
    let nextPov = false;
    if (this.menuCamMode === 'auto') {
      const povPhase = this.menuPovCycleTimer % 13.5;
      nextPov = povPhase >= 8.0;
      if (nextPov && !this.menuIsPov && this.menuExplorers.length > 0) {
        // 自動でPOVに切り替わるたびに3人の視点を順番にローテーション！
        this.menuPovMemberIdx = (this.menuPovMemberIdx + 1) % this.menuExplorers.length;
      }
    } else if (this.menuCamMode === 'overview') {
      nextPov = false;
    } else {
      nextPov = true;
      this.menuPovMemberIdx =
        this.menuCamMode === 'p0' ? 0 : this.menuCamMode === 'p1' ? 1 : 2;
    }

    if (nextPov !== this.menuIsPov) {
      this.menuIsPov = nextPov;
      this.levels.setCeilingVisible(nextPov);
    }
    this.menuExplorers.forEach((m, i) => {
      m.group.visible = !this.menuIsPov || i !== this.menuPovMemberIdx;
    });

    const leader = this.menuExplorers[0];
    if (!leader) return;

    // 1. 実際のプレイと同じ攻略ギミックの達成チェック！（別れて探索中の仲間2人も発見・修理・クリア可能！）
    // (a) Level 1 Stage 1 の色紙発見（赤色・青色・黄色・緑色を違和感なく先に言う！）
    for (const clue of this.levels.colorClues) {
      if (clue.discovered) continue;
      const finder = this.menuExplorers.find(
        (m) => m.downedTimer <= 0 && Math.hypot(m.pos.x - clue.position.x, m.pos.z - clue.position.z) < 2.4,
      );
      if (finder) {
        clue.discovered = true;
        const foundCount = this.levels.colorClues.filter((c) => c.discovered).length;
        const colJp: Record<string, string> = { red: '赤色', blue: '青色', yellow: '黄色', green: '緑色' };
        const colWord = colJp[clue.color] ?? clue.color;
        this.menuStatusBanner = `📝 ${finder.name} が${colWord}の色紙（${clue.order}番）を発見！（${foundCount}/4）`;
        this.menuStatusHoldTimer = 2.6;
        const buddy = this.menuExplorers.find((o) => o !== finder)?.name ?? 'Hazmat-2';
        this.startMenuConversation(
          [
            {
              speaker: finder.name,
              text: `おっ、${colWord}の色紙みっけ！番号は${clue.order}番だよ！`,
              tone: 'item',
              emotion: 'excited',
            },
            {
              speaker: buddy,
              text:
                foundCount >= 4
                  ? 'やったー！4枚全部揃ったね！エレベ横のパスポ入力しに行こっ！'
                  : `りょ！${colWord}が${clue.order}番ね！あと${4 - foundCount}枚、どんどん探そうぜ！`,
              tone: 'normal',
              emotion: 'excited',
            },
          ],
          false,
          true,
        );
        this.menuLockedGoalPos = null;
        this.pickMenuObjectiveTarget(leader, null);
        break;
      }
    }

    // (b) 色紙4枚揃った状態で出口横のキーパッドへ到達 → 色パスワード解錠！
    const exitPos = this.levels.getExitPosition();
    const distToExit = Math.hypot(leader.pos.x - exitPos.x, leader.pos.z - exitPos.z);
    if (
      this.levels.exitLocked &&
      this.levels.colorClues.length > 0 &&
      this.levels.colorClues.every((c) => c.discovered) &&
      distToExit < 3.6
    ) {
      this.levels.unlockExit();
      this.menuStatusBanner = `🔓 色パスワード解除成功！エレベーターが開いた！`;
      this.menuStatusHoldTimer = 2.6;
      this.startMenuConversation(
        [
          { speaker: 'Hazmat-1', text: 'パスポ入力完了！よし、エレベの扉が開いたぞ！', tone: 'item', emotion: 'excited' },
          { speaker: 'Hazmat-3', text: 'ナイス攻略！全員で中に入ろうぜ！', tone: 'normal', emotion: 'excited' },
        ],
        false,
        true,
      );
    }

    // (c) Level 3 のブレーカー修理！（別れて探索中の仲間も修理できる！）
    for (const panel of this.levels.breakerPanels) {
      if (panel.fixed) continue;
      const fixer = this.menuExplorers.find(
        (m) => m.downedTimer <= 0 && Math.hypot(m.pos.x - panel.position.x, m.pos.z - panel.position.z) < 2.4,
      );
      if (fixer) {
        const unlocked = this.levels.fixBreakerPanel(panel);
        const total = this.levels.breakerPanels.length;
        const fixed = this.levels.level3BreakersFixed;
        this.menuStatusBanner = unlocked
          ? `⚡ ${fixer.name} が全ブレーカー修理完了！エレベーター解錠！`
          : `🔧 ${fixer.name} がブレーカー修理完了！（${fixed}/${total}）`;
        this.menuStatusHoldTimer = 2.6;
        const buddy = this.menuExplorers.find((o) => o !== fixer)?.name ?? 'Hazmat-2';
        this.startMenuConversation(
          [
            {
              speaker: fixer.name,
              text: unlocked
                ? '最後のブレーカー直したぞ！これでエレベが開いたはずだ！'
                : `ブレーカー修理完了！（${fixed}/${total}）あと${total - fixed}個だな`,
              tone: 'item',
              emotion: unlocked ? 'excited' : 'calm',
            },
            {
              speaker: buddy,
              text: unlocked
                ? 'うわやったー！ハウンドに気をつけて出口へ急ごう！'
                : 'ナイス！じゃあ次のブレーカー向かおっか！',
              tone: 'normal',
              emotion: 'excited',
            },
          ],
          false,
          true,
        );
        this.pickMenuObjectiveTarget(leader, null);
        break;
      }
    }

    // (b-2) Level 1 Stage 2（鍵集め駐車場）：鍵を4つ集めて出口付近へ来たら4鍵穴扉を解錠！
    if (
      this.levels.isLevel1Stage2Parking &&
      this.levels.exitLocked &&
      this.levels.pickups.every((p) => p.kind !== 'key') &&
      distToExit < 4.5
    ) {
      this.levels.unlockExit();
      this.menuStatusBanner = `🔓 鍵を4つ全部差し込んだ！中央の扉が開いた！`;
      this.menuStatusHoldTimer = 2.6;
      this.startMenuConversation(
        [
          { speaker: 'Hazmat-1', text: 'よし、4つの鍵を全部差し込んだぞ！扉が開いた！', tone: 'item', emotion: 'excited' },
          { speaker: 'Hazmat-3', text: 'ナイス！このまま次の地下立体駐車場へ進もうぜ！', tone: 'normal', emotion: 'excited' },
        ],
        false,
        true,
      );
    }

    // (b-3) Level 1 Stage 4（停電2階建て駐車場）：安全地帯の扉を順番に調べて当たり扉を見つけたら次階層へ！
    if (
      !this.menuStageTransitionPending &&
      this.levels.isLevel1MultiStoryParking &&
      this.levels.randomDoors.length > 0
    ) {
      for (const d of this.levels.randomDoors) {
        if (d.tried && !d.isRealExit) continue;
        const finder = this.menuExplorers.find(
          (m) =>
            m.downedTimer <= 0 &&
            Math.abs(m.pos.y - Math.max(0, d.position.y - 1.3)) <= 2.4 &&
            Math.hypot(m.pos.x - d.position.x, m.pos.z - d.position.z) < 2.6,
        );
        if (finder) {
          d.tried = true;
          if (d.isRealExit) {
            this.triggerMenuStageClear(finder.name, '当たり扉みっけ！！ Level 2 への入口が開いたぞ！！');
            break;
          } else {
            this.menuStatusBanner = `🚪 ハズレ扉だった…別の安全地帯の扉を探し中！`;
            this.menuStatusHoldTimer = 2.0;
            this.pickMenuObjectiveTarget(leader, null);
          }
          break;
        }
      }
    }

    // (c-2) Level 0 のワープ壁（ゴールへ飛ぶところ）に入ったら、実際のプレイと同じようにゴール部屋へワープ！
    if (this.levels.levelId === 'level-0' && this.levels.isInsideWarpNoclipPocket(leader.pos)) {
      const pocket = this.levels.getNoclipPocketEntry();
      if (pocket) {
        this.menuExplorers.forEach((m, idx) => {
          m.pos.set(pocket.pos.x, 0, pocket.pos.z);
          m.yaw = pocket.yaw;
          if (idx === 0) m.target.copy(this.levels.getExitPosition());
        });
        this.menuLeaderTrail = [new THREE.Vector3(pocket.pos.x, 0, pocket.pos.z)];
        this.menuStatusBanner = `🌀 バグった壁をノークリップで突き抜けた！ゴールへワープ！`;
        this.menuStatusHoldTimer = 2.6;
        this.startMenuConversation(
          [
            { speaker: leader.name, text: 'うわっ、壁すり抜けてゴールの目の前にワープしたぞ！！', tone: 'item', emotion: 'excited' },
            { speaker: 'Hazmat-2', text: 'ナイスショートカット！そのままゴール飛び込もう！！', tone: 'normal', emotion: 'excited' },
          ],
          false,
          false,
        );
      }
    }

    // (d) 出口が解錠済みで、実際に歩いて出口に到達したら「突入するぞ！」（別れて探索中なら褒め言葉！）を言い切ってから次ステージへ！
    if (
      !this.menuStageTransitionPending &&
      !this.levels.exitLocked &&
      !(this.levels.isLevel1MultiStoryParking && this.levels.randomDoors.length > 0)
    ) {
      const reacher = this.menuExplorers.find(
        (m) =>
          m.downedTimer <= 0 &&
          (Math.hypot(m.pos.x - exitPos.x, m.pos.z - exitPos.z) < 2.4 ||
            this.levels.isNearExit(new THREE.Vector3(m.pos.x, m.pos.y + 1.6, m.pos.z))),
      );
      if (reacher) {
        this.triggerMenuStageClear(reacher.name, 'やった、出口にたどり着いたよ！ちゃんとクリアできたね！');
      }
    }

    // (e) 攻略の進み具合（フロア移動・50%突破・出口間近）に合わせて自動で話を進める！
    const stageProg = this.getMenuStageProgress(leader.pos);
    if (this.levels.isLevel1MultiStoryParking) {
      const curFloor = Math.round(leader.pos.y / 4.2);
      if (curFloor !== this.menuLastAnnouncedFloor) {
        const wentUp = curFloor > this.menuLastAnnouncedFloor;
        this.menuLastAnnouncedFloor = curFloor;
        this.startMenuConversation(
          [
            {
              speaker: leader.name,
              text: wentUp
                ? `よし、スロープ登って上のフロア（${curFloor + 1}層目）に着いたぞ！`
                : `スロープ降りて下のフロア（${curFloor + 1}層目）に移動したぞ！`,
              tone: 'item',
              emotion: 'excited',
            },
            {
              speaker: 'Hazmat-2',
              text: 'おおっ、順調に進んでるね！このまま目標探そう！',
              tone: 'normal',
              emotion: 'excited',
            },
          ],
          false,
          false,
        );
      }
    }
    if (!this.menuSpokenMidpoint && stageProg.ratio >= 0.5 && stageProg.ratio < 0.82 && !this.menuConversationActive) {
      this.menuSpokenMidpoint = true;
      this.startMenuConversation(this.pickProgressSyncedConversation(leader.pos, 'mid'), true, false);
    } else if (
      !this.menuSpokenNearExit &&
      !this.levels.exitLocked &&
      stageProg.distToExit < 12.0 &&
      stageProg.distToExit > 2.8 &&
      !this.menuConversationActive
    ) {
      this.menuSpokenNearExit = true;
      this.startMenuConversation(this.pickProgressSyncedConversation(leader.pos, 'late'), false, false);
    }

    // 2. 敵のAI＆アニメーションを更新し、最も近い敵の位置を把握
    this.menuLeaderWorld.set(leader.pos.x, leader.pos.y + 1.6, leader.pos.z);
    const enemyRes = this.enemies.update(dt, this.elapsed, this.menuLeaderWorld, this.levels, {
      flashlightOn: true,
      playerYaw: leader.yaw,
    });

    let nearestEnemyPos: THREE.Vector3 | null = null;
    let nearestEnemyDist = Infinity;
    for (const en of this.enemies.enemies) {
      const d = Math.hypot(en.position.x - leader.pos.x, en.position.z - leader.pos.z);
      if (d < nearestEnemyDist) {
        nearestEnemyDist = d;
        nearestEnemyPos = en.position;
      }
    }

    // 3. 敵に襲われたら、絶対に敵へ突き進まず反対方向へ全力逃走！（休憩中も即中断）
    const underThreat = Boolean(nearestEnemyPos && (enemyRes.isChasing || nearestEnemyDist < 8.5));
    if (underThreat && this.menuSafeRestTimer > 0) {
      this.menuSafeRestTimer = 0;
      for (const m of this.menuExplorers) {
        if (m.itemUseAnimKind === 'organize' || m.itemUseAnimKind === 'play') {
          m.itemUseAnimTimer = 0;
          m.itemUseAnimKind = 'none';
        }
      }
    }

    // 3.2 最初に決めた最終目的地（menuLockedGoalPos）へ向かっている途中で、同じ種類の「明らかに近い目標」が見つかった時だけ切り替え（5秒クールダウンで無限ループ防止！）
    if (
      !underThreat &&
      this.menuSafeRestTimer <= 0 &&
      this.menuCloserTargetCheckTimer <= 0 &&
      this.menuGoalSwitchCooldown <= 0 &&
      this.menuLockedGoalPos
    ) {
      this.menuCloserTargetCheckTimer = 0.8;
      const curFinalDist = Math.hypot(
        this.menuLockedGoalPos.x - leader.pos.x,
        this.menuLockedGoalPos.z - leader.pos.z,
      );
      let switchedLabel: string | null = null;
      let betterPos: THREE.Vector3 | null = null;

      if (this.levels.colorClues.some((c) => !c.discovered)) {
        for (const c of this.levels.colorClues) {
          if (c.discovered) continue;
          const d = Math.hypot(c.position.x - leader.pos.x, c.position.z - leader.pos.z);
          if (d < 8.5 && d + 3.5 < curFinalDist) {
            betterPos = c.position;
            switchedLabel = 'もっと近い色紙';
            break;
          }
        }
      } else if (this.levels.isLevel1Stage2Parking && this.levels.exitLocked) {
        for (const k of this.levels.pickups) {
          if (k.kind !== 'key') continue;
          const d = Math.hypot(k.position.x - leader.pos.x, k.position.z - leader.pos.z);
          if (d < 10.5 && d + 3.5 < curFinalDist) {
            betterPos = k.position;
            switchedLabel = 'もっと近い鍵';
            break;
          }
        }
      } else if (this.levels.breakerPanels.some((b) => !b.fixed)) {
        for (const b of this.levels.breakerPanels) {
          if (b.fixed) continue;
          const d = Math.hypot(b.position.x - leader.pos.x, b.position.z - leader.pos.z);
          if (d < 9.5 && d + 3.5 < curFinalDist) {
            betterPos = b.position;
            switchedLabel = '近くのブレーカー';
            break;
          }
        }
      } else if (this.levels.isLevel1MultiStoryParking && this.levels.randomDoors.length > 0) {
        for (const dDoor of this.levels.randomDoors) {
          if (dDoor.tried) continue;
          if (Math.abs(leader.pos.y - Math.max(0, dDoor.position.y - 1.3)) > 2.4) continue;
          const d = Math.hypot(dDoor.position.x - leader.pos.x, dDoor.position.z - leader.pos.z);
          if (d < 9.5 && d + 3.5 < curFinalDist) {
            betterPos = dDoor.position;
            switchedLabel = '手前の扉';
            break;
          }
        }
      } else if (!this.levels.exitLocked) {
        const altExits = [
          ...this.levels.extraExitPositions,
          ...(this.levels.levelId === 'level-0' ? this.levels.getLevel0WarpWallPositions() : []),
        ];
        for (const ex of altExits) {
          const d = Math.hypot(ex.x - leader.pos.x, ex.z - leader.pos.z);
          if (d < 9.5 && d + 3.5 < curFinalDist) {
            betterPos = ex;
            switchedLabel = this.levels.levelId === 'level-0' ? 'ゴールへ飛べる壁' : '別の出口';
            break;
          }
        }
      }

      if (betterPos && switchedLabel) {
        this.menuLockedGoalPos = betterPos.clone();
        this.menuGoalSwitchCooldown = 5.0;
        const step =
          this.levels.isLevel1Stage2Parking || this.levels.isLevel1MultiStoryParking
            ? null
            : this.findNextGridStepBFS(leader.pos, betterPos);
        if (step) {
          const w = this.levels.gridToWorld(step.gx, step.gz, 0);
          leader.target.set(w.x, leader.pos.y, w.z);
        } else {
          const routed = this.routeThroughShelterDoors(leader.pos, betterPos);
          leader.target.set(routed.x, leader.pos.y, routed.z);
        }
        this.menuStatusBanner = `👀 途中で${switchedLabel}を発見！そっちへルート変更！`;
        this.menuStatusHoldTimer = 2.0;
      }
    }

    // 3.3 スタック／無限ループ自動脱出（休憩中でもダウン中でもないのに壁・柱で引っかかったら即迂回！）
    if (this.menuSafeRestTimer <= 0 && leader.downedTimer <= 0) {
      this.menuStuckCheckTimer -= dt;
      if (this.menuStuckCheckTimer <= 0) {
        this.menuStuckCheckTimer = 1.6;
        const moved = Math.hypot(
          leader.pos.x - this.menuStuckLastPos.x,
          leader.pos.z - this.menuStuckLastPos.z,
        );
        this.menuStuckLastPos.copy(leader.pos);
        if (moved < 0.55) {
          if (this.levels.isLevel1Stage2Parking || this.levels.isLevel1MultiStoryParking) {
            // オープン駐車場で柱や安全地帯壁に引っかかったら、進行方向に対して90°横へ回り込む！
            const dx = leader.target.x - leader.pos.x;
            const dz = leader.target.z - leader.pos.z;
            const len = Math.hypot(dx, dz) || 1;
            const side = Math.random() < 0.5 ? 1 : -1;
            leader.target.set(
              leader.pos.x + (-dz / len) * 3.8 * side,
              leader.pos.y,
              leader.pos.z + (dx / len) * 3.8 * side,
            );
          } else {
            // 迷路グリッドで引っかかったら、現在のグリッド中心に戻しつつBFS経路を再計算！
            const curG = this.levels.worldToGrid(leader.pos.x, leader.pos.z);
            if (this.levels.isWalkableGrid(curG.gx, curG.gz)) {
              const center = this.levels.gridToWorld(curG.gx, curG.gz, 0);
              leader.pos.x += (center.x - leader.pos.x) * 0.65;
              leader.pos.z += (center.z - leader.pos.z) * 0.65;
            }
            this.pickMenuObjectiveTarget(leader, underThreat ? nearestEnemyPos : null);
          }
        }
      }
    }

    // 3.4 時々「手分けして別れて探索する」モードを発動！（敵が近くになく安全な時）
    if (
      !underThreat &&
      !this.menuStageTransitionPending &&
      this.menuSafeRestTimer <= 0 &&
      this.menuSplitExploreTimer <= 0 &&
      this.menuSplitExploreCooldown <= 0 &&
      !this.levels.isLevel2Corridor &&
      this.menuExplorers.every((m) => m.downedTimer <= 0)
    ) {
      this.menuSplitExploreTimer = 15.0;
      this.menuSplitExploreCooldown = 34 + Math.random() * 16;
      this.menuStatusBanner = `🔀 3人が別れて手分け探索を開始！`;
      this.menuStatusHoldTimer = 2.8;
      this.startMenuConversation(
        [
          { speaker: 'Hazmat-1', text: 'よし、効率よく行くために少し別れて手分け探索しようぜ！', tone: 'item', emotion: 'excited' },
          { speaker: 'Hazmat-2', text: 'りょ！こっち側を調べてくるね、何か見つけたらすぐ呼ぶよ！', tone: 'normal', emotion: 'excited' },
          { speaker: 'Hazmat-3', text: '俺も別ルート探ってくるわ！出口見つけたら褒めてくれよな！', tone: 'normal', emotion: 'excited' },
        ],
        false,
        false,
      );
    }

    // 3.5 安全地帯（シェルター内・または敵のいない安全エリア）で時々「🎒カバン整理 ＆ 🎮遊ぶ」タイム！
    if (
      !underThreat &&
      this.menuSafeRestTimer <= 0 &&
      this.menuSafeRestCooldown <= 0 &&
      this.menuExplorers.every((m) => m.downedTimer <= 0)
    ) {
      const inShelter = this.levels.shelterRooms.some(
        (s) =>
          Math.abs(leader.pos.y - Math.max(0, s.center.y - 1.3)) < 2.4 &&
          Math.hypot(leader.pos.x - s.center.x, leader.pos.z - s.center.z) < 4.8,
      );
      const isSafeMoment = inShelter || this.enemies.enemies.length === 0 || nearestEnemyDist > 16;
      if (isSafeMoment) {
        this.menuSafeRestTimer = 6.8;
        this.menuSafeRestCooldown = 26 + Math.random() * 14;
        // 3人それぞれが「カバン整理」「遊ぶ（クレーン・育成・プッシャー）」「見張り／整理」をする！
        if (this.menuExplorers[0]) {
          this.menuExplorers[0].itemUseAnimTimer = 6.8;
          this.menuExplorers[0].itemUseAnimKind = 'organize';
        }
        if (this.menuExplorers[1]) {
          this.menuExplorers[1].itemUseAnimTimer = 6.8;
          this.menuExplorers[1].itemUseAnimKind = 'play';
        }
        if (this.menuExplorers[2]) {
          this.menuExplorers[2].itemUseAnimTimer = 6.8;
          this.menuExplorers[2].itemUseAnimKind = Math.random() < 0.5 ? 'play' : 'organize';
        }
        this.menuStatusBanner = `🏠 安全地帯で小休止中：🎒 カバン＆かご整理 ＆ 🎮 遊ぶ（育成・クレーン・プッシャー）`;
        this.menuStatusHoldTimer = 6.5;
        const restConvos: Array<
          Array<{
            speaker: string;
            text: string;
            tone: 'normal' | 'alert' | 'item';
            emotion?: 'normal' | 'question' | 'scared' | 'excited' | 'calm' | 'alert';
          }>
        > = [
          [
            { speaker: 'Hazmat-1', text: 'ここ安全地帯だし、ちょっとカバンとかご整理してくか！', tone: 'item', emotion: 'calm' },
            { speaker: 'Hazmat-2', text: 'あっ、じゃあその間にちょっとだけ「遊ぶ」でクレーンと育成見よっかな〜', tone: 'normal', emotion: 'excited' },
            { speaker: 'Hazmat-3', text: 'おっ、エンティティ冒険から帰ってきてない？ 俺もプッシャーちょっと回そ！', tone: 'normal', emotion: 'excited' },
          ],
          [
            { speaker: 'Hazmat-2', text: 'ふぅ〜一休み！今のうちに電池ケースと筆箱にアイテム詰め替えよっ', tone: 'item', emotion: 'normal' },
            { speaker: 'Hazmat-3', text: '俺は料理開発室で倒した敵を特料にしてもらうわ！安全性に問題ないし！', tone: 'normal', emotion: 'excited' },
            { speaker: 'Hazmat-1', text: 'りょ、整理終わったらすぐ攻略再開するから準備しとけよ〜', tone: 'normal', emotion: 'calm' },
          ],
        ];
        this.startMenuConversation(
          restConvos[Math.floor(Math.random() * restConvos.length)],
          false,
          false,
        );
      }
    }
    if (underThreat && nearestEnemyPos) {
      for (const m of this.menuExplorers) {
        m.panicTimer = Math.max(m.panicTimer, 2.2);
      }
      // もし現在のターゲットが敵に近づく方向なら即座に反対側へ再設定！
      const curTargetDistToEnemy = Math.hypot(
        leader.target.x - nearestEnemyPos.x,
        leader.target.z - nearestEnemyPos.z,
      );
      if (curTargetDistToEnemy <= nearestEnemyDist + 0.5) {
        this.pickMenuFleeTarget(leader, nearestEnemyPos);
      }

      if (this.menuStatusHoldTimer <= 0) {
        this.menuStatusBanner = `⚠️ 敵に発見された！反対方向へ全力逃走中！`;
        this.menuStatusHoldTimer = 2.2;
      }
      if (this.menuPanicSpokenCooldown <= 0) {
        this.menuPanicSpokenCooldown = 7.5;
        const panicConvos: Array<
          Array<{
            speaker: string;
            text: string;
            tone: 'normal' | 'alert' | 'item';
            emotion?: 'normal' | 'question' | 'scared' | 'excited' | 'calm' | 'alert';
          }>
        > = [
          [
            { speaker: 'Hazmat-1', text: 'うわっ、前方に敵だ！！突っ込むな、逆方向へダッシュしろ！！', tone: 'alert', emotion: 'alert' },
            { speaker: 'Hazmat-2', text: 'きゃっ、マジで近いんだけど！？ 早く角曲がって撒こうよ！', tone: 'alert', emotion: 'scared' },
          ],
          [
            { speaker: 'Hazmat-2', text: 'ヤバい、見つかっちゃった！！ こっち来てない！？', tone: 'alert', emotion: 'scared' },
            { speaker: 'Hazmat-3', text: '来てる来てる！スタミナ切らすな、反対側の通路へ逃げ込むぞ！', tone: 'alert', emotion: 'alert' },
          ],
          [
            { speaker: 'Hazmat-3', text: 'エンティティ接近中！絶対そっち行くな、引き返せ！！', tone: 'alert', emotion: 'alert' },
            { speaker: 'Hazmat-1', text: 'りょ！距離を取って撒いてから攻略に戻るぞ！', tone: 'alert', emotion: 'alert' },
          ],
        ];
        this.startMenuConversation(
          panicConvos[Math.floor(Math.random() * panicConvos.length)],
          false,
          true,
        );
      }
    }

    // 誰かが敵に捕まったらうずくまり演出（連続捕まり＆全員ロックを完全防止！10秒クールダウン＆敵を遠方へ確実に追い払う）
    const anyoneDowned = this.menuExplorers.some((m) => m.downedTimer > 0);
    if (enemyRes.caughtBy) {
      this.enemies.repelEnemy(enemyRes.caughtBy, this.levels);
      // 敵を確実にチームから18m以上離れた場所へ押し戻して連続キャッチを防ぐ
      const awayX = enemyRes.caughtBy.position.x - leader.pos.x;
      const awayZ = enemyRes.caughtBy.position.z - leader.pos.z;
      const awayLen = Math.hypot(awayX, awayZ) || 1;
      if (awayLen < 16) {
        enemyRes.caughtBy.position.x = leader.pos.x + (awayX / awayLen) * 20;
        enemyRes.caughtBy.position.z = leader.pos.z + (awayZ / awayLen) * 20;
        this.levels.resolveCollision(enemyRes.caughtBy.position, 0.5);
      }

      if (this.menuCaughtCooldown <= 0 && !anyoneDowned) {
        this.menuCaughtCooldown = 11.0;
        const victim = this.menuExplorers.find((m) => m.downedTimer <= 0) ?? leader;
        victim.downedTimer = 5.2;
        this.menuStatusBanner = `🩹 ${victim.name} が敵に襲われてうずくまった！仲間が駆けつけて救助中…`;
        this.menuStatusHoldTimer = 3.2;
        const downedLines = [
          'くっ…やられた、動けない…！誰か助けて！',
          'ううっ、うずくまっちゃった！メディキット持ってない！？',
          'ごめん、捕まった…！誰かすぐ助けに来てくれ！',
        ];
        const rescueLines = [
          '今行く！メディキットで即治すから待ってて！',
          'しっかりしろ！すぐそっちに駆けつけるぞ！',
          '敵は追い払った！今すぐ治療するからな！',
        ];
        const rescuer = this.menuExplorers.find((m) => m !== victim)?.name ?? 'Hazmat-3';
        this.startMenuConversation(
          [
            { speaker: victim.name, text: downedLines[Math.floor(Math.random() * downedLines.length)], tone: 'alert', emotion: 'scared' },
            { speaker: rescuer, text: rescueLines[Math.floor(Math.random() * rescueLines.length)], tone: 'normal', emotion: 'alert' },
          ],
          false,
          true,
        );
      }
    }

    // 4. 各プレイヤーの移動・アイテム獲得＆実使用・うずくまり/歩行アニメーション
    this.menuExplorers.forEach((m, idx) => {
      if (m.panicTimer > 0) m.panicTimer = Math.max(0, m.panicTimer - dt);
      if (m.itemFlashTimer > 0) m.itemFlashTimer = Math.max(0, m.itemFlashTimer - dt);
      if (m.itemUseAnimTimer > 0) {
        m.itemUseAnimTimer = Math.max(0, m.itemUseAnimTimer - dt);
        if (m.itemUseAnimTimer <= 0) m.itemUseAnimKind = 'none';
      }
      if (m.speedBoostTimer > 0) m.speedBoostTimer = Math.max(0, m.speedBoostTimer - dt);

      // 正気度・スタミナを探索に合わせて自然に変動させ、アイテム使用トリガーにする
      m.sanity = Math.max(25, m.sanity - dt * (underThreat ? 2.4 : 0.75));
      if (m.panicTimer > 0 && m.speedBoostTimer <= 0) {
        m.stamina = Math.max(15, m.stamina - dt * 11.5);
      } else {
        m.stamina = Math.min(100, m.stamina + dt * (m.speedBoostTimer > 0 ? 22 : 5.5));
      }

      if (m.downedTimer > 0) {
        // 仲間が駆け寄ってしゃがみ込み、3D医療キット＆緑の回復リングで蘇生しているシーンをしっかり見せる！
        const healer = this.menuExplorers.find((o) => o !== m && o.downedTimer <= 0);
        if (healer) {
          healer.revivingTargetName = m.name;
          const distHealer = Math.hypot(healer.pos.x - m.pos.x, healer.pos.z - m.pos.z);
          if (distHealer < 1.7) {
            healer.itemUseAnimTimer = Math.max(healer.itemUseAnimTimer, 0.6);
            healer.itemUseAnimKind = 'heal';
            if (m.downedTimer > 1.8 && this.menuItemUseCooldown <= 0 && healer.bag.includes('medkit')) {
              const mi = healer.bag.indexOf('medkit');
              if (mi !== -1) healer.bag.splice(mi, 1);
              this.menuItemUseCooldown = 6.0;
              m.downedTimer = 1.6;
              m.sanity = 100;
              m.stamina = 100;
              healer.itemFlashTimer = 1.8;
              healer.itemUseAnimTimer = 2.2;
              healer.itemUseAnimKind = 'heal';
              this.menuStatusBanner = `🏥 ${healer.name} が「医療キット」で ${m.name} を蘇生中！`;
              this.menuStatusHoldTimer = 2.6;
              this.startMenuConversation(
                [
                  { speaker: healer.name, text: `メディキット当ててるぞ！${m.name}、あとちょっとで蘇生完了だ！`, tone: 'item', emotion: 'excited' },
                  { speaker: m.name, text: 'うわ、マジで楽になってきた！ありがとう！', tone: 'item', emotion: 'excited' },
                ],
                false,
                true,
              );
            }
          }
        }
        m.downedTimer = Math.max(0, m.downedTimer - dt);
        m.group.position.copy(m.pos);
        m.group.rotation.y = m.yaw;
        const r = m.rig;
        // 正しい前かがみの「うずくまり」姿勢（後ろ反りにならない！）
        r.bodyPivot.position.y = 0.45;
        r.bodyPivot.rotation.set(-0.68, 0, 0);
        r.leftLeg.rotation.x = 1.25;
        r.rightLeg.rotation.x = 1.25;
        r.leftShin.rotation.x = -2.1;
        r.rightShin.rotation.x = -2.1;
        r.leftArm.rotation.x = 1.1;
        r.rightArm.rotation.x = 1.1;
        r.leftForearm.rotation.x = 0.8;
        r.rightForearm.rotation.x = 0.8;
        r.headGroup.rotation.set(0.42, 0, 0);
        if (r.drinkBottle) r.drinkBottle.visible = false;
        if (r.medkitBox) r.medkitBox.visible = false;
        if (r.playPad) r.playPad.visible = false;
        const isBeingHealed = Boolean(
          healer && Math.hypot(healer.pos.x - m.pos.x, healer.pos.z - m.pos.z) < 2.2,
        );
        if (r.reviveHalo) {
          r.reviveHalo.visible = isBeingHealed;
          if (isBeingHealed) {
            const s = 0.92 + Math.sin(this.elapsed * 8) * 0.14;
            r.reviveHalo.scale.set(s, s, 1);
          }
        }
        if (m.downedTimer <= 0) {
          if (r.reviveHalo) r.reviveHalo.visible = false;
          for (const o of this.menuExplorers) {
            if (o.revivingTargetName === m.name) o.revivingTargetName = null;
          }
          this.menuStatusBanner = `💖 ${m.name} が仲間の蘇生で復活！攻略を再開！`;
          this.menuStatusHoldTimer = 2.0;
          const buddy = this.menuExplorers.find((o) => o !== m)?.name ?? 'Hazmat-1';
          this.startMenuConversation(
            [
              { speaker: m.name, text: 'ありがとう、マジで助かったよ！もう立てる！', tone: 'item', emotion: 'excited' },
              { speaker: buddy, text: 'よかった！無理せず続きの攻略いこうぜ！', tone: 'normal', emotion: 'calm' },
            ],
            false,
            this.menuConversationIsChatter,
          );
        }
        return;
      }

      // リーダーの足跡軌跡を更新（狭い通路で仲間が綺麗に縦一列追従するため）
      if (idx === 0) {
        const lastTrail = this.menuLeaderTrail[this.menuLeaderTrail.length - 1];
        if (!lastTrail || Math.hypot(m.pos.x - lastTrail.x, m.pos.z - lastTrail.z) >= 0.25) {
          this.menuLeaderTrail.push(m.pos.clone());
          if (this.menuLeaderTrail.length > 36) {
            this.menuLeaderTrail.shift();
          }
        }
      }

      // 蘇生担当に選ばれている仲間は、うずくまっている仲間のすぐ隣へ駆け寄って蘇生する！
      const reviveTarget = m.revivingTargetName
        ? this.menuExplorers.find((o) => o.name === m.revivingTargetName && o.downedTimer > 0)
        : null;
      if (reviveTarget) {
        m.target.set(reviveTarget.pos.x + 0.85, reviveTarget.pos.y, reviveTarget.pos.z + 0.45);
      } else {
        m.revivingTargetName = null;
        if (idx === 0) {
          // 敵が近くにいない時だけ近くのアイテムに寄り道（壁越し防止のため扉経由）
          if (!underThreat && m.panicTimer <= 0) {
            const nearPickup = this.levels.checkPickup(m.pos, 3.8);
            if (nearPickup) {
              const routedPick = this.routeThroughShelterDoors(m.pos, nearPickup.position);
              m.target.set(routedPick.x, m.pos.y, routedPick.z);
            }
          }
        } else {
          // 仲間2人：
          // (A) 近くにアイテムがあればちゃんと拾いに行く！
          const nearAllyPickup =
            !underThreat && m.panicTimer <= 0 ? this.levels.checkPickup(m.pos, 3.8) : null;
          if (nearAllyPickup) {
            const routedPick = this.routeThroughShelterDoors(m.pos, nearAllyPickup.position);
            m.target.set(routedPick.x, m.pos.y, routedPick.z);
          } else if (this.menuSplitExploreTimer > 0 && !underThreat) {
            // (B) 手分け探索モード：各自が別の目標（色紙・鍵・ブレーカー・扉・別通路）へ向かって自力探索！
            if (Math.hypot(m.target.x - m.pos.x, m.target.z - m.pos.z) < 0.8) {
              this.pickMenuSplitTargetForAlly(m, idx);
            }
          } else {
            const distToLeader = Math.hypot(m.pos.x - leader.pos.x, m.pos.z - leader.pos.z);
            if (distToLeader > 9.5) {
              // (C) リーダーと離れすぎたら自分でBFS／扉経由で戻ってくる！（0.45秒間隔で軽量化）
              if (
                this.levels.isLevel1Stage2Parking ||
                this.levels.isLevel1MultiStoryParking ||
                this.levels.isLevel2Corridor ||
                Boolean(this.levels.level7)
              ) {
                const back = this.routeThroughShelterDoors(m.pos, leader.pos);
                m.target.set(back.x, leader.pos.y, back.z);
              } else if (canRunAllyBfs) {
                const backStep = this.findNextGridStepBFS(m.pos, leader.pos);
                if (backStep) {
                  const bw = this.levels.gridToWorld(backStep.gx, backStep.gz, 0);
                  m.target.set(bw.x, leader.pos.y, bw.z);
                } else {
                  m.target.set(leader.pos.x, leader.pos.y, leader.pos.z);
                }
              }
            } else {
              // (D) 通常追従：狭い通路・扉・スロープでは綺麗に縦一列！広い場所では横並び！
              const narrow = this.isMenuInNarrowPassage(leader.pos, leader.yaw);
              if (narrow) {
                const trailPt = this.getMenuTrailPointBehind(idx === 1 ? 1.15 : 2.25, leader.pos);
                m.target.set(trailPt.x, leader.pos.y, trailPt.z);
              } else if (underThreat && nearestEnemyPos) {
                const awayX = leader.pos.x - nearestEnemyPos.x;
                const awayZ = leader.pos.z - nearestEnemyPos.z;
                const awayLen = Math.hypot(awayX, awayZ) || 1;
                const sideSign = idx === 1 ? 1 : -1;
                m.target.set(
                  leader.pos.x + (awayX / awayLen) * 1.1 + (-awayZ / awayLen) * 0.85 * sideSign,
                  leader.pos.y,
                  leader.pos.z + (awayZ / awayLen) * 1.1 + (awayX / awayLen) * 0.85 * sideSign,
                );
              } else {
                const followAngle = leader.yaw + (idx === 1 ? 0.65 : -0.65);
                const desiredX = leader.pos.x + Math.sin(followAngle) * 1.45;
                const desiredZ = leader.pos.z + Math.cos(followAngle) * 1.45;
                m.target.set(desiredX, leader.pos.y, desiredZ);
              }
            }
          }
        }
      }

      // 状況に合わせて所持アイテムを実際に使用！
      if (this.menuItemUseCooldown <= 0 && m.bag.length > 0) {
        const consumeBag = (id: ItemTypeId): boolean => {
          const i = m.bag.indexOf(id);
          if (i === -1) return false;
          m.bag.splice(i, 1);
          return true;
        };
        const mate = this.menuExplorers.find((o) => o !== m)?.name ?? 'Hazmat-2';

        // (1) 敵がすぐ近くにいたらワニぬい・ライオンぬいで撃退、またはジュースで爆速逃走！
        if (underThreat && nearestEnemyPos && nearestEnemyDist < 6.0) {
          const nearEnemy = this.enemies.enemies.find(
            (e) => Math.hypot(e.position.x - m.pos.x, e.position.z - m.pos.z) < 6.8,
          );
          if (nearEnemy && (consumeBag('crocodile_plush') || consumeBag('lion_plush'))) {
            this.enemies.repelEnemy(nearEnemy, this.levels);
            this.menuItemUseCooldown = 7.5;
            m.itemFlashTimer = 1.6;
            m.itemUseAnimTimer = 2.1;
            m.itemUseAnimKind = 'plush';
            this.menuStatusBanner = `🦁 ${m.name} がぬいぐるみを使用して敵を撃退！`;
            this.menuStatusHoldTimer = 2.6;
            this.startMenuConversation(
              [
                { speaker: m.name, text: 'よし、今だ！ぬいぐるみの力で敵を吹っ飛ばしたぞ！！', tone: 'item', emotion: 'excited' },
                { speaker: mate, text: 'マジかよ最強じゃん！！今のうちに一気に離れよう！', tone: 'normal', emotion: 'excited' },
              ],
              false,
              true,
            );
          } else if (
            m.speedBoostTimer <= 0 &&
            (consumeBag('juice') || consumeBag('juice_medium') || consumeBag('juice_small'))
          ) {
            m.speedBoostTimer = 8.5;
            m.stamina = 100;
            this.menuItemUseCooldown = 7.0;
            m.itemFlashTimer = 1.6;
            m.itemUseAnimTimer = 2.5;
            m.itemUseAnimKind = 'drink';
            m.itemUseBottleColor = 0xfb923c; // オレンジジュース色
            this.menuStatusBanner = `🍊 ${m.name} が「ジュース」を使用！速度UP＆スタミナ無限！`;
            this.menuStatusHoldTimer = 2.6;
            this.startMenuConversation(
              [
                { speaker: m.name, text: 'ジュース飲んだ！今スタミナ無限で爆速だから一気に撒くぞ！！', tone: 'item', emotion: 'excited' },
                { speaker: mate, text: 'ナイス判断！速っ、置いていかないで〜！', tone: 'normal', emotion: 'excited' },
              ],
              false,
              this.menuConversationIsChatter,
            );
          }
        } else if (m.sanity < 68 && consumeBag('almond_water')) {
          // (2) 正気度が減ったらアーモンドウォーターを飲んで回復！
          m.sanity = 100;
          this.menuItemUseCooldown = 8.0;
          m.itemFlashTimer = 1.4;
          m.itemUseAnimTimer = 2.5;
          m.itemUseAnimKind = 'drink';
          m.itemUseBottleColor = 0x38bdf8; // アーモンドウォーター色
          this.menuStatusBanner = `🧴 ${m.name} が「アーモンドウォーター」を使用！正気度全回復！`;
          this.menuStatusHoldTimer = 2.4;
          this.startMenuConversation(
            [
              { speaker: m.name, text: 'ふぅ、ちょっとサニティ減ってきたからアーモンド水飲むわ〜', tone: 'item', emotion: 'calm' },
              { speaker: mate, text: 'おっ、ちゃんと早めの回復えらいね！頭スッキリした？', tone: 'normal', emotion: 'question' },
            ],
            false,
            this.menuConversationIsChatter,
          );
        } else if (m.stamina < 55 && consumeBag('energy_bar')) {
          // (3) スタミナが減ったらエネルギーバーを食べて回復！
          m.stamina = 100;
          this.menuItemUseCooldown = 8.0;
          m.itemFlashTimer = 1.4;
          m.itemUseAnimTimer = 2.3;
          m.itemUseAnimKind = 'drink';
          m.itemUseBottleColor = 0xf43f5e; // エネルギーバー色
          this.menuStatusBanner = `🍫 ${m.name} が「エネルギーバー」を使用！スタミナ回復！`;
          this.menuStatusHoldTimer = 2.4;
          this.startMenuConversation(
            [
              { speaker: m.name, text: '走りすぎてスタミナやばい！エネバー食べて補給するぞ！', tone: 'item', emotion: 'normal' },
              { speaker: mate, text: 'りょ！これでまた全力ダッシュできるな！', tone: 'normal', emotion: 'excited' },
            ],
            false,
            this.menuConversationIsChatter,
          );
        } else if (this.menuStageTimer > 10 && consumeBag('battery')) {
          // (4) 探索中に電池を使って懐中電灯をフル充電！
          this.menuItemUseCooldown = 9.0;
          m.itemFlashTimer = 1.3;
          m.itemUseAnimTimer = 2.0;
          m.itemUseAnimKind = 'battery';
          this.menuStatusBanner = `🔋 ${m.name} が「電池」を使用！懐中電灯をフル充電！`;
          this.menuStatusHoldTimer = 2.4;
          this.startMenuConversation(
            [
              { speaker: m.name, text: '今のうちに電池交換してライト満タンにしとくわ！', tone: 'item', emotion: 'calm' },
              { speaker: mate, text: 'ナイス！暗いエリアでもこれで安心だね！', tone: 'normal', emotion: 'excited' },
            ],
            false,
            this.menuConversationIsChatter,
          );
        }
      }

      const toX = m.target.x - m.pos.x;
      const toZ = m.target.z - m.pos.z;
      const dist = Math.hypot(toX, toZ);
      const boostMul = m.speedBoostTimer > 0 ? 1.45 : 1.0;
      const isRestingInSafeZone = this.menuSafeRestTimer > 0 && !underThreat;
      const speed = isRestingInSafeZone ? 0 : (m.panicTimer > 0 ? 4.6 : idx === 0 ? 3.2 : 3.35) * boostMul;

      if (!isRestingInSafeZone) {
        if (dist < 0.28) {
          if (idx === 0) {
            this.pickMenuObjectiveTarget(m, underThreat ? nearestEnemyPos : null);
          }
        } else {
          const step = Math.min(dist, speed * dt);
          m.pos.x += (toX / dist) * step;
          m.pos.z += (toZ / dist) * step;
          if (this.levels.isLevel1MultiStoryParking) {
            // 多層駐車場では床＋スロープの高さを resolveCollision で自動追従させる
            const probe = new THREE.Vector3(m.pos.x, m.pos.y + 1.6, m.pos.z);
            this.levels.resolveCollision(probe, 0.36);
            m.pos.set(probe.x, Math.max(0, probe.y - 1.6), probe.z);
          } else {
            this.levels.resolveCollision(m.pos, 0.36);
          }
          const desiredYaw = Math.atan2(-toX, -toZ);
          let diff = desiredYaw - m.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          m.yaw += diff * Math.min(1, dt * 8.0);
        }
      }

      // アイテム獲得判定！（3人全員が拾える！鍵は最優先の黄色セリフで即報告！）
      const picked = this.levels.checkPickup(m.pos, 1.85);
      if (picked) {
        this.levels.removePickup(picked.id);
        m.itemFlashTimer = 1.4;
        if (picked.kind === 'key') {
          this.levels.level1KeysHeld += 1;
          const remKeys = this.levels.pickups.filter((p) => p.kind === 'key').length;
          const gotKeys = Math.max(1, 4 - remKeys);
          this.menuStatusBanner = `🔑 ${m.name} が鍵をゲット！（${gotKeys}/4）`;
          this.menuStatusHoldTimer = 2.6;
          const mate = this.menuExplorers.find((o) => o !== m)?.name ?? 'Hazmat-2';
          this.startMenuConversation(
            [
              {
                speaker: m.name,
                text:
                  remKeys === 0
                    ? 'やったー！4つ目の最後の鍵ゲット！！中央の扉を開けに行こう！'
                    : `よし、鍵ゲット！！これで${gotKeys}個目、あと${remKeys}個だぞ！`,
                tone: 'item',
                emotion: 'excited',
              },
              {
                speaker: mate,
                text: remKeys === 0 ? 'マジナイス！！一気に脱出しようぜ！' : 'おっ、早いじゃん！ナイス回収！',
                tone: 'normal',
                emotion: 'excited',
              },
            ],
            false,
            true,
          );
        } else {
          if (picked.typeId && m.bag.length < 10) {
            m.bag.push(picked.typeId);
          }
          const label =
            picked.kind === 'coin'
              ? 'コイン'
              : picked.kind === 'map'
                ? '地図'
                : picked.typeId
                  ? ITEM_DEFINITIONS[picked.typeId].shortName
                  : 'アイテム';
          this.menuStatusBanner = `🎒 ${m.name} が「${label}」をゲット！`;
          this.menuStatusHoldTimer = 2.2;
          const mate = this.menuExplorers.find((o) => o !== m)?.name ?? 'Hazmat-2';
          this.startMenuConversation(
            [
              { speaker: m.name, text: `おっ、「${label}」みっけ！拾っておくね！`, tone: 'item', emotion: 'excited' },
              { speaker: mate, text: 'ナイス！それ後でマジで助かるやつじゃん！', tone: 'normal', emotion: 'excited' },
            ],
            false,
            true,
          );
        }
      }

      m.group.position.copy(m.pos);
      m.group.rotation.y = m.yaw;

      const animRate = m.panicTimer > 0 ? 11.5 : 7.0;
      m.walkPhase += dt * animRate;
      const moving = dist > 0.28;
      const swing = moving ? Math.sin(m.walkPhase) * (m.panicTimer > 0 ? 0.68 : 0.46) : 0;
      const bob = moving ? Math.abs(Math.cos(m.walkPhase)) * 0.05 : 0;
      const r = m.rig;
      r.bodyPivot.position.y = 0.86 + bob + (m.itemFlashTimer > 0 ? Math.abs(Math.sin(this.elapsed * 12)) * 0.14 : 0);
      r.bodyPivot.rotation.x = m.panicTimer > 0 ? 0.16 : 0;
      r.leftLeg.rotation.x = -swing;
      r.rightLeg.rotation.x = swing;
      r.leftShin.rotation.x = Math.max(0, swing) * 0.68;
      r.rightShin.rotation.x = Math.max(0, -swing) * 0.68;

      const isSpeaking = this.menuSpeakingName === m.name && this.menuConversationActive;
      const speakerMember = this.menuSpeakingName
        ? this.menuExplorers.find((o) => o.name === this.menuSpeakingName)
        : null;

      if (r.reviveHalo) r.reviveHalo.visible = false;
      if (r.drinkBottle) r.drinkBottle.visible = false;
      if (r.medkitBox) r.medkitBox.visible = false;
      if (r.playPad) r.playPad.visible = false;

      if (this.menuStageTransitionPending) {
        // 各ステージクリア時も、次のステージへ突入する直前に3人が「やったー！」とバンザイジャンプして喜ぶ！
        const cheerJump = Math.abs(Math.sin(this.elapsed * 9.5 + idx * 0.9)) * 0.36;
        const wave = Math.sin(this.elapsed * 13 + idx) * 0.24;
        m.group.position.set(m.pos.x, m.pos.y + cheerJump, m.pos.z);
        r.bodyPivot.position.y = 0.86;
        r.bodyPivot.rotation.set(0, 0, 0);
        r.leftLeg.rotation.x = cheerJump > 0.12 ? 0.3 : 0;
        r.rightLeg.rotation.x = cheerJump > 0.12 ? -0.2 : 0;
        r.leftShin.rotation.x = cheerJump > 0.12 ? -0.45 : 0;
        r.rightShin.rotation.x = cheerJump > 0.12 ? -0.4 : 0;
        r.leftArm.rotation.x = 2.68 + wave;
        r.leftArm.rotation.z = -0.32;
        r.leftForearm.rotation.x = 0.15;
        r.rightArm.rotation.x = 2.68 - wave;
        r.rightArm.rotation.z = 0.32;
        r.rightForearm.rotation.x = 0.15;
        r.headGroup.rotation.set(-0.18, Math.sin(this.elapsed * 4 + idx) * 0.25, 0);
      } else if (m.itemUseAnimTimer > 0) {
        // アイテム使用中・安全地帯での整理／遊ぶ中の分かりやすい3Dプロップ＆手・顔アニメーション！
        if (m.itemUseAnimKind === 'organize') {
          // 🎒 カバン＆かご整理：体を真っ直ぐ保ったまま、両手を前に出してカバンを整理！
          if (r.playPad) r.playPad.visible = true;
          r.bodyPivot.position.y = 0.86;
          r.bodyPivot.rotation.set(0, 0, 0);
          r.leftLeg.rotation.x = 0;
          r.rightLeg.rotation.x = 0;
          r.leftShin.rotation.x = 0;
          r.rightShin.rotation.x = 0;
          r.leftArm.rotation.x = 0.82 + Math.sin(this.elapsed * 8 + idx) * 0.12;
          r.leftArm.rotation.z = -0.08;
          r.leftForearm.rotation.x = 0.92 + Math.cos(this.elapsed * 9) * 0.1;
          r.headGroup.rotation.x = 0.24;
          r.headGroup.rotation.y = Math.sin(this.elapsed * 2.5 + idx) * 0.14;
          r.headGroup.rotation.z = 0;
        } else if (m.itemUseAnimKind === 'play') {
          // 🎮 安全地帯で「遊ぶ（スマホ／携帯端末）」中：体を真っ直ぐ真っ直ぐ立てたまま手元の端末を操作！
          if (r.playPad) r.playPad.visible = true;
          r.bodyPivot.position.y = 0.86;
          r.bodyPivot.rotation.set(0, 0, 0);
          r.leftLeg.rotation.x = 0;
          r.rightLeg.rotation.x = 0;
          r.leftShin.rotation.x = 0;
          r.rightShin.rotation.x = 0;
          r.leftArm.rotation.x = 0.88;
          r.leftArm.rotation.z = -0.14;
          r.leftForearm.rotation.x = 1.05 + Math.sin(this.elapsed * 14) * 0.05;
          r.headGroup.rotation.x = 0.22;
          r.headGroup.rotation.y = Math.sin(this.elapsed * 2.2 + idx) * 0.08;
          r.headGroup.rotation.z = 0;
        } else if (m.itemUseAnimKind === 'drink') {
          // 飲食（アーモンド水・ジュース・エネバー）：左手に3Dボトルが出現し、口元へ傾けてゴクゴク飲む！
          if (r.drinkBottle) {
            r.drinkBottle.visible = true;
            if (r.drinkBottleBodyMat) r.drinkBottleBodyMat.color.setHex(m.itemUseBottleColor);
          }
          r.leftArm.rotation.x = 1.42 + Math.sin(this.elapsed * 12) * 0.12;
          r.leftArm.rotation.z = -0.22;
          r.leftForearm.rotation.x = 1.32;
          r.headGroup.rotation.x = -0.32 + Math.sin(this.elapsed * 14) * 0.12;
          r.headGroup.rotation.y = Math.sin(this.elapsed * 3) * 0.1;
          r.headGroup.rotation.z = 0;
        } else if (m.itemUseAnimKind === 'heal') {
          // 蘇生・医療キット手当て：前かがみにしゃがみ込んで左手に3D医療キットを持ち、緑の回復リングで蘇生！
          if (r.medkitBox) r.medkitBox.visible = true;
          if (r.reviveHalo) {
            r.reviveHalo.visible = true;
            const s = 0.9 + Math.sin(this.elapsed * 9) * 0.15;
            r.reviveHalo.scale.set(s, s, 1);
          }
          r.bodyPivot.position.y = 0.62;
          r.bodyPivot.rotation.set(-0.38, 0, 0);
          r.leftLeg.rotation.x = 0.85;
          r.rightLeg.rotation.x = 0.85;
          r.leftShin.rotation.x = -1.45;
          r.rightShin.rotation.x = -1.45;
          r.leftArm.rotation.x = 1.05 + Math.sin(this.elapsed * 10) * 0.18;
          r.leftArm.rotation.z = -0.15;
          r.leftForearm.rotation.x = 0.68;
          r.headGroup.rotation.x = 0.3 + Math.sin(this.elapsed * 9) * 0.08;
          r.headGroup.rotation.y = 0;
          r.headGroup.rotation.z = 0;
        } else {
          // ぬいぐるみ撃退・電池交換：左手を高く掲げてアイテムをかざす動作！
          r.leftArm.rotation.x = 1.68 + Math.sin(this.elapsed * 13) * 0.14;
          r.leftArm.rotation.z = -0.25;
          r.leftForearm.rotation.x = 0.35;
          r.headGroup.rotation.x = -0.14;
          r.headGroup.rotation.y = Math.sin(this.elapsed * 6) * 0.18;
          r.headGroup.rotation.z = 0;
        }
        if (r.speakVisorBar) r.speakVisorBar.visible = isSpeaking;
        if (r.speakRing) r.speakRing.visible = isSpeaking;
      } else if (isSpeaking) {
        // 喋っている本人：左手で身振り手振りジェスチャー＋顔（頭）のうなずき・首かしげ＋口元音声バー＆頭上通話リング！
        const talkPulse = Math.sin(this.elapsed * 14 + idx);
        const talkBeat = Math.sin(this.elapsed * 7.5 + idx);
        if (this.menuSpeakingEmotion === 'alert' || this.menuSpeakingEmotion === 'excited') {
          // 緊急・興奮：左手を高く振って大きくジェスチャー！
          r.leftArm.rotation.x = 1.05 + talkBeat * 0.45;
          r.leftArm.rotation.z = -0.35 + talkPulse * 0.18;
          r.leftForearm.rotation.x = 0.85 + Math.abs(talkPulse) * 0.45;
        } else if (this.menuSpeakingEmotion === 'question') {
          // 疑問：左手を少し上げて首をクイッと傾げる！
          r.leftArm.rotation.x = 0.85 + talkBeat * 0.22;
          r.leftArm.rotation.z = -0.18;
          r.leftForearm.rotation.x = 1.25 + talkPulse * 0.18;
        } else {
          // 通常・冷静トーク：胸の前でパタパタ説明する手振り！
          r.leftArm.rotation.x = 0.72 + talkBeat * 0.28;
          r.leftArm.rotation.z = -0.16 + talkPulse * 0.1;
          r.leftForearm.rotation.x = 0.95 + talkPulse * 0.28;
        }
        // 顔（頭）の喋りアニメ：うなずき＋仲間の方を見る＋疑問の首かしげ
        r.headGroup.rotation.x = talkPulse * 0.14;
        r.headGroup.rotation.y = Math.sin(this.elapsed * 2.6 + idx) * 0.42;
        r.headGroup.rotation.z =
          this.menuSpeakingEmotion === 'question'
            ? 0.22 + Math.sin(this.elapsed * 4) * 0.06
            : Math.sin(this.elapsed * 3.5) * 0.07;

        if (r.speakVisorBar) {
          r.speakVisorBar.visible = true;
          r.speakVisorBar.scale.set(0.55 + Math.abs(talkPulse) * 0.85, 0.7 + Math.abs(talkBeat) * 1.1, 1);
          (r.speakVisorBar.material as THREE.MeshBasicMaterial).color.setHex(
            this.menuSpeakingEmotion === 'alert' || this.menuSpeakingEmotion === 'scared'
              ? 0xf87171
              : 0x38bdf8,
          );
        }
        if (r.speakRing) {
          r.speakRing.visible = true;
          const ringScale = 0.88 + Math.abs(talkPulse) * 0.32;
          r.speakRing.scale.set(ringScale, ringScale, 1);
        }
      } else {
        // 通常の歩行腕振り
        r.leftArm.rotation.x = swing * 0.75;
        r.leftArm.rotation.z = 0;
        r.leftForearm.rotation.x = 0.18 + Math.max(0, swing) * 0.42;
        if (r.speakVisorBar) r.speakVisorBar.visible = false;
        if (r.speakRing) r.speakRing.visible = false;

        if (speakerMember && speakerMember !== m) {
          // 話を聞いている仲間：喋っている相手の方へ顔を向けて小さく「うんうん」とうなずく！
          const toSpkYaw = Math.atan2(-(speakerMember.pos.x - m.pos.x), -(speakerMember.pos.z - m.pos.z));
          let relYaw = toSpkYaw - m.yaw;
          while (relYaw > Math.PI) relYaw -= Math.PI * 2;
          while (relYaw < -Math.PI) relYaw += Math.PI * 2;
          r.headGroup.rotation.y = Math.max(-0.85, Math.min(0.85, relYaw));
          r.headGroup.rotation.x = Math.max(0, Math.sin(this.elapsed * 4.5 + idx)) * 0.12;
          r.headGroup.rotation.z = 0;
        } else {
          r.headGroup.rotation.x = 0;
          r.headGroup.rotation.y = Math.sin(this.elapsed * 1.0 + idx * 1.4) * 0.35;
          r.headGroup.rotation.z = 0;
        }
      }

      r.rightArm.rotation.x = 0.4 + Math.sin(this.elapsed * 1.6 + idx) * 0.05;
      r.rightArm.rotation.y = Math.sin(this.elapsed * 1.1 + idx) * 0.22;
      r.rightForearm.rotation.x = 1.12;
    });

    // 会話が一段落したら、今の攻略具合に合わせた会話（約55%）とランダム雑談（約45%）を織り交ぜてスタート！
    if (!this.menuConversationActive) {
      this.menuChatTimer -= dt;
      if (this.menuChatTimer <= 0) {
        const nextConvo =
          Math.random() < 0.55
            ? this.pickProgressSyncedConversation(leader.pos)
            : this.pickRandomChatterConversation();
        this.startMenuConversation(nextConvo, true, false);
      }
    }

    const activePovMember = this.menuExplorers[this.menuPovMemberIdx] ?? leader;
    if (this.menuStatusHoldTimer <= 0) {
      const lvlLabel = (this.levels.levelId ?? 'level-0').replace('level-', 'LEVEL ').toUpperCase();
      const progPct = Math.round(stageProg.ratio * 100);
      const goalNote = `${stageProg.summary}・攻略${progPct}%`;
      this.menuStatusBanner = this.menuIsPov
        ? `🎮 POV // ${this.formatMenuSpeakerName(activePovMember.name)} (${lvlLabel}・${goalNote})`
        : `🎥 熟練 ${this.menuStageIndex + 1}/${DIFFICULTIES.skilled.route.length} // ${lvlLabel} — ${goalNote}`;
    }
    this.mainMenu.setMovieStatus(this.menuStatusBanner);
    this.mainMenu.setMoviePovMode(
      this.menuIsPov,
      Math.round(activePovMember.sanity),
      Math.round(activePovMember.stamina),
    );

    // ドラッグ回転の目標値へしっとりゆっくり滑らかに追従
    const smoothK = Math.min(1, dt * 4.5);
    this.menuCamOrbitYaw += (this.menuCamOrbitYawTarget - this.menuCamOrbitYaw) * smoothK;
    this.menuCamOrbitPitch += (this.menuCamOrbitPitchTarget - this.menuCamOrbitPitch) * smoothK;
    this.menuPovLookYawOffset += (this.menuPovLookYawTarget - this.menuPovLookYawOffset) * smoothK;
    this.menuPovLookPitchOffset += (this.menuPovLookPitchTarget - this.menuPovLookPitchOffset) * smoothK;

    if (this.menuIsPov) {
      const isDownedPov = activePovMember.downedTimer > 0;
      const bobY = isDownedPov ? 0 : Math.abs(Math.cos(activePovMember.walkPhase)) * 0.05;
      const eyeY = activePovMember.pos.y + (isDownedPov ? 0.62 : 1.62 + bobY);
      const viewYaw = activePovMember.yaw + this.menuPovLookYawOffset;
      const lookX = -Math.sin(viewYaw);
      const lookZ = -Math.cos(viewYaw);
      const pitchOffset = Math.tan(this.menuPovLookPitchOffset) * 6;
      this.camera.position.set(activePovMember.pos.x, eyeY, activePovMember.pos.z);
      this.camera.lookAt(
        activePovMember.pos.x + lookX * 6 + Math.sin(this.elapsed * 1.1 + this.menuPovMemberIdx) * 0.3,
        activePovMember.pos.y + (isDownedPov ? 0.58 : 1.56) + pitchOffset + Math.sin(this.elapsed * 1.8) * 0.05,
        activePovMember.pos.z + lookZ * 6 + Math.cos(this.elapsed * 1.1 + this.menuPovMemberIdx) * 0.3,
      );
    } else {
      // 中央長押しドラッグで360°自在に回転できる俯瞰オービットカメラ！
      const orbitDist = 12.4;
      const horiz = Math.cos(this.menuCamOrbitPitch) * orbitDist;
      const camY = leader.pos.y + Math.max(2.8, Math.sin(this.menuCamOrbitPitch) * orbitDist + 1.8);
      const yaw = this.menuCamOrbitYaw + Math.sin(this.elapsed * 0.14) * 0.12;
      const desiredCamX = leader.pos.x + Math.sin(yaw) * horiz;
      const desiredCamZ = leader.pos.z + Math.cos(yaw) * horiz;
      this.menuCamGoal.set(desiredCamX, camY, desiredCamZ);
      this.camera.position.lerp(this.menuCamGoal, Math.min(1, dt * 6.0));
      this.camera.lookAt(leader.pos.x, leader.pos.y + 1.0, leader.pos.z);
    }
    if (this.menuLightCullTimer <= 0) {
      this.menuLightCullTimer = 0.2;
      this.levels.updateLightCulling(this.menuLeaderWorld, 0.2);
    }
  }

  private pickNextMenuExplorerTarget(member: {
    pos: THREE.Vector3;
    target: THREE.Vector3;
    lastGrid: { gx: number; gz: number };
  }): void {
    const cur = this.levels.worldToGrid(member.pos.x, member.pos.z);
    const dirs: Array<[number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    const valid: Array<{ gx: number; gz: number }> = [];
    for (const [dx, dz] of dirs) {
      const nx = cur.gx + dx;
      const nz = cur.gz + dz;
      if (this.levels.isWalkableGrid(nx, nz)) {
        valid.push({ gx: nx, gz: nz });
      }
    }
    if (valid.length === 0) return;
    const forward = valid.filter(
      (c) => !(c.gx === member.lastGrid.gx && c.gz === member.lastGrid.gz),
    );
    const choices = forward.length > 0 ? forward : valid;
    const chosen = choices[Math.floor(Math.random() * choices.length)];
    member.lastGrid = cur;
    const world = this.levels.gridToWorld(chosen.gx, chosen.gz, 0);
    member.target.set(world.x, 0, world.z);
  }

  private readonly handleResize = (): void => {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };
}
