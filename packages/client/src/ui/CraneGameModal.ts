import { ITEM_DEFINITIONS, type ItemTypeId } from '@backrooms/shared';
import type { InventoryManager } from '../inventory/InventoryManager';
import { getItemIconDataUrl } from '../inventory/ItemArt';

interface CranePrizeEntity {
  id: number;
  typeId: ItemTypeId;
  isCoinBag50?: boolean;
  x: number;
  y: number;
  radius: number;
  img: HTMLImageElement;
  grabbed: boolean;
}

type ClawPhase = 'idle' | 'dropping' | 'closing' | 'rising' | 'returning' | 'releasing';

const CRANE_PRIZE_POOL: ItemTypeId[] = [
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
  'transceiver',
  'group_transceiver',
  'pen',
  'eraser',
  'pencil_case',
  'paper',
  'small_bag',
  'large_bag',
  'light_case',
  'mini_container',
  'mini_container_3',
  'almond_water',
  'battery',
  'juice_small',
  'juice_medium',
  'juice',
  'energy_bar',
];

export class CraneGameModal {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly onClose: () => void;

  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly statusEl: HTMLDivElement;
  private readonly creditsEl: HTMLSpanElement;

  private isOpen = false;
  private rafId: number | null = null;
  private lastTime = 0;

  private clawX = 240;
  private clawY = 58;
  private clawOpen = 1; // 1 = open, 0 = closed
  private phase: ClawPhase = 'idle';
  private moveDir = 0; // -1, 0, 1
  private heldPrize: CranePrizeEntity | null = null;
  private prizes: CranePrizeEntity[] = [];

  private readonly W = 480;
  private readonly H = 340;
  private readonly chuteWidth = 88;
  private readonly floorY = 296;

