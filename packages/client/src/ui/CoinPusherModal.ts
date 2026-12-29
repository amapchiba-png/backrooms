import {
  BLUE_COIN_RED_REWARD,
  RED_COIN_VALUE,
  type InventoryManager,
} from '../inventory/InventoryManager';

type PusherCoinKind = 'gold' | 'red' | 'blue';

interface PusherCoin {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  mass: number;
  kind: PusherCoinKind;
}

const BOARD_W = 480;
const BOARD_H = 540;
const WALL_L = 44;
const WALL_R = BOARD_W - 44;
const PUSHER_TOP_Y = 72;
const PUSHER_MIN_Y = 128;
const PUSHER_MAX_Y = 236;
const DROP_LINE_Y = 468;

export class CoinPusherModal {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly onClose: () => void;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly statusEl: HTMLDivElement;
  private readonly balanceEl: HTMLDivElement;
  private readonly dropBlueBtn: HTMLButtonElement;

  private coins: PusherCoin[] = [];
  private pusherY = PUSHER_MIN_Y;
  private prevPusherY = PUSHER_MIN_Y;
  private pusherPhase = 0;
  private aimX = BOARD_W / 2;
  private rafId: number | null = null;
  private lastTs = 0;
  private particles: Array<{ x: number; y: number; vx: number; vy: number; life: number; color: string }> = [];

