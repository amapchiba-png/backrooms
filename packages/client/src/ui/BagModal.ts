import {
  FLASHLIGHT_MAX_SECONDS,
  ITEM_DEFINITIONS,
  LARGE_BAG_COLS,
  LARGE_BAG_ROWS,
  MAIN_BAG_COLS,
  MAIN_BAG_ROWS,
  PLUSH_CRAFT_LIST,
  SMALL_BAG_COLS,
  SMALL_BAG_ROWS,
} from '@backrooms/shared';
import {
  BASKET_MAX_PER_TYPE,
  BASKET_MAX_TYPES,
  BATTERY_CASE_CAPACITY,
  isMiniContainer3Eligible,
  isMiniContainerEligible,
  LARGE_BAG_KINDS,
  LIGHT_CASE_CAPACITY,
  MAX_LARGE_BAGS,
  MAX_SMALL_BAGS,
  MINI_CONTAINER_CAPACITY,
  SMALL_BAG_KINDS,
  TEMP_TRAY_CAPACITY,
  type BagKind,
  type InventoryItem,
  type InventoryManager,
} from '../inventory/InventoryManager';
import { getItemIconDataUrl } from '../inventory/ItemArt';

export interface BagModalCallbacks {
  onUseItem: (item: InventoryItem) => void;
  onDropItemsToWorld: (item: InventoryItem, count: number) => void;
  onDropBasketToWorld: () => void;
  onClose: () => void;
}

export class BagModal {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly callbacks: BagModalCallbacks;

  private selectedId: string | null = null;
  private bulkQty = 1;
  private isOpen = false;
  private basketSectionOpen = false;
  private sewingSectionOpen = false;
  private sewingClothSlot = 0;
  private sewingNeedleSlot = 0;
  private sewingWithLight = false;
  private sewingMiniPlush = false;
  private sewingStatusMsg = '';

  private longPressTimer: number | null = null;
  private draggingItem: InventoryItem | null = null;
  private dragRotated = false;
  private dragGhost: HTMLDivElement | null = null;
  private dragSourceEl: HTMLElement | null = null;
  private previewEl: HTMLDivElement | null = null;
  private dragPointerX = 0;
  private dragPointerY = 0;
  private autoScrollRaf: number | null = null;

  private mainGridEl!: HTMLDivElement;
  private sewingPanelEl!: HTMLDivElement;
  private smallBagsContainerEl!: HTMLDivElement;
  private smallGridEls = new Map<BagKind, HTMLDivElement>();
  private handSlotEl!: HTMLDivElement;
  private subHandSlotEl!: HTMLDivElement;
  private tempTrayHeaderEl!: HTMLDivElement;
  private tempTraySlotEl!: HTMLDivElement;
  private basketWrapEl!: HTMLDivElement;
  private basketToggleBtn!: HTMLButtonElement;
  private basketPanelEl!: HTMLDivElement;
  private basketSlotEl!: HTMLDivElement;
  private basketHeaderEl!: HTMLDivElement;
  private infoPanelEl!: HTMLDivElement;
  private flashlightStatusEl!: HTMLDivElement;

