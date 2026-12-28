import {
  ITEM_DEFINITIONS,
  LEVEL_CATALOG,
  type ItemTypeId,
  type LevelId,
} from '@backrooms/shared';
import {
  BATTERY_CASE_CAPACITY,
  type InventoryItem,
  type InventoryManager,
} from '../inventory/InventoryManager';
import { getItemIconDataUrl } from '../inventory/ItemArt';

const BATTERY_PLUSH_IDS: ItemTypeId[] = [
  'dolphin_plush',
  'lion_plush',
  'crocodile_plush',
  'bird_plush',
];

export interface BatteryUseCallbacks {
  onUseForFlashlight: (batteryItem: InventoryItem) => void;
  onInsertedIntoPlush: (plushId: ItemTypeId, activated: boolean, remaining: number) => void;
  onClose: () => void;
}

export class BatteryUseModal {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly callbacks: BatteryUseCallbacks;
  private activeBattery: InventoryItem | null = null;
  private showingPlushPicker = false;
  private readonly bodyEl: HTMLDivElement;

  constructor(inventory: InventoryManager, callbacks: BatteryUseCallbacks) {
    this.inventory = inventory;
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card helper-modal-card">
        <div class="modal-header">
          <h2>🔋 電池を使う</h2>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>
        <div data-battery-body></div>
      </div>
    `;

    this.bodyEl = this.root.querySelector('[data-battery-body]')!;
    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
  }

  open(batteryItem: InventoryItem): void {
    this.activeBattery = batteryItem;
    this.showingPlushPicker = false;
    this.render();
    this.root.classList.remove('hidden');
  }

  close(): void {
    this.root.classList.add('hidden');
    this.callbacks.onClose();
  }

  private render(): void {
    if (!this.showingPlushPicker) {
      this.bodyEl.innerHTML = `
        <p class="modal-sub" style="margin-bottom:10px;">電池を何に使いますか？</p>
        <div class="battery-choice-grid">
          <button type="button" class="btn btn-primary btn-lg" data-choice="flashlight">
            🔦 懐中電灯に使う<br/><small>満タン（1時間分）に回復</small>
          </button>
          <button type="button" class="btn btn-accent btn-lg" data-choice="plush">
            🧸 ぬいぐるみに使う<br/><small>イルカ / ライオン / ワニ / 鳥</small>
          </button>
        </div>
      `;
      this.bodyEl.querySelector('[data-choice="flashlight"]')?.addEventListener('click', () => {
        const item = this.activeBattery;
        this.close();
        if (item) this.callbacks.onUseForFlashlight(item);
      });
      this.bodyEl.querySelector('[data-choice="plush"]')?.addEventListener('click', () => {
        this.showingPlushPicker = true;
        this.render();
      });
      return;
    }

    const totalBatteries =
      this.inventory.countItemType('battery') + this.inventory.batteryCaseCount;
    this.bodyEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <span class="modal-sub">どのぬいぐるみに電池を入れますか？（所持電池: ${totalBatteries}個）</span>
        <button type="button" class="btn btn-small btn-secondary" data-back>← 戻る</button>
      </div>
      <div class="plush-battery-grid" data-plush-grid></div>
    `;

    this.bodyEl.querySelector('[data-back]')?.addEventListener('click', () => {
      this.showingPlushPicker = false;
      this.render();
    });

    const grid = this.bodyEl.querySelector('[data-plush-grid]')!;
    for (const plushId of BATTERY_PLUSH_IDS) {
      const def = ITEM_DEFINITIONS[plushId];
      const rem = this.inventory.getPlushRemainingBatteriesNeeded(plushId);
      const chargeSecs = this.inventory.getPlushChargeSeconds(plushId);
      const isCharged = chargeSecs > 0;
      const owned = this.inventory.countItemType(plushId) > 0;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `plush-battery-card ${isCharged ? 'charged' : ''}`;
      btn.disabled = isCharged || totalBatteries <= 0;
      btn.innerHTML = `
        <img src="${getItemIconDataUrl(plushId)}" alt="${def.name}" />
        <div class="pb-name">${def.shortName} ${owned ? '' : '(未所持)'}</div>
        <div class="pb-rem">${
          isCharged
            ? `✅ 稼働可能 (${Math.ceil(chargeSecs / 60)}分)`
            : `🔋 あと ${rem}個 で動く`
        }</div>
      `;
      btn.addEventListener('click', () => {
        const res = this.inventory.insertOneBatteryIntoPlush(
          plushId,
          this.activeBattery?.instanceId,
        );
        this.activeBattery = null;
        if (res.ok) {
          this.callbacks.onInsertedIntoPlush(plushId, res.activated, res.remaining);
        }
        this.render();
      });
      grid.appendChild(btn);
    }
  }
}

