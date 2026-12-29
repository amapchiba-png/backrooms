import {
  FLASHLIGHT_MAX_SECONDS,
  ITEM_DEFINITIONS,
  type ItemTypeId,
  type LevelDefinition,
} from '@backrooms/shared';
import type { LevelHintMode } from '../core/SettingsManager';
import type { InventoryManager } from '../inventory/InventoryManager';
import { getItemIconDataUrl } from '../inventory/ItemArt';

export interface GameHudCallbacks {
  onOpenBag: () => void;
  onOpenQuickBasket: () => void;
  onOpenShop: () => void;
  onOpenCrane: () => void;
  onOpenPlayHub: () => void;
  onOpenMaps: () => void;
  onOpenEncyclopedia: () => void;
  onCheckUpdate: () => void;
  onOpenSettings: () => void;
  onExitToMenu: () => void;
  onToggleFlashlight: () => void;
  onUseMainHand: () => void;
  onUseSubHand: () => void;
  onUseCombined: () => void;
  onSelectHandItem: (instanceId: string | null, hand: 'main' | 'sub') => void;
  onInspectWorldBasket: () => void;
  onInspectArrivedBird: () => void;
  onOpenKeypad: () => void;
  onPressElevatorBtn: () => void;
  onToggleShelterDoor: () => void;
  onInsertKeyhole: () => void;
  onTryRandomDoor: () => void;
  onOpenCardboardBox: () => void;
  onFixBreaker: () => void;
  onToggleBoat: () => void;
  onToggleDiveHelmet: () => void;
  onDiveUnderwater: () => void;
  onUseHeadphones: () => void;
  onRemoveHeadphones: () => void;
  onMoveVector: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onSprintChange: (sprinting: boolean) => void;
  onJump: () => void;
  onSpectateStep: (dir: -1 | 1) => void;
  onSelfRevive: () => void;
  onUseMedkitSelf: () => void;
  onReviveAlly: () => void;
}

export class GameHud {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly callbacks: GameHudCallbacks;

  private readonly levelTitleEl: HTMLDivElement;
  private readonly levelRouteEl: HTMLDivElement;
  private readonly topLeftEl: HTMLDivElement;
  private readonly detailsToggleBtn: HTMLButtonElement;
  private mobileCollapsed = window.innerWidth <= 760;
  private readonly sanityBarEl: HTMLDivElement;
  private readonly staminaBarEl: HTMLDivElement;
  private readonly speedBadgeEl: HTMLSpanElement;
  private readonly juiceBadgeEl: HTMLSpanElement;
  private readonly chaseBadgeEl: HTMLSpanElement;
  private readonly exhaustedBadgeEl: HTMLSpanElement;
  private readonly safeBadgeEl: HTMLSpanElement;
  private readonly breakerBadgeEl: HTMLSpanElement;
  private readonly onlineBadgeEl: HTMLSpanElement;
  private readonly flashlightBadgeEl: HTMLSpanElement;
  private readonly sanityHallucinationEl: HTMLDivElement;
  private smilerFaceEls: HTMLElement[] = [];
  private lastSanityPct = -1;
  private lastStaminaPct = -1;
  private lastOnlineText = '';
  private lastFlashlightText = '';
  private lastSpeedText = '';
  private lastJuiceText = '';
  private lastDangerOpacity = '';
  private lastHallucinationCount = -1;
  private readonly miniMapWrapEl: HTMLDivElement;
  private readonly miniMapTitleEl: HTMLElement | null;
  private readonly miniMapCanvas: HTMLCanvasElement;
  private readonly miniMapCtx: CanvasRenderingContext2D;
  private readonly miniMapToggleBtn: HTMLButtonElement;
  private miniMapEnabled = true;
  private miniMapLastDrawMs = 0;
  private miniMapCacheCanvas: HTMLCanvasElement | null = null;
  private miniMapCacheKey = '';
  private lastMiniMapTitle = '';
  private lastBreakerText = '';
  private readonly handPreviewEl: HTMLDivElement;
  private readonly useButtonsWrapEl: HTMLDivElement;
  private readonly quickBarEl: HTMLDivElement;
  private readonly equipTargetBtn: HTMLButtonElement;
  private readonly headphoneRowEl: HTMLDivElement;
  private readonly toastEl: HTMLDivElement;
  private readonly dangerVignetteEl: HTMLDivElement;
  private readonly flashlightBtn: HTMLButtonElement;
  private readonly updateBtn: HTMLButtonElement;
  private readonly sprintBtn: HTMLButtonElement;
  private readonly worldBasketBtn: HTMLButtonElement;
  private readonly arrivedBirdBtn: HTMLButtonElement;
  private readonly keypadBtn: HTMLButtonElement;
  private readonly elevatorBtn: HTMLButtonElement;
  private readonly shelterDoorBtn: HTMLButtonElement;
  private readonly keyholeBtn: HTMLButtonElement;
  private readonly randomDoorBtn: HTMLButtonElement;
  private readonly cardboardBtn: HTMLButtonElement;
  private readonly breakerBtn: HTMLButtonElement;
  private readonly reviveAllyBtn: HTMLButtonElement;
  private readonly downedOverlayEl: HTMLDivElement;
  private readonly downedMsgEl: HTMLDivElement;
  private readonly downedProgressEl: HTMLDivElement;
  private readonly selfReviveBtn: HTMLButtonElement;
  private readonly selfMedkitBtn: HTMLButtonElement;
  private readonly boatBtn: HTMLButtonElement;
  private readonly helmetBtn: HTMLButtonElement;
  private readonly diveBtn: HTMLButtonElement;
  private readonly divingOverlayEl: HTMLDivElement;
  private readonly underwaterOverlayEl: HTMLDivElement;
  private readonly boatBowEl: HTMLDivElement;
  private readonly fpStageEl: HTMLDivElement;
  private readonly paperOverlayEl: HTMLDivElement;
  private readonly transitionOverlayEl: HTMLDivElement;
  private readonly transitionTitleEl: HTMLDivElement;
  private readonly transitionNarrativeEl: HTMLDivElement;
  private readonly resultOverlayEl: HTMLDivElement;
  private readonly spectatorBarEl: HTMLDivElement;
  private readonly spectatorNameEl: HTMLSpanElement;

  private hintMode: LevelHintMode = 'full';
  private lastLevelDef: LevelDefinition | null = null;
  private lastStepIndex = 0;
  private lastTotalSteps = 1;
  private equipTargetHand: 'main' | 'sub' = 'main';
  private headphonesWorn = false;

  private toastTimer: number | null = null;
  private sprintActive = false;
  private joyAutoSprint = false;

  private joyPointerId: number | null = null;
  private joyCenterX = 0;
  private joyCenterY = 0;
  private readonly joyKnobEl: HTMLDivElement;
  private readonly joyBaseEl: HTMLDivElement;

  private lookPointerId: number | null = null;
  private lookLastX = 0;
  private lookLastY = 0;

