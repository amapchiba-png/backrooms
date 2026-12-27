import {
  FLASHLIGHT_MAX_SECONDS,
  ITEM_DEFINITIONS,
  MAIN_BAG_COLS,
  MAIN_BAG_ROWS,
  SMALL_BAG_COLS,
  SMALL_BAG_ROWS,
} from '@backrooms/shared';
import type { BagKind, InventoryItem, InventoryManager } from '../inventory/InventoryManager';
import { getItemIconDataUrl } from '../inventory/ItemArt';

export interface BagModalCallbacks {
  onUseItem: (item: InventoryItem) => void;
  onClose: () => void;
}

export class BagModal {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly callbacks: BagModalCallbacks;

  private selectedId: string | null = null;
  private isOpen = false;

  // Long-press drag state
  private longPressTimer: number | null = null;
  private draggingItem: InventoryItem | null = null;
  private dragRotated = false;
  private dragGhost: HTMLDivElement | null = null;
  private mainGridEl!: HTMLDivElement;
  private smallGridEl!: HTMLDivElement;
  private handSlotEl!: HTMLDivElement;
  private infoPanelEl!: HTMLDivElement;
  private flashlightStatusEl!: HTMLDivElement;
  private smallBagSectionEl!: HTMLDivElement;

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
            <p class="modal-sub">アイテムを<strong>タップ</strong>で選択・使用 ／ <strong>長押し</strong>で移動できます</p>
          </div>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>

        <div class="bag-top-bar">
          <div class="hand-panel">
            <div class="section-label">メインハンド（大きさ無関係）</div>
            <div class="hand-slot" data-hand-slot></div>
          </div>
          <div class="flashlight-panel">
            <div class="section-label">懐中電灯（空手時のみ使用可）</div>
            <div class="flashlight-status" data-flashlight-status></div>
          </div>
        </div>

        <div class="bag-workspace">
          <div class="bag-grids-area">
            <div class="bag-section">
              <div class="section-label">メインのカバン（${MAIN_BAG_COLS}×${MAIN_BAG_ROWS}）</div>
              <div class="bag-grid main-bag-grid" data-bag="main"></div>
            </div>

            <div class="bag-divider"></div>

            <div class="bag-section" data-small-bag-section>
              <div class="section-label">小さいカバン（${SMALL_BAG_COLS}×${SMALL_BAG_ROWS}・区切り）</div>
              <div class="bag-grid small-bag-grid" data-bag="small"></div>
            </div>
          </div>

