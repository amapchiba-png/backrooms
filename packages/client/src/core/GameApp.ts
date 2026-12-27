import {
  DIFFICULTIES,
  ITEM_DEFINITIONS,
  type DifficultyConfig,
  type DifficultyId,
} from '@backrooms/shared';
import * as THREE from 'three';
import { AmbientAudio } from '../audio/AmbientAudio';
import { EnemyManager } from '../entities/EnemyManager';
import { InventoryManager, type InventoryItem } from '../inventory/InventoryManager';
import { NetworkClient } from '../network/NetworkClient';
import { PlayerController } from '../player/PlayerController';
import { RemotePlayerManager } from '../player/RemotePlayerManager';
import { BagModal } from '../ui/BagModal';
import { CraneGameModal } from '../ui/CraneGameModal';
import { GameHud } from '../ui/GameHud';
import { TransceiverModal, WallPenModal } from '../ui/HelperModals';
import { MainMenu } from '../ui/MainMenu';
import { LevelManager } from '../world/LevelManager';
import { Time } from './Time';

type AppMode = 'menu' | 'playing' | 'ended';

export class GameApp {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly levels: LevelManager;
  readonly enemies: EnemyManager;
  readonly remotePlayers: RemotePlayerManager;
  readonly inventory: InventoryManager;
  readonly player: PlayerController;
  readonly audio: AmbientAudio;
  readonly network: NetworkClient;

  private readonly container: HTMLElement;
  private readonly time = new Time();
  private animationFrameId: number | null = null;
  private elapsed = 0;
  private netSyncAccum = 0;
  private myServerPlayerId: string | null = null;

  private mode: AppMode = 'menu';
  private activeDifficulty: DifficultyConfig = DIFFICULTIES.easy;
  private currentStepIndex = 0;
  private levelTransitionLock = false;
  private lastIsChased = false;

  private readonly mainMenu: MainMenu;
  private readonly hud: GameHud;
  private readonly bagModal: BagModal;
  private readonly craneModal: CraneGameModal;
  private readonly transceiverModal: TransceiverModal;
  private readonly penModal: WallPenModal;