export interface BatteryCaseCallbacks {
  onUseForFlashlight: () => void;
  onInsertedIntoPlush: (plushId: ItemTypeId, activated: boolean, remaining: number) => void;
  onClose: () => void;
}

export class BatteryCaseModal {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly callbacks: BatteryCaseCallbacks;
  private readonly bodyEl: HTMLDivElement;
  private isOpen = false;

  constructor(inventory: InventoryManager, callbacks: BatteryCaseCallbacks) {
    this.inventory = inventory;
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card helper-modal-card">
        <div class="modal-header">
          <div>
            <h2>🔋 電池ケース（4×10）</h2>
            <p class="modal-sub">電池を最大 ${BATTERY_CASE_CAPACITY} 個しまえます（電池をケースへドラッグ＆ドロップでも収納可）</p>
          </div>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>
        <div data-case-body></div>
      </div>
    `;

    this.bodyEl = this.root.querySelector('[data-case-body]')!;
    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.inventory.onChange(() => {
      if (this.isOpen) this.render();
    });
  }

  open(): void {
    this.isOpen = true;
    this.render();
    this.root.classList.remove('hidden');
  }

  close(): void {
    this.isOpen = false;
    this.root.classList.add('hidden');
    this.callbacks.onClose();
  }

  private render(): void {
    const stored = this.inventory.batteryCaseCount;
    const inBag = this.inventory.countItemType('battery');
    const pct = Math.round((stored / BATTERY_CASE_CAPACITY) * 100);

    this.bodyEl.innerHTML = `
      <div class="shop-balance-bar" style="margin-bottom:10px;">
        <span>🔋 ケース内: <strong>${stored} / ${BATTERY_CASE_CAPACITY} 個</strong></span>
        <span>🎒 カバン内: <strong>${inBag} 個</strong></span>
      </div>
      <div class="fl-bar" style="margin-bottom:12px;"><div class="fl-bar-fill" style="width:${pct}%"></div></div>
      <div class="battery-choice-grid" style="margin-bottom:14px;">
        <button type="button" class="btn btn-primary" data-store="1" ${inBag <= 0 || stored >= BATTERY_CASE_CAPACITY ? 'disabled' : ''}>＋ 1個しまう</button>
        <button type="button" class="btn btn-primary" data-store="20" ${inBag <= 0 || stored >= BATTERY_CASE_CAPACITY ? 'disabled' : ''}>＋ 全部しまう</button>
        <button type="button" class="btn btn-secondary" data-take="1" ${stored <= 0 ? 'disabled' : ''}>－ 1個取り出す</button>
        <button type="button" class="btn btn-secondary" data-take="5" ${stored <= 0 ? 'disabled' : ''}>－ 5個取り出す</button>
      </div>

      <div class="section-label" style="margin-bottom:8px;">⚡ ケースの電池をそのまま使う</div>
      <button type="button" class="btn btn-accent" style="width:100%;margin-bottom:10px;" data-case-flashlight ${stored <= 0 ? 'disabled' : ''}>
        🔦 懐中電灯に使う（ケースから1個消費・満タン回復）
      </button>
      <div class="plush-battery-grid" data-case-plush-grid></div>
    `;

    this.bodyEl.querySelectorAll('[data-store]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const n = parseInt((btn as HTMLElement).dataset.store ?? '1', 10);
        this.inventory.storeBatteriesInCase(n);
        this.render();
      });
    });
    this.bodyEl.querySelectorAll('[data-take]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const n = parseInt((btn as HTMLElement).dataset.take ?? '1', 10);
        const taken = this.inventory.withdrawBatteriesFromCase(n);
        if (taken === 0) alert('カバンに空きスペースがありません！');
        this.render();
      });
    });
    this.bodyEl.querySelector('[data-case-flashlight]')?.addEventListener('click', () => {
      if (this.inventory.useBatteryFromCaseForFlashlight()) {
        this.callbacks.onUseForFlashlight();
        this.render();
      }
    });

    const plushGrid = this.bodyEl.querySelector('[data-case-plush-grid]')!;
    for (const plushId of BATTERY_PLUSH_IDS) {
      const def = ITEM_DEFINITIONS[plushId];
      const rem = this.inventory.getPlushRemainingBatteriesNeeded(plushId);
      const chargeSecs = this.inventory.getPlushChargeSeconds(plushId);
      const isCharged = chargeSecs > 0;
      const owned = this.inventory.countItemType(plushId) > 0;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `plush-battery-card ${isCharged ? 'charged' : ''}`;
      btn.disabled = isCharged || stored <= 0;
      btn.innerHTML = `
        <img src="${getItemIconDataUrl(plushId)}" alt="${def.name}" />
        <div class="pb-name">${def.shortName} ${owned ? '' : '(未所持)'}</div>
        <div class="pb-rem">${
          isCharged
            ? `✅ 稼働可能 (${Math.ceil(chargeSecs / 60)}分)`
            : `🔋 あと ${rem}個 で動く`
        }</div>
      `;
      btn.addEventListener('click', () => {
        const res = this.inventory.insertOneBatteryIntoPlush(plushId, undefined, true);
        if (res.ok) {
          this.callbacks.onInsertedIntoPlush(plushId, res.activated, res.remaining);
        }
        this.render();
      });
      plushGrid.appendChild(btn);
    }
  }
}

export class AdminWarpModal {
  readonly root: HTMLDivElement;
  private readonly onWarp: (levelId: LevelId, level1Stage?: 1 | 2 | 3 | 4) => void;
  private readonly onClose: () => void;
  private readonly bodyEl: HTMLDivElement;
  private unlocked = false;

  constructor(
    onWarp: (levelId: LevelId, level1Stage?: 1 | 2 | 3 | 4) => void,
    onClose: () => void,
  ) {
    this.onWarp = onWarp;
    this.onClose = onClose;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card shop-modal-card">
        <div class="modal-header">
          <div>
            <h2>🔐 管理者レベルワープ</h2>
            <p class="modal-sub">管理者パスワードを入力すると、好きなレベルへ直接ワープできます</p>
          </div>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>
        <div data-admin-body></div>
      </div>
    `;

    this.bodyEl = this.root.querySelector('[data-admin-body]')!;
    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
  }