          <div class="bag-info-panel" data-info-panel></div>
        </div>
      </div>
    `;

    this.mainGridEl = this.root.querySelector('[data-bag="main"]')!;
    this.smallGridEl = this.root.querySelector('[data-bag="small"]')!;
    this.handSlotEl = this.root.querySelector('[data-hand-slot]')!;
    this.infoPanelEl = this.root.querySelector('[data-info-panel]')!;
    this.flashlightStatusEl = this.root.querySelector('[data-flashlight-status]')!;
    this.smallBagSectionEl = this.root.querySelector('[data-small-bag-section]')!;

    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => {
      this.close();
    });

    this.inventory.onChange(() => {
      if (this.isOpen) {
        this.render();
      }
    });

    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
  }

  open(): void {
    this.isOpen = true;
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.cancelDrag();
    this.isOpen = false;
    this.root.classList.add('hidden');
    this.callbacks.onClose();
  }

  get opened(): boolean {
    return this.isOpen;
  }

  render(): void {
    // Flashlight status
    const secs = Math.ceil(this.inventory.flashlightSeconds);
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    const pct = Math.round((this.inventory.flashlightSeconds / FLASHLIGHT_MAX_SECONDS) * 100);
    const handEmpty = this.inventory.mainHand === null;
    this.flashlightStatusEl.innerHTML = `
      <div class="fl-time">${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')} / 60:00 (${pct}%)</div>
      <div class="fl-bar"><div class="fl-bar-fill" style="width:${pct}%"></div></div>
      <div class="fl-note">${handEmpty ? '✅ メインハンドが空のため使用可能' : '⚠ メインハンドに所持品があるため使用不可'}</div>
    `;

    // Main Hand slot
    this.handSlotEl.innerHTML = '';
    if (this.inventory.mainHand) {
      const mh = this.inventory.mainHand;
      const def = ITEM_DEFINITIONS[mh.typeId];
      const chip = document.createElement('div');
      chip.className = `hand-item-chip ${this.selectedId === mh.instanceId ? 'selected' : ''}`;
      chip.style.borderColor = def.accentColor;
      chip.style.background = def.bgColor;
      chip.innerHTML = `
        <img src="${getItemIconDataUrl(mh.typeId)}" alt="${def.name}" />
        <div>
          <div class="chip-name">${def.name}</div>
          <div class="chip-size">${def.width}×${def.height}（長押しでカバンへ移動）</div>
        </div>
      `;
      this.attachItemPointerHandlers(chip, mh);
      this.handSlotEl.appendChild(chip);
    } else {
      this.handSlotEl.innerHTML = `<div class="hand-empty">空（懐中電灯が使える状態）<br/>アイテムをここにドロップ or 装備</div>`;
    }

    // Main Bag 24x24
    this.renderGrid(this.mainGridEl, 'main', MAIN_BAG_COLS, MAIN_BAG_ROWS);

    // Small Bag 15x15 (separated)
    if (this.inventory.smallBagUnlocked) {
      this.smallBagSectionEl.classList.remove('locked');
      this.renderGrid(this.smallGridEl, 'small', SMALL_BAG_COLS, SMALL_BAG_ROWS);
    } else {
      this.smallBagSectionEl.classList.add('locked');
      this.smallGridEl.innerHTML = `
        <div class="small-bag-locked">
          🔒 未解放（15×15）<br/>
          探索やクレーンゲームで「小さいカバン」を入手して使用すると解放されます。
        </div>
      `;
    }

    // Selected Item Details Panel
    this.renderInfoPanel();
  }

  private renderGrid(container: HTMLDivElement, bag: BagKind, cols: number, rows: number): void {
    container.innerHTML = '';
    container.style.setProperty('--cols', String(cols));
    container.style.setProperty('--rows', String(rows));

    const bagItems = this.inventory.items.filter((i) => i.bag === bag);
    for (const item of bagItems) {
      const def = ITEM_DEFINITIONS[item.typeId];
      const { w, h } = this.inventory.getItemSize(item.typeId, item.rotated);
      const el = document.createElement('div');
      el.className = `bag-item ${this.selectedId === item.instanceId ? 'selected' : ''}`;
      el.style.left = `${(item.x / cols) * 100}%`;
      el.style.top = `${(item.y / rows) * 100}%`;
      el.style.width = `${(w / cols) * 100}%`;
      el.style.height = `${(h / rows) * 100}%`;
      el.style.backgroundColor = def.bgColor;
      el.style.borderColor = def.accentColor;
      el.title = `${def.name} (${w}×${h})`;

      el.innerHTML = `
        <img src="${getItemIconDataUrl(item.typeId)}" alt="${def.shortName}" draggable="false" />
        <span class="bag-item-label">${def.shortName}</span>
      `;

      this.attachItemPointerHandlers(el, item);
      container.appendChild(el);
    }
  }

  private renderInfoPanel(): void {
    const selected = this.selectedId ? this.inventory.getItemById(this.selectedId) : null;
    if (!selected) {
      this.infoPanelEl.innerHTML = `
        <div class="info-empty">
          <p>アイテムをタップすると詳細と「使用する」ボタンが表示されます。</p>
          <p class="hint">※アイテムを長押しすると、24×24カバン・15×15小さいカバン・メインハンド間で自由に移動できます。</p>
        </div>
      `;
      return;
    }

    const def = ITEM_DEFINITIONS[selected.typeId];
    const inHand = this.inventory.mainHand?.instanceId === selected.instanceId;
    const { w, h } = this.inventory.getItemSize(selected.typeId, selected.rotated);

    this.infoPanelEl.innerHTML = `
      <div class="info-header">
        <img class="info-icon" src="${getItemIconDataUrl(selected.typeId)}" alt="${def.name}" />
        <div>
          <h3>${def.name}</h3>
          <div class="info-meta">サイズ: ${w}×${h} ${inHand ? '｜メインハンド所持中' : selected.bag === 'main' ? '｜メインカバン' : '｜小さいカバン'}</div>
        </div>
      </div>
      <p class="info-desc">${def.description}</p>
      <div class="info-actions">
        <button class="btn btn-primary" data-item-action="use">使用する</button>
        ${
          inHand
            ? `<button class="btn btn-secondary" data-item-action="unequip">カバンに戻す</button>`
            : `<button class="btn btn-accent" data-item-action="equip">メインハンドに持つ</button>`
        }
        ${!inHand ? `<button class="btn btn-secondary" data-item-action="rotate">回転 (${h}×${w})</button>` : ''}
        <button class="btn btn-danger" data-item-action="drop">捨てる</button>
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
    this.infoPanelEl.querySelector('[data-item-action="unequip"]')?.addEventListener('click', () => {
      if (!this.inventory.unequipMainHand()) {
        alert('カバンに空きスペースがありません。');
      }
      this.render();
    });
    this.infoPanelEl.querySelector('[data-item-action="rotate"]')?.addEventListener('click', () => {
      if (!this.inventory.rotateItem(selected.instanceId)) {
        alert('回転すると他のアイテムや枠に重なるため回転できません。');
      }
      this.render();
    });
    this.infoPanelEl.querySelector('[data-item-action="drop"]')?.addEventListener('click', () => {
      this.inventory.removeItem(selected.instanceId);
      this.selectedId = null;
      this.render();
    });
  }

