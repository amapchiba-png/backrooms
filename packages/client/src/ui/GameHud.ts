import {
  FLASHLIGHT_MAX_SECONDS,
  ITEM_DEFINITIONS,
  type LevelDefinition,
} from '@backrooms/shared';
import type { LevelHintMode } from '../core/SettingsManager';
import type { InventoryManager } from '../inventory/InventoryManager';
import { getItemIconDataUrl } from '../inventory/ItemArt';

export interface GameHudCallbacks {
  onOpenBag: () => void;
  onOpenSettings: () => void;
  onExitToMenu: () => void;
  onToggleFlashlight: () => void;
  onUseMainHand: () => void;
  onSelectHandItem: (instanceId: string | null) => void;
  onInspectWorldBasket: () => void;
  onOpenKeypad: () => void;
  onMoveVector: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onSprintChange: (sprinting: boolean) => void;
}

export class GameHud {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly callbacks: GameHudCallbacks;

  private readonly levelTitleEl: HTMLDivElement;
  private readonly levelRouteEl: HTMLDivElement;
  private readonly sanityBarEl: HTMLDivElement;
  private readonly staminaBarEl: HTMLDivElement;
  private readonly speedBadgeEl: HTMLSpanElement;
  private readonly chaseBadgeEl: HTMLSpanElement;
  private readonly safeBadgeEl: HTMLSpanElement;
  private readonly onlineBadgeEl: HTMLSpanElement;
  private readonly flashlightBadgeEl: HTMLSpanElement;
  private readonly handPreviewEl: HTMLDivElement;
  private readonly quickBarEl: HTMLDivElement;
  private readonly toastEl: HTMLDivElement;
  private readonly dangerVignetteEl: HTMLDivElement;
  private readonly flashlightBtn: HTMLButtonElement;
  private readonly useBtn: HTMLButtonElement;
  private readonly sprintBtn: HTMLButtonElement;
  private readonly worldBasketBtn: HTMLButtonElement;
  private readonly keypadBtn: HTMLButtonElement;
  private readonly fpHandEl: HTMLDivElement;
  private readonly resultOverlayEl: HTMLDivElement;

  private hintMode: LevelHintMode = 'full';
  private lastLevelDef: LevelDefinition | null = null;
  private lastStepIndex = 0;
  private lastTotalSteps = 1;

  private toastTimer: number | null = null;
  private sprintActive = false;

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
      <div class="look-touch-zone" data-look-zone></div>

      <div class="hud-top-left">
        <div class="hud-level-title" data-level-title>Level 0</div>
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
          <span class="hud-badge chase-badge hidden" data-chase-badge>🔥 逃走中：スタミナ無限</span>
          <span class="hud-badge speed-badge hidden" data-speed-badge>⚡ 速度UP</span>
        </div>
      </div>

      <div class="hud-top-right">
        <button class="btn btn-accent hud-btn" data-action="bag">🎒 カバン</button>
        <button class="btn btn-secondary hud-btn" data-action="settings">⚙️</button>
        <button class="btn btn-secondary hud-btn" data-action="exit">🚪 退出</button>
      </div>

      <div class="crosshair">+</div>
      <div class="hud-interact-stack">
        <button class="btn btn-accent hidden" data-action="inspect-basket">🧺 アイテムのかごの中身を見る</button>
        <button class="btn btn-primary hidden" data-action="open-keypad">🔢 キーパッドを入力</button>
      </div>
      <div class="hud-toast hidden" data-toast></div>

      <div class="fp-held-hand" data-fp-hand></div>

      <div class="hud-bottom-left">
        <div class="joystick-base" data-joy-base>
          <div class="joystick-knob" data-joy-knob></div>
        </div>
        <button class="btn btn-secondary hud-sprint-btn" data-action="sprint">🏃 ダッシュ</button>
      </div>

      <div class="hud-bottom-right">
        <div class="hud-hand-row">
          <div class="hud-hand-preview" data-hand-preview></div>
          <div class="hud-action-col">
            <button class="btn btn-primary hud-use-btn" data-action="use">使用する</button>
            <button class="btn btn-secondary hud-fl-btn" data-action="flashlight">🔦 ライト</button>
          </div>
        </div>
        <div class="hud-quick-bar" data-quick-bar></div>
      </div>

