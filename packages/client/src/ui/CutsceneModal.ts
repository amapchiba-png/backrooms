export type CutsceneKind = 'intro' | 'ending';

/**
 * 来るとき（Backroomsへのノークリップ落下）＆ 帰った時（Level 3999から現実世界への帰還）の
 * VHSファウンドフッテージ風シネマティックビデオ再生モーダル
 */
export class CutsceneModal {
  readonly root: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly subtitleEl: HTMLDivElement;
  private readonly barFillEl: HTMLDivElement;
  private readonly skipBtn: HTMLButtonElement;

  private rafId: number | null = null;
  private active = false;
  private onFinishCb: (() => void) | null = null;
  private audioCtx: AudioContext | null = null;

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.style.background = '#000000';
    this.root.style.zIndex = '160';
    this.root.style.padding = '0';
    this.root.innerHTML = `
      <div style="position:relative;width:100vw;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#000;overflow:hidden;">
        <canvas width="960" height="540" data-cs-canvas style="width:100%;height:100%;object-fit:cover;display:block;"></canvas>
        <div data-cs-sub style="position:fixed;bottom:54px;left:50%;transform:translateX(-50%);max-width:88vw;padding:10px 22px;border-radius:10px;background:rgba(0,0,0,0.72);color:#f8fafc;font-size:clamp(15px,2.4vw,22px);font-weight:700;text-align:center;letter-spacing:0.05em;text-shadow:0 2px 8px #000;border:1px solid rgba(255,255,255,0.18);"></div>
        <div style="position:fixed;bottom:16px;left:50%;transform:translateX(-50%);width:min(520px,84vw);height:5px;background:rgba(255,255,255,0.2);border-radius:999px;overflow:hidden;">
          <div data-cs-bar style="height:100%;width:0%;background:#38bdf8;"></div>
        </div>
        <button type="button" class="btn btn-secondary btn-small" data-cs-skip style="position:fixed;top:16px;right:18px;z-index:5;background:rgba(15,23,42,0.82);border:1px solid rgba(255,255,255,0.35);">⏭ スキップ</button>
      </div>
    `;

    this.canvas = this.root.querySelector('[data-cs-canvas]')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.subtitleEl = this.root.querySelector('[data-cs-sub]')!;
    this.barFillEl = this.root.querySelector('[data-cs-bar]')!;
    this.skipBtn = this.root.querySelector('[data-cs-skip]')!;