  private attachItemPointerHandlers(el: HTMLElement, item: InventoryItem): void {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();

      this.selectedId = item.instanceId;
      this.renderInfoPanel();
      // Highlight selected without rebuilding DOM immediately
      this.root.querySelectorAll('.bag-item.selected, .hand-item-chip.selected').forEach((n) => {
        n.classList.remove('selected');
      });
      el.classList.add('selected');

      const startX = e.clientX;
      const startY = e.clientY;
      this.clearLongPress();

      this.longPressTimer = window.setTimeout(() => {
        this.beginDrag(item, startX, startY);
      }, 220);
    });
  }

  private beginDrag(item: InventoryItem, clientX: number, clientY: number): void {
    this.draggingItem = item;
    this.dragRotated = item.rotated;

    const def = ITEM_DEFINITIONS[item.typeId];
    const ghost = document.createElement('div');
    ghost.className = 'bag-drag-ghost';
    ghost.style.borderColor = def.accentColor;
    ghost.style.backgroundColor = def.bgColor;
    ghost.innerHTML = `
      <img src="${getItemIconDataUrl(item.typeId)}" alt="${def.shortName}" />
      <span>${def.shortName}</span>
    `;
    document.body.appendChild(ghost);
    this.dragGhost = ghost;
    this.updateGhostPosition(clientX, clientY);
  }

  private updateGhostPosition(clientX: number, clientY: number): void {
    if (!this.dragGhost) return;
    this.dragGhost.style.left = `${clientX}px`;
    this.dragGhost.style.top = `${clientY}px`;
  }

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.isOpen) return;
    if (this.draggingItem) {
      this.updateGhostPosition(e.clientX, e.clientY);
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    this.clearLongPress();
    if (!this.draggingItem) return;

    const item = this.draggingItem;
    const rotated = this.dragRotated;
    this.cancelDrag();

    // Check drop on Main Hand slot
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

    // Check drop on Main Bag 24x24
    if (this.tryDropOnGrid(item, rotated, 'main', this.mainGridEl, MAIN_BAG_COLS, MAIN_BAG_ROWS, e)) {
      this.render();
      return;
    }

    // Check drop on Small Bag 15x15
    if (
      this.inventory.smallBagUnlocked &&
      this.tryDropOnGrid(item, rotated, 'small', this.smallGridEl, SMALL_BAG_COLS, SMALL_BAG_ROWS, e)
    ) {
      this.render();
      return;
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
    this.clearLongPress();
    this.draggingItem = null;
    if (this.dragGhost) {
      this.dragGhost.remove();
      this.dragGhost = null;
    }
  }
}
