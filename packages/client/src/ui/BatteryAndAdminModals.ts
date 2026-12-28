import {
  ITEM_DEFINITIONS,
  LEVEL_CATALOG,
  type ItemTypeId,
  type LevelId,
} from '@backrooms/shared';
import {
  BATTERY_CASE_CAPACITY,
  getMiniContainer3EligibleTypes,
  getMiniContainerEligibleTypes,
  LIGHT_CASE_CAPACITY,
  MINI_CONTAINER_CAPACITY,
  type InventoryItem,
  type InventoryManager,
} from '../inventory/InventoryManager';
import { getItemIconDataUrl } from '../inventory/ItemArt';

const BATTERY_PLUSH_IDS: ItemTypeId[] = [
  'dolphin_plush',
  'lion_plush',
  'crocodile_plush',
  'bird_plush',
  'otter_plush',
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
            🧸 ぬいぐるみに使う<br/><small>イルカ / ライオン / ワニ / 鳥 / カワウソ</small>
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
        <button type="button" class="btn btn-primary" data-store="10" ${inBag <= 0 || stored >= BATTERY_CASE_CAPACITY ? 'disabled' : ''}>＋ 10個しまう</button>
        <button type="button" class="btn btn-primary" data-store="${BATTERY_CASE_CAPACITY}" ${inBag <= 0 || stored >= BATTERY_CASE_CAPACITY ? 'disabled' : ''}>＋ 全部まとめてしまう</button>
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

export interface LightCaseCallbacks {
  onAttachedLightToPlush: (plushName: string) => void;
  onClose: () => void;
}

export class LightCaseModal {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly callbacks: LightCaseCallbacks;
  private readonly bodyEl: HTMLDivElement;
  private isOpen = false;

  constructor(inventory: InventoryManager, callbacks: LightCaseCallbacks) {
    this.inventory = inventory;
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card helper-modal-card">
        <div class="modal-header">
          <div>
            <h2>🔦 ライトケース（4×10）</h2>
            <p class="modal-sub">ぬいぐるみ用ライトを最大 ${LIGHT_CASE_CAPACITY} 個しまえます（ライトをケースへドラッグ＆ドロップでも収納可）</p>
          </div>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>
        <div data-light-case-body></div>
      </div>
    `;

    this.bodyEl = this.root.querySelector('[data-light-case-body]')!;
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
    const stored = this.inventory.lightCaseCount;
    const inBag = this.inventory.countItemType('plush_light');
    const pct = Math.round((stored / LIGHT_CASE_CAPACITY) * 100);

    const allPlushies = [
      ...(this.inventory.mainHand ? [this.inventory.mainHand] : []),
      ...(this.inventory.subHand ? [this.inventory.subHand] : []),
      ...this.inventory.items,
      ...this.inventory.basket,
      ...this.inventory.tempTray,
    ].filter((it) => ITEM_DEFINITIONS[it.typeId].category === 'plush' && !it.hasLightAttached);

    this.bodyEl.innerHTML = `
      <div class="shop-balance-bar" style="margin-bottom:10px;">
        <span>🔦 ケース内: <strong>${stored} / ${LIGHT_CASE_CAPACITY} 個</strong></span>
        <span>🎒 カバン内: <strong>${inBag} 個</strong></span>
      </div>
      <div class="fl-bar" style="margin-bottom:12px;"><div class="fl-bar-fill" style="width:${pct}%"></div></div>
      <div class="battery-choice-grid" style="margin-bottom:14px;">
        <button type="button" class="btn btn-primary" data-lstore="1" ${inBag <= 0 || stored >= LIGHT_CASE_CAPACITY ? 'disabled' : ''}>＋ 1個しまう</button>
        <button type="button" class="btn btn-primary" data-lstore="10" ${inBag <= 0 || stored >= LIGHT_CASE_CAPACITY ? 'disabled' : ''}>＋ 10個しまう</button>
        <button type="button" class="btn btn-primary" data-lstore="${LIGHT_CASE_CAPACITY}" ${inBag <= 0 || stored >= LIGHT_CASE_CAPACITY ? 'disabled' : ''}>＋ 全部まとめてしまう</button>
        <button type="button" class="btn btn-secondary" data-ltake="1" ${stored <= 0 ? 'disabled' : ''}>－ 1個取り出す</button>
        <button type="button" class="btn btn-secondary" data-ltake="5" ${stored <= 0 ? 'disabled' : ''}>－ 5個取り出す</button>
      </div>

      <div class="section-label" style="margin-bottom:8px;">✨ ケースのライトをぬいぐるみに直接装着する</div>
      <div class="plush-battery-grid" data-light-plush-grid></div>
    `;

    this.bodyEl.querySelectorAll('[data-lstore]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const n = parseInt((btn as HTMLElement).dataset.lstore ?? '1', 10);
        this.inventory.storeLightsInCase(n);
        this.render();
      });
    });
    this.bodyEl.querySelectorAll('[data-ltake]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const n = parseInt((btn as HTMLElement).dataset.ltake ?? '1', 10);
        const taken = this.inventory.withdrawLightsFromCase(n);
        if (taken === 0) alert('カバンに空きスペースがありません！');
        this.render();
      });
    });

    const grid = this.bodyEl.querySelector('[data-light-plush-grid]')!;
    if (allPlushies.length === 0) {
      grid.innerHTML = `<div class="hand-empty" style="grid-column:1/-1;">ライト未装着のぬいぐるみがありません（裁縫セットで作成時に「ライトを入れる」も使えます）</div>`;
    } else {
      for (const plush of allPlushies) {
        const def = ITEM_DEFINITIONS[plush.typeId];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'plush-battery-card';
        btn.disabled = stored <= 0;
        btn.innerHTML = `
          <img src="${getItemIconDataUrl(plush.typeId)}" alt="${def.name}" />
          <div class="pb-name">${def.shortName}</div>
          <div class="pb-rem">🔦 ライトを装着 (1個消費)</div>
        `;
        btn.addEventListener('click', () => {
          if (this.inventory.attachLightFromCaseToPlush(plush.instanceId)) {
            this.callbacks.onAttachedLightToPlush(def.name);
          }
          this.render();
        });
        grid.appendChild(btn);
      }
    }
  }
}

export interface PencilCaseCallbacks {
  onClose: () => void;
}

export class PencilCaseModal {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly callbacks: PencilCaseCallbacks;
  private readonly bodyEl: HTMLDivElement;
  private isOpen = false;

  constructor(inventory: InventoryManager, callbacks: PencilCaseCallbacks) {
    this.inventory = inventory;
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card helper-modal-card">
        <div class="modal-header">
          <div>
            <h2>✏️ 筆箱（3×6）</h2>
            <p class="modal-sub">ペンと消しゴムを無限にしまえます（ドラッグ＆ドロップでも収納可）</p>
          </div>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>
        <div data-pencil-case-body></div>
      </div>
    `;

    this.bodyEl = this.root.querySelector('[data-pencil-case-body]')!;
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
    const storedPens = this.inventory.pencilCasePens;
    const bagPens = this.inventory.countItemType('pen');
    const storedErasers = this.inventory.pencilCaseErasers;
    const bagErasers = this.inventory.countItemType('eraser');

    this.bodyEl.innerHTML = `
      <div class="section-label" style="margin-bottom:6px;">🖊️ ペン（無限収納）</div>
      <div class="shop-balance-bar" style="margin-bottom:8px;">
        <span>✏️ 筆箱内: <strong>${storedPens} 本（∞）</strong></span>
        <span>🎒 カバン内: <strong>${bagPens} 本</strong></span>
      </div>
      <div class="battery-choice-grid" style="margin-bottom:16px;">
        <button type="button" class="btn btn-primary" data-pstore="1" ${bagPens <= 0 ? 'disabled' : ''}>＋ 1本しまう</button>
        <button type="button" class="btn btn-primary" data-pstore="9999" ${bagPens <= 0 ? 'disabled' : ''}>＋ 全部まとめてしまう</button>
        <button type="button" class="btn btn-secondary" data-ptake="1" ${storedPens <= 0 ? 'disabled' : ''}>－ 1本取り出す</button>
        <button type="button" class="btn btn-secondary" data-ptake="5" ${storedPens <= 0 ? 'disabled' : ''}>－ 5本取り出す</button>
      </div>

      <div class="section-label" style="margin-bottom:6px;">🧽 消しゴム（無限収納）</div>
      <div class="shop-balance-bar" style="margin-bottom:8px;">
        <span>✏️ 筆箱内: <strong>${storedErasers} 個（∞）</strong></span>
        <span>🎒 カバン内: <strong>${bagErasers} 個</strong></span>
      </div>
      <div class="battery-choice-grid">
        <button type="button" class="btn btn-primary" data-estore="1" ${bagErasers <= 0 ? 'disabled' : ''}>＋ 1個しまう</button>
        <button type="button" class="btn btn-primary" data-estore="9999" ${bagErasers <= 0 ? 'disabled' : ''}>＋ 全部まとめてしまう</button>
        <button type="button" class="btn btn-secondary" data-etake="1" ${storedErasers <= 0 ? 'disabled' : ''}>－ 1個取り出す</button>
        <button type="button" class="btn btn-secondary" data-etake="5" ${storedErasers <= 0 ? 'disabled' : ''}>－ 5個取り出す</button>
      </div>
    `;

    this.bodyEl.querySelectorAll('[data-pstore]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const n = parseInt((btn as HTMLElement).dataset.pstore ?? '1', 10);
        this.inventory.storePensInPencilCase(n);
        this.render();
      });
    });
    this.bodyEl.querySelectorAll('[data-ptake]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const n = parseInt((btn as HTMLElement).dataset.ptake ?? '1', 10);
        const taken = this.inventory.withdrawPensFromPencilCase(n);
        if (taken === 0) alert('カバンに空きスペースがありません！');
        this.render();
      });
    });
    this.bodyEl.querySelectorAll('[data-estore]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const n = parseInt((btn as HTMLElement).dataset.estore ?? '1', 10);
        this.inventory.storeErasersInPencilCase(n);
        this.render();
      });
    });
    this.bodyEl.querySelectorAll('[data-etake]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const n = parseInt((btn as HTMLElement).dataset.etake ?? '1', 10);
        const taken = this.inventory.withdrawErasersFromPencilCase(n);
        if (taken === 0) alert('カバンに空きスペースがありません！');
        this.render();
      });
    });
  }
}