    this.skipBtn.addEventListener('click', () => this.finish());
  }

  play(kind: CutsceneKind, onComplete: () => void): void {
    this.stop();
    this.active = true;
    this.onFinishCb = onComplete;
    this.root.classList.remove('hidden');

    const duration = kind === 'intro' ? 8.5 : 9.0;
    const startMs = performance.now();
    this.playCutsceneAudio(kind);

    const loop = (now: number) => {
      if (!this.active) return;
      const t = (now - startMs) / 1000;
      const prog = Math.min(1, t / duration);
      this.barFillEl.style.width = `${(prog * 100).toFixed(1)}%`;

      if (kind === 'intro') {
        this.renderIntroFrame(t);
      } else {
        this.renderEndingFrame(t);
      }

      if (t >= duration) {
        this.finish();
        return;
      }
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private finish(): void {
    const cb = this.onFinishCb;
    this.stop();
    this.root.classList.add('hidden');
    if (cb) cb();
  }

  stop(): void {
    this.active = false;
    this.onFinishCb = null;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }

  private playCutsceneAudio(kind: CutsceneKind): void {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.audioCtx = ctx;
      const now = ctx.currentTime;

      if (kind === 'intro') {
        // Low ominous drone -> noclip pitch drop at t=3.0s -> fluorescent buzz at t=5.2s
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(110, now);
        osc.frequency.exponentialRampToValueAtTime(340, now + 3.0);
        osc.frequency.exponentialRampToValueAtTime(42, now + 5.1);
        osc.frequency.setValueAtTime(120, now + 5.2);
        gain.gain.setValueAtTime(0.03, now);
        gain.gain.linearRampToValueAtTime(0.14, now + 3.4);
        gain.gain.linearRampToValueAtTime(0.04, now + 5.4);
        gain.gain.linearRampToValueAtTime(0.001, now + 8.4);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 8.5);
      } else {
        // Warm ascending sunrise major chord (C5 - E5 - G5 - B5)
        const notes = [261.63, 329.63, 392.0, 523.25];
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + 2.4 + idx * 0.35);
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.setValueAtTime(0.0001, now + 2.4 + idx * 0.35);
          gain.gain.linearRampToValueAtTime(0.055, now + 3.4 + idx * 0.35);
          gain.gain.linearRampToValueAtTime(0.001, now + 8.9);
          osc.connect(gain).connect(ctx.destination);
          osc.start(now + 2.4 + idx * 0.35);
          osc.stop(now + 9.0);
        });
      }
    } catch {
      // Audio autoplay blocked or unavailable
    }
  }

  private drawVhsOverlay(t: number, label: string, recBlink: boolean): void {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;

    // Subtle horizontal VHS scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    for (let y = 0; y < H; y += 4) {
      ctx.fillRect(0, y, W, 1.5);
    }

    // Camcorder HUD corners
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 2;
    const pad = 26;
    const arm = 24;
    ctx.beginPath();
    ctx.moveTo(pad, pad + arm);
    ctx.lineTo(pad, pad);
    ctx.lineTo(pad + arm, pad);
    ctx.moveTo(W - pad - arm, pad);
    ctx.lineTo(W - pad, pad);
    ctx.lineTo(W - pad, pad + arm);
    ctx.moveTo(pad, H - pad - arm);
    ctx.lineTo(pad, H - pad);
    ctx.lineTo(pad + arm, H - pad);
    ctx.moveTo(W - pad - arm, H - pad);
    ctx.lineTo(W - pad, H - pad);
    ctx.lineTo(W - pad, H - pad - arm);
    ctx.stroke();

    // REC / PLAY badge
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, 42, 54);
    if (recBlink && Math.floor(t * 2) % 2 === 0) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(124, 47, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    const sec = Math.floor(t);
    const ms = Math.floor((t - sec) * 100);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.fillText(`00:00:${String(sec).padStart(2, '0')}.${String(ms).padStart(2, '0')}`, W - 42, 54);
  }

  private renderIntroFrame(t: number): void {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.clearRect(0, 0, W, H);

    if (t < 3.0) {
      // Scene 1: Sunlit everyday Frontrooms hallway with gentle walking bob
      this.subtitleEl.textContent =
        t < 1.5 ? 'いつもの帰り道……だったはずなのに。' : '足元の床が、なぜか妙に歪んでいる……';
      const bobY = Math.sin(t * 6.5) * 9;
      const swayX = Math.cos(t * 3.2) * 8;
      ctx.save();
      ctx.translate(swayX, bobY);

      const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
      skyGrad.addColorStop(0, '#bae6fd');
      skyGrad.addColorStop(0.5, '#fef3c7');
      skyGrad.addColorStop(1, '#78350f');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(-20, -20, W + 40, H + 40);

      // Perspective sunlit corridor walls
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(W * 0.34, H * 0.28);
      ctx.lineTo(W * 0.34, H * 0.72);
      ctx.lineTo(0, H);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(W, 0);
      ctx.lineTo(W * 0.66, H * 0.28);
      ctx.lineTo(W * 0.66, H * 0.72);
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();

      // Bright window at far end
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(W * 0.4, H * 0.3, W * 0.2, H * 0.34);

      // Glitch warning right before falling
      if (t > 2.2) {
        const g = (t - 2.2) / 0.8;
        ctx.fillStyle = `rgba(15, 23, 42, ${g * 0.65})`;
        for (let i = 0; i < 18; i++) {
          ctx.fillRect(Math.random() * W, Math.random() * H, 120 + Math.random() * 240, 6 + Math.random() * 14);
        }
      }
      ctx.restore();
    } else if (t < 5.2) {
      // Scene 2: NO-CLIPPING through the floor! Rushing static & dark vortex
      this.subtitleEl.textContent = 'っ！？ 床が……抜けるッ！！（NO-CLIP）';
      const p = (t - 3.0) / 2.2;
      ctx.fillStyle = '#02040a';
      ctx.fillRect(0, 0, W, H);

      // Speeding falling warp streaks
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(p * 1.4);
      for (let i = 0; i < 42; i++) {
        const ang = (i / 42) * Math.PI * 2;
        const r1 = 35 + ((t * 480 + i * 27) % 340);
        const r2 = r1 + 95;
        ctx.strokeStyle = i % 3 === 0 ? '#fde047' : i % 2 === 0 ? '#38bdf8' : '#e2e8f0';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
        ctx.lineTo(Math.cos(ang) * r2, Math.sin(ang) * r2);
        ctx.stroke();
      }
      ctx.restore();

      // Heavy VHS static snow bursts
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      for (let i = 0; i < 90; i++) {
        ctx.fillRect(Math.random() * W, Math.random() * H, 18 + Math.random() * 80, 3);
      }
    } else {
      // Scene 3: Landed in Level 0 (The Lobby) — damp yellow walls & buzzing fluorescent ceiling!
      const p = (t - 5.2) / 3.3;
      this.subtitleEl.textContent =
        t < 6.8 ? '……痛い。湿ったカーペットの匂い……' : 'ここは……「Backrooms」……脱出しなければ。';

      // Camera shaking slightly from impact then steadying
      const impact = Math.max(0, 1 - p * 3.5);
      const sx = (Math.random() - 0.5) * 26 * impact;
      const sy = (Math.random() - 0.5) * 26 * impact;
      ctx.save();
      ctx.translate(sx, sy);

      // Ceiling & damp yellow carpet
      ctx.fillStyle = '#a39754';
      ctx.fillRect(0, 0, W, H * 0.48);
      ctx.fillStyle = '#7c6f33';
      ctx.fillRect(0, H * 0.48, W, H * 0.52);

      // Glowing fluorescent ceiling panels
      for (let i = 0; i < 5; i++) {
        const zScale = 0.2 + i * 0.22;
        const pw = 140 * zScale;
        const ph = 28 * zScale;
        ctx.fillStyle = '#fef9c3';
        ctx.fillRect(W / 2 - pw / 2, H * 0.44 - i * 48, pw, ph);
      }

      // Endless yellow Backrooms pillars & wallpaper
      const pillars = [
        [0.12, 0.2, 0.14, 0.65],
        [0.74, 0.2, 0.14, 0.65],
        [0.34, 0.32, 0.09, 0.38],
        [0.58, 0.32, 0.09, 0.38],
      ];
      for (const [rx, ry, rw, rh] of pillars) {
        const wg = ctx.createLinearGradient(W * rx, 0, W * (rx + rw), 0);
        wg.addColorStop(0, '#c2b259');
        wg.addColorStop(1, '#8c7e35');
        ctx.fillStyle = wg;
        ctx.fillRect(W * rx, H * ry, W * rw, H * rh);
      }

      // Dark vignette
      const vig = ctx.createRadialGradient(W / 2, H / 2, W * 0.15, W / 2, H / 2, W * 0.65);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(0,0,0,0.72)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    this.drawVhsOverlay(t, 'REC', true);
  }

  private renderEndingFrame(t: number): void {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.clearRect(0, 0, W, H);

    if (t < 2.8) {
      // Scene 1: Stepping through Level 3999's glowing arcade glass exit into pure white light
      this.subtitleEl.textContent = 'Level 3999 のガラス扉の向こうに、眩しい光が見える……！';
      const p = t / 2.8;
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#1e1b4b');
      bg.addColorStop(1, '#312e81');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Expanding bright portal door
      const dw = 150 + p * 780;
      const dh = 260 + p * 540;
      const glow = ctx.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, dw * 0.85);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(0.55, '#67e8f9');
      glow.addColorStop(1, 'rgba(244,114,182,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.4 + p * 0.6})`;
      ctx.fillRect(W / 2 - dw / 2, H / 2 - dh / 2, dw, dh);
    } else {
      // Scene 2 & 3: Warm sunlit blue sky & Frontrooms city/park return!
      const p = Math.min(1, (t - 2.8) / 6.2);
      this.subtitleEl.textContent =
        t < 5.6
          ? '青い空……暖かい風……ついに現実世界（Frontrooms）へ帰ってきた！'
          : 'おかえりなさい。長い旅は、ここで終わり。';

      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#0284c7');
      sky.addColorStop(0.55, '#7dd3fc');
      sky.addColorStop(0.85, '#fef3c7');
      sky.addColorStop(1, '#fde68a');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // Golden warm sun & sunbeams
      const sunGrad = ctx.createRadialGradient(W * 0.76, H * 0.26, 12, W * 0.76, H * 0.26, 220);
      sunGrad.addColorStop(0, '#ffffff');
      sunGrad.addColorStop(0.28, '#fef08a');
      sunGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(W * 0.76, H * 0.26, 220, 0, Math.PI * 2);
      ctx.fill();

      // Gently drifting clouds
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      const clouds = [
        [140 + p * 75, 110, 62],
        [420 + p * 50, 88, 52],
        [720 + p * 40, 150, 48],
      ];
      for (const [cx, cy, r] of clouds) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.arc(cx + r * 0.85, cy + 6, r * 0.78, 0, Math.PI * 2);
        ctx.arc(cx - r * 0.75, cy + 10, r * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }

      // Distant city silhouette & sunny green hills
      ctx.fillStyle = '#38bdf8';
      ctx.globalAlpha = 0.35;
      for (let i = 0; i < 14; i++) {
        const bw = 42 + ((i * 19) % 36);
        const bh = 70 + ((i * 47) % 110);
        ctx.fillRect(i * 72, H * 0.74 - bh, bw, bh);
      }
      ctx.globalAlpha = 1;

      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.moveTo(0, H * 0.76);
      ctx.quadraticCurveTo(W * 0.3, H * 0.67, W * 0.62, H * 0.76);
      ctx.quadraticCurveTo(W * 0.84, H * 0.82, W, H * 0.72);
      ctx.lineTo(W, H);
      ctx.lineTo(0, H);
      ctx.closePath();
      ctx.fill();

      // White flash fade-out from portal transition
      if (t < 3.8) {
        ctx.fillStyle = `rgba(255, 255, 255, ${1 - (t - 2.8)})`;
        ctx.fillRect(0, 0, W, H);
      }

      // Welcome Back title card in final 2.6 seconds
      if (t >= 6.2) {
        const fade = Math.min(1, (t - 6.2) / 1.0);
        ctx.fillStyle = `rgba(15, 23, 42, ${fade * 0.45})`;
        ctx.fillRect(0, H * 0.34, W, H * 0.24);
        ctx.textAlign = 'center';
        ctx.fillStyle = `rgba(255, 255, 255, ${fade})`;
        ctx.font = 'bold 42px sans-serif';
        ctx.fillText('WELCOME BACK TO THE FRONTROOMS', W / 2, H * 0.46);
        ctx.font = 'bold 20px sans-serif';
        ctx.fillStyle = `rgba(254, 240, 138, ${fade})`;
        ctx.fillText('— Backrooms 3999 脱出成功 —', W / 2, H * 0.53);
      }
    }

    this.drawVhsOverlay(t, t >= 8.2 ? 'STOP ■' : 'PLAY ▶', false);
  }
}
