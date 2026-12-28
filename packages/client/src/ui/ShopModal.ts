import { ITEM_DEFINITIONS, type ItemTypeId } from '@backrooms/shared';
import type { InventoryManager } from '../inventory/InventoryManager';
import { getItemIconDataUrl } from '../inventory/ItemArt';

const SHOP_ITEM_IDS: ItemTypeId[] = [
  'almond_water',
  'juice_small',
  'juice_medium',
  'juice',
  'energy_bar',
  'battery',
  'battery_case',
  'plush_light',
  'light_case',
  'mini_container',
  'mini_container_3',
  'axolotl_plush',
  'dog_plush',
  'cat_plush',
  'turtle_plush',
  'dolphin_plush',
  'lion_plush',
  'crocodile_plush',
  'bird_plush',
  'otter_plush',
  'sewing_kit',
  'cloth',
  'needle',
  'paper',
  'pen',
  'eraser',
  'pencil_case',
  'small_bag',
  'large_bag',
];

const HEADPHONES_PRICE = 5;

const TRADE_IN_ITEMS: Array<{ typeId: ItemTypeId; coins: number }> = [
  { typeId: 'almond_water', coins: 2 },
  { typeId: 'juice', coins: 3 },
  { typeId: 'juice_medium', coins: 2 },
  { typeId: 'juice_small', coins: 1 },
  { typeId: 'energy_bar', coins: 2 },
  { typeId: 'battery', coins: 1 },
  { typeId: 'plush_light', coins: 2 },
  { typeId: 'cloth', coins: 1 },
  { typeId: 'needle', coins: 1 },
];

export class ShopModal {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly onClose: () => void;
  private readonly coinsEl: HTMLSpanElement;
  private readonly listEl: HTMLDivElement;
  private readonly statusEl: HTMLDivElement;
  private isOpen = false;

  constructor(inventory: InventoryManager, onClose: () => void) {
    this.inventory = inventory;
    this.onClose = onClose;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card shop-modal-card">
        <div class="modal-header">
          <div>
            <h2>🏪 Backrooms 売店</h2>
            <p class="modal-sub">コインでの購入に加え、アーモンドウォーターなどのアイテム取引（コイン交換）もできます</p>
          </div>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>

        <div class="shop-balance-bar">
          <span>所持コイン: <strong data-shop-coins>0</strong> 枚</span>
          <span class="shop-status" data-shop-status></span>
        </div>

        <div class="shop-grid" data-shop-list></div>
      </div>
    `;

    this.coinsEl = this.root.querySelector('[data-shop-coins]')!;
    this.listEl = this.root.querySelector('[data-shop-list]')!;
    this.statusEl = this.root.querySelector('[data-shop-status]')!;

    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.inventory.onChange(() => {
      if (this.isOpen) this.render();
    });
  }

  open(): void {
    this.isOpen = true;
    this.statusEl.textContent = '';
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.isOpen = false;
    this.root.classList.add('hidden');
    this.onClose();
  }

  private render(): void {
    this.coinsEl.textContent = String(this.inventory.craneCredits);
    this.listEl.innerHTML = '';

    // 0. Item Barter / Trade-in Section (アーモンドウォーター等との取引)
    const tradeHeader = document.createElement('div');
    tradeHeader.className = 'section-label';
    tradeHeader.style.gridColumn = '1 / -1';
    tradeHeader.textContent = '🔄 アイテム取引（所持アイテムをコインと交換）';
    this.listEl.appendChild(tradeHeader);

    for (const offer of TRADE_IN_ITEMS) {
      const def = ITEM_DEFINITIONS[offer.typeId];
      const owned = this.inventory.countItemType(offer.typeId);
      const card = document.createElement('div');
      card.className = 'shop-card';
      card.innerHTML = `
        <img class="shop-item-img" src="${getItemIconDataUrl(offer.typeId)}" alt="${def.name}" />
        <div class="shop-card-body">
          <div class="shop-item-name">${def.name} <small>(所持: ${owned}個)</small></div>
          <div class="shop-item-desc">1個渡すと 🪙 ${offer.coins} 枚と交換できます</div>
        </div>
        <button class="btn btn-accent btn-small" ${owned <= 0 ? 'disabled' : ''}>🔄 +🪙${offer.coins}</button>
      `;
      card.querySelector('button')?.addEventListener('click', () => {
        const removed = this.inventory.removeMultipleOfType(offer.typeId, 1);
        if (removed.length > 0) {
          this.inventory.addCraneCredits(offer.coins);
          this.statusEl.textContent = `🔄 「${def.name}」を取引してコイン +${offer.coins} 枚を獲得！`;
          this.render();
        }
      });
      this.listEl.appendChild(card);
    }

    const buyHeader = document.createElement('div');
    buyHeader.className = 'section-label';
    buyHeader.style.gridColumn = '1 / -1';
    buyHeader.style.marginTop = '8px';
    buyHeader.textContent = '🛒 アイテム購入（コインで購入）';
    this.listEl.appendChild(buyHeader);

    // 1. Special One-Time Purchase: Headphones
    const hpCard = document.createElement('div');
    hpCard.className = 'shop-card shop-card-special';
    const hpOwned = this.inventory.headphonesOwned;
    hpCard.innerHTML = `
      <div class="shop-icon-emoji">🎧</div>
      <div class="shop-card-body">
        <div class="shop-item-name">ヘッドホン（1回のみ購入）</div>
        <div class="shop-item-desc">プレイ画面で音楽ファイルを入れて 9:1 の比率で聴ける！設定で比率(1〜10)も変更可。</div>
      </div>
      <button class="btn ${hpOwned ? 'btn-secondary' : 'btn-primary'} btn-small" ${hpOwned ? 'disabled' : ''}>
        ${hpOwned ? '購入済み' : `🪙 ${HEADPHONES_PRICE} 購入`}
      </button>
    `;
    hpCard.querySelector('button')?.addEventListener('click', () => {
      if (this.inventory.buyHeadphones(HEADPHONES_PRICE)) {
        this.statusEl.textContent = '🎧 ヘッドホンを購入しました！プレイ画面や設定で使えます！';
        this.render();
      } else {
        this.statusEl.textContent = '⚠ コインが足りません！道中のコインを拾おう！';
      }
    });
    this.listEl.appendChild(hpCard);

    // 2. Regular Shop Items
    for (const typeId of SHOP_ITEM_IDS) {
      const def = ITEM_DEFINITIONS[typeId];
      const price = def.shopPrice ?? 2;
      const card = document.createElement('div');
      card.className = 'shop-card';
      card.innerHTML = `
        <img class="shop-item-img" src="${getItemIconDataUrl(typeId)}" alt="${def.name}" />
        <div class="shop-card-body">
          <div class="shop-item-name">${def.name} <small>(${def.width}×${def.height})</small></div>
          <div class="shop-item-desc">${def.description}</div>
        </div>
        <button class="btn btn-primary btn-small">🪙 ${price} 購入</button>
      `;
      card.querySelector('button')?.addEventListener('click', () => {
        if (this.inventory.craneCredits < price) {
          this.statusEl.textContent = '⚠ コインが足りません！';
          return;
        }
        const added = this.inventory.addItem(typeId);
        if (!added) {
          this.statusEl.textContent = '⚠ カバンがいっぱいで購入できません！';
          return;
        }
        this.inventory.addCraneCredits(-price);
        this.statusEl.textContent = `✅ 「${def.name}」を購入しました！`;
        this.render();
      });
      this.listEl.appendChild(card);
    }
  }
}
