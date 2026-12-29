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

    // 手書きメモ風：少し古びたクリーム色のノート用紙＋薄い方眼線＋折り目
    const paperGrad = ctx.createRadialGradient(W * 0.5, H * 0.48, W * 0.08, W * 0.5, H * 0.5, W * 0.72);
    paperGrad.addColorStop(0, '#faf3e0');
    paperGrad.addColorStop(0.75, '#efe2c2');
    paperGrad.addColorStop(1, '#dcc89c');
    ctx.fillStyle = paperGrad;
    ctx.fillRect(0, 0, W, H);

    // 薄い鉛筆方眼グリッド
    ctx.strokeStyle = 'rgba(120, 102, 74, 0.14)';
    ctx.lineWidth = 1;
    for (let i = 18; i < W; i += 18) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, H);
      ctx.moveTo(0, i);
      ctx.lineTo(W, i);
      ctx.stroke();
    }

    // 紙の折り目（十字）
    ctx.strokeStyle = 'rgba(92, 70, 42, 0.18)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(W / 2, 0);
    ctx.lineTo(W / 2, H);
    ctx.moveTo(0, H / 2);
    ctx.lineTo(W, H / 2);
    ctx.stroke();

    const floorLayer =
      map.floors && map.floors.length > 0
        ? map.floors[Math.min(this.selectedFloorIndex, map.floors.length - 1)]
        : null;
    const grid = floorLayer ? floorLayer.grid : map.grid;
    if (!grid || grid.length === 0) {
      ctx.fillStyle = '#3b2f21';
      ctx.font = 'bold 16px "Comic Sans MS", "Yu Gothic", cursive, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('〜 外洋 / 特殊エリア 〜', W / 2, H / 2);
      return;
    }

    const pad = 12;
    const drawW = W - pad * 2;
    const drawH = H - pad * 2;
    const rows = grid.length;
    const cols = grid[0].length;
    const cellW = drawW / cols;
    const cellH = drawH / rows;

    // 決定論的ジッター（手書きの線のゆらぎ）
    const jitter = (a: number, b: number, amp = 0.85) => {
      const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
      return ((s - Math.floor(s)) - 0.5) * 2 * amp;
    };

    const sketchLine = (x1: number, y1: number, x2: number, y2: number, seed: number) => {
      const mx = (x1 + x2) * 0.5 + jitter(seed, x1, 0.9);
      const my = (y1 + y2) * 0.5 + jitter(y2, seed, 0.9);
      ctx.beginPath();
      ctx.moveTo(x1 + jitter(x1, y1, 0.5), y1 + jitter(y1, x1, 0.5));
      ctx.quadraticCurveTo(mx, my, x2 + jitter(x2, y2, 0.5), y2 + jitter(y2, x2, 0.5));
      ctx.stroke();
    };

    // 1. セルの色鉛筆・水彩風塗り（壁は鉛筆ハッチング、特殊エリアは淡い色ペン）
    for (let z = 0; z < rows; z++) {
      for (let x = 0; x < cols; x++) {
        const cell = grid[z][x];
        const px = pad + x * cellW;
        const py = pad + z * cellH;
        if (cell === 1) {
          // 鉛筆でざっくり塗りつぶした壁＋斜線ハッチング
          ctx.fillStyle = 'rgba(58, 49, 39, 0.28)';
          ctx.fillRect(px, py, cellW + 0.4, cellH + 0.4);
          ctx.strokeStyle = 'rgba(46, 38, 30, 0.52)';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(px + 1, py + cellH - 1);
          ctx.lineTo(px + cellW - 1, py + 1);
          ctx.stroke();
        } else if (cell === 2) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.36)';
          ctx.fillRect(px, py, cellW, cellH);
        } else if (cell === 3) {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.34)';
          ctx.fillRect(px, py, cellW, cellH);
        } else if (cell === 4) {
          ctx.fillStyle = 'rgba(185, 28, 28, 0.35)';
          ctx.fillRect(px, py, cellW, cellH);
        }
      }
    }

    // 2. 通路と壁の境界を手書きの黒インクペン線で輪郭描き！
    ctx.strokeStyle = '#292018';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    for (let z = 0; z < rows; z++) {
      for (let x = 0; x < cols; x++) {
        if (grid[z][x] !== 1) continue;
        const px = pad + x * cellW;
        const py = pad + z * cellH;
        if (z > 0 && grid[z - 1][x] !== 1) sketchLine(px, py, px + cellW, py, x * 31 + z);
        if (z < rows - 1 && grid[z + 1][x] !== 1) sketchLine(px, py + cellH, px + cellW, py + cellH, x * 17 + z);
        if (x > 0 && grid[z][x - 1] !== 1) sketchLine(px, py, px, py + cellH, x + z * 23);
        if (x < cols - 1 && grid[z][x + 1] !== 1) sketchLine(px + cellW, py, px + cellW, py + cellH, x + z * 41);
      }
    }

    // 外枠の手書き囲い線
    ctx.strokeStyle = 'rgba(41, 32, 24, 0.72)';
    ctx.lineWidth = 2;
    sketchLine(pad, pad, W - pad, pad, 1);
    sketchLine(W - pad, pad, W - pad, H - pad, 2);
    sketchLine(W - pad, H - pad, pad, H - pad, 3);
    sketchLine(pad, H - pad, pad, pad, 4);

    // 手書き風の方位記号（N）
    ctx.save();
    ctx.translate(W - 26, 26);
    ctx.strokeStyle = '#3b2f21';
    ctx.fillStyle = '#3b2f21';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(0, -10);
    ctx.moveTo(-4, -5);
    ctx.lineTo(0, -10);
    ctx.lineTo(4, -5);
    ctx.stroke();
    ctx.font = 'bold 10px serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', 0, -12);
    ctx.restore();

    const cxOf = (gx: number) => pad + (gx + 0.5) * cellW;
    const cyOf = (gz: number) => pad + (gz + 0.5) * cellH;

    // スタート地点（青ペン丸印＋S）
    const sGx = floorLayer ? floorLayer.spawnGx : map.spawnGx;
    const sGz = floorLayer ? floorLayer.spawnGz : map.spawnGz;
    if (sGx !== undefined && sGz !== undefined) {
      const cx = cxOf(sGx);
      const cy = cyOf(sGz);
      ctx.strokeStyle = '#1d4ed8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(5.5, cellW * 0.45), 0.1, Math.PI * 2.15);
      ctx.stroke();
      ctx.fillStyle = '#1d4ed8';
      ctx.font = 'bold 10px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('S', cx, cy + 0.5);
    }

    // 出口（緑ペンの二重手書き丸＋G）
    const drawGoalPin = (gx: number, gz: number) => {
      const cx = cxOf(gx);
      const cy = cyOf(gz);
      ctx.fillStyle = 'rgba(22, 163, 74, 0.22)';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(7.5, cellW * 0.62), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(6, cellW * 0.5), 0.2, Math.PI * 2.25);
      ctx.stroke();
      ctx.fillStyle = '#14532d';
      ctx.font = 'bold 11px serif';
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

    // Level 3 配電盤（手書き印）
    if (map.breakers) {
      for (const b of map.breakers) {
        const cx = cxOf(b.gx);
        const cy = cyOf(b.gz);
        ctx.fillStyle = b.fixed ? '#16a34a' : '#d97706';
        ctx.strokeStyle = '#292018';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(3.5, cellW * 0.32), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 味方マーカー（青緑ペン丸＋手書き風名前）
    for (const ally of this.allyMarkers) {
      if (ally.levelKey !== map.levelId) continue;
      if (floorLayer && (ally.floorIndex ?? 0) !== this.selectedFloorIndex) continue;
      const ax = Math.max(0, Math.min(cols - 1, ally.gx));
      const az = Math.max(0, Math.min(rows - 1, ally.gz));
      const cx = cxOf(ax);
      const cy = cyOf(az);
      ctx.fillStyle = '#0284c7';
      ctx.strokeStyle = '#faf3e0';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(4.5, cellW * 0.38), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0c4a6e';
      ctx.fillText(ally.name.slice(0, 10), cx, cy - 9);
    }

    // 自分の現在地（赤ペンの手書き二重丸＋✕）
    if (
      this.currentPlayerPos &&
      this.currentPlayerPos.levelKey === map.levelId &&
      (!floorLayer || (this.currentPlayerPos.floorIndex ?? 0) === this.selectedFloorIndex)
    ) {
      const px = Math.max(0, Math.min(cols - 1, this.currentPlayerPos.gx));
      const pz = Math.max(0, Math.min(rows - 1, this.currentPlayerPos.gz));
      const cx = cxOf(px);
      const cy = cyOf(pz);
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(6.5, cellW * 0.56), 0.1, Math.PI * 2.18);
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(3.6, cellW * 0.3), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
