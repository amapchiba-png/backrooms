import type { DiscoveredLevelMap, InventoryManager } from '../inventory/InventoryManager';

export class MapViewerModal {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly onClose: () => void;
  private readonly tabsEl: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly infoEl: HTMLDivElement;
  private selectedLevelId: string | null = null;

  constructor(inventory: InventoryManager, onClose: () => void) {
    this.inventory = inventory;
    this.onClose = onClose;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card shop-modal-card">
        <div class="modal-header">
          <div>
            <h2>🗺️ 発見したレベルの地図（最新地形）</h2>
            <p class="modal-sub">現在の最新マップ構造を反映しています（昔の古い地図は自動削除されます）</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <button type="button" class="btn btn-danger btn-small" data-action="delete-map">🗑️ この地図を消す</button>
            <button class="btn btn-secondary" data-action="close">閉じる</button>
          </div>
        </div>

        <div class="map-tabs" data-map-tabs></div>
        <div class="map-canvas-wrap">
          <canvas width="360" height="360" class="map-viewer-canvas"></canvas>
        </div>
        <div class="map-info-note" data-map-info></div>
      </div>
    `;

    this.tabsEl = this.root.querySelector('[data-map-tabs]')!;
    this.canvas = this.root.querySelector('canvas')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.infoEl = this.root.querySelector('[data-map-info]')!;

    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.root.querySelector('[data-action="delete-map"]')?.addEventListener('click', () => {
      if (this.selectedLevelId && this.inventory.unlockedMaps[this.selectedLevelId]) {
        this.inventory.deleteLevelMap(this.selectedLevelId);
        this.selectedLevelId = null;
        this.render();
      }
    });
  }

  open(): void {
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.root.classList.add('hidden');
    this.onClose();
  }

  private render(): void {
    const maps = Object.values(this.inventory.unlockedMaps);
    this.tabsEl.innerHTML = '';

    if (maps.length === 0) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.ctx.fillStyle = '#0f172a';
      this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      this.ctx.fillStyle = '#94a3b8';
      this.ctx.font = '14px sans-serif';
      this.ctx.textAlign = 'center';
      this.ctx.fillText('まだ地図を拾っていません', 180, 175);
      this.ctx.fillText('探索中に光る地図を探してみよう！', 180, 200);
      this.infoEl.textContent = '各階層の通路に低確率で地図が落ちています。';
      return;
    }

    if (!this.selectedLevelId || !this.inventory.unlockedMaps[this.selectedLevelId]) {
      this.selectedLevelId = maps[0].levelId;
    }

    for (const m of maps) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `btn btn-small ${m.levelId === this.selectedLevelId ? 'btn-primary' : 'btn-secondary'}`;
      btn.textContent = `${m.levelNumber}`;
      btn.addEventListener('click', () => {
        this.selectedLevelId = m.levelId;
        this.render();
      });
      this.tabsEl.appendChild(btn);
    }

    const active = this.inventory.unlockedMaps[this.selectedLevelId];
    if (active) {
      this.drawMap(active);
      this.infoEl.innerHTML = `<strong>${active.levelNumber}: ${active.name}</strong><br/>${active.hint}<br/>🟦 スタート ／ 🟩 出口 ／ 💧 プール・海 ／ 🟧 安全地帯・家 ／ 🟥 危険ゾーン`;
    }
  }

  private drawMap(map: DiscoveredLevelMap): void {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#090f1d';
    ctx.fillRect(0, 0, W, H);

    const grid = map.grid;
    if (!grid || grid.length === 0) {
      ctx.fillStyle = '#7dd3fc';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('外洋 / 特殊マップエリア', W / 2, H / 2);
      return;
    }

    const rows = grid.length;
    const cols = grid[0].length;
    const cellW = W / cols;
    const cellH = H / rows;

    for (let z = 0; z < rows; z++) {
      for (let x = 0; x < cols; x++) {
        const cell = grid[z][x];
        ctx.fillStyle =
          cell === 1
            ? '#334155'
            : cell === 2
              ? '#38bdf8'
              : cell === 3
                ? '#f59e0b'
                : cell === 4
                  ? '#991b1b'
                  : '#cbd5e1';
        ctx.fillRect(x * cellW, z * cellH, cellW - 0.5, cellH - 0.5);
      }
    }

    // Spawn marker (blue)
    ctx.fillStyle = '#2563eb';
    ctx.beginPath();
    ctx.arc((map.spawnGx + 0.5) * cellW, (map.spawnGz + 0.5) * cellH, Math.max(3.5, cellW * 0.35), 0, Math.PI * 2);
    ctx.fill();

    // Primary & extra exit markers (green)
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc((map.exitGx + 0.5) * cellW, (map.exitGz + 0.5) * cellH, Math.max(4, cellW * 0.38), 0, Math.PI * 2);
    ctx.fill();
    if (map.extraExits) {
      for (const ex of map.extraExits) {
        ctx.beginPath();
        ctx.arc((ex.gx + 0.5) * cellW, (ex.gz + 0.5) * cellH, Math.max(3.5, cellW * 0.34), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}