  constructor(container: HTMLElement) {
    this.container = container;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0a0a);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 120);
    this.camera.position.set(4, 1.6, 4);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.container.appendChild(this.renderer.domElement);

    this.levels = new LevelManager(this.scene);
    this.enemies = new EnemyManager(this.scene);
    this.remotePlayers = new RemotePlayerManager(this.scene);
    this.inventory = new InventoryManager();
    this.player = new PlayerController(this.camera, this.scene, this.renderer.domElement);
    this.audio = new AmbientAudio();
    this.network = new NetworkClient();

    this.mainMenu = new MainMenu(this.inventory, {
      onStartGame: (difficulty) => this.startRun(difficulty),
      onOpenBag: () => this.openBag(),
      onOpenCrane: () => this.openCrane(),
      onProfileChange: (playerName, roomId) => {
        this.remotePlayers.setContext(roomId, this.levels.levelId ?? 'level-0');
        if (this.network.isConnected) {
          this.network.send({ type: 'join', roomId, playerName });
        }
      },
    });

    this.hud = new GameHud(this.inventory, {
      onOpenBag: () => this.openBag(),
      onExitToMenu: () => this.exitToMenuMidRun(),
      onToggleFlashlight: () => this.handleToggleFlashlight(),
      onUseMainHand: () => {
        if (this.inventory.mainHand) {
          this.useItem(this.inventory.mainHand);
        }
      },
      onSelectHandItem: (instanceId) => this.handleSelectHandItem(instanceId),
      onMoveVector: (x, y) => this.player.setTouchMove(x, y),
      onLookDelta: (dx, dy) => this.player.addLookDelta(dx, dy),
      onSprintChange: (sprinting) => this.player.setTouchSprint(sprinting),
    });

    this.bagModal = new BagModal(this.inventory, {
      onUseItem: (item) => this.useItem(item),
      onClose: () => {
        if (this.mode === 'playing') {
          this.player.setActive(true);
        }
      },
    });

    this.craneModal = new CraneGameModal(this.inventory, () => {
      this.mainMenu.show();
    });

    this.transceiverModal = new TransceiverModal({
      onSend: (mode, target, text) => {
        this.network.send({
          type: 'transceiver',
          mode,
          target,
          sender: this.inventory.playerName,
          text,
        });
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

    this.container.appendChild(this.hud.root);
    this.container.appendChild(this.mainMenu.root);
    this.container.appendChild(this.bagModal.root);
    this.container.appendChild(this.craneModal.root);
    this.container.appendChild(this.transceiverModal.root);
    this.container.appendChild(this.penModal.root);

    this.levels.load('level-0', 0);
    this.remotePlayers.setContext(this.inventory.roomId, 'level-0');

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);

    this.network.onOpen(() => {
      this.mainMenu.setOnlineStatus(`🌐 サーバー接続済 (${this.inventory.roomId})`);
      this.network.send({
        type: 'join',
        roomId: this.inventory.roomId,
        playerName: this.inventory.playerName,
      });
    });

    this.network.onClose(() => {
      this.mainMenu.setOnlineStatus(`🌐 ローカル同期 (${this.inventory.roomId})`);
    });

    this.network.onMessage((msg) => {
      if (msg.type === 'welcome') {
        this.myServerPlayerId = msg.playerId;
        this.remotePlayers.syncFromServerSnapshot(msg.players, this.myServerPlayerId);
      } else if (msg.type === 'state_snapshot') {
        this.remotePlayers.syncFromServerSnapshot(msg.players, this.myServerPlayerId);
      } else if (msg.type === 'transceiver_msg') {
        this.transceiverModal.appendLog(
          `[通信/${msg.mode === 'group' ? `#${msg.target}` : msg.target}] ${msg.sender}: ${msg.text}`,
          'incoming',
        );
      }
    });

    this.mainMenu.setOnlineStatus(`🌐 オンライン準備完了 (${this.inventory.roomId})`);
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
    this.network.disconnect();
    this.player.dispose();
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private startRun(difficultyId: DifficultyId): void {
    this.activeDifficulty = DIFFICULTIES[difficultyId];
    this.currentStepIndex = 0;
    this.mode = 'playing';
    this.levelTransitionLock = false;
    this.lastIsChased = false;

    this.mainMenu.hide();
    this.hud.show();
    this.player.resetRunStats();
    this.loadCurrentRouteLevel();
    this.player.setActive(true);

    this.hud.showToast(
      `難易度「${this.activeDifficulty.label}」開始！Level 3999 を目指して緑の出口を探そう`,
      3800,
    );
  }

  private loadCurrentRouteLevel(): void {
    const levelId = this.activeDifficulty.route[this.currentStepIndex];
    this.levels.load(levelId, this.currentStepIndex + 1);
    const def = this.levels.definition!;

    this.player.resetForLevel(this.levels.getSpawnPosition());
    this.remotePlayers.setContext(this.inventory.roomId, levelId);

    // 安全階層（isSafeLevel）やゴール階層では難易度に関係なく敵を消す！
    const enemyCount =
      def.isGoal || def.isSafeLevel
        ? 0
        : def.enemyCount + this.activeDifficulty.enemyCountBonus;
    const enemySpeed = def.enemySpeed * this.activeDifficulty.enemySpeedMultiplier;
    this.enemies.spawnForLevel(this.levels, enemyCount, enemySpeed, def.enemyStyle);

    this.hud.setLevelInfo(def, this.currentStepIndex, this.activeDifficulty.route.length);

    if (def.isSafeLevel && def.safeFeatureNote) {
      this.hud.showToast(`🛡 ${def.safeFeatureNote}`, 4200);
    }
  }

  private exitToMenuMidRun(): void {
    this.inventory.save();
    this.mode = 'menu';
    this.player.setActive(false);
    this.hud.hide();
    this.bagModal.close();
    this.enemies.clear();
    this.levels.load('level-0', 0);
    this.mainMenu.show();
  }

  private openBag(): void {
    if (this.mode === 'playing') {
      this.player.setActive(false);
    }
    this.bagModal.open();
  }

  private openCrane(): void {
    this.mainMenu.hide();
    this.craneModal.open();
  }

  private handleToggleFlashlight(): void {
    const res = this.player.toggleFlashlight(this.inventory);
    if (res.ok) {
      this.audio.playFlashlightClick();
    } else if (res.reason) {
      this.hud.showToast(res.reason, 2800);
    }
  }

  private handleSelectHandItem(instanceId: string | null): void {
    if (instanceId === null) {
      if (!this.inventory.unequipMainHand()) {
        this.hud.showToast('カバンにもかごにも空きがないため手を空にできません', 2400);
        return;
      }
      this.hud.showToast('メインハンドを空にしました（懐中電灯が使用可能）', 1800);
      return;
    }

    if (this.inventory.equipToMainHand(instanceId)) {
      const mh = this.inventory.mainHand;
      if (mh) {
        const def = ITEM_DEFINITIONS[mh.typeId];
        this.player.flashlightOn = false;
        this.hud.showToast(`「${def.name}」をメインハンドに持ちました`, 1800);
      }
    } else {
      this.hud.showToast('手持ちと入れ替える空きスペースがカバンにありません', 2400);
    }
  }

  private useItem(item: InventoryItem): void {
    const def = ITEM_DEFINITIONS[item.typeId];
    const eff = def.effects;
    if (!eff) return;

    if (def.category === 'consumable') {
      this.player.applyConsumable({
        sanity: eff.sanity,
        stamina: eff.stamina,
        speedBoost: eff.speedBoost,
        speedDuration: eff.speedDuration,
      });
      this.inventory.removeItem(item.instanceId);
      this.audio.playUseItem();
      this.notify(
        `${def.name}を使用！ 正気度+${eff.sanity ?? 0} / スタミナ+${eff.stamina ?? 0} / 速度UP!`,
      );
      return;
    }

    if (eff.rechargeFlashlight) {
      this.inventory.rechargeFlashlight();
      this.inventory.removeItem(item.instanceId);
      this.audio.playUseItem();
      this.notify('🔋 電池を使用！懐中電灯が満タン（1時間分）になりました！');
      return;
    }

    if (eff.unlockSmallBag) {
      if (this.inventory.smallBagUnlocked) {
        this.notify('小さいカバン（15×15）はすでに解放済みです！');
        return;
      }
      this.inventory.unlockSmallBag();
      this.inventory.removeItem(item.instanceId);
      this.audio.playLevelClear();
      this.notify('🎒 小さいカバン（15×15）が解放されました！メインカバンと区切って使えます。');
      return;
    }

    if (eff.preventDeathInMainHand) {
      if (this.inventory.mainHand?.instanceId !== item.instanceId) {
        this.inventory.equipToMainHand(item.instanceId);
      }
      this.notify('🩷 ウーパールーパーをメインハンドにセット中！敵に捕まっても1回死亡を免れます。');
      return;
    }

    if (eff.commsMode) {
      if (this.inventory.mainHand?.instanceId !== item.instanceId) {
        this.inventory.equipToMainHand(item.instanceId);
      }
      if (this.bagModal.opened) {
        this.bagModal.close();
      }
      this.player.setActive(false);
      this.transceiverModal.open(eff.commsMode);
      return;
    }

    if (eff.wallPen) {
      if (this.mode !== 'playing') {
        this.notify('🖊️ ペンは3D空間の探索中に壁に向かって使用できます！');
        return;
      }
      if (this.inventory.mainHand?.instanceId !== item.instanceId) {
        this.inventory.equipToMainHand(item.instanceId);
      }
      if (this.bagModal.opened) {
        this.bagModal.close();
      }
      this.player.setActive(false);
      this.penModal.open((text) => {
        const placed = this.levels.addWallNoteAtRay(this.camera, text);
        if (placed) {
          this.audio.playUseItem();
          this.hud.showToast(`🖊️ 壁に「${text}」と書き残しました！`, 2600);
        } else {
          this.hud.showToast('⚠ 目の前に壁がありません。壁に近づいて向いてください。', 2600);
        }
      });
      return;
    }

    // 消しゴム：壁に書かれた文字を消す
    if (eff.wallEraser) {
      if (this.mode !== 'playing') {
        this.notify('🧽 消しゴムは3D空間の探索中に壁の文字に向かって使用できます！');
        return;
      }
      if (this.inventory.mainHand?.instanceId !== item.instanceId) {
        this.inventory.equipToMainHand(item.instanceId);
      }
      if (this.bagModal.opened) {
        this.bagModal.close();
      }
      const erasedText = this.levels.eraseWallNoteAtRay(this.camera);
      if (erasedText !== null) {
        this.audio.playUseItem();
        this.hud.showToast(`🧽 壁の文字「${erasedText}」を消しゴムで消しました！`, 2600);
      } else {
        this.hud.showToast('⚠ 目の前に消せる文字が見つかりません。壁の文字に近づいて向いてください。', 2600);
      }
    }
  }

  private notify(message: string): void {
    this.hud.showToast(message, 2800);
  }

  private readonly loop = (now: number): void => {
    const dt = this.time.tick(now);
    this.elapsed += dt;
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.animationFrameId = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    this.levels.update(dt, this.elapsed);

    if (this.mode === 'menu') {
      const spawn = this.levels.getSpawnPosition();
      this.camera.position.set(
        spawn.x + Math.sin(this.elapsed * 0.25) * 0.6,
        1.65,
        spawn.z + Math.cos(this.elapsed * 0.2) * 0.6,
      );
      this.camera.rotation.set(0, this.elapsed * 0.12, 0);
      return;
    }

    if (this.mode !== 'playing') return;

    const def = this.levels.definition;
    if (!def) return;

    // Update wandering enemies first so we know if player is being chased (infinite stamina!)
    const { caughtBy, nearestDist, isChasing } = this.enemies.update(
      dt,
      this.elapsed,
      this.player.position,
      this.levels,
    );

    const sanityDrain =
      def.sanityDrainPerSec < 0
        ? def.sanityDrainPerSec
        : def.sanityDrainPerSec * this.activeDifficulty.sanityDrainMultiplier;

    this.player.update(dt, this.levels, this.inventory, sanityDrain, isChasing);

    if (isChasing && !this.lastIsChased) {
      this.hud.showToast('🔥 敵に発見された！逃走中はスタミナ無限！', 2400);
    }
    this.lastIsChased = isChasing;

    // Online remote players sync (BroadcastChannel + optional WebSocket)
    const onlinePeers = this.remotePlayers.update(
      dt,
      this.inventory.playerName,
      this.player.position,
      this.player.yaw,
    );

    this.netSyncAccum += dt;
    if (this.netSyncAccum >= 0.1 && this.network.isConnected) {
      this.netSyncAccum = 0;
      this.network.send({
        type: 'state',
        position: {
          x: this.player.position.x,
          y: this.player.position.y,
          z: this.player.position.z,
        },
        rotationY: this.player.yaw,
      });
    }

    // Check 2D pickups (items & crane coins)
    const pickup = this.levels.checkPickup(this.player.position);
    if (pickup) {
      if (pickup.kind === 'coin') {
        this.levels.removePickup(pickup.id);
        this.inventory.addCraneCredits(1);
        this.audio.playPickup();
        this.hud.showToast(
          `🪙 クレーンコインを拾った！（所持コイン: ${this.inventory.craneCredits}枚）`,
          2200,
        );
      } else if (pickup.typeId) {
        const added = this.inventory.addItem(pickup.typeId);
        if (added) {
          this.levels.removePickup(pickup.id);
          this.audio.playPickup();
          this.hud.showToast(`✨ 「${ITEM_DEFINITIONS[pickup.typeId].name}」を拾った！`, 2200);
        } else {
          this.hud.showToast('⚠ カバンもかごもいっぱいで拾えません！', 1800);
        }
      }
    }

    if (caughtBy && this.player.invincibleTimer <= 0) {
      if (this.inventory.hasAxolotlInMainHand()) {
        this.inventory.consumeAxolotlInMainHand();
        this.enemies.repelEnemy(caughtBy, this.levels);
        this.player.invincibleTimer = 4.5;
        this.audio.playAxolotlRescue();
        this.hud.showToast(
          '🩷 ウーパールーパーのぬいぐるみが身代わりになった！死亡を免れた！',
          4000,
        );
      } else {
        this.audio.playDanger();
        this.triggerGameOver();
        return;
      }
    }

    // Check Exit Portal
    if (!this.levelTransitionLock && this.levels.isNearExit(this.player.position)) {
      this.levelTransitionLock = true;
      this.audio.playLevelClear();

      if (def.isGoal || this.currentStepIndex >= this.activeDifficulty.route.length - 1) {
        this.triggerVictory();
        return;
      }

      this.currentStepIndex += 1;
      this.loadCurrentRouteLevel();
      const nextDef = this.levels.definition!;
      if (!nextDef.isSafeLevel) {
        this.hud.showToast(
          `🚪 ${nextDef.levelNumber}「${nextDef.name}」へ到達！ (${this.currentStepIndex + 1}/${this.activeDifficulty.route.length})`,
          3200,
        );
      }
      window.setTimeout(() => {
        this.levelTransitionLock = false;
      }, 900);
    }

    this.hud.updateStats({
      sanity: this.player.sanity,
      stamina: this.player.stamina,
      speedBoostTimer: this.player.speedBoostTimer,
      flashlightOn: this.player.flashlightOn,
      nearestEnemyDist: nearestDist,
      isChased: isChasing,
      onlinePeers,
    });
  }

  private triggerGameOver(): void {
    this.mode = 'ended';
    this.player.setActive(false);
    this.inventory.save();
    this.hud.showResultScreen({
      victory: false,
      title: 'ENTITY CAUGHT YOU...',
      subtitle:
        '徘徊するエンティティに捕まってしまった…。カバン・かごのアイテムは次回に持ち越されます。ウーパールーパーのぬいぐるみをメインハンドに持つと1回助かります！',
      onReturnToMenu: () => this.exitToMenuMidRun(),
    });
  }

  private triggerVictory(): void {
    this.mode = 'ended';
    this.player.setActive(false);
    this.inventory.addCraneCredits(5);
    this.inventory.markDifficultyCleared(this.activeDifficulty.id);
    this.hud.showResultScreen({
      victory: true,
      title: '🎉 LEVEL 3999 REACHED — THE TRUE ENDING!',
      subtitle: `難易度「${this.activeDifficulty.label}」（全${this.activeDifficulty.route.length}階層）を踏破し、現実世界（Frontrooms）へ帰還した！ボーナスでクレーンコイン+5枚獲得！`,
      onReturnToMenu: () => this.exitToMenuMidRun(),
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

  private readonly handleResize = (): void => {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };
}