      <div class="result-overlay hidden" data-result-overlay></div>
    `;

    this.levelTitleEl = this.root.querySelector('[data-level-title]')!;
    this.levelRouteEl = this.root.querySelector('[data-level-route]')!;
    this.sanityBarEl = this.root.querySelector('[data-sanity-bar]')!;
    this.staminaBarEl = this.root.querySelector('[data-stamina-bar]')!;
    this.speedBadgeEl = this.root.querySelector('[data-speed-badge]')!;
    this.chaseBadgeEl = this.root.querySelector('[data-chase-badge]')!;
    this.safeBadgeEl = this.root.querySelector('[data-safe-badge]')!;
    this.onlineBadgeEl = this.root.querySelector('[data-online-badge]')!;
    this.flashlightBadgeEl = this.root.querySelector('[data-flashlight-badge]')!;
    this.handPreviewEl = this.root.querySelector('[data-hand-preview]')!;
    this.quickBarEl = this.root.querySelector('[data-quick-bar]')!;
    this.toastEl = this.root.querySelector('[data-toast]')!;
    this.dangerVignetteEl = this.root.querySelector('[data-danger]')!;
    this.flashlightBtn = this.root.querySelector('[data-action="flashlight"]')!;
    this.useBtn = this.root.querySelector('[data-action="use"]')!;
    this.sprintBtn = this.root.querySelector('[data-action="sprint"]')!;
    this.worldBasketBtn = this.root.querySelector('[data-action="inspect-basket"]')!;
    this.keypadBtn = this.root.querySelector('[data-action="open-keypad"]')!;
    this.fpHandEl = this.root.querySelector('[data-fp-hand]')!;
    this.resultOverlayEl = this.root.querySelector('[data-result-overlay]')!;
    this.joyBaseEl = this.root.querySelector('[data-joy-base]')!;
    this.joyKnobEl = this.root.querySelector('[data-joy-knob]')!;

    this.root.querySelector('[data-action="bag"]')?.addEventListener('click', () => {
      this.callbacks.onOpenBag();
    });
    this.root.querySelector('[data-action="settings"]')?.addEventListener('click', () => {
      this.callbacks.onOpenSettings();
    });
    this.root.querySelector('[data-action="exit"]')?.addEventListener('click', () => {
      this.callbacks.onExitToMenu();
    });
    this.worldBasketBtn.addEventListener('click', () => {
      this.callbacks.onInspectWorldBasket();
    });
    this.keypadBtn.addEventListener('click', () => {
      this.callbacks.onOpenKeypad();
    });
    this.flashlightBtn.addEventListener('click', () => {
      this.callbacks.onToggleFlashlight();
    });
    this.useBtn.addEventListener('click', () => {
      this.callbacks.onUseMainHand();
    });
    this.sprintBtn.addEventListener('click', () => {
      this.sprintActive = !this.sprintActive;
      this.sprintBtn.classList.toggle('active', this.sprintActive);
      this.callbacks.onSprintChange(this.sprintActive);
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
    this.sprintBtn.classList.remove('active');
    this.callbacks.onSprintChange(false);
    this.callbacks.onMoveVector(0, 0);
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

  setWorldInteractPrompts(opts: { nearBasket: boolean; nearLockedElevator: boolean }): void {
    this.worldBasketBtn.classList.toggle('hidden', !opts.nearBasket);
    this.keypadBtn.classList.toggle('hidden', !opts.nearLockedElevator);
  }

  updateStats(params: {
    sanity: number;
    stamina: number;
    speedBoostTimer: number;
    flashlightOn: boolean;
    nearestEnemyDist: number;
    isChased: boolean;
    onlinePeers: number;
  }): void {
    this.sanityBarEl.style.width = `${Math.max(0, Math.min(100, params.sanity))}%`;
    this.staminaBarEl.style.width = `${Math.max(0, Math.min(100, params.stamina))}%`;
    this.staminaBarEl.classList.toggle('stamina-infinite', params.isChased);
    this.chaseBadgeEl.classList.toggle('hidden', !params.isChased);

    this.onlineBadgeEl.textContent = `👤 ${this.inventory.playerName} ｜ 🌐 ${this.inventory.roomId} (${params.onlinePeers + 1}人)`;

    if (params.speedBoostTimer > 0) {
      this.speedBadgeEl.classList.remove('hidden');
      this.speedBadgeEl.textContent = `⚡ 速度UP (${Math.ceil(params.speedBoostTimer)}s)`;
    } else {
      this.speedBadgeEl.classList.add('hidden');
    }

    const secs = Math.ceil(this.inventory.flashlightSeconds);
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    const pct = Math.round((this.inventory.flashlightSeconds / FLASHLIGHT_MAX_SECONDS) * 100);
    this.flashlightBadgeEl.textContent = `🔦 ${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')} (${pct}%)`;
    this.flashlightBtn.classList.toggle('active', params.flashlightOn);
    this.flashlightBtn.disabled = this.inventory.mainHand !== null;

    const dangerAlpha =
      params.nearestEnemyDist < 10 ? Math.max(0, (10 - params.nearestEnemyDist) / 10) * 0.65 : 0;
    this.dangerVignetteEl.style.opacity = dangerAlpha.toFixed(2);
  }