export type MiniContainerKind = '4' | '3';

export interface MiniContainerCallbacks {
  onUseContainerItem: (typeId: ItemTypeId, kind: MiniContainerKind) => void;
  onClose: () => void;
}

export class MiniContainerModal {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly callbacks: MiniContainerCallbacks;
  private readonly titleEl: HTMLHeadingElement;
  private readonly bodyEl: HTMLDivElement;
  private kind: MiniContainerKind = '4';
  private isOpen = false;

  constructor(inventory: InventoryManager, callbacks: MiniContainerCallbacks) {
    this.inventory = inventory;
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card helper-modal-card">
        <div class="modal-header">
          <div>
            <h2 data-mc-title>📦 入れ物（x×4・4×x専用 / 最大${MINI_CONTAINER_CAPACITY}個）</h2>
            <p class="modal-sub">使うアイテムのアイコンをタップしてそのまま使用！ドラッグ＆ドロップでも収納可</p>
          </div>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>
        <div data-mini-container-body></div>
      </div>
    `;

    this.titleEl = this.root.querySelector('[data-mc-title]')!;
    this.bodyEl = this.root.querySelector('[data-mini-container-body]')!;
    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.inventory.onChange(() => {
      if (this.isOpen) this.render();
    });
  }

  open(kind: MiniContainerKind = '4'): void {
    this.kind = kind;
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
    const is3 = this.kind === '3';
    this.titleEl.textContent = is3
      ? `📦 入れ物B（なんでも最大${MINI_CONTAINER_CAPACITY}個）`
      : `📦 入れ物（なんでも最大${MINI_CONTAINER_CAPACITY}個）`;

    const total = is3
      ? this.inventory.getMiniContainer3Total()
      : this.inventory.getMiniContainerTotal();
    const pct = Math.round((total / MINI_CONTAINER_CAPACITY) * 100);
    const eligibleTypes = (is3 ? getMiniContainer3EligibleTypes() : getMiniContainerEligibleTypes()).filter(
      (tid) => {
        const st = is3
          ? this.inventory.getMiniContainer3Count(tid)
          : this.inventory.getMiniContainerCount(tid);
        return st > 0 || this.inventory.countItemType(tid) > 0;
      },
    );
    const labelSpec = '所持';

    this.bodyEl.innerHTML = `
      <div class="shop-balance-bar" style="margin-bottom:8px;">
        <span>📦 合計収納: <strong>${total} / ${MINI_CONTAINER_CAPACITY} 個</strong></span>
        <button type="button" class="btn btn-primary btn-small" data-store-all-eligible ${total >= MINI_CONTAINER_CAPACITY ? 'disabled' : ''}>＋ ${labelSpec} アイテムを全部しまう</button>
      </div>
      <div class="fl-bar" style="margin-bottom:12px;"><div class="fl-bar-fill" style="width:${pct}%"></div></div>

      <div class="section-label" style="margin-bottom:8px;">✨ どのアイテムを使用しますか？（アイコン下に在庫を表示）</div>
      <div class="plush-battery-grid" style="margin-bottom:14px;" data-mc-use-grid></div>

      <div class="section-label" style="margin-bottom:8px;">📥 出し入れ管理</div>
      <div class="mc-manage-list" data-mc-manage></div>
    `;

    this.bodyEl.querySelector('[data-store-all-eligible]')?.addEventListener('click', () => {
      for (const tid of eligibleTypes) {
        if (is3) this.inventory.storeInMiniContainer3(tid, MINI_CONTAINER_CAPACITY);
        else this.inventory.storeInMiniContainer(tid, MINI_CONTAINER_CAPACITY);
      }
      this.render();
    });

    const useGrid = this.bodyEl.querySelector('[data-mc-use-grid]')!;
    const manageList = this.bodyEl.querySelector('[data-mc-manage]')!;

    for (const typeId of eligibleTypes) {
      const def = ITEM_DEFINITIONS[typeId];
      const stock = is3
        ? this.inventory.getMiniContainer3Count(typeId)
        : this.inventory.getMiniContainerCount(typeId);
      const inBag = this.inventory.countItemType(typeId);

      // 1. 使用選択カード（アイコンの下に在庫を表示！）
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `plush-battery-card ${stock > 0 ? 'charged' : ''}`;
      btn.disabled = stock <= 0;
      btn.innerHTML = `
        <img src="${getItemIconDataUrl(typeId)}" alt="${def.name}" />
        <div class="pb-name">${def.shortName}</div>
        <div class="pb-rem">在庫: <strong>${stock}個</strong></div>
      `;
      btn.addEventListener('click', () => {
        this.callbacks.onUseContainerItem(typeId, this.kind);
        this.render();
      });
      useGrid.appendChild(btn);

      // 2. 個別出し入れ行
      const row = document.createElement('div');
      row.className = 'shop-balance-bar';
      row.style.marginBottom = '6px';
      row.innerHTML = `
        <span><strong>${def.shortName}</strong>（在庫:${stock} / 鞄:${inBag}）</span>
        <span style="display:flex;gap:4px;">
          <button type="button" class="btn btn-small btn-primary" data-s1 ${inBag <= 0 || total >= MINI_CONTAINER_CAPACITY ? 'disabled' : ''}>+1</button>
          <button type="button" class="btn btn-small btn-primary" data-sall ${inBag <= 0 || total >= MINI_CONTAINER_CAPACITY ? 'disabled' : ''}>+全部</button>
          <button type="button" class="btn btn-small btn-secondary" data-t1 ${stock <= 0 ? 'disabled' : ''}>-1</button>
        </span>
      `;
      row.querySelector('[data-s1]')?.addEventListener('click', () => {
        if (is3) this.inventory.storeInMiniContainer3(typeId, 1);
        else this.inventory.storeInMiniContainer(typeId, 1);
        this.render();
      });
      row.querySelector('[data-sall]')?.addEventListener('click', () => {
        if (is3) this.inventory.storeInMiniContainer3(typeId, MINI_CONTAINER_CAPACITY);
        else this.inventory.storeInMiniContainer(typeId, MINI_CONTAINER_CAPACITY);
        this.render();
      });
      row.querySelector('[data-t1]')?.addEventListener('click', () => {
        const taken = is3
          ? this.inventory.withdrawFromMiniContainer3(typeId, 1)
          : this.inventory.withdrawFromMiniContainer(typeId, 1);
        if (taken === 0) {
          alert('カバンに空きスペースがありません！');
        }
        this.render();
      });
      manageList.appendChild(row);
    }
  }
}

const ADMIN_ROLE_STORAGE_KEY = 'backrooms_admin_role_v1';
const ADMIN_ACTIVATION_CODE = 'BACKROOMS-ADMIN-3999';
// WEBを開く（ページ読み込み）たびに毎回ランダムに変わる管理者ワープパスワード！
const SESSION_WARP_PASSWORD = String(Math.floor(100000 + Math.random() * 900000));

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
            <p class="modal-sub">管理者権限を持つプレイヤーのみワープパスワードを確認・使用できます</p>
          </div>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>
        <div data-admin-body></div>
      </div>
    `;

    this.bodyEl = this.root.querySelector('[data-admin-body]')!;
    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
  }

