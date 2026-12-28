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
  private withLight = false;
  private isMiniPlush = false;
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
            <h2>🧵 裁縫セット（布・針 無限収納＆ライト同時装着）</h2>
            <p class="modal-sub">布と針を無限にしまっておけます。ライトを入れて作ると最初から懐中電灯対応のぬいぐるみが完成します！</p>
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
    const bagCloth = this.inventory.countItemType('cloth');
    const bagNeedle = this.inventory.countItemType('needle');
    const totalCloth = this.inventory.sewingStoredCloth + bagCloth;
    const totalNeedle = this.inventory.sewingStoredNeedle + bagNeedle;
    const totalLights = this.inventory.countItemType('plush_light') + this.inventory.lightCaseCount;

    this.matBarEl.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;width:100%;justify-content:space-between;">
        <span>🧵 布: <strong>${totalCloth}枚</strong> (収納:${this.inventory.sewingStoredCloth} / カバン:${bagCloth})</span>
        <span>🪡 針: <strong>${totalNeedle}本</strong> (収納:${this.inventory.sewingStoredNeedle} / カバン:${bagNeedle})</span>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          <button type="button" class="btn btn-small btn-secondary" data-store-cloth ${bagCloth <= 0 ? 'disabled' : ''}>🧵 布を全部しまう</button>
          <button type="button" class="btn btn-small btn-secondary" data-store-needle ${bagNeedle <= 0 ? 'disabled' : ''}>🪡 針を全部しまう</button>
          <button type="button" class="btn btn-small ${this.withLight ? 'btn-accent' : 'btn-secondary'}" data-toggle-light>
            🔦 ライトを入れる: ${this.withLight ? 'ON' : 'OFF'} (所持:${totalLights})
          </button>
          <button type="button" class="btn btn-small ${this.isMiniPlush ? 'btn-accent' : 'btn-secondary'}" data-toggle-mini>
            🧸 小さいぬい (2×2・効果半減・気配軽減): ${this.isMiniPlush ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>
    `;

    this.matBarEl.querySelector('[data-store-cloth]')?.addEventListener('click', () => {
      const n = this.inventory.storeClothInSewing(9999);
      this.statusEl.textContent = `🧵 布を ${n}枚 裁縫セットへ無限収納しました！`;
      this.render();
    });
    this.matBarEl.querySelector('[data-store-needle]')?.addEventListener('click', () => {
      const n = this.inventory.storeNeedleInSewing(9999);
      this.statusEl.textContent = `🪡 針を ${n}本 裁縫セットへ無限収納しました！`;
      this.render();
    });
    this.matBarEl.querySelector('[data-toggle-light]')?.addEventListener('click', () => {
      this.withLight = !this.withLight;
      this.render();
    });
    this.matBarEl.querySelector('[data-toggle-mini]')?.addEventListener('click', () => {
      this.isMiniPlush = !this.isMiniPlush;
      this.render();
    });

    this.listEl.innerHTML = '';
    for (const plushId of PLUSH_CRAFT_LIST) {
      const def = ITEM_DEFINITIONS[plushId];
      const cost = this.isMiniPlush
        ? Math.max(1, Math.ceil((def.clothCost ?? 2) / 2))
        : (def.clothCost ?? 2);
      const canCraft =
        totalNeedle >= 1 && totalCloth >= cost && (!this.withLight || totalLights >= 1);

      const card = document.createElement('div');
      card.className = 'shop-card';
      card.innerHTML = `
        <img class="shop-item-img" src="${getItemIconDataUrl(plushId)}" alt="${def.name}" />
        <div class="shop-card-body">
          <div class="shop-item-name">${this.isMiniPlush ? '小さい' : ''}${def.name} <small>(${this.isMiniPlush ? '2×2・効果半減・気配軽減' : '5×5'})</small></div>
          <div class="shop-item-desc">${def.description}</div>
        </div>
        <button class="btn ${canCraft ? 'btn-primary' : 'btn-secondary'} btn-small" ${canCraft ? '' : 'disabled'}>
          🧵 布${cost}${this.withLight ? '＋🔦' : ''}で作る
        </button>
      `;
      card.querySelector('button')?.addEventListener('click', () => {
        const res = this.inventory.craftPlushWithSewing(
          plushId,
          totalCloth,
          totalNeedle,
          this.withLight,
          this.isMiniPlush,
        );
        if (res.ok) {
          this.statusEl.textContent = `🎉 「${res.isMiniPlush ? '小さい' : ''}${def.name}${res.lightAttached ? ' 🔦ライト装着済' : ''}」を手作りしました！${res.needleBroke ? '（⚠ 針が1本折れました）' : ''}`;
        } else if (res.reason) {
          this.statusEl.textContent = res.reason;
        }
        this.render();
      });
      this.listEl.appendChild(card);
    }
  }
}
