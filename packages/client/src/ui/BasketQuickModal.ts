import { ITEM_DEFINITIONS, type ItemTypeId } from '@backrooms/shared';
import {
  BASKET_MAX_PER_TYPE,
  BASKET_MAX_TYPES,
  type InventoryManager,
} from '../inventory/InventoryManager';
import { getItemIconDataUrl } from '../inventory/ItemArt';

export interface BasketQuickCallbacks {
  onDropBasketToWorld: () => void;
  onClose: () => void;
}

/**
 * 整理の隣の「🧺 かご」アイコンから開く、量指定クリック＆戻す専用のかご管理モーダル（7×5表示）
 */
export class BasketQuickModal {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly callbacks: BasketQuickCallbacks;
  private readonly basketGridEl: HTMLDivElement;
  private readonly bagIconsEl: HTMLDivElement;
  private readonly qtyValEl: HTMLSpanElement;
  private readonly statusEl: HTMLDivElement;
  private isOpen = false;
  private transferQty = 1;

  constructor(inventory: InventoryManager, callbacks: BasketQuickCallbacks) {
    this.inventory = inventory;
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card shop-modal-card">
        <div class="modal-header">
          <div>
            <h2>🧺 アイテムのかご（7×5・3種類×各2個）</h2>
            <p class="modal-sub">入れたい量を決めてアイコンをクリックで出し入れできます（他プレイヤーと共有）</p>
          </div>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>

        <div class="shop-balance-bar">
          <div class="bulk-qty-row">
            <span>入れたい／戻したい量:</span>
            <button type="button" class="btn btn-small btn-secondary" data-q-minus>-</button>
            <strong data-q-val>1</strong>
            <button type="button" class="btn btn-small btn-secondary" data-q-plus>+</button>
          </div>
          <button type="button" class="btn btn-primary btn-small" data-action="drop-basket">
            📦 アイテムのかごを落とす
          </button>
        </div>

        <div class="shop-status" data-basket-status></div>

        <div class="section-label">かごの中身（クリックでカバンへ戻す）</div>
        <div class="basket-grid-7x5" data-basket-grid></div>

        <div class="section-label">カバン内のアイテム（アイコンをクリックでかごに入れる）</div>
        <div class="quick-basket-icons" data-bag-icons></div>
      </div>
    `;

    this.basketGridEl = this.root.querySelector('[data-basket-grid]')!;
    this.bagIconsEl = this.root.querySelector('[data-bag-icons]')!;
    this.qtyValEl = this.root.querySelector('[data-q-val]')!;
    this.statusEl = this.root.querySelector('[data-basket-status]')!;

    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.root.querySelector('[data-q-minus]')?.addEventListener('click', () => {
      this.transferQty = Math.max(1, this.transferQty - 1);
      this.qtyValEl.textContent = String(this.transferQty);
    });
    this.root.querySelector('[data-q-plus]')?.addEventListener('click', () => {
      this.transferQty = Math.min(BASKET_MAX_PER_TYPE, this.transferQty + 1);
      this.qtyValEl.textContent = String(this.transferQty);
    });
    this.root.querySelector('[data-action="drop-basket"]')?.addEventListener('click', () => {
      this.close();
      this.callbacks.onDropBasketToWorld();
    });

    this.inventory.onChange(() => {
      if (this.isOpen) this.render();
    });
  }

  open(): void {
    this.isOpen = true;
    this.statusEl.textContent = '';
    this.qtyValEl.textContent = String(this.transferQty);
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.isOpen = false;
    this.root.classList.add('hidden');
    this.callbacks.onClose();
  }

  private render(): void {
    this.basketGridEl.innerHTML = '';
    if (this.inventory.basket.length === 0) {
      this.basketGridEl.innerHTML = `<div class="hand-empty">かごは空です（最大${BASKET_MAX_TYPES}種類・各${BASKET_MAX_PER_TYPE}個）</div>`;
    } else {
      const groupedBasket = this.inventory.getBasketSummary();
      for (const g of groupedBasket) {
        const def = ITEM_DEFINITIONS[g.typeId];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quick-slot-btn';
        btn.style.borderColor = def.accentColor;
        btn.innerHTML = `
          <img src="${getItemIconDataUrl(g.typeId)}" alt="${def.shortName}" />
          <span class="qs-name">${def.shortName}</span>
          <span class="qs-count">*${g.items.length} ↩戻す</span>
        `;
        btn.addEventListener('click', () => {
          let moved = 0;
          for (let i = 0; i < this.transferQty && i < g.items.length; i++) {
            if (this.inventory.moveFromBasketToBag(g.items[i].instanceId)) moved++;
          }
          this.statusEl.textContent =
            moved > 0
              ? `↩ 「${def.name}」を${moved}個カバンに戻しました`
              : '⚠ カバンに空きスペースがありません';
          this.render();
        });
        this.basketGridEl.appendChild(btn);
      }
    }

    // Bag items grouped by typeId as menu/HUD-like 2D icons
    this.bagIconsEl.innerHTML = '';
    const bagGroups = new Map<ItemTypeId, string[]>();
    const pool = [
      ...this.inventory.items,
      ...(this.inventory.mainHand ? [this.inventory.mainHand] : []),
      ...(this.inventory.subHand ? [this.inventory.subHand] : []),
    ];
    for (const item of pool) {
      const list = bagGroups.get(item.typeId) ?? [];
      list.push(item.instanceId);
      bagGroups.set(item.typeId, list);
    }

    if (bagGroups.size === 0) {
      this.bagIconsEl.innerHTML = `<div class="hand-empty">カバンにアイテムがありません</div>`;
      return;
    }

    for (const [typeId, ids] of bagGroups) {
      const def = ITEM_DEFINITIONS[typeId];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quick-slot-btn';
      btn.style.borderColor = def.accentColor;
      btn.innerHTML = `
        <img src="${getItemIconDataUrl(typeId)}" alt="${def.shortName}" />
        <span class="qs-name">${def.shortName}</span>
        <span class="qs-count">*${ids.length}</span>
      `;
      btn.addEventListener('click', () => {
        let moved = 0;
        for (let i = 0; i < this.transferQty && i < ids.length; i++) {
          if (this.inventory.moveToBasket(ids[i])) moved++;
        }
        this.statusEl.textContent =
          moved > 0
            ? `🧺 「${def.name}」を${moved}個かごに入れました！`
            : `⚠ かごに入りません（最大${BASKET_MAX_TYPES}種類・各${BASKET_MAX_PER_TYPE}個まで）`;
        this.render();
      });
      this.bagIconsEl.appendChild(btn);
    }
  }
}