  open(): void {
    this.unlocked = false;
    this.render();
    this.root.classList.remove('hidden');
  }

  close(): void {
    this.unlocked = false;
    this.root.classList.add('hidden');
    this.onClose();
  }

  private render(): void {
    if (!this.unlocked) {
      this.bodyEl.innerHTML = `
        <div class="helper-form">
          <label>管理者パスワード</label>
          <input type="password" data-admin-pw placeholder="パスワードを入力..." maxlength="32" />
          <div class="shop-status" data-admin-err></div>
          <button type="button" class="btn btn-primary" data-admin-submit>🔓 認証する</button>
        </div>
      `;
      const input = this.bodyEl.querySelector('[data-admin-pw]') as HTMLInputElement;
      const err = this.bodyEl.querySelector('[data-admin-err]') as HTMLDivElement;
      const submit = () => {
        const val = input.value.trim();
        if (val === '3999' || val === 'admin3999') {
          this.unlocked = true;
          this.render();
        } else {
          err.textContent = '❌ パスワードが違います';
        }
      };
      this.bodyEl.querySelector('[data-admin-submit]')?.addEventListener('click', submit);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') submit();
      });
      input.focus();
      return;
    }

    const levels = Object.values(LEVEL_CATALOG);
    this.bodyEl.innerHTML = `
      <div class="section-label">Level 1 各ステージ直行</div>
      <div class="admin-warp-grid" style="margin-bottom:12px;">
        <button type="button" class="btn btn-accent btn-small" data-l1="1">Level 1 [1/4 パスワード]</button>
        <button type="button" class="btn btn-accent btn-small" data-l1="2">Level 1 [2/4 4つの鍵]</button>
        <button type="button" class="btn btn-accent btn-small" data-l1="3">Level 1 [3/4 暗闇駐車場]</button>
        <button type="button" class="btn btn-accent btn-small" data-l1="4">Level 1 [4/4 停電駐車場]</button>
      </div>
      <div class="section-label">全レベル一覧（クリックで即移動）</div>
      <div class="admin-warp-grid" data-all-levels></div>
    `;

    this.bodyEl.querySelectorAll('[data-l1]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const st = parseInt((btn as HTMLElement).dataset.l1 ?? '1', 10) as 1 | 2 | 3 | 4;
        this.close();
        this.onWarp('level-1', st);
      });
    });

    const grid = this.bodyEl.querySelector('[data-all-levels]')!;
    for (const lvl of levels) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-secondary btn-small';
      btn.textContent = `${lvl.levelNumber}: ${lvl.name}`;
      btn.addEventListener('click', () => {
        this.close();
        this.onWarp(lvl.id, 1);
      });
      grid.appendChild(btn);
    }
  }
}