  renderQuickHandBar(): void {
    const mh = this.inventory.mainHand;
    if (mh) {
      const def = ITEM_DEFINITIONS[mh.typeId];
      this.handPreviewEl.innerHTML = `
        <img src="${getItemIconDataUrl(mh.typeId)}" alt="${def.name}" />
        <div>
          <div class="hp-label">メインハンド</div>
          <div class="hp-name">${def.shortName}</div>
        </div>
      `;
      this.useBtn.disabled = false;
      // 手にメインハンドのアイテムを持つ一人称描画！
      this.fpHandEl.innerHTML = `
        <div class="fp-arm">
          <img class="fp-item-img" src="${getItemIconDataUrl(mh.typeId)}" alt="${def.name}" draggable="false" />
          <div class="fp-fist"></div>
        </div>
      `;
    } else {
      this.handPreviewEl.innerHTML = `
        <div class="hp-empty">🔦</div>
        <div>
          <div class="hp-label">メインハンド</div>
          <div class="hp-name">空（ライト可）</div>
        </div>
      `;
      this.useBtn.disabled = true;
      this.fpHandEl.innerHTML = `
        <div class="fp-arm fp-arm-flashlight">
          <div class="fp-flashlight-body"></div>
          <div class="fp-fist"></div>
        </div>
      `;
    }

    this.quickBarEl.innerHTML = '';

    const emptyBtn = document.createElement('button');
    emptyBtn.type = 'button';
    emptyBtn.className = `quick-slot-btn ${mh === null ? 'active' : ''}`;
    emptyBtn.innerHTML = `<span class="qs-emoji">🔦</span><span>空手</span>`;
    emptyBtn.addEventListener('click', () => this.callbacks.onSelectHandItem(null));
    this.quickBarEl.appendChild(emptyBtn);

    // 同じ種類のアイテムは1つのアイコンにまとめ、複数ある時は下に「*個数」を表示
    const grouped = new Map<string, { instanceId: string; count: number; isHeld: boolean }>();
    const allCarried = [
      ...(mh ? [mh] : []),
      ...(this.inventory.basketDroppedInWorld ? [] : this.inventory.basket),
      ...this.inventory.items,
    ];

    for (const item of allCarried) {
      const existing = grouped.get(item.typeId);
      if (existing) {
        existing.count += 1;
        if (mh?.instanceId === item.instanceId) {
          existing.isHeld = true;
          existing.instanceId = item.instanceId;
        }
      } else {
        grouped.set(item.typeId, {
          instanceId: item.instanceId,
          count: 1,
          isHeld: mh?.instanceId === item.instanceId,
        });
      }
    }

    for (const [typeId, entry] of grouped) {
      const def = ITEM_DEFINITIONS[typeId as keyof typeof ITEM_DEFINITIONS];
      if (!def) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `quick-slot-btn ${entry.isHeld ? 'active' : ''}`;
      btn.style.borderColor = def.accentColor;
      const countHtml = entry.count > 1 ? `<span class="qs-count">*${entry.count}</span>` : '';
      btn.innerHTML = `<img src="${getItemIconDataUrl(def.id)}" alt="${def.shortName}" /><span class="qs-name">${def.shortName}</span>${countHtml}`;
      btn.addEventListener('click', () => this.callbacks.onSelectHandItem(entry.instanceId));
      this.quickBarEl.appendChild(btn);
    }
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
      this.joyKnobEl.style.transform = 'translate(0px, 0px)';
      this.callbacks.onMoveVector(0, 0);
    };
    this.joyBaseEl.addEventListener('pointerup', resetJoy);
    this.joyBaseEl.addEventListener('pointercancel', resetJoy);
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
  }

  private setupTouchLook(): void {
    const zone = this.root.querySelector('[data-look-zone]') as HTMLDivElement;
    zone.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return; // Mouse drag-look is handled globally on window
      this.lookPointerId = e.pointerId;
      this.lookLastX = e.clientX;
      this.lookLastY = e.clientY;
      zone.setPointerCapture(e.pointerId);
    });

    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.lookPointerId) return;
      const dx = e.clientX - this.lookLastX;
      const dy = e.clientY - this.lookLastY;
      this.lookLastX = e.clientX;
      this.lookLastY = e.clientY;
      this.callbacks.onLookDelta(dx * 1.45, dy * 1.45);
    });

    const endLook = (e: PointerEvent) => {
      if (e.pointerId !== this.lookPointerId) return;
      this.lookPointerId = null;
    };
    zone.addEventListener('pointerup', endLook);
    zone.addEventListener('pointercancel', endLook);
  }
}