  private isPermanentAdmin(): boolean {
    try {
      return localStorage.getItem(ADMIN_ROLE_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  }

  private setPermanentAdmin(active: boolean): void {
    try {
      if (active) {
        localStorage.setItem(ADMIN_ROLE_STORAGE_KEY, 'true');
      } else {
        localStorage.removeItem(ADMIN_ROLE_STORAGE_KEY);
      }
    } catch {
      // Ignore
    }
  }

  open(): void {
    // ワープパスワードは毎回入力する仕様を維持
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
    const isAdmin = this.isPermanentAdmin();

    if (!this.unlocked) {
      this.bodyEl.innerHTML = `
        ${
          isAdmin
            ? `
          <div class="shop-balance-bar" style="margin-bottom:12px;border-color:#facc15;">
            <span>👑 <strong>管理者権限：有効（永久継続中）</strong><br/><small>🔑 今回のワープパスワード（WEBを開くたび変更）: <strong>${SESSION_WARP_PASSWORD}</strong></small></span>
            <button type="button" class="btn btn-danger btn-small" data-quit-admin>🛑 管理者をやめる</button>
          </div>
        `
            : `
          <div class="helper-form" style="margin-bottom:14px;padding-bottom:12px;border-bottom:1px solid rgba(148,163,184,0.25);">
            <label>👑 管理者になるためのコード（一度入力するとやめるまで永久継続）</label>
            <input type="password" data-admin-code placeholder="管理者コードを入力..." maxlength="40" />
            <div class="shop-status" data-admin-code-err></div>
            <button type="button" class="btn btn-accent" data-activate-admin>👑 管理者になる</button>
          </div>
        `
        }

        <div class="helper-form">
          <label>🔑 管理者ワープパスワード（毎回入力）</label>
          <input type="password" data-admin-pw placeholder="パスワードを入力..." maxlength="32" />
          <div class="shop-status" data-admin-err></div>
          <button type="button" class="btn btn-primary" data-admin-submit>🔓 認証してワープ一覧を開く</button>
        </div>
      `;

      this.bodyEl.querySelector('[data-quit-admin]')?.addEventListener('click', () => {
        this.setPermanentAdmin(false);
        this.unlocked = false;
        this.render();
      });

      const codeInput = this.bodyEl.querySelector('[data-admin-code]') as HTMLInputElement | null;
      const codeErr = this.bodyEl.querySelector('[data-admin-code-err]') as HTMLDivElement | null;
      const activateAdmin = () => {
        const val = codeInput?.value.trim() ?? '';
        if (val === ADMIN_ACTIVATION_CODE) {
          this.setPermanentAdmin(true);
          this.render();
        } else if (codeErr) {
          codeErr.textContent = '❌ 管理者コードが違います';
        }
      };
      this.bodyEl.querySelector('[data-activate-admin]')?.addEventListener('click', activateAdmin);
      codeInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') activateAdmin();
      });

      const input = this.bodyEl.querySelector('[data-admin-pw]') as HTMLInputElement;
      const err = this.bodyEl.querySelector('[data-admin-err]') as HTMLDivElement;
      const submit = () => {
        const val = input.value.trim();
        if (val === SESSION_WARP_PASSWORD) {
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
      if (isAdmin) {
        input.focus();
      } else {
        codeInput?.focus();
      }
      return;
    }

    const levels = Object.values(LEVEL_CATALOG);
    this.bodyEl.innerHTML = `
      ${
        isAdmin
          ? `<div class="shop-balance-bar" style="margin-bottom:10px;">
              <span>👑 管理者権限：有効（永久継続中）</span>
              <button type="button" class="btn btn-danger btn-small" data-quit-admin>🛑 管理者をやめる</button>
            </div>`
          : ''
      }
      <div class="section-label">Level 1 各ステージ直行</div>
      <div class="admin-warp-grid" style="margin-bottom:12px;">
        <button type="button" class="btn btn-accent btn-small" data-l1="1">Level 1 [1/4 パスワード]</button>
        <button type="button" class="btn btn-accent btn-small" data-l1="2">Level 1 [2/4 4つの鍵]</button>
        <button type="button" class="btn btn-accent btn-small" data-l1="3">Level 1 [3/4 地下3階暗闇駐車場]</button>
        <button type="button" class="btn btn-accent btn-small" data-l1="4">Level 1 [4/4 2階停電駐車場]</button>
      </div>
      <div class="section-label">全レベル一覧（クリックで即移動）</div>
      <div class="admin-warp-grid" data-all-levels></div>
    `;

    this.bodyEl.querySelector('[data-quit-admin]')?.addEventListener('click', () => {
      this.setPermanentAdmin(false);
      this.unlocked = false;
      this.render();
    });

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