  constructor(inventory: InventoryManager, callbacks: BagModalCallbacks) {
    this.inventory = inventory;
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card bag-modal-card">
        <div class="modal-header">
          <div>
            <h2>カバン整理</h2>
            <p class="modal-sub">アイテムを<strong>タップ</strong>で選択・使用・まとめて落とす/捨てる ／ <strong>長押し</strong>で同じ大きさのまま移動</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <button type="button" class="btn btn-secondary btn-small" data-action="toggle-item-bg">🎨 背景: 白/黒</button>
            <button class="btn btn-secondary" data-action="close">閉じる</button>
          </div>
        </div>

        <div class="bag-top-bar">
          <div class="hand-panel">
            <div class="section-label">メインハンド（右手・大きさ無関係）</div>
            <div class="hand-slot" data-hand-slot></div>
          </div>
          <div class="hand-panel">
            <div class="section-label">サブハンド（左手・大きさ無関係）</div>
            <div class="hand-slot" data-subhand-slot></div>
          </div>
          <div class="flashlight-panel">
            <div class="section-label">懐中電灯（空手時のみ使用可）</div>
            <div class="flashlight-status" data-flashlight-status></div>
          </div>
        </div>

        <div class="temp-tray-bar">
          <div class="temp-tray-header">
            <div class="section-label" data-temp-tray-header>📥 一旦出す（仮置きトレイ：0 / ${TEMP_TRAY_CAPACITY}個）</div>
            <button type="button" class="btn btn-small btn-secondary" data-action="return-tray">↩ 全部カバンに戻す</button>
          </div>
          <div class="temp-tray-slot" data-temp-tray-slot></div>
        </div>

        <div class="bag-workspace">
          <div class="bag-grids-area">
            <div class="bag-left-column">
              <div class="bag-section">
                <div class="section-label">メインのカバン（${MAIN_BAG_COLS}×${MAIN_BAG_ROWS}）</div>
                <div class="bag-grid main-bag-grid" data-bag="main"></div>
              </div>
              <div class="inline-sewing-panel hidden" data-inline-sewing></div>
            </div>

            <div class="bag-divider"></div>

            <div class="bag-right-column">
              <div class="small-bags-list" data-small-bags-list></div>

              <div class="basket-under-small" data-basket-wrap>
                <button type="button" class="btn btn-accent basket-toggle-btn" data-action="toggle-basket">
                  🧺 アイテムのかごを使用する
                </button>
                <div class="basket-panel hidden" data-basket-panel>
                  <div class="basket-panel-top">
                    <div class="section-label" data-basket-header>🧺 アイテムのかご（7×5・3種類×各2個）</div>
                    <button type="button" class="btn btn-small btn-primary" data-action="drop-basket">
                      📦 アイテムのかごを落とす
                    </button>
                  </div>
                  <div class="basket-slot basket-grid-7x5" data-basket-slot></div>
                </div>
              </div>
            </div>
          </div>

          <div class="bag-info-panel" data-info-panel></div>
        </div>
      </div>
    `;

    this.mainGridEl = this.root.querySelector('[data-bag="main"]')!;
    this.sewingPanelEl = this.root.querySelector('[data-inline-sewing]')!;
    this.smallBagsContainerEl = this.root.querySelector('[data-small-bags-list]')!;
    this.handSlotEl = this.root.querySelector('[data-hand-slot]')!;
    this.subHandSlotEl = this.root.querySelector('[data-subhand-slot]')!;
    this.tempTrayHeaderEl = this.root.querySelector('[data-temp-tray-header]')!;
    this.tempTraySlotEl = this.root.querySelector('[data-temp-tray-slot]')!;
    this.basketWrapEl = this.root.querySelector('[data-basket-wrap]')!;
    this.basketToggleBtn = this.root.querySelector('[data-action="toggle-basket"]')!;
    this.basketPanelEl = this.root.querySelector('[data-basket-panel]')!;
    this.basketSlotEl = this.root.querySelector('[data-basket-slot]')!;
    this.basketHeaderEl = this.root.querySelector('[data-basket-header]')!;
    this.infoPanelEl = this.root.querySelector('[data-info-panel]')!;
    this.flashlightStatusEl = this.root.querySelector('[data-flashlight-status]')!;

    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => {
      this.close();
    });

    this.basketToggleBtn.addEventListener('click', () => {
      this.basketSectionOpen = !this.basketSectionOpen;
      this.render();
    });

    this.root.querySelector('[data-action="drop-basket"]')?.addEventListener('click', () => {
      this.basketSectionOpen = false;
      this.callbacks.onDropBasketToWorld();
      this.render();
    });

    this.root.querySelector('[data-action="return-tray"]')?.addEventListener('click', () => {
      this.inventory.returnAllTempTrayToBags();
      this.render();
    });

    this.inventory.onChange(() => {
      if (this.isOpen) {
        this.render();
      }
    });

    this.root.querySelector('[data-action="toggle-item-bg"]')?.addEventListener('click', () => {
      const next = !document.documentElement.classList.contains('item-bg-white');
      document.documentElement.classList.toggle('item-bg-white', next);
      try {
        const raw = localStorage.getItem('backrooms_settings_v1');
        const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
        parsed.itemBgWhite = next;
        localStorage.setItem('backrooms_settings_v1', JSON.stringify(parsed));
      } catch {
        // ignore
      }
    });

    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('keydown', this.onDragKeyDown);
  }

  private readonly onDragKeyDown = (e: KeyboardEvent): void => {
    if (!this.isOpen || !this.draggingItem) return;
    if (e.code === 'KeyR') {
      e.preventDefault();
      this.dragRotated = !this.dragRotated;
      if (this.dragGhost) {
        const { w, h } = this.inventory.getInstanceSize(this.draggingItem, this.dragRotated);
        const { cellW, cellH } = this.getActiveDragCellSize(this.dragPointerX, this.dragPointerY);
        this.dragGhost.style.width = `${w * cellW}px`;
        this.dragGhost.style.height = `${h * cellH}px`;
      }
      this.updateGhostAndPreview(this.dragPointerX, this.dragPointerY);
    }
  };

  open(): void {
    this.isOpen = true;
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.cancelDrag();
    if (this.inventory.tempTray.length > 0) {
      this.inventory.returnAllTempTrayToBags();
      if (this.inventory.tempTray.length > 0) {
        alert(
          `⚠ 一旦出すトレイに ${this.inventory.tempTray.length} 個のアイテムが残っています！カバンへ戻すか、捨ててから閉じてください。`,
        );
        this.render();
        return;
      }
    }
    this.isOpen = false;
    this.root.classList.add('hidden');
    this.callbacks.onClose();
  }

  openInlineSewing(): void {
    this.sewingSectionOpen = true;
    this.sewingStatusMsg = '';
    // Clamp slots to owned counts
    this.sewingClothSlot = Math.min(this.sewingClothSlot, this.inventory.countItemType('cloth'));
    this.sewingNeedleSlot = Math.min(this.sewingNeedleSlot, this.inventory.countItemType('needle'));
    this.render();
  }

  get opened(): boolean {
    return this.isOpen;
  }

  render(): void {
    const secs = Math.ceil(this.inventory.flashlightSeconds);
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    const pct = Math.round((this.inventory.flashlightSeconds / FLASHLIGHT_MAX_SECONDS) * 100);
    const canUseFl = this.inventory.canUseFlashlight();
    const flNote =
      this.inventory.mainHand === null
        ? '✅ メインハンドが空のため使用可能'
        : this.inventory.mainHand.hasLightAttached
          ? '✅ ライト装着済みぬいぐるみのため使用可能！'
          : '⚠ メインハンドに所持品があるため使用不可（ぬいぐるみにライト装着で使用可）';
    this.flashlightStatusEl.innerHTML = `
      <div class="fl-time">${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')} / 60:00 (${pct}%)</div>
      <div class="fl-bar"><div class="fl-bar-fill" style="width:${pct}%"></div></div>
      <div class="fl-note">${canUseFl ? flNote : flNote}</div>
    `;

    // Main Hand
    this.handSlotEl.innerHTML = '';
    if (this.inventory.mainHand) {
      const mh = this.inventory.mainHand;
      const def = ITEM_DEFINITIONS[mh.typeId];
      const chip = document.createElement('div');
      chip.className = `hand-item-chip ${this.selectedId === mh.instanceId ? 'selected' : ''}`;
      chip.style.borderColor = def.accentColor;
      chip.style.background = def.bgColor;
      chip.dataset.typeId = mh.typeId;
      chip.dataset.instanceId = mh.instanceId;
      chip.innerHTML = `
        <img src="${getItemIconDataUrl(mh.typeId)}" alt="${def.name}" draggable="false" />
        <div>
          <div class="chip-name">${def.name}${mh.hasLightAttached ? ' 🔦' : ''}</div>
          <div class="chip-size">${def.width}×${def.height}（長押しで移動）</div>
        </div>
      `;
      this.attachItemPointerHandlers(chip, mh);
      this.handSlotEl.appendChild(chip);
    } else {
      this.handSlotEl.innerHTML = `<div class="hand-empty">空（懐中電灯が使える状態）<br/>ここにドロップで装備</div>`;
    }

    // Sub Hand
    this.subHandSlotEl.innerHTML = '';
    if (this.inventory.subHand) {
      const sh = this.inventory.subHand;
      const def = ITEM_DEFINITIONS[sh.typeId];
      const chip = document.createElement('div');
      chip.className = `hand-item-chip ${this.selectedId === sh.instanceId ? 'selected' : ''}`;
      chip.style.borderColor = def.accentColor;
      chip.style.background = def.bgColor;
      chip.innerHTML = `
        <img src="${getItemIconDataUrl(sh.typeId)}" alt="${def.name}" draggable="false" />
        <div>
          <div class="chip-name">${def.name}</div>
          <div class="chip-size">${def.width}×${def.height}（長押しで移動）</div>
        </div>
      `;
      this.attachItemPointerHandlers(chip, sh);
      this.subHandSlotEl.appendChild(chip);
    } else if (this.inventory.isHoldingTwoHanded()) {
      this.subHandSlotEl.innerHTML = `<div class="hand-empty">両手持ちアイテムを所持中</div>`;
    } else {
      this.subHandSlotEl.innerHTML = `<div class="hand-empty">空（紙＋ペン等を同時持ち可）<br/>ここにドロップで装備</div>`;
    }

    // 一旦出す（仮置きトレイ：最大6個）
    this.tempTrayHeaderEl.textContent = `📥 一旦出す（仮置きトレイ：${this.inventory.tempTray.length} / ${TEMP_TRAY_CAPACITY}個）`;
    this.tempTraySlotEl.innerHTML = '';
    if (this.inventory.tempTray.length === 0) {
      this.tempTraySlotEl.innerHTML = `<div class="temp-tray-empty">整理中に一時的に外へ出したいアイテムをここにドロップ（または「一旦出す」ボタン）で最大6個まで置けます</div>`;
    } else {
      for (const tItem of this.inventory.tempTray) {
        const def = ITEM_DEFINITIONS[tItem.typeId];
        const pill = document.createElement('div');
        pill.className = `basket-item-pill ${this.selectedId === tItem.instanceId ? 'selected' : ''}`;
        pill.style.borderColor = def.accentColor;
        pill.style.background = def.bgColor;
        pill.dataset.typeId = tItem.typeId;
        pill.dataset.instanceId = tItem.instanceId;
        pill.innerHTML = `<img src="${getItemIconDataUrl(tItem.typeId)}" alt="${def.shortName}" draggable="false" /><span>${def.shortName}</span>`;
        this.attachItemPointerHandlers(pill, tItem);
        this.tempTraySlotEl.appendChild(pill);
      }
    }

    // Main Bag 24x24
    this.renderGrid(this.mainGridEl, 'main', MAIN_BAG_COLS, MAIN_BAG_ROWS);

    // メインカバンの下の裁縫画面（整理画面で裁縫セットを使用すると出現）
    this.renderInlineSewing();

    // Small Bags (up to 3 separated 15x15 grids!)
    this.smallBagsContainerEl.innerHTML = '';
    this.smallGridEls.clear();
    for (let i = 0; i < MAX_SMALL_BAGS; i++) {
      const bagKind = SMALL_BAG_KINDS[i];
      const unlocked = i < this.inventory.smallBagCount;
      // Show all unlocked small bags plus the next locked slot
      if (!unlocked && i > this.inventory.smallBagCount) continue;

      const sec = document.createElement('div');
      sec.className = `bag-section ${unlocked ? '' : 'locked'}`;
      sec.innerHTML = `
        <div class="section-label">小さいカバン ${i + 1}/${MAX_SMALL_BAGS}（${SMALL_BAG_COLS}×${SMALL_BAG_ROWS}・区切り）</div>
        <div class="bag-grid small-bag-grid" data-bag="${bagKind}"></div>
      `;
      const gridEl = sec.querySelector('.bag-grid') as HTMLDivElement;
      if (unlocked) {
        this.renderGrid(gridEl, bagKind, SMALL_BAG_COLS, SMALL_BAG_ROWS);
        this.smallGridEls.set(bagKind, gridEl);
      } else {
        gridEl.innerHTML = `
          <div class="small-bag-locked">
            🔒 未解放（${i + 1}/${MAX_SMALL_BAGS}）<br/>
            「小さいカバン」を使用すると解放されます（最大3つまで）。
          </div>
        `;
      }
      this.smallBagsContainerEl.appendChild(sec);
    }

    // Large Bags (up to 2 separated 24x24 grids!)
    for (let i = 0; i < MAX_LARGE_BAGS; i++) {
      const bagKind = LARGE_BAG_KINDS[i];
      const unlocked = i < this.inventory.largeBagCount;
      if (!unlocked && i > this.inventory.largeBagCount) continue;

      const sec = document.createElement('div');
      sec.className = `bag-section ${unlocked ? '' : 'locked'}`;
      sec.innerHTML = `
        <div class="section-label">大きいカバン ${i + 1}/${MAX_LARGE_BAGS}（${LARGE_BAG_COLS}×${LARGE_BAG_ROWS}・区切り）</div>
        <div class="bag-grid main-bag-grid" data-bag="${bagKind}"></div>
      `;
      const gridEl = sec.querySelector('.bag-grid') as HTMLDivElement;
      if (unlocked) {
        this.renderGrid(gridEl, bagKind, LARGE_BAG_COLS, LARGE_BAG_ROWS);
        this.smallGridEls.set(bagKind, gridEl);
      } else {
        gridEl.innerHTML = `
          <div class="small-bag-locked">
            🔒 未解放（${i + 1}/${MAX_LARGE_BAGS}）<br/>
            「大きいカバン」を使用すると解放されます（最大2つまで）。
          </div>
        `;
      }
      this.smallBagsContainerEl.appendChild(sec);
    }

    // Shared Basket under Small Bags
    if (this.inventory.basketDroppedInWorld) {
      this.basketWrapEl.classList.add('hidden');
    } else {
      this.basketWrapEl.classList.remove('hidden');
      this.basketToggleBtn.textContent = this.basketSectionOpen
        ? '🧺 アイテムのかごを閉じる'
        : '🧺 アイテムのかごを使用する';
      this.basketPanelEl.classList.toggle('hidden', !this.basketSectionOpen);

      if (this.basketSectionOpen) {
        const groups = this.inventory.getBasketSummary();
        this.basketHeaderEl.textContent = `🧺 アイテムのかご 7×5（${groups.length}/${BASKET_MAX_TYPES}種類・各最大${BASKET_MAX_PER_TYPE}個）`;
        this.basketSlotEl.innerHTML = '';
        if (this.inventory.basket.length === 0) {
          this.basketSlotEl.innerHTML = `<div class="hand-empty">空のかご（他プレイヤーと共有・3種類×各2個・大きさ無関係）</div>`;
        } else {
          for (const group of groups) {
            const def = ITEM_DEFINITIONS[group.typeId];
            for (const item of group.items) {
              const pill = document.createElement('div');
              pill.className = `basket-item-pill ${this.selectedId === item.instanceId ? 'selected' : ''}`;
              pill.style.borderColor = def.accentColor;
              pill.style.backgroundColor = def.bgColor;
              pill.innerHTML = `
                <img src="${getItemIconDataUrl(item.typeId)}" alt="${def.shortName}" draggable="false" />
                <span>${def.shortName}</span>
              `;
              this.attachItemPointerHandlers(pill, item);
              this.basketSlotEl.appendChild(pill);
            }
          }
        }
      }
    }

    this.renderInfoPanel();
  }

  private renderInlineSewing(): void {
    if (!this.sewingSectionOpen) {
      this.sewingPanelEl.classList.add('hidden');
      return;
    }
    this.sewingPanelEl.classList.remove('hidden');

    const storedCloth = this.inventory.sewingStoredCloth;
    const storedNeedle = this.inventory.sewingStoredNeedle;
    const bagCloth = this.inventory.countItemType('cloth');
    const bagNeedle = this.inventory.countItemType('needle');
    const totalCloth = storedCloth + bagCloth;
    const totalNeedle = storedNeedle + bagNeedle;
    const totalLights = this.inventory.lightCaseCount + this.inventory.countItemType('plush_light');

    this.sewingPanelEl.innerHTML = `
      <div class="inline-sewing-header">
        <div class="section-label">🧵 裁縫画面（布・針は無限に収納可・針は20%で折れる）</div>
        <button type="button" class="btn btn-small btn-secondary" data-close-sewing>閉じる</button>
      </div>

      <div class="sewing-slots-row">
        <div class="sewing-slot-card">
          <button type="button" class="quick-slot-btn ${totalCloth > 0 ? 'active' : ''}" data-store-all-cloth ${bagCloth <= 0 ? 'disabled' : ''}>
            <img src="${getItemIconDataUrl('cloth')}" alt="布" />
            <span class="qs-name">布を全部しまう</span>
            <span class="qs-count">収納:${storedCloth} / 鞄:${bagCloth}</span>
          </button>
        </div>

        <div class="sewing-slot-card">
          <button type="button" class="quick-slot-btn ${totalNeedle > 0 ? 'active' : ''}" data-store-all-needle ${bagNeedle <= 0 ? 'disabled' : ''}>
            <img src="${getItemIconDataUrl('needle')}" alt="針" />
            <span class="qs-name">針を全部しまう</span>
            <span class="qs-count">収納:${storedNeedle} / 鞄:${bagNeedle}</span>
          </button>
        </div>

        <div class="sewing-slot-card">
          <button type="button" class="quick-slot-btn ${this.sewingWithLight ? 'active' : ''}" data-toggle-sewing-light>
            <img src="${getItemIconDataUrl('plush_light')}" alt="ライト" />
            <span class="qs-name">ライトを入れる</span>
            <span class="qs-count">${this.sewingWithLight ? 'ON' : 'OFF'} (所持:${totalLights})</span>
          </button>
        </div>

        <div class="sewing-slot-card">
          <button type="button" class="quick-slot-btn ${this.sewingMiniPlush ? 'active' : ''}" data-toggle-sewing-mini>
            <span class="qs-emoji">🧸</span>
            <span class="qs-name">小さいぬい (2×2)</span>
            <span class="qs-count">${this.sewingMiniPlush ? 'ON・気配軽減' : 'OFF (通常5×5)'}</span>
          </button>
        </div>
      </div>

      ${this.sewingStatusMsg ? `<div class="shop-status">${this.sewingStatusMsg}</div>` : ''}

      <div class="sewing-recipes-grid" data-sewing-recipes></div>
    `;

    this.sewingPanelEl.querySelector('[data-close-sewing]')?.addEventListener('click', () => {
      this.sewingSectionOpen = false;
      this.render();
    });
    this.sewingPanelEl.querySelector('[data-store-all-cloth]')?.addEventListener('click', () => {
      const moved = this.inventory.storeClothInSewing(9999);
      if (moved > 0) this.sewingStatusMsg = `🧵 布を ${moved}個 裁縫セットにしまいました！`;
      this.render();
    });
    this.sewingPanelEl.querySelector('[data-store-all-needle]')?.addEventListener('click', () => {
      const moved = this.inventory.storeNeedleInSewing(9999);
      if (moved > 0) this.sewingStatusMsg = `🪡 針を ${moved}個 裁縫セットにしまいました！`;
      this.render();
    });
    this.sewingPanelEl.querySelector('[data-toggle-sewing-light]')?.addEventListener('click', () => {
      this.sewingWithLight = !this.sewingWithLight;
      this.renderInlineSewing();
    });
    this.sewingPanelEl.querySelector('[data-toggle-sewing-mini]')?.addEventListener('click', () => {
      this.sewingMiniPlush = !this.sewingMiniPlush;
      this.renderInlineSewing();
    });

    const recipesEl = this.sewingPanelEl.querySelector('[data-sewing-recipes]')!;
    for (const plushId of PLUSH_CRAFT_LIST) {
      const def = ITEM_DEFINITIONS[plushId];
      const cost = this.sewingMiniPlush
        ? Math.max(1, Math.ceil((def.clothCost ?? 2) / 2))
        : (def.clothCost ?? 2);
      const canCraft =
        totalNeedle >= 1 &&
        totalCloth >= cost &&
        (!this.sewingWithLight || totalLights >= 1);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `quick-slot-btn sewing-recipe-btn ${canCraft ? 'active' : ''}`;
      btn.disabled = !canCraft;
      btn.innerHTML = `
        <img src="${getItemIconDataUrl(plushId)}" alt="${def.shortName}" />
        <span class="qs-name">${this.sewingMiniPlush ? '小' : ''}${def.shortName}${this.sewingWithLight ? ' 🔦' : ''}</span>
        <span class="qs-count">布*${cost}${this.sewingWithLight ? '+🔦1' : ''}</span>
      `;
      btn.addEventListener('click', () => {
        const res = this.inventory.craftPlushWithSewing(
          plushId,
          totalCloth,
          totalNeedle,
          this.sewingWithLight,
          this.sewingMiniPlush,
        );
        if (res.ok) {
          const miniNote = res.isMiniPlush ? '小さい' : '';
          const lightNote = res.lightAttached ? '（🔦ライト内蔵済！）' : '';
          if (res.needleBroke) {
            this.sewingStatusMsg = `🎉 ${miniNote}${def.name}${lightNote}を作成！（⚠ 針が折れて1本消えてしまった！）`;
          } else {
            this.sewingStatusMsg = `🎉 ${miniNote}${def.name}${lightNote}を作成しました！`;
          }
        } else {
          this.sewingStatusMsg = res.reason ?? '作成できません';
        }
        this.render();
      });
      recipesEl.appendChild(btn);
    }
  }

  private renderGrid(container: HTMLDivElement, bag: BagKind, cols: number, rows: number): void {
    container.innerHTML = '';
    container.style.setProperty('--cols', String(cols));
    container.style.setProperty('--rows', String(rows));

    const bagItems = this.inventory.items.filter((i) => i.bag === bag);
    for (const item of bagItems) {
      const def = ITEM_DEFINITIONS[item.typeId];
      const { w, h } = this.inventory.getInstanceSize(item);
      const el = document.createElement('div');
      el.className = `bag-item ${this.selectedId === item.instanceId ? 'selected' : ''}`;
      el.style.left = `${(item.x / cols) * 100}%`;
      el.style.top = `${(item.y / rows) * 100}%`;
      el.style.width = `${(w / cols) * 100}%`;
      el.style.height = `${(h / rows) * 100}%`;
      el.style.backgroundColor = def.bgColor;
      el.style.borderColor = def.accentColor;
      el.dataset.typeId = item.typeId;
      el.dataset.instanceId = item.instanceId;
      el.title = `${def.name} (${w}×${h})`;

      const labelText =
        item.typeId === 'battery_case'
          ? `${def.shortName} (${this.inventory.batteryCaseCount}/${BATTERY_CASE_CAPACITY})`
          : item.typeId === 'light_case'
            ? `${def.shortName} (${this.inventory.lightCaseCount}/${LIGHT_CASE_CAPACITY})`
            : item.typeId === 'mini_container'
              ? `${def.shortName} (${this.inventory.getMiniContainerTotal()}/${MINI_CONTAINER_CAPACITY})`
              : item.typeId === 'mini_container_3'
                ? `${def.shortName} (${this.inventory.getMiniContainer3Total()}/${MINI_CONTAINER_CAPACITY})`
                : item.typeId === 'pencil_case'
                ? `${def.shortName} (🖊️${this.inventory.pencilCasePens}/🧽${this.inventory.pencilCaseErasers})`
                : `${item.isMiniPlush ? '小' : ''}${def.shortName}${item.hasLightAttached ? ' 🔦' : ''}`;

      if (item.isMiniPlush) {
        el.style.boxShadow = 'inset 0 0 0 2px #38bdf8';
      }
      el.innerHTML = `
        <img src="${getItemIconDataUrl(item.typeId)}" alt="${def.shortName}" draggable="false" style="${item.isMiniPlush ? 'transform:scale(0.75);' : ''}" />
        <span class="bag-item-label">${labelText}</span>
      `;

      this.attachItemPointerHandlers(el, item);
      container.appendChild(el);

      // 選択中のアイテムは「回転した先」の占有マスを破線プレビュー表示（青＝回転可／赤＝重なり・はみ出し）
      if (this.selectedId === item.instanceId) {
        const rotSize = this.inventory.getItemSize(item.typeId, !item.rotated);
        const canRot = this.inventory.canPlace(bag, item.x, item.y, rotSize.w, rotSize.h, item.instanceId);
        const rotPrev = document.createElement('div');
        rotPrev.className = `bag-rotate-preview ${canRot ? 'valid' : 'invalid'}`;
        rotPrev.style.left = `${(item.x / cols) * 100}%`;
        rotPrev.style.top = `${(item.y / rows) * 100}%`;
        rotPrev.style.width = `${(rotSize.w / cols) * 100}%`;
        rotPrev.style.height = `${(rotSize.h / rows) * 100}%`;
        container.appendChild(rotPrev);
      }
    }
  }

  private renderInfoPanel(): void {
    const selected = this.selectedId ? this.inventory.getItemById(this.selectedId) : null;
    if (!selected) {
      this.infoPanelEl.innerHTML = `
        <div class="info-empty">
          <p>アイテムをタップすると詳細と「使用する」「まとめて落とす／捨てる」が表示されます。</p>
          <p class="hint">※アイテムを長押しすると見た目のまま移動でき、置けるマスが緑枠で表示されます。</p>
        </div>
      `;
      return;
    }

    const def = ITEM_DEFINITIONS[selected.typeId];
    const inHand = this.inventory.mainHand?.instanceId === selected.instanceId;
    const inSubHand = this.inventory.subHand?.instanceId === selected.instanceId;
    const inBasket = this.inventory.isInBasket(selected.instanceId);
    const inTempTray = this.inventory.isInTempTray(selected.instanceId);
    const { w, h } = this.inventory.getInstanceSize(selected);
    const sameTypeList = this.inventory.getItemsOfType(selected.typeId, selected.instanceId);
    const maxQty = Math.max(1, sameTypeList.length);
    this.bulkQty = Math.max(1, Math.min(maxQty, this.bulkQty));

    const bagLabel =
      selected.bag === 'main'
        ? 'メインカバン'
        : LARGE_BAG_KINDS.includes(selected.bag)
          ? `大きいカバン ${LARGE_BAG_KINDS.indexOf(selected.bag) + 1}`
          : `小さいカバン ${SMALL_BAG_KINDS.indexOf(selected.bag) + 1}`;
    const locLabel = inHand
      ? 'メインハンド所持中'
      : inSubHand
        ? 'サブハンド所持中'
        : inBasket
          ? 'アイテムのかご内'
          : inTempTray
            ? '一旦出すトレイ内'
            : bagLabel;

    const unlockedBags = this.inventory.getUnlockedBags();
    const directMoveTargets = unlockedBags.filter(
      (b) => inHand || inSubHand || inBasket || inTempTray || selected.bag !== b,
    );
    const directMoveHtml =
      directMoveTargets.length > 0
        ? `
          <div class="direct-bag-move-row">
            ${directMoveTargets
              .map((b) => {
                const label =
                  b === 'main'
                    ? '🎒 メインへ'
                    : LARGE_BAG_KINDS.includes(b)
                      ? `🎒 大きいカバン${LARGE_BAG_KINDS.indexOf(b) + 1}へ`
                      : `📦 小さいカバン${SMALL_BAG_KINDS.indexOf(b) + 1}へ`;
                return `<button type="button" class="btn btn-small btn-secondary" data-direct-bag="${b}">${label}</button>`;
              })
              .join('')}
          </div>
        `
        : '';

    this.infoPanelEl.innerHTML = `
      <div class="info-header">
        <img class="info-icon" src="${getItemIconDataUrl(selected.typeId)}" alt="${def.name}" />
        <div>
          <h3>${selected.isMiniPlush ? '【小】小さい' : ''}${def.name}${selected.hasLightAttached ? ' 🔦ライト装着済' : ''}</h3>
          <div class="info-meta">サイズ: ${w}×${h} ${selected.isMiniPlush ? '（小さいぬい・片手持ち・効果半減・気配軽減）' : def.twoHanded ? '（両手持ち）' : ''} ｜ ${locLabel} ｜ 所持: ${maxQty}個</div>
        </div>
      </div>
      <p class="info-desc">${def.description}</p>
      <div class="info-actions">
        <button class="btn btn-primary" data-item-action="use">使用する</button>
        ${
          inHand
            ? `<button class="btn btn-secondary" data-item-action="unequip">メインハンドから戻す</button>`
            : `<button class="btn btn-accent" data-item-action="equip">メインハンドに持つ</button>`
        }
        ${
          inSubHand
            ? `<button class="btn btn-secondary" data-item-action="unequip-sub">サブハンドから戻す</button>`
            : !this.inventory.isItemTwoHanded(selected)
              ? `<button class="btn btn-secondary" data-item-action="equip-sub">サブハンドに持つ</button>`
              : ''
        }
        ${
          !this.inventory.basketDroppedInWorld
            ? inBasket
              ? `<button class="btn btn-secondary" data-item-action="from-basket">かごからカバンへ戻す</button>`
              : `<button class="btn btn-secondary" data-item-action="to-basket">🧺 かごに入れる</button>`
            : ''
        }
        ${!inTempTray ? `<button class="btn btn-secondary" data-item-action="to-temp-tray">📥 一旦出す (${this.inventory.tempTray.length}/${TEMP_TRAY_CAPACITY})</button>` : ''}
        ${!inHand && !inSubHand && !inBasket && !inTempTray ? `<button class="btn btn-secondary" data-item-action="rotate">🔄 回転 (${h}×${w}) ※枠で回転先を表示中</button>` : ''}
        ${directMoveHtml}

        <div class="bulk-qty-box">
          <div class="bulk-qty-label">落とす／捨てる個数: <strong>${this.bulkQty} / ${maxQty}個</strong></div>
          <div class="bulk-qty-row">
            <button type="button" class="btn btn-small btn-secondary" data-qty-minus>-</button>
            <input type="range" min="1" max="${maxQty}" value="${this.bulkQty}" data-qty-slider />
            <button type="button" class="btn btn-small btn-secondary" data-qty-plus>+</button>
            <button type="button" class="btn btn-small btn-secondary" data-qty-max>全部</button>
          </div>
          <div class="bulk-action-btns">
            <button class="btn btn-secondary btn-small" data-item-action="drop-world">⬇ 落とす (${this.bulkQty}個)</button>
            <button class="btn btn-danger btn-small" data-item-action="discard">🗑 捨てる (${this.bulkQty}個)</button>
          </div>
        </div>
      </div>
    `;

    this.infoPanelEl.querySelector('[data-item-action="use"]')?.addEventListener('click', () => {
      this.callbacks.onUseItem(selected);
      this.render();
    });
    this.infoPanelEl.querySelector('[data-item-action="equip"]')?.addEventListener('click', () => {
      if (!this.inventory.equipToMainHand(selected.instanceId)) {
        alert('メインハンドのアイテムを戻す空きスペースがカバンにありません。');
      }
      this.render();
    });
    this.infoPanelEl.querySelector('[data-item-action="equip-sub"]')?.addEventListener('click', () => {
      if (!this.inventory.equipToSubHand(selected.instanceId)) {
        alert('サブハンドのアイテムを戻す空きスペースがカバンにありません。');
      }
      this.render();
    });
    this.infoPanelEl.querySelector('[data-item-action="unequip"]')?.addEventListener('click', () => {
      if (!this.inventory.unequipMainHand()) {
        alert('カバンにもかごにも空きスペースがありません。');
      }
      this.render();
    });
    this.infoPanelEl.querySelector('[data-item-action="unequip-sub"]')?.addEventListener('click', () => {
      if (!this.inventory.unequipSubHand()) {
        alert('カバンにもかごにも空きスペースがありません。');
      }
      this.render();
    });
    this.infoPanelEl.querySelector('[data-item-action="to-basket"]')?.addEventListener('click', () => {
      if (!this.inventory.moveToBasket(selected.instanceId)) {
        alert('アイテムのかごがいっぱいです（3種類まで・各種類2個まで）。');
      } else {
        this.basketSectionOpen = true;
      }
      this.render();
    });
    this.infoPanelEl.querySelector('[data-item-action="from-basket"]')?.addEventListener('click', () => {
      if (!this.inventory.moveFromBasketToBag(selected.instanceId)) {
        alert('カバンに空きスペースがありません。');
      }
      this.render();
    });
    this.infoPanelEl.querySelector('[data-item-action="to-temp-tray"]')?.addEventListener('click', () => {
      if (!this.inventory.moveToTempTray(selected.instanceId)) {
        alert(`📥 一旦出すトレイがいっぱいです（最大${TEMP_TRAY_CAPACITY}個まで）。`);
      }
      this.render();
    });
    this.infoPanelEl.querySelector('[data-item-action="rotate"]')?.addEventListener('click', () => {
      if (!this.inventory.rotateItem(selected.instanceId)) {
        alert('回転すると他のアイテムや枠に重なるため回転できません。');
      }
      this.render();
    });

    this.infoPanelEl.querySelectorAll<HTMLButtonElement>('[data-direct-bag]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetBag = btn.dataset.directBag as BagKind;
        if (!this.inventory.moveItemToBagAuto(selected.instanceId, targetBag)) {
          alert('移動先のカバンに空きスペースがありません！');
        }
        this.render();
      });
    });

    // Bulk quantity controls
    this.infoPanelEl.querySelector('[data-qty-minus]')?.addEventListener('click', () => {
      this.bulkQty = Math.max(1, this.bulkQty - 1);
      this.renderInfoPanel();
    });
    this.infoPanelEl.querySelector('[data-qty-plus]')?.addEventListener('click', () => {
      this.bulkQty = Math.min(maxQty, this.bulkQty + 1);
      this.renderInfoPanel();
    });
    this.infoPanelEl.querySelector('[data-qty-max]')?.addEventListener('click', () => {
      this.bulkQty = maxQty;
      this.renderInfoPanel();
    });
    const slider = this.infoPanelEl.querySelector('[data-qty-slider]') as HTMLInputElement | null;
    slider?.addEventListener('input', () => {
      this.bulkQty = parseInt(slider.value, 10) || 1;
      this.renderInfoPanel();
    });

    this.infoPanelEl.querySelector('[data-item-action="drop-world"]')?.addEventListener('click', () => {
      this.callbacks.onDropItemsToWorld(selected, this.bulkQty);
      this.selectedId = null;
      this.bulkQty = 1;
      this.render();
    });
    this.infoPanelEl.querySelector('[data-item-action="discard"]')?.addEventListener('click', () => {
      this.inventory.removeMultipleOfType(selected.typeId, this.bulkQty, selected.instanceId);
      this.selectedId = null;
      this.bulkQty = 1;
      this.render();
    });
  }

  private attachItemPointerHandlers(el: HTMLElement, item: InventoryItem): void {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();

      if (this.selectedId !== item.instanceId) {
        this.selectedId = item.instanceId;
        this.bulkQty = 1;
      }
      this.render();

      const startX = e.clientX;
      const startY = e.clientY;
      this.clearLongPress();

      this.longPressTimer = window.setTimeout(() => {
        this.beginDrag(item, el, startX, startY);
      }, 200);
    });
  }

  private getActiveDragCellSize(clientX: number, clientY: number): { cellW: number; cellH: number } {
    const mainRect = this.mainGridEl.getBoundingClientRect();
    if (
      clientX >= mainRect.left &&
      clientX <= mainRect.right &&
      clientY >= mainRect.top &&
      clientY <= mainRect.bottom
    ) {
      return { cellW: mainRect.width / MAIN_BAG_COLS, cellH: mainRect.height / MAIN_BAG_ROWS };
    }
    for (const [bagKind, gridEl] of this.smallGridEls) {
      const r = gridEl.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        const dims = this.inventory.getBagDimensions(bagKind);
        return { cellW: r.width / dims.cols, cellH: r.height / dims.rows };
      }
    }
    return { cellW: mainRect.width / MAIN_BAG_COLS, cellH: mainRect.height / MAIN_BAG_ROWS };
  }

  private beginDrag(
    item: InventoryItem,
    sourceEl: HTMLElement,
    clientX: number,
    clientY: number,
  ): void {
    this.draggingItem = item;
    this.dragRotated = item.rotated;
    this.dragSourceEl = sourceEl;
    sourceEl.classList.add('dragging-origin');

    const def = ITEM_DEFINITIONS[item.typeId];
    const { w, h } = this.inventory.getInstanceSize(item, item.rotated);
    const sourceRect = sourceEl.getBoundingClientRect();
    const isFromGrid = sourceEl.classList.contains('bag-item');
    const { cellW, cellH } = this.getActiveDragCellSize(clientX, clientY);
    const exactW = isFromGrid && sourceRect.width > 4 ? sourceRect.width : w * cellW;
    const exactH = isFromGrid && sourceRect.height > 4 ? sourceRect.height : h * cellH;

    const ghost = document.createElement('div');
    ghost.className = 'bag-item bag-drag-exact';
    ghost.style.width = `${exactW}px`;
    ghost.style.height = `${exactH}px`;
    ghost.style.backgroundColor = def.bgColor;
    ghost.style.borderColor = item.isMiniPlush ? '#38bdf8' : def.accentColor;
    const labelText = item.isMiniPlush ? `【小】${def.shortName}` : def.shortName;
    ghost.innerHTML = `
      <img src="${getItemIconDataUrl(item.typeId)}" alt="${def.shortName}" draggable="false" style="${item.isMiniPlush ? 'transform:scale(0.75);' : ''}" />
      <span class="bag-item-label">${labelText}</span>
    `;
    document.body.appendChild(ghost);
    this.dragGhost = ghost;
    this.dragPointerX = clientX;
    this.dragPointerY = clientY;
    this.updateGhostAndPreview(clientX, clientY);
    this.startAutoScrollLoop();
  }

  private startAutoScrollLoop(): void {
    this.stopAutoScrollLoop();
    const modalCard = this.root.querySelector('.bag-modal-card') as HTMLElement | null;
    if (!modalCard) return;

    const tick = () => {
      if (!this.draggingItem) {
        this.autoScrollRaf = null;
        return;
      }
      const edge = 74;
      const vh = window.innerHeight;
      let delta = 0;
      if (this.dragPointerY < edge) {
        delta = -Math.ceil(((edge - this.dragPointerY) / edge) * 14);
      } else if (this.dragPointerY > vh - edge) {
        delta = Math.ceil(((this.dragPointerY - (vh - edge)) / edge) * 14);
      }
      if (delta !== 0) {
        modalCard.scrollTop += delta;
        this.updateGhostAndPreview(this.dragPointerX, this.dragPointerY);
      }
      this.autoScrollRaf = requestAnimationFrame(tick);
    };
    this.autoScrollRaf = requestAnimationFrame(tick);
  }

  private stopAutoScrollLoop(): void {
    if (this.autoScrollRaf !== null) {
      cancelAnimationFrame(this.autoScrollRaf);
      this.autoScrollRaf = null;
    }
  }

  private findBatteryCaseElementAt(clientX: number, clientY: number): HTMLElement | null {
    const cases = this.root.querySelectorAll<HTMLElement>('[data-type-id="battery_case"]');
    for (const el of cases) {
      const r = el.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return el;
      }
    }
    return null;
  }

  private findLightCaseElementAt(clientX: number, clientY: number): HTMLElement | null {
    const cases = this.root.querySelectorAll<HTMLElement>('[data-type-id="light_case"]');
    for (const el of cases) {
      const r = el.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return el;
      }
    }
    return null;
  }

  private findPencilCaseElementAt(clientX: number, clientY: number): HTMLElement | null {
    const cases = this.root.querySelectorAll<HTMLElement>('[data-type-id="pencil_case"]');
    for (const el of cases) {
      const r = el.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return el;
      }
    }
    return null;
  }

  private findMiniContainerElementAt(clientX: number, clientY: number): HTMLElement | null {
    const cases = this.root.querySelectorAll<HTMLElement>('[data-type-id="mini_container"]');
    for (const el of cases) {
      const r = el.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return el;
      }
    }
    return null;
  }

  private findMiniContainer3ElementAt(clientX: number, clientY: number): HTMLElement | null {
    const cases = this.root.querySelectorAll<HTMLElement>('[data-type-id="mini_container_3"]');
    for (const el of cases) {
      const r = el.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return el;
      }
    }
    return null;
  }

  private findPlushTargetElementAt(clientX: number, clientY: number): HTMLElement | null {
    const candidates = this.root.querySelectorAll<HTMLElement>('[data-instance-id][data-type-id]');
    for (const el of candidates) {
      const typeId = el.dataset.typeId as keyof typeof ITEM_DEFINITIONS | undefined;
      const instId = el.dataset.instanceId;
      if (!typeId || !instId) continue;
      if (ITEM_DEFINITIONS[typeId]?.category !== 'plush') continue;
      const item = this.inventory.getItemById(instId);
      if (!item || item.hasLightAttached) continue;
      const r = el.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return el;
      }
    }
    return null;
  }

  private clearBatteryCaseHighlight(): void {
    this.root
      .querySelectorAll('.battery-case-drop-target')
      .forEach((n) => n.classList.remove('battery-case-drop-target'));
  }

  private updateGhostAndPreview(clientX: number, clientY: number): void {
    if (!this.dragGhost || !this.draggingItem) return;
    this.dragGhost.style.left = `${clientX}px`;
    this.dragGhost.style.top = `${clientY}px`;
    this.clearPlacementPreview();
    this.clearBatteryCaseHighlight();

    const item = this.draggingItem;
    if (item.typeId === 'battery') {
      const targetCase = this.findBatteryCaseElementAt(clientX, clientY);
      if (targetCase) {
        targetCase.classList.add('battery-case-drop-target');
        return;
      }
    }
    if (isMiniContainer3Eligible(item.typeId)) {
      const targetMini3 = this.findMiniContainer3ElementAt(clientX, clientY);
      if (targetMini3) {
        targetMini3.classList.add('battery-case-drop-target');
        return;
      }
    }
    if (isMiniContainerEligible(item.typeId)) {
      const targetMini = this.findMiniContainerElementAt(clientX, clientY);
      if (targetMini) {
        targetMini.classList.add('battery-case-drop-target');
        return;
      }
    }
    if (item.typeId === 'pen' || item.typeId === 'eraser') {
      const targetPencilCase = this.findPencilCaseElementAt(clientX, clientY);
      if (targetPencilCase) {
        targetPencilCase.classList.add('battery-case-drop-target');
        return;
      }
    }
    if (item.typeId === 'plush_light') {
      const targetLightCase = this.findLightCaseElementAt(clientX, clientY);
      if (targetLightCase) {
        targetLightCase.classList.add('battery-case-drop-target');
        return;
      }
      const targetPlush = this.findPlushTargetElementAt(clientX, clientY);
      if (targetPlush) {
        targetPlush.classList.add('battery-case-drop-target');
        return;
      }
    }

    const { w, h } = this.inventory.getInstanceSize(item, this.dragRotated);
    const { cellW, cellH } = this.getActiveDragCellSize(clientX, clientY);
    this.dragGhost.style.width = `${w * cellW}px`;
    this.dragGhost.style.height = `${h * cellH}px`;

    if (this.showGridPreview('main', this.mainGridEl, MAIN_BAG_COLS, MAIN_BAG_ROWS, w, h, clientX, clientY)) {
      return;
    }
    for (const [bagKind, gridEl] of this.smallGridEls) {
      const dims = this.inventory.getBagDimensions(bagKind);
      if (this.showGridPreview(bagKind, gridEl, dims.cols, dims.rows, w, h, clientX, clientY)) {
        return;
      }
    }
  }

  private showGridPreview(
    bag: BagKind,
    gridEl: HTMLDivElement,
    cols: number,
    rows: number,
    w: number,
    h: number,
    clientX: number,
    clientY: number,
  ): boolean {
    const rect = gridEl.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return false;
    }

    const relX = (clientX - rect.left) / rect.width;
    const relY = (clientY - rect.top) / rect.height;
    const gx = Math.max(0, Math.min(cols - w, Math.round(relX * cols - w / 2)));
    const gy = Math.max(0, Math.min(rows - h, Math.round(relY * rows - h / 2)));
    const valid = this.inventory.canPlace(bag, gx, gy, w, h, this.draggingItem?.instanceId);

    const preview = document.createElement('div');
    preview.className = `bag-drop-preview ${valid ? 'valid' : 'invalid'}`;
    preview.style.left = `${(gx / cols) * 100}%`;
    preview.style.top = `${(gy / rows) * 100}%`;
    preview.style.width = `${(w / cols) * 100}%`;
    preview.style.height = `${(h / rows) * 100}%`;
    gridEl.appendChild(preview);
    this.previewEl = preview;
    return true;
  }

  private clearPlacementPreview(): void {
    if (this.previewEl) {
      this.previewEl.remove();
      this.previewEl = null;
    }
  }

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.isOpen) return;
    if (this.draggingItem) {
      this.dragPointerX = e.clientX;
      this.dragPointerY = e.clientY;
      this.updateGhostAndPreview(e.clientX, e.clientY);
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    this.clearLongPress();
    if (!this.draggingItem) return;

    const item = this.draggingItem;
    const rotated = this.dragRotated;
    const droppedCase =
      item.typeId === 'battery' ? this.findBatteryCaseElementAt(e.clientX, e.clientY) : null;
    const droppedLightCase =
      item.typeId === 'plush_light' ? this.findLightCaseElementAt(e.clientX, e.clientY) : null;
    const droppedPencilCase =
      item.typeId === 'pen' || item.typeId === 'eraser'
        ? this.findPencilCaseElementAt(e.clientX, e.clientY)
        : null;
    const droppedMiniContainer = isMiniContainerEligible(item.typeId)
      ? this.findMiniContainerElementAt(e.clientX, e.clientY)
      : null;
    const droppedMiniContainer3 = isMiniContainer3Eligible(item.typeId)
      ? this.findMiniContainer3ElementAt(e.clientX, e.clientY)
      : null;
    const droppedPlush =
      item.typeId === 'plush_light' && !droppedLightCase
        ? this.findPlushTargetElementAt(e.clientX, e.clientY)
        : null;
    this.cancelDrag();

    // 電池を電池ケースへドラッグ＆ドロップするとそのまま収納！
    if (droppedCase) {
      if (!this.inventory.storeSingleBatteryInstanceInCase(item.instanceId)) {
        alert(`🔋 電池ケースがいっぱいです（最大${BATTERY_CASE_CAPACITY}個まで）！`);
      } else if (this.selectedId === item.instanceId) {
        this.selectedId = null;
      }
      this.render();
      return;
    }

    // ライトをライトケースへドラッグ＆ドロップするとそのまま収納！
    if (droppedLightCase) {
      if (!this.inventory.storeSingleLightInstanceInCase(item.instanceId)) {
        alert(`🔦 ライトケースがいっぱいです（最大${LIGHT_CASE_CAPACITY}個まで）！`);
      } else if (this.selectedId === item.instanceId) {
        this.selectedId = null;
      }
      this.render();
      return;
    }

    // 3×x・x×3アイテムを入れ物3へドラッグ＆ドロップするとそのまま収納！
    if (droppedMiniContainer3) {
      if (!this.inventory.storeSingleInstanceInMiniContainer3(item.instanceId)) {
        alert(`📦 入れ物（3×x用）がいっぱいです（合計最大${MINI_CONTAINER_CAPACITY}個まで）！`);
      } else if (this.selectedId === item.instanceId) {
        this.selectedId = null;
      }
      this.render();
      return;
    }

    // 1×2・2×1アイテムを入れ物へドラッグ＆ドロップするとそのまま収納！
    if (droppedMiniContainer) {
      if (!this.inventory.storeSingleInstanceInMiniContainer(item.instanceId)) {
        alert(`📦 入れ物がいっぱいです（合計最大${MINI_CONTAINER_CAPACITY}個まで）！`);
      } else if (this.selectedId === item.instanceId) {
        this.selectedId = null;
      }
      this.render();
      return;
    }

    // ペン／消しゴムを筆箱へドラッグ＆ドロップするとそのまま無限収納！
    if (droppedPencilCase) {
      const ok =
        item.typeId === 'pen'
          ? this.inventory.storeSinglePenInPencilCase(item.instanceId)
          : this.inventory.storeSingleEraserInPencilCase(item.instanceId);
      if (ok && this.selectedId === item.instanceId) {
        this.selectedId = null;
      }
      this.render();
      return;
    }

    // ライトをぬいぐるみへドラッグ＆ドロップすると装着！持ったまま懐中電灯が使えるようになる！
    if (droppedPlush && droppedPlush.dataset.instanceId) {
      if (this.inventory.attachLightToPlush(item.instanceId, droppedPlush.dataset.instanceId)) {
        if (this.selectedId === item.instanceId) this.selectedId = null;
        alert('🔦 ぬいぐるみにライトを装着しました！このぬいぐるみを持ったまま懐中電灯が使えます！');
      }
      this.render();
      return;
    }

    // 一旦出す（仮置きトレイ）へのドロップ
    const trayRect = this.tempTraySlotEl.getBoundingClientRect();
    if (
      e.clientX >= trayRect.left &&
      e.clientX <= trayRect.right &&
      e.clientY >= trayRect.top &&
      e.clientY <= trayRect.bottom
    ) {
      if (!this.inventory.moveToTempTray(item.instanceId)) {
        alert(`📥 一旦出すトレイがいっぱいです（最大${TEMP_TRAY_CAPACITY}個まで）。`);
      }
      this.render();
      return;
    }

    const handRect = this.handSlotEl.getBoundingClientRect();
    if (
      e.clientX >= handRect.left &&
      e.clientX <= handRect.right &&
      e.clientY >= handRect.top &&
      e.clientY <= handRect.bottom
    ) {
      this.inventory.equipToMainHand(item.instanceId);
      this.render();
      return;
    }

    const subRect = this.subHandSlotEl.getBoundingClientRect();
    if (
      e.clientX >= subRect.left &&
      e.clientX <= subRect.right &&
      e.clientY >= subRect.top &&
      e.clientY <= subRect.bottom
    ) {
      this.inventory.equipToSubHand(item.instanceId);
      this.render();
      return;
    }

    if (!this.inventory.basketDroppedInWorld && this.basketSectionOpen) {
      const basketRect = this.basketSlotEl.getBoundingClientRect();
      if (
        e.clientX >= basketRect.left &&
        e.clientX <= basketRect.right &&
        e.clientY >= basketRect.top &&
        e.clientY <= basketRect.bottom
      ) {
        if (!this.inventory.moveToBasket(item.instanceId)) {
          alert('アイテムのかごがいっぱいです（3種類まで・各種類2個まで）。');
        }
        this.render();
        return;
      }
    }

    if (this.tryDropOnGrid(item, rotated, 'main', this.mainGridEl, MAIN_BAG_COLS, MAIN_BAG_ROWS, e)) {
      this.render();
      return;
    }

    for (const [bagKind, gridEl] of this.smallGridEls) {
      const dims = this.inventory.getBagDimensions(bagKind);
      if (this.tryDropOnGrid(item, rotated, bagKind, gridEl, dims.cols, dims.rows, e)) {
        this.render();
        return;
      }
    }

    this.render();
  };

  private tryDropOnGrid(
    item: InventoryItem,
    rotated: boolean,
    bag: BagKind,
    gridEl: HTMLDivElement,
    cols: number,
    rows: number,
    e: PointerEvent,
  ): boolean {
    const rect = gridEl.getBoundingClientRect();
    if (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    ) {
      return false;
    }

    const { w, h } = this.inventory.getItemSize(item.typeId, rotated);
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    const gx = Math.max(0, Math.min(cols - w, Math.round(relX * cols - w / 2)));
    const gy = Math.max(0, Math.min(rows - h, Math.round(relY * rows - h / 2)));

    return this.inventory.moveItem(item.instanceId, bag, gx, gy, rotated);
  }

  private clearLongPress(): void {
    if (this.longPressTimer !== null) {
      clearTimeout(this.longPressTimer);
      this.longPressTimer = null;
    }
  }

  private cancelDrag(): void {
    this.stopAutoScrollLoop();
    this.clearLongPress();
    this.clearPlacementPreview();
    this.clearBatteryCaseHighlight();
    if (this.dragSourceEl) {
      this.dragSourceEl.classList.remove('dragging-origin');
      this.dragSourceEl = null;
    }
    this.draggingItem = null;
    if (this.dragGhost) {
      this.dragGhost.remove();
      this.dragGhost = null;
    }
  }
}