  constructor(inventory: InventoryManager, onClose: () => void) {
    this.inventory = inventory;
    this.onClose = onClose;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card shop-modal-card" style="width:min(620px,100%);">
        <div class="modal-header">
          <div>
            <h2>🪙 コインプッシャー</h2>
            <p class="modal-sub">コインを落として赤いコイン（50枚分・少し重たい）を押し落とそう！青いコインを落とすと600枚分の大量の赤いコインが手に入る！</p>
          </div>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>

        <div class="menu-carryover-bar" data-pusher-balance></div>
        <div class="play-status-banner" data-pusher-status>🎯 台の上をクリック／タップした位置にコインを投入できます！</div>

        <div style="display:flex;justify-content:center;">
          <canvas width="${BOARD_W}" height="${BOARD_H}" data-pusher-canvas style="width:min(440px,100%);height:auto;border-radius:14px;border:2px solid rgba(250,204,21,0.4);background:#0f172a;cursor:crosshair;touch-action:none;"></canvas>
        </div>

        <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
          <button type="button" class="btn btn-primary" data-drop-gold>🪙 金コインを1枚投入</button>
          <button type="button" class="btn btn-accent" data-drop-gold5>🪙 金コイン×5連射</button>
          <button type="button" class="btn btn-danger" data-drop-blue>🔵 青いコインを投入（落とすと赤×${BLUE_COIN_RED_REWARD}枚！）</button>
        </div>
      </div>
    `;

    this.canvas = this.root.querySelector('[data-pusher-canvas]')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.statusEl = this.root.querySelector('[data-pusher-status]')!;
    this.balanceEl = this.root.querySelector('[data-pusher-balance]')!;
    this.dropBlueBtn = this.root.querySelector('[data-drop-blue]')!;

    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.root.querySelector('[data-drop-gold]')?.addEventListener('click', () => this.dropGoldCoin(this.aimX));
    this.root.querySelector('[data-drop-gold5]')?.addEventListener('click', () => {
      for (let i = 0; i < 5; i++) {
        window.setTimeout(() => {
          this.dropGoldCoin(this.aimX + (Math.random() - 0.5) * 44);
        }, i * 110);
      }
    });
    this.dropBlueBtn.addEventListener('click', () => this.dropBlueCoin(this.aimX));

    const updateAimFromEvent = (e: PointerEvent) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * BOARD_W;
      this.aimX = Math.max(WALL_L + 26, Math.min(WALL_R - 26, x));
    };
    this.canvas.addEventListener('pointermove', updateAimFromEvent);
    this.canvas.addEventListener('pointerdown', (e) => {
      updateAimFromEvent(e);
      this.dropGoldCoin(this.aimX);
    });

    this.seedInitialBoard();
    this.inventory.onChange(() => this.renderBalance());
  }

  private seedInitialBoard(): void {
    this.coins = [];
    // 金コインを台の上に並べる
    for (let i = 0; i < 34; i++) {
      const x = WALL_L + 28 + Math.random() * (WALL_R - WALL_L - 56);
      const y = PUSHER_MAX_Y + 18 + Math.random() * (DROP_LINE_Y - PUSHER_MAX_Y - 46);
      this.coins.push({ x, y, vx: 0, vy: 0, r: 15, mass: 1.0, kind: 'gold' });
    }
    // 赤いコイン（少し重たい・50枚分）を3枚配置
    for (const rx of [BOARD_W * 0.3, BOARD_W * 0.5, BOARD_W * 0.7]) {
      this.coins.push({
        x: rx,
        y: PUSHER_MAX_Y + 85 + Math.random() * 65,
        vx: 0,
        vy: 0,
        r: 19,
        mass: 2.3,
        kind: 'red',
      });
    }
  }

  open(): void {
    this.root.classList.remove('hidden');
    this.renderBalance();
    this.lastTs = performance.now();
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    const loop = (ts: number) => {
      if (this.root.classList.contains('hidden')) return;
      const dt = Math.min(0.04, Math.max(0.004, (ts - this.lastTs) / 1000));
      this.lastTs = ts;
      this.stepPhysics(dt);
      this.draw();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  close(): void {
    this.root.classList.add('hidden');
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.onClose();
  }

  private renderBalance(): void {
    this.balanceEl.innerHTML = `
      <span>🪙 通常コイン: <strong>${this.inventory.craneCredits}枚</strong></span>
      <span>🔴 赤いコイン: <strong>${this.inventory.redCoins}枚</strong>（${this.inventory.redCoins * RED_COIN_VALUE}コイン分）</span>
      <span>🔵 青いコイン: <strong>${this.inventory.blueCoins}枚</strong></span>
    `;
    this.dropBlueBtn.disabled = this.inventory.blueCoins <= 0;
  }

  private dropGoldCoin(x: number): void {
    if (this.inventory.craneCredits < 1) {
      this.statusEl.textContent = '⚠ 通常コインが足りません！両替機で赤いコインを両替するか、探索で集めよう。';
      return;
    }
    this.inventory.addCraneCredits(-1);
    const clampedX = Math.max(WALL_L + 20, Math.min(WALL_R - 20, x));
    this.coins.push({
      x: clampedX,
      y: Math.max(PUSHER_TOP_Y + 20, this.pusherY - 26),
      vx: (Math.random() - 0.5) * 18,
      vy: 65,
      r: 15,
      mass: 1.0,
      kind: 'gold',
    });
    this.renderBalance();
  }

  private dropBlueCoin(x: number): void {
    if (this.inventory.blueCoins < 1) return;
    this.inventory.addBlueCoins(-1);
    const clampedX = Math.max(WALL_L + 28, Math.min(WALL_R - 28, x));
    this.coins.push({
      x: clampedX,
      y: Math.max(PUSHER_TOP_Y + 26, this.pusherY - 22),
      vx: 0,
      vy: 42,
      r: 23,
      mass: 3.8, // 重たいが落とすと600枚分の赤いコイン！
      kind: 'blue',
    });
    this.statusEl.textContent =
      '🔵 重たい「青いコイン」を投入！たくさんコインを後ろから押して手前に落とそう！';
    this.renderBalance();
  }

  private spawnBurst(x: number, y: number, color: string, count = 24): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 190;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 40,
        life: 0.7 + Math.random() * 0.6,
        color,
      });
    }
  }

  private stepPhysics(dt: number): void {
    this.prevPusherY = this.pusherY;
    this.pusherPhase += dt * 1.9;
    this.pusherY =
      PUSHER_MIN_Y + ((Math.sin(this.pusherPhase) + 1) * 0.5) * (PUSHER_MAX_Y - PUSHER_MIN_Y);
    const pusherDy = this.pusherY - this.prevPusherY;

    // 台上の赤いコインが2枚未満なら奥から1枚補充
    const redOnBoard = this.coins.filter((c) => c.kind === 'red').length;
    if (redOnBoard < 2 && Math.random() < dt * 0.35) {
      this.coins.push({
        x: WALL_L + 50 + Math.random() * (WALL_R - WALL_L - 100),
        y: PUSHER_TOP_Y + 28,
        vx: 0,
        vy: 25,
        r: 19,
        mass: 2.3,
        kind: 'red',
      });
    }

    // プッシャーによる押し出し＆摩擦
    for (const c of this.coins) {
      // プッシャーの上に乗っているコインは手前へ運ばれる
      if (c.y < this.pusherY - c.r * 0.35 && pusherDy > 0) {
        c.y += pusherDy * (0.94 / Math.pow(c.mass, 0.25));
      }
      // プッシャーの前端がコインを押し出す
      if (pusherDy > 0 && c.y >= this.pusherY - c.r && c.y <= this.pusherY + c.r + 4) {
        c.y = Math.max(c.y, this.pusherY + c.r);
        c.vy += (pusherDy / dt) * (0.55 / c.mass);
      }

      c.x += c.vx * dt;
      c.y += c.vy * dt;
      // 強い台摩擦（重いコインほど止まりやすい）
      const drag = Math.pow(0.06, dt * (0.7 + c.mass * 0.35));
      c.vx *= drag;
      c.vy *= drag;

      // 左右の壁反射
      if (c.x - c.r < WALL_L) {
        c.x = WALL_L + c.r;
        c.vx = Math.abs(c.vx) * 0.3;
      }
      if (c.x + c.r > WALL_R) {
        c.x = WALL_R - c.r;
        c.vx = -Math.abs(c.vx) * 0.3;
      }
      if (c.y - c.r < PUSHER_TOP_Y) {
        c.y = PUSHER_TOP_Y + c.r;
        c.vy = Math.abs(c.vy) * 0.2;
      }
    }

    // コイン同士の衝突解決（3回反復で連鎖押し出しを再現！）
    for (let iter = 0; iter < 3; iter++) {
      for (let i = 0; i < this.coins.length; i++) {
        const a = this.coins[i];
        for (let j = i + 1; j < this.coins.length; j++) {
          const b = this.coins[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minDist = a.r + b.r;
          const d2 = dx * dx + dy * dy;
          if (d2 > 0.0001 && d2 < minDist * minDist) {
            const d = Math.sqrt(d2);
            const overlap = minDist - d;
            const nx = dx / d;
            const ny = dy / d;
            const invA = 1 / a.mass;
            const invB = 1 / b.mass;
            const invSum = invA + invB;
            a.x -= nx * overlap * (invA / invSum);
            a.y -= ny * overlap * (invA / invSum);
            b.x += nx * overlap * (invB / invSum);
            b.y += ny * overlap * (invB / invSum);
          }
        }
      }
    }

    // 落下判定（DROP_LINE_Y を超えたら獲得！）
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      if (c.y > DROP_LINE_Y) {
        this.coins.splice(i, 1);
        if (c.kind === 'gold') {
          this.inventory.addCraneCredits(1);
          this.spawnBurst(c.x, DROP_LINE_Y, '#facc15', 10);
          this.statusEl.textContent = '🪙 金コイン +1枚 ゲット！';
        } else if (c.kind === 'red') {
          this.inventory.addRedCoins(1);
          this.spawnBurst(c.x, DROP_LINE_Y, '#ef4444', 28);
          this.statusEl.textContent = `🔴 赤いコイン +1枚（${RED_COIN_VALUE}コイン分）ゲット！！`;
        } else if (c.kind === 'blue') {
          this.inventory.addRedCoins(BLUE_COIN_RED_REWARD);
          this.spawnBurst(c.x, DROP_LINE_Y, '#38bdf8', 55);
          this.spawnBurst(c.x, DROP_LINE_Y - 12, '#ef4444', 45);
          this.statusEl.textContent = `🎉 JACKPOT!! 青いコイン落下！ 🔴赤いコイン ×${BLUE_COIN_RED_REWARD}枚（${BLUE_COIN_RED_REWARD * RED_COIN_VALUE}コイン分）大獲得！！`;
        }
        this.renderBalance();
      }
    }

    // パーティクル更新
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  private draw(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, BOARD_W, BOARD_H);

    // 台のベース背景
    const bg = ctx.createLinearGradient(0, 0, 0, BOARD_H);
    bg.addColorStop(0, '#1e293b');
    bg.addColorStop(0.84, '#0f172a');
    bg.addColorStop(1, '#020617');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);

    // サイドウォール
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, WALL_L, BOARD_H);
    ctx.fillRect(WALL_R, 0, BOARD_W - WALL_R, BOARD_H);

    // プッシャー台（前後に動く金属プレート）
    const pGrad = ctx.createLinearGradient(0, PUSHER_TOP_Y, 0, this.pusherY);
    pGrad.addColorStop(0, '#475569');
    pGrad.addColorStop(0.82, '#64748b');
    pGrad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = pGrad;
    ctx.fillRect(WALL_L, PUSHER_TOP_Y, WALL_R - WALL_L, this.pusherY - PUSHER_TOP_Y);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(WALL_L, this.pusherY - 5, WALL_R - WALL_L, 5);

    // 獲得エッジライン
    ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
    ctx.fillRect(WALL_L, DROP_LINE_Y, WALL_R - WALL_L, BOARD_H - DROP_LINE_Y);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(WALL_L, DROP_LINE_Y);
    ctx.lineTo(WALL_R, DROP_LINE_Y);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('▼ ここまで押し落とすとゲット！ ▼', BOARD_W / 2, DROP_LINE_Y + 34);

    // 投下位置ガイド
    ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.beginPath();
    ctx.moveTo(this.aimX, 54);
    ctx.lineTo(this.aimX - 10, 34);
    ctx.lineTo(this.aimX + 10, 34);
    ctx.closePath();
    ctx.fill();

    // コイン描画
    for (const c of this.coins) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      if (c.kind === 'gold') {
        const g = ctx.createRadialGradient(c.x - 4, c.y - 4, 2, c.x, c.y, c.r);
        g.addColorStop(0, '#fef08a');
        g.addColorStop(0.7, '#eab308');
        g.addColorStop(1, '#a16207');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = '#fef9c3';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (c.kind === 'red') {
        const g = ctx.createRadialGradient(c.x - 5, c.y - 5, 2, c.x, c.y, c.r);
        g.addColorStop(0, '#fca5a5');
        g.addColorStop(0.6, '#dc2626');
        g.addColorStop(1, '#7f1d1d');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = '#fecaca';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('50', c.x, c.y);
      } else {
        const g = ctx.createRadialGradient(c.x - 6, c.y - 6, 3, c.x, c.y, c.r);
        g.addColorStop(0, '#bae6fd');
        g.addColorStop(0.55, '#0284c7');
        g.addColorStop(1, '#1e3a8a');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('600', c.x, c.y);
      }
      ctx.restore();
    }

    // パーティクル
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