  constructor(inventory: InventoryManager, callbacks: GameHudCallbacks) {
    this.inventory = inventory;
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.className = 'game-hud hidden';
    this.root.innerHTML = `
      <div class="danger-vignette" data-danger></div>
      <div class="sanity-hallucination-layer hidden" data-sanity-hallucination>
        <div class="sanity-warn-banner">⚠️ 正気度が限界に近い！アーモンドウォーターを飲め！</div>
      </div>
      <div class="underwater-overlay hidden" data-underwater-overlay></div>
      <div class="diving-helmet-overlay hidden" data-diving-helmet-overlay>
        <div class="dh-viewport-ring"></div>
        <div class="dh-label">🤿 DIVING HELMET ON（飲食不可）</div>
      </div>
      <div class="boat-bow-overlay hidden" data-boat-bow></div>
      <div class="look-touch-zone" data-look-zone></div>

      <!-- 紙＋ペン両手持ち時に画面の大部分を覆う紙（歩ける） -->
      <div class="fp-paper-fullscreen hidden" data-paper-overlay>
        <div class="fp-paper-sheet">
          <div class="fp-paper-title">📄 紙 ＋ ペン を両手に装備中</div>
          <div class="fp-paper-sub">「まとめて使用」で壁に画像ファイルを貼る、または鳥のぬいぐるみ用の手紙を書けます！</div>
        </div>
      </div>

      <!-- 一人称の手＋アイテム描画（両手・片手・サイズ別） -->
      <div class="fp-stage" data-fp-stage></div>

      <div class="hud-top-left" data-hud-top-left>
        <div class="hud-level-header">
          <div class="hud-level-title" data-level-title>Level 0</div>
          <button type="button" class="hud-collapse-btn" data-action="toggle-details" title="詳細を折りたたむ">▼</button>
        </div>
        <div class="hud-level-route" data-level-route>1 / 8 → Level 3999</div>
        <div class="hud-bars">
          <div class="stat-row">
            <span>正気度</span>
            <div class="stat-bar"><div class="stat-fill sanity-fill" data-sanity-bar></div></div>
          </div>
          <div class="stat-row">
            <span>スタミナ</span>
            <div class="stat-bar"><div class="stat-fill stamina-fill" data-stamina-bar></div></div>
          </div>
        </div>
        <div class="hud-badges">
          <span class="hud-badge" data-flashlight-badge>🔦 60:00</span>
          <span class="hud-badge online-hud-badge" data-online-badge>👤 Wanderer</span>
          <span class="hud-badge safe-badge hidden" data-safe-badge>🛡 安全階層</span>
          <span class="hud-badge breaker-badge hidden" data-breaker-badge>⚡ 配電盤: 残り 9 / 9個</span>
          <span class="hud-badge chase-badge hidden" data-chase-badge>🔥 逃走中：スタミナ無限</span>
          <span class="hud-badge juice-badge hidden" data-juice-badge>🍊 ジュース効果（スタミナ減らない）</span>
          <span class="hud-badge exhausted-badge hidden" data-exhausted-badge>😮‍💨 息切れ中（満タンまで歩き）</span>
          <span class="hud-badge speed-badge hidden" data-speed-badge>⚡ 速度UP</span>
        </div>
      </div>

      <div class="hud-top-right">
        <button class="btn btn-accent hud-btn" data-action="bag">🎒 カバン</button>
        <button class="btn btn-secondary hud-btn" data-action="quick-basket">🧺 かご</button>
        <button class="btn btn-accent hud-btn" data-action="play-hub">🎮 遊ぶ</button>
        <button class="btn btn-secondary hud-btn" data-action="shop">🏪 売店</button>
        <button class="btn btn-secondary hud-btn" data-action="maps">🗺️ 地図</button>
        <button class="btn btn-secondary hud-btn" data-action="toggle-minimap" title="プレイ画面のミニ地図を表示/非表示">📍 ミニ地図</button>
        <button class="btn btn-secondary hud-btn" data-action="encyclopedia">📖 図鑑</button>
        <button class="btn btn-secondary hud-btn" data-action="update">🔄 更新</button>
        <button class="btn btn-secondary hud-btn" data-action="settings">⚙️</button>
        <button class="btn btn-secondary hud-btn" data-action="exit">🚪 退出</button>
      </div>

      <div class="hud-minimap-wrap hidden" data-minimap-wrap>
        <div class="hud-minimap-head">
          <span data-minimap-title>🗺️ ミニ地図</span>
          <button type="button" class="hud-minimap-close" data-action="close-minimap" title="ミニ地図を隠す">✕</button>
        </div>
        <canvas class="hud-minimap-canvas" width="144" height="144" data-minimap-canvas></canvas>
      </div>

      <div class="downed-overlay hidden" data-downed-overlay style="position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:35;background:rgba(15,23,42,0.92);border:2px solid #38bdf8;border-radius:14px;padding:12px 18px;text-align:center;color:#f8fafc;min-width:260px;max-width:92vw;box-shadow:0 8px 28px rgba(0,0,0,0.7);pointer-events:auto;">
        <div data-downed-msg style="font-size:13.5px;font-weight:700;margin-bottom:8px;">🩹 地面にうずくまっています（敵には襲われません）</div>
        <div style="height:8px;background:#1e293b;border-radius:999px;overflow:hidden;margin-bottom:10px;">
          <div data-downed-progress style="height:100%;width:0%;background:#38bdf8;transition:width 0.1s linear;"></div>
        </div>
        <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
          <button type="button" class="btn btn-accent btn-small hidden" data-action="self-revive">🩹 自力で蘇生する（8秒）</button>
          <button type="button" class="btn btn-danger btn-small hidden" data-action="self-medkit">🏥 医療キットで今すぐ治す</button>
        </div>
      </div>

      <div class="crosshair">+</div>
      <div class="hud-interact-stack">
        <button class="btn btn-accent hidden" data-action="inspect-basket">🧺 アイテムのかごの中身を見る</button>
        <button class="btn btn-primary hidden" data-action="inspect-bird">🐦 鳥のぬいぐるみの手紙を読む</button>
        <button class="btn btn-primary hidden" data-action="open-keypad">🎨 色パスワードを入力</button>
        <button class="btn btn-primary hidden" data-action="press-elevator">🛗 エレベーターのボタンを押す（3秒で移動）</button>
        <button class="btn btn-accent hidden" data-action="toggle-shelter-door">🚪 避難部屋の扉を閉める</button>
        <button class="btn btn-primary hidden" data-action="insert-keyhole">🔑 鍵穴に鍵を差す</button>
        <button class="btn btn-primary hidden" data-action="try-random-door">🚪 この扉を開ける</button>
        <button class="btn btn-accent hidden" data-action="open-cardboard">📦 段ボールを開ける（ランダムアイテム）</button>
        <button class="btn btn-primary hidden" data-action="fix-breaker">⚡ 配電盤を修理する (0/9)</button>
        <button class="btn btn-accent hidden" data-action="revive-ally">💖 仲間を蘇生する（6秒）</button>
        <button class="btn btn-primary hidden" data-action="toggle-boat">🚣 ボートに乗る</button>
        <button class="btn btn-accent hidden" data-action="toggle-helmet">🤿 潜水用ヘルメットを着ける</button>
        <button class="btn btn-primary hidden" data-action="dive-underwater">⬇ 海に潜る（水中洞窟へ）</button>
      </div>
      <div class="hud-toast hidden" data-toast></div>

      <div class="hud-bottom-left">
        <div class="joystick-base" data-joy-base>
          <div class="joystick-knob" data-joy-knob></div>
        </div>
        <div class="hud-left-btns">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-secondary hud-sprint-btn" data-action="sprint">🏃 ダッシュ</button>
            <button class="btn btn-secondary hud-sprint-btn" data-action="jump" title="Spaceキーでもジャンプ可能">⬆️ ジャンプ</button>
          </div>
          <div class="hud-headphone-row" data-headphone-row></div>
        </div>
      </div>

      <div class="hud-bottom-right">
        <div class="hud-hand-row">
          <div class="hud-hand-preview" data-hand-preview></div>
          <div class="hud-action-col">
            <div class="hud-use-buttons" data-use-buttons></div>
            <button class="btn btn-secondary btn-small hud-fl-btn" data-action="flashlight">🔦 ライト</button>
          </div>
        </div>
        <div class="hud-quick-header">
          <button type="button" class="btn btn-small btn-secondary" data-action="toggle-target-hand">
            装備先: メインハンド(右)
          </button>
        </div>
        <div class="hud-quick-bar" data-quick-bar></div>
      </div>

      <div class="result-overlay hidden" data-result-overlay></div>
      <div class="spectator-bar hidden" data-spectator-bar style="position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:40;display:flex;align-items:center;gap:10px;padding:10px 16px;background:rgba(15,23,42,0.92);border:2px solid #38bdf8;border-radius:14px;color:#f8fafc;box-shadow:0 8px 28px rgba(0,0,0,0.65);pointer-events:auto;">
        <span>👁️ パーティー観戦中: <strong data-spectator-name>-</strong> の視点</span>
        <button type="button" class="btn btn-small btn-secondary" data-action="spec-prev">◀ 前の人</button>
        <button type="button" class="btn btn-small btn-secondary" data-action="spec-next">次の人 ▶</button>
        <button type="button" class="btn btn-small btn-danger" data-action="spec-exit">🚪 メニューへ</button>
      </div>
      <div class="level-transition-overlay hidden" data-level-transition>
        <div class="lt-narrative" data-lt-narrative></div>
        <div class="lt-title" data-lt-title></div>
      </div>
    `;

    this.topLeftEl = this.root.querySelector('[data-hud-top-left]')!;
    this.detailsToggleBtn = this.root.querySelector('[data-action="toggle-details"]')!;
    this.levelTitleEl = this.root.querySelector('[data-level-title]')!;
    this.levelRouteEl = this.root.querySelector('[data-level-route]')!;

    const syncCollapseUi = () => {
      this.topLeftEl.classList.toggle('is-collapsed', this.mobileCollapsed);
      this.detailsToggleBtn.textContent = this.mobileCollapsed ? '▼' : '▲';
    };
    syncCollapseUi();
    this.detailsToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.mobileCollapsed = !this.mobileCollapsed;
      syncCollapseUi();
    });
    this.sanityBarEl = this.root.querySelector('[data-sanity-bar]')!;
    this.staminaBarEl = this.root.querySelector('[data-stamina-bar]')!;
    this.speedBadgeEl = this.root.querySelector('[data-speed-badge]')!;
    this.juiceBadgeEl = this.root.querySelector('[data-juice-badge]')!;
    this.chaseBadgeEl = this.root.querySelector('[data-chase-badge]')!;
    this.exhaustedBadgeEl = this.root.querySelector('[data-exhausted-badge]')!;
    this.safeBadgeEl = this.root.querySelector('[data-safe-badge]')!;
    this.breakerBadgeEl = this.root.querySelector('[data-breaker-badge]')!;
    this.onlineBadgeEl = this.root.querySelector('[data-online-badge]')!;
    this.flashlightBadgeEl = this.root.querySelector('[data-flashlight-badge]')!;
    this.sanityHallucinationEl = this.root.querySelector('[data-sanity-hallucination]')!;
    this.miniMapWrapEl = this.root.querySelector('[data-minimap-wrap]')!;
    this.miniMapTitleEl = this.root.querySelector('[data-minimap-title]');
    this.miniMapCanvas = this.root.querySelector('[data-minimap-canvas]')!;
    this.miniMapCtx = this.miniMapCanvas.getContext('2d')!;
    this.miniMapToggleBtn = this.root.querySelector('[data-action="toggle-minimap"]')!;
    this.populateSmilerHallucinations();
    this.smilerFaceEls = Array.from(this.sanityHallucinationEl.querySelectorAll<HTMLElement>('.smiler-face'));

    this.miniMapToggleBtn.addEventListener('click', () => {
      this.miniMapEnabled = !this.miniMapEnabled;
      this.miniMapToggleBtn.classList.toggle('btn-primary', this.miniMapEnabled);
      this.miniMapToggleBtn.classList.toggle('btn-secondary', !this.miniMapEnabled);
      if (!this.miniMapEnabled) {
        this.miniMapWrapEl.classList.add('hidden');
      }
    });
    this.root.querySelector('[data-action="close-minimap"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.miniMapEnabled = false;
      this.miniMapWrapEl.classList.add('hidden');
      this.miniMapToggleBtn.classList.remove('btn-primary');
      this.miniMapToggleBtn.classList.add('btn-secondary');
    });
    this.miniMapCanvas.addEventListener('click', () => {
      this.callbacks.onOpenMaps();
    });
    this.handPreviewEl = this.root.querySelector('[data-hand-preview]')!;
    this.useButtonsWrapEl = this.root.querySelector('[data-use-buttons]')!;
    this.quickBarEl = this.root.querySelector('[data-quick-bar]')!;
    this.equipTargetBtn = this.root.querySelector('[data-action="toggle-target-hand"]')!;
    this.headphoneRowEl = this.root.querySelector('[data-headphone-row]')!;
    this.toastEl = this.root.querySelector('[data-toast]')!;
    this.dangerVignetteEl = this.root.querySelector('[data-danger]')!;
    this.flashlightBtn = this.root.querySelector('[data-action="flashlight"]')!;
    this.updateBtn = this.root.querySelector('[data-action="update"]')!;
    this.sprintBtn = this.root.querySelector('[data-action="sprint"]')!;
    this.worldBasketBtn = this.root.querySelector('[data-action="inspect-basket"]')!;
    this.arrivedBirdBtn = this.root.querySelector('[data-action="inspect-bird"]')!;
    this.keypadBtn = this.root.querySelector('[data-action="open-keypad"]')!;
    this.elevatorBtn = this.root.querySelector('[data-action="press-elevator"]')!;
    this.shelterDoorBtn = this.root.querySelector('[data-action="toggle-shelter-door"]')!;
    this.keyholeBtn = this.root.querySelector('[data-action="insert-keyhole"]')!;
    this.randomDoorBtn = this.root.querySelector('[data-action="try-random-door"]')!;
    this.cardboardBtn = this.root.querySelector('[data-action="open-cardboard"]')!;
    this.breakerBtn = this.root.querySelector('[data-action="fix-breaker"]')!;
    this.reviveAllyBtn = this.root.querySelector('[data-action="revive-ally"]')!;
    this.downedOverlayEl = this.root.querySelector('[data-downed-overlay]')!;
    this.downedMsgEl = this.root.querySelector('[data-downed-msg]')!;
    this.downedProgressEl = this.root.querySelector('[data-downed-progress]')!;
    this.selfReviveBtn = this.root.querySelector('[data-action="self-revive"]')!;
    this.selfMedkitBtn = this.root.querySelector('[data-action="self-medkit"]')!;
    this.boatBtn = this.root.querySelector('[data-action="toggle-boat"]')!;
    this.helmetBtn = this.root.querySelector('[data-action="toggle-helmet"]')!;
    this.diveBtn = this.root.querySelector('[data-action="dive-underwater"]')!;
    this.divingOverlayEl = this.root.querySelector('[data-diving-helmet-overlay]')!;
    this.underwaterOverlayEl = this.root.querySelector('[data-underwater-overlay]')!;
    this.boatBowEl = this.root.querySelector('[data-boat-bow]')!;
    this.fpStageEl = this.root.querySelector('[data-fp-stage]')!;
    this.paperOverlayEl = this.root.querySelector('[data-paper-overlay]')!;
    this.transitionOverlayEl = this.root.querySelector('[data-level-transition]')!;
    this.transitionTitleEl = this.root.querySelector('[data-lt-title]')!;
    this.transitionNarrativeEl = this.root.querySelector('[data-lt-narrative]')!;
    this.resultOverlayEl = this.root.querySelector('[data-result-overlay]')!;
    this.spectatorBarEl = this.root.querySelector('[data-spectator-bar]')!;
    this.spectatorNameEl = this.root.querySelector('[data-spectator-name]')!;
    this.joyBaseEl = this.root.querySelector('[data-joy-base]')!;
    this.joyKnobEl = this.root.querySelector('[data-joy-knob]')!;

    this.root.querySelector('[data-action="jump"]')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.callbacks.onJump();
    });
    this.root.querySelector('[data-action="bag"]')?.addEventListener('click', () => {
      this.callbacks.onOpenBag();
    });
    this.root.querySelector('[data-action="quick-basket"]')?.addEventListener('click', () => {
      this.callbacks.onOpenQuickBasket();
    });
    this.root.querySelector('[data-action="shop"]')?.addEventListener('click', () => {
      this.callbacks.onOpenShop();
    });
    this.root.querySelector('[data-action="play-hub"]')?.addEventListener('click', () => {
      this.callbacks.onOpenPlayHub();
    });
    this.selfMedkitBtn.addEventListener('click', () => {
      this.callbacks.onUseMedkitSelf();
    });
    this.root.querySelector('[data-action="maps"]')?.addEventListener('click', () => {
      this.callbacks.onOpenMaps();
    });
    this.root.querySelector('[data-action="encyclopedia"]')?.addEventListener('click', () => {
      this.callbacks.onOpenEncyclopedia();
    });
    this.root.querySelector('[data-action="update"]')?.addEventListener('click', () => {
      this.callbacks.onCheckUpdate();
    });
    this.root.querySelector('[data-action="settings"]')?.addEventListener('click', () => {
      this.callbacks.onOpenSettings();
    });
    this.root.querySelector('[data-action="exit"]')?.addEventListener('click', () => {
      this.callbacks.onExitToMenu();
    });
    this.root.querySelector('[data-action="spec-prev"]')?.addEventListener('click', () => {
      this.callbacks.onSpectateStep(-1);
    });
    this.root.querySelector('[data-action="spec-next"]')?.addEventListener('click', () => {
      this.callbacks.onSpectateStep(1);
    });
    this.root.querySelector('[data-action="spec-exit"]')?.addEventListener('click', () => {
      this.callbacks.onExitToMenu();
    });
    this.worldBasketBtn.addEventListener('click', () => {
      this.callbacks.onInspectWorldBasket();
    });
    this.arrivedBirdBtn.addEventListener('click', () => {
      this.callbacks.onInspectArrivedBird();
    });
    this.keypadBtn.addEventListener('click', () => {
      this.callbacks.onOpenKeypad();
    });
    this.elevatorBtn.addEventListener('click', () => {
      this.callbacks.onPressElevatorBtn();
    });
    this.shelterDoorBtn.addEventListener('click', () => {
      this.callbacks.onToggleShelterDoor();
    });
    this.keyholeBtn.addEventListener('click', () => {
      this.callbacks.onInsertKeyhole();
    });
    this.randomDoorBtn.addEventListener('click', () => {
      this.callbacks.onTryRandomDoor();
    });
    this.cardboardBtn.addEventListener('click', () => {
      this.callbacks.onOpenCardboardBox();
    });
    this.breakerBtn.addEventListener('click', () => {
      this.callbacks.onFixBreaker();
    });
    this.reviveAllyBtn.addEventListener('click', () => {
      this.callbacks.onReviveAlly();
    });
    this.selfReviveBtn.addEventListener('click', () => {
      this.callbacks.onSelfRevive();
    });
    this.boatBtn.addEventListener('click', () => {
      this.callbacks.onToggleBoat();
    });
    this.helmetBtn.addEventListener('click', () => {
      this.callbacks.onToggleDiveHelmet();
    });
    this.diveBtn.addEventListener('click', () => {
      this.callbacks.onDiveUnderwater();
    });
    this.flashlightBtn.addEventListener('click', () => {
      this.callbacks.onToggleFlashlight();
    });
    this.sprintBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.sprintActive = !this.sprintActive;
      this.syncSprintState();
    });
    this.equipTargetBtn.addEventListener('click', () => {
      this.equipTargetHand = this.equipTargetHand === 'main' ? 'sub' : 'main';
      this.equipTargetBtn.textContent =
        this.equipTargetHand === 'main' ? '装備先: メインハンド(右)' : '装備先: サブハンド(左)';
      this.renderQuickHandBar();
    });

    this.setupTouchJoystick();
    this.setupTouchLook();

    this.inventory.onChange(() => this.renderQuickHandBar());
    this.renderQuickHandBar();
  }

  show(): void {
    this.root.classList.remove('hidden');
    this.resultOverlayEl.classList.add('hidden');
    this.renderQuickHandBar();
  }

  hide(): void {
    this.root.classList.add('hidden');
    this.sprintActive = false;
    this.joyAutoSprint = false;
    this.joyPointerId = null;
    this.lookPointerId = null;
    this.joyBaseEl.classList.remove('joy-sprinting');
    this.joyKnobEl.style.transform = 'translate(0px, 0px)';
    this.sprintBtn.classList.remove('active');
    this.callbacks.onSprintChange(false);
    this.callbacks.onMoveVector(0, 0);
  }

  setHeadphonesWorn(worn: boolean): void {
    this.headphonesWorn = worn;
    this.renderHeadphoneControls();
  }

  setHintMode(mode: LevelHintMode): void {
    this.hintMode = mode;
    if (this.lastLevelDef) {
      this.setLevelInfo(this.lastLevelDef, this.lastStepIndex, this.lastTotalSteps);
    }
  }

  setLevelInfo(def: LevelDefinition, stepIndex: number, totalSteps: number): void {
    this.lastLevelDef = def;
    this.lastStepIndex = stepIndex;
    this.lastTotalSteps = totalSteps;

    if (this.hintMode === 'hidden') {
      this.levelTitleEl.textContent = `${def.levelNumber}`;
      this.levelRouteEl.classList.add('hidden');
    } else if (this.hintMode === 'compact') {
      this.levelTitleEl.textContent = `${def.levelNumber}: ${def.name}`;
      this.levelRouteEl.classList.remove('hidden');
      this.levelRouteEl.textContent = `進行 ${stepIndex + 1} / ${totalSteps}`;
    } else {
      this.levelTitleEl.textContent = `${def.levelNumber}: ${def.name}`;
      this.levelRouteEl.classList.remove('hidden');
      this.levelRouteEl.textContent = `進行 ${stepIndex + 1} / ${totalSteps} ｜ ${def.fandomRouteHint}`;
    }
    this.safeBadgeEl.classList.toggle('hidden', !def.isSafeLevel);
  }

  setLevel7Ui(opts: {
    showBoatBtn: boolean;
    inBoat: boolean;
    showHelmetBtn: boolean;
    wearingHelmet: boolean;
    showDiveBtn: boolean;
    submerged: boolean;
  }): void {
    this.boatBtn.classList.toggle('hidden', !opts.showBoatBtn);
    this.boatBtn.textContent = opts.inBoat ? '🚣 ボートから降りる' : '🚣 ボートに乗る';
    this.helmetBtn.classList.toggle('hidden', !opts.showHelmetBtn);
    this.helmetBtn.textContent = opts.wearingHelmet
      ? '🤿 潜水用ヘルメットを外す'
      : '🤿 潜水用ヘルメットを着ける';
    this.diveBtn.classList.toggle('hidden', !opts.showDiveBtn);
    this.divingOverlayEl.classList.toggle('hidden', !opts.wearingHelmet);
    this.underwaterOverlayEl.classList.toggle('hidden', !opts.submerged);
    this.boatBowEl.classList.toggle('hidden', !opts.inBoat);
  }

  setLevel1Prompts(opts: {
    showElevatorBtn: boolean;
    showShelterDoorBtn: boolean;
    shelterClosed: boolean;
    showKeyholeBtn: boolean;
    keyholesInserted: number;
    keysOwned: number;
    showRandomDoorBtn: boolean;
    showCardboardBtn?: boolean;
    showBreakerBtn?: boolean;
    breakersFixed?: number;
  }): void {
    this.elevatorBtn.classList.toggle('hidden', !opts.showElevatorBtn);
    this.shelterDoorBtn.classList.toggle('hidden', !opts.showShelterDoorBtn);
    this.shelterDoorBtn.textContent = opts.shelterClosed
      ? '🚪 避難部屋の扉を開ける'
      : '🚪 避難部屋の扉を閉める（敵を締出す）';
    this.keyholeBtn.classList.toggle('hidden', !opts.showKeyholeBtn);
    this.keyholeBtn.textContent = `🔑 鍵穴に鍵を差す (${opts.keyholesInserted}/4 ｜ 所持鍵:${opts.keysOwned})`;
    this.randomDoorBtn.classList.toggle('hidden', !opts.showRandomDoorBtn);
    this.cardboardBtn.classList.toggle('hidden', !opts.showCardboardBtn);
    this.breakerBtn.classList.toggle('hidden', !opts.showBreakerBtn);
    if (opts.showBreakerBtn) {
      this.breakerBtn.textContent = `⚡ 配電盤を修理する (${opts.breakersFixed ?? 0}/9)`;
    }
  }

  setWorldInteractPrompts(opts: {
    nearBasket: boolean;
    nearLockedElevator: boolean;
    nearArrivedBird: boolean;
  }): void {
    this.worldBasketBtn.classList.toggle('hidden', !opts.nearBasket);
    this.keypadBtn.classList.toggle('hidden', !opts.nearLockedElevator);
    this.arrivedBirdBtn.classList.toggle('hidden', !opts.nearArrivedBird);
  }

  updateStats(params: {
    sanity: number;
    stamina: number;
    speedBoostTimer: number;
    juiceEffectTimer: number;
    flashlightOn: boolean;
    nearestEnemyDist: number;
    isChased: boolean;
    staminaExhausted: boolean;
    onlinePeers: number;
  }): void {
    const sanityPct = Math.round(Math.max(0, Math.min(100, params.sanity)) * 2) / 2;
    if (sanityPct !== this.lastSanityPct) {
      this.lastSanityPct = sanityPct;
      this.sanityBarEl.style.width = `${sanityPct}%`;
    }
    const staminaPct = Math.round(Math.max(0, Math.min(100, params.stamina)) * 2) / 2;
    if (staminaPct !== this.lastStaminaPct) {
      this.lastStaminaPct = staminaPct;
      this.staminaBarEl.style.width = `${staminaPct}%`;
    }
    this.staminaBarEl.classList.toggle('stamina-infinite', params.isChased || params.juiceEffectTimer > 0);
    this.staminaBarEl.classList.toggle(
      'stamina-exhausted',
      params.staminaExhausted && !params.isChased && params.juiceEffectTimer <= 0,
    );
    this.chaseBadgeEl.classList.toggle('hidden', !params.isChased);
    this.juiceBadgeEl.classList.toggle('hidden', params.juiceEffectTimer <= 0);
    if (params.juiceEffectTimer > 0) {
      const jt = `🍊 ジュース効果 (${Math.ceil(params.juiceEffectTimer)}s・スタミナ不減)`;
      if (jt !== this.lastJuiceText) {
        this.lastJuiceText = jt;
        this.juiceBadgeEl.textContent = jt;
      }
    }
    this.exhaustedBadgeEl.classList.toggle(
      'hidden',
      !params.staminaExhausted || params.isChased || params.juiceEffectTimer > 0,
    );

    const onlineText = `👤 ${this.inventory.playerName} ｜ 🌐 ${this.inventory.roomId} (${params.onlinePeers + 1}人)`;
    if (onlineText !== this.lastOnlineText) {
      this.lastOnlineText = onlineText;
      this.onlineBadgeEl.textContent = onlineText;
    }

    if (params.speedBoostTimer > 0) {
      this.speedBadgeEl.classList.remove('hidden');
      const st = `⚡ 速度UP (${Math.ceil(params.speedBoostTimer)}s)`;
      if (st !== this.lastSpeedText) {
        this.lastSpeedText = st;
        this.speedBadgeEl.textContent = st;
      }
    } else {
      this.speedBadgeEl.classList.add('hidden');
    }

    const secs = Math.ceil(this.inventory.flashlightSeconds);
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    const pct = Math.round((this.inventory.flashlightSeconds / FLASHLIGHT_MAX_SECONDS) * 100);
    const flText = `🔦 ${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')} (${pct}%)`;
    if (flText !== this.lastFlashlightText) {
      this.lastFlashlightText = flText;
      this.flashlightBadgeEl.textContent = flText;
    }
    this.flashlightBtn.classList.toggle('active', params.flashlightOn);
    this.flashlightBtn.disabled = !this.inventory.canUseFlashlight();

    const dangerAlpha =
      params.nearestEnemyDist < 10 ? Math.max(0, (10 - params.nearestEnemyDist) / 10) * 0.65 : 0;
    const dangerStr = dangerAlpha.toFixed(2);
    if (dangerStr !== this.lastDangerOpacity) {
      this.lastDangerOpacity = dangerStr;
      this.dangerVignetteEl.style.opacity = dangerStr;
    }

    // 正気度が 1/4（25%）以下になったらスマイラーの顔をたくさん画面に表示して危険を知らせる！
    if (params.sanity <= 25) {
      const severity = Math.max(0, Math.min(1, (25 - params.sanity) / 25));
      this.sanityHallucinationEl.classList.remove('hidden');
      this.sanityHallucinationEl.style.opacity = (0.35 + severity * 0.65).toFixed(2);
      const visibleCount = Math.max(4, Math.ceil(4 + severity * (this.smilerFaceEls.length - 4)));
      if (visibleCount !== this.lastHallucinationCount) {
        this.lastHallucinationCount = visibleCount;
        for (let idx = 0; idx < this.smilerFaceEls.length; idx++) {
          this.smilerFaceEls[idx].style.display = idx < visibleCount ? 'block' : 'none';
        }
      }
    } else {
      this.sanityHallucinationEl.classList.add('hidden');
      this.lastHallucinationCount = -1;
    }
  }

  setBreakerProgress(fixed: number, total: number): void {
    if (total <= 0) {
      if (this.lastBreakerText !== '') {
        this.lastBreakerText = '';
        this.breakerBadgeEl.classList.add('hidden');
      }
      return;
    }
    const rem = Math.max(0, total - fixed);
    const nextText =
      rem === 0
        ? `⚡ 配電盤: 全${total}個 修理完了！エレベーター開通！`
        : `⚡ 配電盤: 残り ${rem} / ${total}個（修理済 ${fixed}個）`;
    if (nextText !== this.lastBreakerText) {
      this.lastBreakerText = nextText;
      this.breakerBadgeEl.classList.remove('hidden');
      this.breakerBadgeEl.textContent = nextText;
      this.breakerBadgeEl.classList.toggle('all-fixed', rem === 0);
    }
  }

  setDownedUi(opts: {
    isDowned: boolean;
    canSelfRevive: boolean;
    reviveProgress: number; // 0..1
    revivingNow: boolean;
    remainingSeconds?: number;
    hasMedkit?: boolean;
  }): void {
    this.downedOverlayEl.classList.toggle('hidden', !opts.isDowned);
    if (!opts.isDowned) return;
    this.downedProgressEl.style.width = `${Math.round(Math.max(0, Math.min(1, opts.reviveProgress)) * 100)}%`;
    const remSec = Math.max(0, Math.ceil(opts.remainingSeconds ?? 300));
    const remStr = `${Math.floor(remSec / 60)}:${String(remSec % 60).padStart(2, '0')}`;
    this.selfMedkitBtn.classList.toggle('hidden', !opts.hasMedkit);
    if (opts.revivingNow) {
      this.downedMsgEl.textContent = `🩹 蘇生中... (${Math.round(opts.reviveProgress * 100)}%) ｜ 限界まで ${remStr}`;
      this.selfReviveBtn.classList.add('hidden');
    } else if (opts.canSelfRevive) {
      this.downedMsgEl.textContent = `🩹 うずくまり中（限界まで ${remStr} — 5分経過で高確率で死亡／低確率で自然回復・自力蘇生可）`;
      this.selfReviveBtn.classList.remove('hidden');
    } else {
      this.downedMsgEl.textContent = `🩹 うずくまり中（限界まで ${remStr} — 5分経過で高確率で死亡／低確率で自然回復・仲間の蘇生待ち）`;
      this.selfReviveBtn.classList.add('hidden');
    }
  }

  setReviveAllyPrompt(allyName: string | null, progress = 0, hasMedkit = false): void {
    if (!allyName) {
      this.reviveAllyBtn.classList.add('hidden');
      return;
    }
    this.reviveAllyBtn.classList.remove('hidden');
    this.reviveAllyBtn.textContent = hasMedkit
      ? `🏥 医療キットで ${allyName} を今すぐ治す！`
      : progress > 0
        ? `💖 ${allyName} を蘇生中... (${Math.round(progress * 100)}%)`
        : `💖 ${allyName} を蘇生する（6秒）`;
  }

  /**
   * プレイ画面の小さいミニ地図をリアルタイム描画（現在地＋向いている方向矢印＋出口＋配電盤＋階層対応）
   */
  updateMiniMap(
    map: {
      levelId: string;
      grid: number[][];
      spawnGx: number;
      spawnGz: number;
      exitGx: number;
      exitGz: number;
      extraExits?: Array<{ gx: number; gz: number }>;
      breakers?: Array<{ gx: number; gz: number; fixed: boolean }>;
      floors?: Array<{
        label: string;
        grid: number[][];
        spawnGx?: number;
        spawnGz?: number;
        exitGx?: number;
        exitGz?: number;
      }>;
    } | null,
    playerPos: { levelKey: string; gx: number; gz: number; floorIndex?: number } | null,
    playerYaw: number,
    allies: Array<{ levelKey: string; gx: number; gz: number; floorIndex?: number; name: string }> = [],
  ): void {
    if (!this.miniMapEnabled || !map) {
      this.miniMapWrapEl.classList.add('hidden');
      return;
    }
    const flIdx = playerPos?.floorIndex ?? 0;
    const floorLayer =
      map.floors && map.floors.length > 0
        ? map.floors[Math.min(flIdx, map.floors.length - 1)]
        : null;
    const activeGrid = floorLayer ? floorLayer.grid : map.grid;
    if (!activeGrid || activeGrid.length === 0) {
      this.miniMapWrapEl.classList.add('hidden');
      return;
    }
    const nextTitle = floorLayer ? `🗺️ ミニ地図 (${floorLayer.label})` : '🗺️ ミニ地図';
    if (this.miniMapTitleEl && nextTitle !== this.lastMiniMapTitle) {
      this.lastMiniMapTitle = nextTitle;
      this.miniMapTitleEl.textContent = nextTitle;
    }
    this.miniMapWrapEl.classList.remove('hidden');
    this.miniMapToggleBtn.classList.add('btn-primary');
    this.miniMapToggleBtn.classList.remove('btn-secondary');

    const now = performance.now();
    if (now - this.miniMapLastDrawMs < 140) return;
    this.miniMapLastDrawMs = now;

    const ctx = this.miniMapCtx;
    const W = this.miniMapCanvas.width;
    const H = this.miniMapCanvas.height;

    const rows = activeGrid.length;
    const cols = activeGrid[0].length;
    const cellW = W / cols;
    const cellH = H / rows;

    // 静的な迷路地形（最大900マス）は手書きメモ紙風でオフスクリーンCanvasに1回だけキャッシュ描画！
    const cacheKey = `hand:${map.levelId}:${flIdx}:${rows}x${cols}:${W}x${H}`;
    if (!this.miniMapCacheCanvas || this.miniMapCacheKey !== cacheKey) {
      const c = this.miniMapCacheCanvas ?? document.createElement('canvas');
      c.width = W;
      c.height = H;
      const cctx = c.getContext('2d');
      if (cctx) {
        cctx.fillStyle = '#f3e7c9';
        cctx.fillRect(0, 0, W, H);
        // 薄い紙の方眼
        cctx.strokeStyle = 'rgba(110, 92, 64, 0.14)';
        cctx.lineWidth = 0.8;
        for (let i = 16; i < W; i += 16) {
          cctx.beginPath();
          cctx.moveTo(i, 0);
          cctx.lineTo(i, H);
          cctx.moveTo(0, i);
          cctx.lineTo(W, i);
          cctx.stroke();
        }
        for (let z = 0; z < rows; z++) {
          for (let x = 0; x < cols; x++) {
            const cell = activeGrid[z][x];
            if (cell === 1) {
              cctx.fillStyle = 'rgba(56, 46, 36, 0.34)';
              cctx.fillRect(x * cellW, z * cellH, Math.ceil(cellW), Math.ceil(cellH));
            } else if (cell === 2) {
              cctx.fillStyle = 'rgba(56, 189, 248, 0.4)';
              cctx.fillRect(x * cellW, z * cellH, Math.ceil(cellW), Math.ceil(cellH));
            } else if (cell === 3) {
              cctx.fillStyle = 'rgba(245, 158, 11, 0.38)';
              cctx.fillRect(x * cellW, z * cellH, Math.ceil(cellW), Math.ceil(cellH));
            } else if (cell === 4) {
              cctx.fillStyle = 'rgba(185, 28, 28, 0.38)';
              cctx.fillRect(x * cellW, z * cellH, Math.ceil(cellW), Math.ceil(cellH));
            }
          }
        }
        // 手書きインクの壁境界線
        cctx.strokeStyle = '#2c2219';
        cctx.lineWidth = 1.1;
        for (let z = 0; z < rows; z++) {
          for (let x = 0; x < cols; x++) {
            if (activeGrid[z][x] !== 1) continue;
            const px = x * cellW;
            const py = z * cellH;
            cctx.beginPath();
            if (z > 0 && activeGrid[z - 1][x] !== 1) {
              cctx.moveTo(px, py);
              cctx.lineTo(px + cellW, py);
            }
            if (z < rows - 1 && activeGrid[z + 1][x] !== 1) {
              cctx.moveTo(px, py + cellH);
              cctx.lineTo(px + cellW, py + cellH);
            }
            if (x > 0 && activeGrid[z][x - 1] !== 1) {
              cctx.moveTo(px, py);
              cctx.lineTo(px, py + cellH);
            }
            if (x < cols - 1 && activeGrid[z][x + 1] !== 1) {
              cctx.moveTo(px + cellW, py);
              cctx.lineTo(px + cellW, py + cellH);
            }
            cctx.stroke();
          }
        }
      }
      this.miniMapCacheCanvas = c;
      this.miniMapCacheKey = cacheKey;
    }
    ctx.drawImage(this.miniMapCacheCanvas, 0, 0);

    // Exits (bright emerald green with crisp white ring)
    const drawMiniGoal = (gx: number, gz: number) => {
      ctx.fillStyle = '#22c55e';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc((gx + 0.5) * cellW, (gz + 0.5) * cellH, Math.max(3.2, cellW * 0.42), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    };
    const eGx = floorLayer ? floorLayer.exitGx : map.exitGx;
    const eGz = floorLayer ? floorLayer.exitGz : map.exitGz;
    if (eGx !== undefined && eGz !== undefined) {
      drawMiniGoal(eGx, eGz);
    }
    if (!floorLayer && map.extraExits) {
      for (const ex of map.extraExits) {
        drawMiniGoal(ex.gx, ex.gz);
      }
    }

    // Breakers on Level 3
    if (map.breakers) {
      for (const b of map.breakers) {
        ctx.fillStyle = b.fixed ? '#4ade80' : '#facc15';
        ctx.beginPath();
        ctx.arc((b.gx + 0.5) * cellW, (b.gz + 0.5) * cellH, Math.max(2, cellW * 0.28), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Teammates / allies live markers (bright cyan dots)
    for (const ally of allies) {
      if (ally.levelKey !== map.levelId) continue;
      if (floorLayer && (ally.floorIndex ?? 0) !== flIdx) continue;
      const ax = Math.max(0, Math.min(cols - 1, ally.gx));
      const az = Math.max(0, Math.min(rows - 1, ally.gz));
      const cx = (ax + 0.5) * cellW;
      const cy = (az + 0.5) * cellH;
      ctx.fillStyle = '#06b6d4';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(3, cellW * 0.36), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Player live marker + facing direction cone
    if (playerPos && playerPos.levelKey === map.levelId) {
      const px = Math.max(0, Math.min(cols - 1, playerPos.gx));
      const pz = Math.max(0, Math.min(rows - 1, playerPos.gz));
      const cx = (px + 0.5) * cellW;
      const cy = (pz + 0.5) * cellH;
      const dirX = -Math.sin(playerYaw);
      const dirZ = -Math.cos(playerYaw);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.9)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + dirX * 11, cy + dirZ * 11);
      ctx.stroke();

      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(3.5, cellW * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  private populateSmilerHallucinations(): void {
    const positions: Array<[number, number, number, number]> = [
      [8, 14, 1.1, 0],
      [78, 12, 1.0, 0.3],
      [18, 62, 0.9, 0.6],
      [72, 66, 1.15, 0.9],
      [44, 18, 0.85, 1.2],
      [12, 38, 0.95, 1.5],
      [82, 40, 1.05, 0.4],
      [32, 74, 0.9, 1.1],
      [58, 72, 1.0, 0.8],
      [28, 26, 0.8, 1.7],
      [64, 28, 0.88, 0.2],
      [48, 52, 1.25, 1.4],
      [4, 78, 0.85, 0.5],
      [88, 76, 0.95, 1.3],
    ];
    for (const [left, top, scale, delay] of positions) {
      const face = document.createElement('div');
      face.className = 'smiler-face';
      face.style.left = `${left}%`;
      face.style.top = `${top}%`;
      face.style.transform = `scale(${scale})`;
      face.style.animationDelay = `${delay}s`;
      face.innerHTML = `
        <svg viewBox="0 0 100 100" width="92" height="92" aria-hidden="true">
          <circle cx="50" cy="50" r="44" fill="rgba(2,2,6,0.72)"/>
          <circle cx="34" cy="38" r="7" fill="#ffffff"/>
          <circle cx="66" cy="38" r="7" fill="#ffffff"/>
          <path d="M 22 58 Q 50 86 78 58" stroke="#ffffff" stroke-width="5" fill="none" stroke-linecap="round"/>
          <polygon points="32,64 36,75 40,66" fill="#ffffff"/>
          <polygon points="44,68 48,79 52,68" fill="#ffffff"/>
          <polygon points="56,66 60,75 64,64" fill="#ffffff"/>
        </svg>
      `;
      this.sanityHallucinationEl.appendChild(face);
    }
  }

  private getItemSizeClass(typeId: ItemTypeId, isMiniPlush = false): 'small' | 'medium' | 'large' {
    if (isMiniPlush) return 'medium';
    const def = ITEM_DEFINITIONS[typeId];
    if (def.twoHanded) return 'large';
    const area = def.width * def.height;
    if (area <= 4) return 'small';
    return 'medium';
  }

  private renderHeadphoneControls(): void {
    this.headphoneRowEl.innerHTML = '';
    if (!this.inventory.headphonesOwned) return;

    if (this.headphonesWorn) {
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'btn btn-danger btn-small';
      removeBtn.textContent = '🎧 ヘッドホンを外す';
      removeBtn.addEventListener('click', () => this.callbacks.onRemoveHeadphones());

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-accent btn-small';
      editBtn.textContent = '🎵 曲設定';
      editBtn.addEventListener('click', () => this.callbacks.onUseHeadphones());

      this.headphoneRowEl.append(removeBtn, editBtn);
    } else {
      const useBtn = document.createElement('button');
      useBtn.type = 'button';
      useBtn.className = 'btn btn-accent btn-small';
      useBtn.textContent = '🎧 ヘッドホンを使用';
      useBtn.addEventListener('click', () => this.callbacks.onUseHeadphones());
      this.headphoneRowEl.appendChild(useBtn);
    }
  }

  renderQuickHandBar(): void {
    const mh = this.inventory.mainHand;
    const sh = this.inventory.subHand;
    const isTwoHanded = this.inventory.isHoldingTwoHanded();
    const isPaperPen = this.inventory.isHoldingPaperAndPen();

    // 紙＋ペン両手持ちのときは画面の大部分を紙が覆う（歩ける）
    this.paperOverlayEl.classList.toggle('hidden', !isPaperPen);

    // 1. Hand Summary Preview (小さいぬいぐるみと通常ぬいぐるみを明確に区別！)
    const mhText = mh
      ? `${mh.isMiniPlush ? '【小】' : ''}${ITEM_DEFINITIONS[mh.typeId].shortName}${mh.hasLightAttached ? ' 🔦' : ''}${mh.isMiniPlush ? ' 🤫' : ''}`
      : '空(ライト)';
    const shText = isTwoHanded
      ? '両手持ち'
      : sh
        ? `${sh.isMiniPlush ? '【小】' : ''}${ITEM_DEFINITIONS[sh.typeId].shortName}`
        : '空';
    this.handPreviewEl.innerHTML = `
      <div class="hp-dual">
        <div><span class="hp-label">右(メイン):</span> <strong>${mhText}</strong></div>
        <div><span class="hp-label">左(サブ):</span> <strong>${shText}</strong></div>
      </div>
    `;

    // 2. Dynamic Use Buttons (両手持ち / メインのみ / サブのみ / 両手に別々で「まとめて使用」)
    this.useButtonsWrapEl.innerHTML = '';
    if (isTwoHanded && mh) {
      const btn = document.createElement('button');
      btn.className = 'btn btn-primary btn-small';
      btn.textContent = '使用する';
      btn.addEventListener('click', () => this.callbacks.onUseMainHand());
      this.useButtonsWrapEl.appendChild(btn);
    } else if (mh && sh) {
      const mBtn = document.createElement('button');
      mBtn.className = 'btn btn-primary btn-small';
      mBtn.textContent = 'メインハンドを使用';
      mBtn.addEventListener('click', () => this.callbacks.onUseMainHand());

      const sBtn = document.createElement('button');
      sBtn.className = 'btn btn-secondary btn-small';
      sBtn.textContent = 'サブハンドを使用';
      sBtn.addEventListener('click', () => this.callbacks.onUseSubHand());

      const cBtn = document.createElement('button');
      cBtn.className = 'btn btn-accent btn-small';
      cBtn.textContent = isPaperPen ? '🖼 まとめて使用（壁に貼る）' : 'まとめて使用';
      cBtn.addEventListener('click', () => this.callbacks.onUseCombined());

      this.useButtonsWrapEl.append(mBtn, sBtn, cBtn);
    } else if (mh) {
      const mBtn = document.createElement('button');
      mBtn.className = 'btn btn-primary btn-small';
      mBtn.textContent = 'メインハンドを使用';
      mBtn.addEventListener('click', () => this.callbacks.onUseMainHand());
      this.useButtonsWrapEl.appendChild(mBtn);
    } else if (sh) {
      const sBtn = document.createElement('button');
      sBtn.className = 'btn btn-secondary btn-small';
      sBtn.textContent = 'サブハンドを使用';
      sBtn.addEventListener('click', () => this.callbacks.onUseSubHand());
      this.useButtonsWrapEl.appendChild(sBtn);
    }

    // 3. First-person Held Hands Viewmodel（大きさ別の持ち方＋実際の大きさ比）
    this.fpStageEl.innerHTML = '';
    if (isTwoHanded && mh) {
      const def = ITEM_DEFINITIONS[mh.typeId];
      this.fpStageEl.innerHTML = `
        <div class="fp-two-handed">
          <div class="fp-fist fp-fist-left"></div>
          <img class="fp-item-img fp-size-large" src="${getItemIconDataUrl(mh.typeId)}" alt="${def.name}" draggable="false" />
          <div class="fp-fist fp-fist-right"></div>
        </div>
      `;
    } else {
      let html = '';
      // Left hand (Sub Hand)
      if (sh) {
        const def = ITEM_DEFINITIONS[sh.typeId];
        const sz = this.getItemSizeClass(sh.typeId, Boolean(sh.isMiniPlush));
        html += `
          <div class="fp-hand-left">
            <div class="fp-arm fp-arm-${sz}">
              <img class="fp-item-img fp-size-${sz}" src="${getItemIconDataUrl(sh.typeId)}" alt="${def.name}" draggable="false" />
              <div class="fp-fist"></div>
            </div>
          </div>
        `;
      }
      // Right hand (Main Hand or Flashlight)
      if (mh) {
        const def = ITEM_DEFINITIONS[mh.typeId];
        const sz = this.getItemSizeClass(mh.typeId, Boolean(mh.isMiniPlush));
        html += `
          <div class="fp-hand-right">
            <div class="fp-arm fp-arm-${sz}">
              <img class="fp-item-img fp-size-${sz}" src="${getItemIconDataUrl(mh.typeId)}" alt="${def.name}" draggable="false" />
              <div class="fp-fist"></div>
            </div>
          </div>
        `;
      } else {
        html += `
          <div class="fp-hand-right">
            <div class="fp-arm fp-arm-flashlight">
              <div class="fp-flashlight-body"></div>
              <div class="fp-fist"></div>
            </div>
          </div>
        `;
      }
      this.fpStageEl.innerHTML = html;
    }

    // 4. Headphone controls
    this.renderHeadphoneControls();

    // 5. Grouped Quick-Select Bar (*個数表示)
    this.quickBarEl.innerHTML = '';

    const emptyBtn = document.createElement('button');
    emptyBtn.type = 'button';
    const targetEmpty = this.equipTargetHand === 'main' ? mh === null : sh === null;
    emptyBtn.className = `quick-slot-btn ${targetEmpty ? 'active' : ''}`;
    emptyBtn.innerHTML = `<span class="qs-emoji">🔦</span><span class="qs-name">空手</span>`;
    emptyBtn.addEventListener('click', () =>
      this.callbacks.onSelectHandItem(null, this.equipTargetHand),
    );
    this.quickBarEl.appendChild(emptyBtn);

    const grouped = new Map<
      string,
      { typeId: ItemTypeId; isMiniPlush: boolean; instanceId: string; count: number; isHeld: boolean }
    >();
    const allCarried = [
      ...(mh ? [mh] : []),
      ...(sh ? [sh] : []),
      ...(this.inventory.basketDroppedInWorld ? [] : this.inventory.basket),
      ...this.inventory.items,
    ];

    for (const item of allCarried) {
      const heldInTarget =
        (this.equipTargetHand === 'main' && mh?.instanceId === item.instanceId) ||
        (this.equipTargetHand === 'sub' && sh?.instanceId === item.instanceId);
      const groupKey = item.isMiniPlush ? `${item.typeId}__mini` : item.typeId;
      const existing = grouped.get(groupKey);
      if (existing) {
        existing.count += 1;
        if (heldInTarget) {
          existing.isHeld = true;
          existing.instanceId = item.instanceId;
        }
      } else {
        grouped.set(groupKey, {
          typeId: item.typeId,
          isMiniPlush: Boolean(item.isMiniPlush),
          instanceId: item.instanceId,
          count: 1,
          isHeld: heldInTarget,
        });
      }
    }

    for (const entry of grouped.values()) {
      const def = ITEM_DEFINITIONS[entry.typeId];
      if (!def) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `quick-slot-btn ${entry.isHeld ? 'active' : ''}`;
      btn.style.borderColor = entry.isMiniPlush ? '#38bdf8' : def.accentColor;
      const countHtml = entry.count > 1 ? `<span class="qs-count">*${entry.count}</span>` : '';
      const label = entry.isMiniPlush ? `【小】${def.shortName}` : def.shortName;
      btn.innerHTML = `<img src="${getItemIconDataUrl(def.id)}" alt="${label}" style="${entry.isMiniPlush ? 'transform:scale(0.86);' : ''}" /><span class="qs-name">${label}</span>${countHtml}`;
      btn.addEventListener('click', () =>
        this.callbacks.onSelectHandItem(entry.instanceId, this.equipTargetHand),
      );
      this.quickBarEl.appendChild(btn);
    }
  }

  /**
   * 次のレベルへの自然なフェード遷移演出
   */
  playLevelTransition(narrative: string, nextTitle: string, onSwitch: () => void): void {
    this.transitionNarrativeEl.textContent = narrative;
    this.transitionTitleEl.textContent = nextTitle;
    this.transitionOverlayEl.classList.remove('hidden');
    // Force reflow for fade-in
    void this.transitionOverlayEl.offsetWidth;
    this.transitionOverlayEl.classList.add('visible');

    window.setTimeout(() => {
      onSwitch();
    }, 520);

    window.setTimeout(() => {
      this.transitionOverlayEl.classList.remove('visible');
    }, 1350);

    window.setTimeout(() => {
      this.transitionOverlayEl.classList.add('hidden');
    }, 1850);
  }

  showToast(message: string, durationMs = 2800): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.remove('hidden');
    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.add('hidden');
      this.toastTimer = null;
    }, durationMs);
  }

  showResultScreen(opts: {
    victory: boolean;
    title: string;
    subtitle: string;
    onReturnToMenu: () => void;
  }): void {
    this.sanityHallucinationEl.classList.add('hidden');
    this.setSpectatorUi(false);
    this.resultOverlayEl.classList.remove('hidden');
    this.resultOverlayEl.innerHTML = `
      <div class="result-card ${opts.victory ? 'victory' : 'gameover'}">
        <h2>${opts.title}</h2>
        <p>${opts.subtitle}</p>
        <button class="btn btn-primary btn-lg" data-result-menu>メインメニューへ戻る</button>
      </div>
    `;
    this.resultOverlayEl.querySelector('[data-result-menu]')?.addEventListener('click', () => {
      this.resultOverlayEl.classList.add('hidden');
      opts.onReturnToMenu();
    });
  }

  setUpdateAvailable(available: boolean): void {
    this.updateBtn.textContent = available ? '✨ 更新あり！' : '🔄 更新';
    this.updateBtn.classList.toggle('btn-primary', available);
    this.updateBtn.classList.toggle('btn-secondary', !available);
  }

  setSpectatorUi(active: boolean, targetName = ''): void {
    this.spectatorBarEl.classList.toggle('hidden', !active);
    if (active) {
      this.spectatorNameEl.textContent = targetName || '仲間';
    }
  }

  private setupTouchJoystick(): void {
    const maxRadius = 42;
    this.joyBaseEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.joyPointerId = e.pointerId;
      this.joyBaseEl.setPointerCapture(e.pointerId);
      const rect = this.joyBaseEl.getBoundingClientRect();
      this.joyCenterX = rect.left + rect.width / 2;
      this.joyCenterY = rect.top + rect.height / 2;
      this.updateJoystick(e.clientX, e.clientY, maxRadius);
    });

    this.joyBaseEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      this.updateJoystick(e.clientX, e.clientY, maxRadius);
    });

    const resetJoy = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointerId) return;
      this.joyPointerId = null;
      this.joyAutoSprint = false;
      this.joyBaseEl.classList.remove('joy-sprinting');
      this.joyKnobEl.style.transform = 'translate(0px, 0px)';
      this.callbacks.onMoveVector(0, 0);
      this.syncSprintState();
    };
    this.joyBaseEl.addEventListener('pointerup', resetJoy);
    this.joyBaseEl.addEventListener('pointercancel', resetJoy);
  }

  private syncSprintState(): void {
    const active = this.sprintActive || this.joyAutoSprint;
    this.sprintBtn.classList.toggle('active', active);
    this.callbacks.onSprintChange(active);
  }

  private updateJoystick(clientX: number, clientY: number, maxRadius: number): void {
    const dx = clientX - this.joyCenterX;
    const dy = clientY - this.joyCenterY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxRadius);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    this.joyKnobEl.style.transform = `translate(${kx}px, ${ky}px)`;
    this.callbacks.onMoveVector(kx / maxRadius, ky / maxRadius);

    // スティックを外側いっぱい(82%以上)に倒すと移動しながら自動でダッシュできる！
    const nextAutoSprint = dist >= maxRadius * 0.82;
    if (nextAutoSprint !== this.joyAutoSprint) {
      this.joyAutoSprint = nextAutoSprint;
      this.joyBaseEl.classList.toggle('joy-sprinting', nextAutoSprint);
      this.syncSprintState();
    }
  }

  private setupTouchLook(): void {
    window.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType === 'mouse') return;
        if (this.root.classList.contains('hidden')) return;
        if (e.pointerId === this.joyPointerId) return;
        const target = e.target as HTMLElement | null;
        if (
          target &&
          target.closest(
            'button, input, textarea, select, .joystick-base, .hud-quick-bar, .hud-top-right, .hud-top-left, .hud-bottom-left, .hud-bottom-right, .hud-minimap-wrap, .modal-overlay:not(.hidden), .result-overlay:not(.hidden)',
          )
        ) {
          return;
        }
        this.lookPointerId = e.pointerId;
        this.lookLastX = e.clientX;
        this.lookLastY = e.clientY;
      },
      { passive: true },
    );

    window.addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerId !== this.lookPointerId) return;
        const dx = e.clientX - this.lookLastX;
        const dy = e.clientY - this.lookLastY;
        this.lookLastX = e.clientX;
        this.lookLastY = e.clientY;
        this.callbacks.onLookDelta(dx * 1.45, dy * 1.45);
      },
      { passive: true },
    );

    const endLook = (e: PointerEvent) => {
      if (e.pointerId !== this.lookPointerId) return;
      this.lookPointerId = null;
    };
    window.addEventListener('pointerup', endLook);
    window.addEventListener('pointercancel', endLook);
  }
}
