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
  readonly inventory: InventoryManager;
  readonly player: PlayerController;
  readonly audio: AmbientAudio;
  readonly network: NetworkClient;

  private readonly container: HTMLElement;
  private readonly time = new Time();
  private animationFrameId: number | null = null;
  private elapsed = 0;

  private mode: AppMode = 'menu';
  private activeDifficulty: DifficultyConfig = DIFFICULTIES.easy;
  private currentStepIndex = 0;
  private levelTransitionLock = false;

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
    this.inventory = new InventoryManager();
    this.player = new PlayerController(this.camera, this.scene, this.renderer.domElement);
    this.audio = new AmbientAudio();
    this.network = new NetworkClient();

    // UI Components
    this.mainMenu = new MainMenu(this.inventory, {
      onStartGame: (difficulty) => this.startRun(difficulty),
      onOpenBag: () => this.openBag(),
      onOpenCrane: () => this.openCrane(),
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
          sender: 'Wanderer',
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

    // Load Level 0 as atmospheric 3D menu backdrop
    this.levels.load('level-0', 0);

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);

    // Listen for incoming multiplayer transceiver messages if server is connected
    this.network.onMessage((msg) => {
      if (msg.type === 'transceiver_msg') {
        this.transceiverModal.appendLog(
          `[通信/${msg.mode === 'group' ? `#${msg.target}` : msg.target}] ${msg.sender}: ${msg.text}`,
          'incoming',
        );
      }
    });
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

    const enemyCount = def.isGoal
      ? 0
      : def.enemyCount + this.activeDifficulty.enemyCountBonus;
    const enemySpeed = def.enemySpeed * this.activeDifficulty.enemySpeedMultiplier;
    this.enemies.spawnForLevel(this.levels, enemyCount, enemySpeed, def.enemyStyle);

    this.hud.setLevelInfo(def, this.currentStepIndex, this.activeDifficulty.route.length);
  }

  private exitToMenuMidRun(): void {
    // 途中でやめたとき、メインメニューに行くが、アイテムはそのまま保存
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
        this.hud.showToast('カバンに空きがないため手を空にできません', 2400);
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

    // 1. 飲食類（正気度・速度・スタミナUP）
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

    // 2. 電池（懐中電灯を満タンにする）
    if (eff.rechargeFlashlight) {
      this.inventory.rechargeFlashlight();
      this.inventory.removeItem(item.instanceId);
      this.audio.playUseItem();
      this.notify('🔋 電池を使用！懐中電灯が満タン（1時間分）になりました！');
      return;
    }

    // 3. 小さいカバン（15x15解放）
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

    // 4. ウーパールーパーのぬいぐるみ（メインハンドに置くと1回死亡を免れる）
    if (eff.preventDeathInMainHand) {
      if (this.inventory.mainHand?.instanceId !== item.instanceId) {
        this.inventory.equipToMainHand(item.instanceId);
      }
      this.notify('🩷 ウーパールーパーをメインハンドにセット中！敵に捕まっても1回死亡を免れます。');
      return;
    }

    // 5. トランシーバー（個人 / グループ）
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

    // 6. ペン（壁に文を残す）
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
    }
  }

  private notify(message: string): void {
    if (this.mode === 'playing') {
      this.hud.showToast(message, 2800);
    } else {
      // Show lightweight alert or toast
      this.hud.showToast(message, 2800);
    }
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
      // Gentle atmospheric camera sway in Level 0 backdrop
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

    const sanityDrain = def.sanityDrainPerSec * this.activeDifficulty.sanityDrainMultiplier;
    this.player.update(dt, this.levels, this.inventory, sanityDrain);

    // Check 2D item pickups in 3D world
    const pickup = this.levels.checkPickup(this.player.position);
    if (pickup) {
      const added = this.inventory.addItem(pickup.typeId);
      if (added) {
        this.levels.removePickup(pickup.id);
        this.audio.playPickup();
        this.hud.showToast(`✨ 「${ITEM_DEFINITIONS[pickup.typeId].name}」を拾った！`, 2200);
      } else {
        this.hud.showToast('⚠ カバンがいっぱいで拾えません！', 1800);
      }
    }

    // Update wandering enemies
    const { caughtBy, nearestDist } = this.enemies.update(
      dt,
      this.elapsed,
      this.player.position,
      this.levels,
    );

    if (caughtBy && this.player.invincibleTimer <= 0) {
      if (this.inventory.hasAxolotlInMainHand()) {
        // ウーパールーパーのぬいぐるみが1回死亡を免れる！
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
      this.hud.showToast(
        `🚪 ${nextDef.levelNumber}「${nextDef.name}」へ到達！ (${this.currentStepIndex + 1}/${this.activeDifficulty.route.length})`,
        3200,
      );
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
        '徘徊するエンティティに捕まってしまった…。カバンのアイテムは次回に持ち越されます。ウーパールーパーのぬいぐるみをメインハンドに持つと1回助かります！',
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
    // Ignore shortcuts when typing in inputs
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
