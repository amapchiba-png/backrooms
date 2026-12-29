import type { DiscoveredLevelMap, InventoryManager } from '../inventory/InventoryManager';

export class MapViewerModal {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly onClose: () => void;
  private readonly tabsEl: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly infoEl: HTMLDivElement;
  private readonly floorTabsEl: HTMLDivElement;
  private selectedLevelId: string | null = null;
  private selectedFloorIndex = 0;
  private currentPlayerPos: { levelKey: string; gx: number; gz: number; floorIndex?: number } | null = null;
  private allyMarkers: Array<{ levelKey: string; gx: number; gz: number; floorIndex?: number; name: string }> = [];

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
        <div class="map-tabs" data-map-floor-tabs style="margin-top:4px;"></div>
        <div class="map-canvas-wrap">
          <canvas width="360" height="360" class="map-viewer-canvas"></canvas>
        </div>
        <div class="map-info-note" data-map-info></div>
      </div>
    `;

    this.tabsEl = this.root.querySelector('[data-map-tabs]')!;
    this.floorTabsEl = this.root.querySelector('[data-map-floor-tabs]')!;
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

  open(
    playerPos?: { levelKey: string; gx: number; gz: number; floorIndex?: number } | null,
    allies: Array<{ levelKey: string; gx: number; gz: number; floorIndex?: number; name: string }> = [],
  ): void {
    this.currentPlayerPos = playerPos ?? null;
    this.allyMarkers = allies;
    if (this.currentPlayerPos && this.inventory.unlockedMaps[this.currentPlayerPos.levelKey]) {
      this.selectedLevelId = this.currentPlayerPos.levelKey;
      this.selectedFloorIndex = this.currentPlayerPos.floorIndex ?? 0;
    }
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
        this.selectedFloorIndex =
          this.currentPlayerPos && this.currentPlayerPos.levelKey === m.levelId
            ? (this.currentPlayerPos.floorIndex ?? 0)
            : 0;
        this.render();
      });
      this.tabsEl.appendChild(btn);
    }

    const active = this.inventory.unlockedMaps[this.selectedLevelId];
    this.floorTabsEl.innerHTML = '';
    if (active) {
      if (active.floors && active.floors.length > 0) {
        if (this.selectedFloorIndex >= active.floors.length) this.selectedFloorIndex = 0;
        active.floors.forEach((fl, idx) => {
          const fBtn = document.createElement('button');
          fBtn.type = 'button';
          fBtn.className = `btn btn-small ${idx === this.selectedFloorIndex ? 'btn-accent' : 'btn-secondary'}`;
          fBtn.textContent = `🏢 ${fl.label}`;
          fBtn.addEventListener('click', () => {
            this.selectedFloorIndex = idx;
            this.render();
          });
          this.floorTabsEl.appendChild(fBtn);
        });
      }
      this.drawMap(active);
      const floorNote =
        active.floors && active.floors[this.selectedFloorIndex]
          ? `【${active.floors[this.selectedFloorIndex].label}】`
          : '';
      const breakerNote =
        active.breakers && active.breakers.length > 0
          ? `<br/>⚡ 配電盤: 残り <strong>${active.breakers.filter((b) => !b.fixed).length}</strong> / ${active.breakers.length}個（🟡 未修理 ／ 🟢 修理済）`
          : '';
      this.infoEl.innerHTML = `<strong>${active.levelNumber} ${floorNote}: ${active.name}</strong><br/>${active.hint}${breakerNote}<br/>🔴 自分 ／ 🩵 味方 ／ 🟦 スタート ／ 🟩 出口 ／ 💧 スロープ・プール・海 ／ 🟧 安全地帯・家`;
    }
  }

  private drawMap(map: DiscoveredLevelMap): void {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#090f1d';
    ctx.fillRect(0, 0, W, H);

    const floorLayer =
      map.floors && map.floors.length > 0
        ? map.floors[Math.min(this.selectedFloorIndex, map.floors.length - 1)]
        : null;
    const grid = floorLayer ? floorLayer.grid : map.grid;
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

    // Spawn marker (blue with white ring)
    const sGx = floorLayer ? floorLayer.spawnGx : map.spawnGx;
    const sGz = floorLayer ? floorLayer.spawnGz : map.spawnGz;
    if (sGx !== undefined && sGz !== undefined) {
      ctx.fillStyle = '#2563eb';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc((sGx + 0.5) * cellW, (sGz + 0.5) * cellH, Math.max(4, cellW * 0.36), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Primary & extra exit markers (glowing emerald green with white ring + G badge!)
    const drawGoalPin = (gx: number, gz: number) => {
      const cx = (gx + 0.5) * cellW;
      const cy = (gz + 0.5) * cellH;
      ctx.fillStyle = 'rgba(34, 197, 94, 0.35)';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(7.5, cellW * 0.65), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(4.8, cellW * 0.42), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('G', cx, cy + 0.5);
    };

    const eGx = floorLayer ? floorLayer.exitGx : map.exitGx;
    const eGz = floorLayer ? floorLayer.exitGz : map.exitGz;
    if (eGx !== undefined && eGz !== undefined) {
      drawGoalPin(eGx, eGz);
    }
    if (!floorLayer && map.extraExits) {
      for (const ex of map.extraExits) {
        drawGoalPin(ex.gx, ex.gz);
      }
    }

    // Level 3 breakers (yellow = broken, lime = fixed)
    if (map.breakers) {
      for (const b of map.breakers) {
        ctx.fillStyle = b.fixed ? '#4ade80' : '#facc15';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc((b.gx + 0.5) * cellW, (b.gz + 0.5) * cellH, Math.max(3.2, cellW * 0.3), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Teammate / ally markers (bright cyan dot + white ring + name label)
    for (const ally of this.allyMarkers) {
      if (ally.levelKey !== map.levelId) continue;
      if (floorLayer && (ally.floorIndex ?? 0) !== this.selectedFloorIndex) continue;
      const ax = Math.max(0, Math.min(cols - 1, ally.gx));
      const az = Math.max(0, Math.min(rows - 1, ally.gz));
      const cx = (ax + 0.5) * cellW;
      const cy = (az + 0.5) * cellH;
      ctx.fillStyle = 'rgba(6, 182, 212, 0.35)';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(7, cellW * 0.62), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#06b6d4';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(4.2, cellW * 0.38), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(ally.name.slice(0, 10), cx + 1, cy - 8);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText(ally.name.slice(0, 10), cx, cy - 9);
    }

    // Current player position marker (pulsing red dot with crisp white ring)
    if (
      this.currentPlayerPos &&
      this.currentPlayerPos.levelKey === map.levelId &&
      (!floorLayer || (this.currentPlayerPos.floorIndex ?? 0) === this.selectedFloorIndex)
    ) {
      const px = Math.max(0, Math.min(cols - 1, this.currentPlayerPos.gx));
      const pz = Math.max(0, Math.min(rows - 1, this.currentPlayerPos.gz));
      const cx = (px + 0.5) * cellW;
      const cy = (pz + 0.5) * cellH;
      ctx.fillStyle = 'rgba(239, 68, 68, 0.32)';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(8, cellW * 0.7), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(4.5, cellW * 0.42), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}