  constructor(inventory: InventoryManager, onClose: () => void) {
    this.inventory = inventory;
    this.onClose = onClose;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card crane-modal-card">
        <div class="modal-header">
          <div>
            <h2>🕹️ お助けクレーンゲーム</h2>
            <p class="modal-sub">ウーパールーパーのぬいぐるみ・トランシーバー・ペン等を獲得してカバンへ持ち込め！</p>
          </div>
          <button class="btn btn-secondary" data-action="close">戻る</button>
        </div>

        <div class="crane-top-info">
          <span>所持コイン: <strong data-credits>0</strong> 枚</span>
          <button class="btn btn-small btn-accent" data-action="reset">🪙 2 景品補充</button>
        </div>

        <div class="crane-stage-wrap">
          <canvas width="${this.W}" height="${this.H}" class="crane-canvas"></canvas>
        </div>

        <div class="crane-status" data-status>左右ボタン（または矢印キー）で位置を合わせて「キャッチ！」を押そう</div>

        <div class="crane-controls">
          <button class="btn btn-secondary crane-btn" data-move="left">◀ 左</button>
          <button class="btn btn-primary crane-btn crane-drop-btn" data-action="drop">⬇ キャッチ！</button>
          <button class="btn btn-secondary crane-btn" data-move="right">右 ▶</button>
        </div>
      </div>
    `;

    this.canvas = this.root.querySelector('canvas')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.statusEl = this.root.querySelector('[data-status]')!;
    this.creditsEl = this.root.querySelector('[data-credits]')!;

    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.root.querySelector('[data-action="reset"]')?.addEventListener('click', () => {
      if (this.inventory.craneCredits < 2) {
        this.statusEl.textContent = '⚠ 景品補充にはコインが2枚必要です！';
        return;
      }
      this.inventory.addCraneCredits(-2);
      this.spawnPrizes();
      this.updateCreditsUi();
      this.statusEl.textContent = '🪙 2コイン消費して景品を補充しました！';
    });

    const leftBtn = this.root.querySelector('[data-move="left"]')!;
    const rightBtn = this.root.querySelector('[data-move="right"]')!;
    const dropBtn = this.root.querySelector('[data-action="drop"]')!;

    const bindHold = (el: Element, dir: number) => {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.moveDir = dir;
      });
      const stop = () => {
        if (this.moveDir === dir) this.moveDir = 0;
      };
      el.addEventListener('pointerup', stop);
      el.addEventListener('pointerleave', stop);
      el.addEventListener('pointercancel', stop);
    };
    bindHold(leftBtn, -1);
    bindHold(rightBtn, 1);

    dropBtn.addEventListener('click', () => this.triggerDrop());

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  open(): void {
    this.isOpen = true;
    this.root.classList.remove('hidden');
    if (this.prizes.length < 4) {
      this.spawnPrizes();
    }
    this.updateCreditsUi();
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  close(): void {
    this.isOpen = false;
    this.moveDir = 0;
    this.root.classList.add('hidden');
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.onClose();
  }

  private updateCreditsUi(): void {
    this.creditsEl.textContent = String(this.inventory.craneCredits);
  }

  private spawnPrizes(): void {
    this.prizes = [];
    // Always guarantee at least 1 of each special helper prize
    const guaranteed: ItemTypeId[] = [
      'axolotl_plush',
      'dog_plush',
      'cat_plush',
      'turtle_plush',
      'dolphin_plush',
      'lion_plush',
      'crocodile_plush',
      'sewing_kit',
      'transceiver',
      'pen',
    ];

    guaranteed.forEach((typeId, idx) => {
      const img = new Image();
      img.src = getItemIconDataUrl(typeId);
      const col = idx % 5;
      const row = Math.floor(idx / 5);
      const x = this.chuteWidth + 42 + col * 72 + (Math.random() * 14 - 7);
      const y = this.floorY - 24 - row * 44;
      this.prizes.push({
        id: idx + 1,
        typeId,
        x: Math.min(this.W - 36, Math.max(this.chuteWidth + 32, x)),
        y,
        radius: 25,
        img,
        grabbed: false,
      });
    });

    // Add 2 extra random prizes — 時々レアな「💰 コイン袋（50枚入り）」が出現！
    for (let i = 0; i < 2; i++) {
      const isCoinBag = i === 0 && Math.random() < 0.25;
      const typeId = CRANE_PRIZE_POOL[Math.floor(Math.random() * CRANE_PRIZE_POOL.length)];
      const img = new Image();
      img.src = isCoinBag ? this.createCoinBagDataUrl() : getItemIconDataUrl(typeId);
      this.prizes.push({
        id: 20 + i,
        typeId,
        isCoinBag50: isCoinBag,
        x: this.chuteWidth + 60 + Math.random() * (this.W - this.chuteWidth - 110),
        y: this.floorY - 24,
        radius: 25,
        img,
        grabbed: false,
      });
    }
  }

  private createCoinBagDataUrl(): string {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ca8a04';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(48, 56, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#eab308';
    ctx.fillRect(36, 20, 24, 14);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('50🪙', 48, 58);
    return c.toDataURL('image/png');
  }

  private triggerDrop(): void {
    if (this.phase !== 'idle') return;
    if (this.inventory.craneCredits <= 0) {
      this.statusEl.textContent = 'コインが足りません！道中でコインを拾うか、売店でアイテムと取引しよう！';
      return;
    }
    this.inventory.addCraneCredits(-1);
    this.updateCreditsUi();
    this.phase = 'dropping';
    this.clawOpen = 1;
    this.heldPrize = null;
    this.statusEl.textContent = 'アーム降下中...';
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!this.isOpen) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.moveDir = -1;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.moveDir = 1;
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      this.triggerDrop();
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    if (!this.isOpen) return;
    if ((e.code === 'ArrowLeft' || e.code === 'KeyA') && this.moveDir === -1) this.moveDir = 0;
    if ((e.code === 'ArrowRight' || e.code === 'KeyD') && this.moveDir === 1) this.moveDir = 0;
  };

  private readonly loop = (now: number): void => {
    if (!this.isOpen) return;
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    this.update(dt);
    this.draw();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    const minX = this.chuteWidth + 24;
    const maxX = this.W - 32;

    if (this.phase === 'idle') {
      this.clawX = Math.max(minX, Math.min(maxX, this.clawX + this.moveDir * 190 * dt));
    } else if (this.phase === 'dropping') {
      this.clawY += 185 * dt;
      // Check contact with prize or floor
      const hitPrize = this.findPrizeUnderClaw();
      if (hitPrize || this.clawY >= this.floorY - 22) {
        this.phase = 'closing';
      }
    } else if (this.phase === 'closing') {
      this.clawOpen = Math.max(0, this.clawOpen - 3.5 * dt);
      if (this.clawOpen <= 0) {
        const grabbed = this.findPrizeUnderClaw();
        if (grabbed) {
          grabbed.grabbed = true;
          this.heldPrize = grabbed;
          this.statusEl.textContent = grabbed.isCoinBag50
            ? '💰 レアな「コイン袋（50枚入り）」を掴んだ！！'
            : `「${ITEM_DEFINITIONS[grabbed.typeId].name}」を掴んだ！`;
        } else {
          this.statusEl.textContent = 'おしい！スカってしまった...';
        }
        this.phase = 'rising';
      }
    } else if (this.phase === 'rising') {
      this.clawY = Math.max(58, this.clawY - 165 * dt);
      if (this.heldPrize) {
        this.heldPrize.x = this.clawX;
        this.heldPrize.y = this.clawY + 26;
      }
      if (this.clawY <= 58) {
        this.phase = 'returning';
      }
    } else if (this.phase === 'returning') {
      const targetX = this.chuteWidth / 2;
      const dx = targetX - this.clawX;
      if (Math.abs(dx) <= 4) {
        this.clawX = targetX;
        this.phase = 'releasing';
      } else {
        this.clawX += Math.sign(dx) * 195 * dt;
      }
      if (this.heldPrize) {
        this.heldPrize.x = this.clawX;
        this.heldPrize.y = this.clawY + 26;
      }
    } else if (this.phase === 'releasing') {
      this.clawOpen = Math.min(1, this.clawOpen + 3.5 * dt);
      if (this.heldPrize) {
        const won = this.heldPrize;
        this.heldPrize = null;
        this.prizes = this.prizes.filter((p) => p.id !== won.id);
        if (won.isCoinBag50) {
          this.inventory.addCraneCredits(50);
          this.updateCreditsUi();
          this.statusEl.textContent = '🎉💰 レア「コイン袋（50枚入り）」を獲得！コインが +50枚 増えた！';
        } else {
          const def = ITEM_DEFINITIONS[won.typeId];
          const added = this.inventory.addItem(won.typeId);
          if (added) {
            this.statusEl.textContent = `🎉 「${def.name}」を獲得！カバンに入れました（次回に持ち越せます）`;
          } else {
            this.statusEl.textContent = `⚠ 「${def.name}」を掴みましたがカバンがいっぱいです！整理してください。`;
          }
        }
      }
      if (this.clawOpen >= 1) {
        this.clawX = Math.max(minX, 180);
        this.phase = 'idle';
        if (this.prizes.length < 3) {
          this.spawnPrizes();
        }
      }
    }
  }

  private findPrizeUnderClaw(): CranePrizeEntity | null {
    let best: CranePrizeEntity | null = null;
    let bestDist = 30;
    for (const p of this.prizes) {
      if (p.grabbed) continue;
      const d = Math.hypot(p.x - this.clawX, p.y - (this.clawY + 22));
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  private draw(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.W, this.H);

    // Backrooms arcade machine backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, this.H);
    bg.addColorStop(0, '#1e1b4b');
    bg.addColorStop(1, '#0f172a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, this.W, this.H);

    // Prize chute on left
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.fillRect(0, 120, this.chuteWidth, this.H - 120);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(this.chuteWidth, 120);
    ctx.lineTo(this.chuteWidth, this.H);
    ctx.stroke();

    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('景品口', this.chuteWidth / 2, 165);
    ctx.fillText('DROP', this.chuteWidth / 2, 185);

    // Floor platform
    ctx.fillStyle = '#334155';
    ctx.fillRect(this.chuteWidth, this.floorY, this.W - this.chuteWidth, this.H - this.floorY);

    // Top rail
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 20, this.W, 10);

    // Prizes
    for (const p of this.prizes) {
      const def = ITEM_DEFINITIONS[p.typeId];
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = def.bgColor;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = def.accentColor;
      ctx.stroke();
      if (p.img.complete) {
        ctx.drawImage(p.img, p.x - 20, p.y - 20, 40, 40);
      }
      ctx.restore();
    }

    // Claw trolley & cable
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(this.clawX - 14, 16, 28, 18);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(this.clawX, 34);
    ctx.lineTo(this.clawX, this.clawY);
    ctx.stroke();

    // Claw arms
    const spread = 12 + this.clawOpen * 16;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(this.clawX, this.clawY);
    ctx.lineTo(this.clawX - spread, this.clawY + 18);
    ctx.lineTo(this.clawX - spread * 0.55, this.clawY + 34);
    ctx.moveTo(this.clawX, this.clawY);
    ctx.lineTo(this.clawX + spread, this.clawY + 18);
    ctx.lineTo(this.clawX + spread * 0.55, this.clawY + 34);
    ctx.stroke();
  }
}
