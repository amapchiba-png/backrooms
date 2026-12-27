import { ITEM_DEFINITIONS, PLUSH_CRAFT_LIST } from '@backrooms/shared';
import type { InventoryManager } from '../inventory/InventoryManager';
import { getItemIconDataUrl } from '../inventory/ItemArt';

export class SewingModal {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly onClose: () => void;
  private readonly matBarEl: HTMLDivElement;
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
            <h2>🧵 裁縫セット（ぬいぐるみ作り）</h2>
            <p class="modal-sub">針と布を使って、布の数に応じた可愛いぬいぐるみを作れます！</p>
          </div>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>

        <div class="shop-balance-bar" data-mat-bar></div>
        <div class="shop-status" data-sewing-status></div>
        <div class="shop-grid" data-sewing-list></div>
      </div>
    `;

    this.matBarEl = this.root.querySelector('[data-mat-bar]')!;
    this.listEl = this.root.querySelector('[data-sewing-list]')!;
    this.statusEl = this.root.querySelector('[data-sewing-status]')!;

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
    const cloths = this.inventory.countItemType('cloth');
    const needles = this.inventory.countItemType('needle');
    this.matBarEl.innerHTML = `
      <span>🧵 所持している布: <strong>${cloths}枚</strong></span>
      <span>🪡 所持している針: <strong>${needles}本</strong></span>
    `;

    this.listEl.innerHTML = '';
    for (const plushId of PLUSH_CRAFT_LIST) {
      const def = ITEM_DEFINITIONS[plushId];
      const cost = def.clothCost ?? 2;
      const canCraft = needles >= 1 && cloths >= cost;

      const card = document.createElement('div');
      card.className = 'shop-card';
      card.innerHTML = `
        <img class="shop-item-img" src="${getItemIconDataUrl(plushId)}" alt="${def.name}" />
        <div class="shop-card-body">
          <div class="shop-item-name">${def.name} <small>(5×5)</small></div>
          <div class="shop-item-desc">${def.description}</div>
        </div>
        <button class="btn ${canCraft ? 'btn-primary' : 'btn-secondary'} btn-small" ${canCraft ? '' : 'disabled'}>
          🧵 布${cost}で作る
        </button>
      `;
      card.querySelector('button')?.addEventListener('click', () => {
        const res = this.inventory.craftPlushWithSewing(plushId);
        if (res.ok) {
          this.statusEl.textContent = `🎉 「${def.name}」を手作りしました！`;
        } else if (res.reason) {
          this.statusEl.textContent = res.reason;
        }
        this.render();
      });
      this.listEl.appendChild(card);
    }
  }
}
