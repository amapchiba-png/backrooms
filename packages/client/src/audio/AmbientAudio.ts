export class AmbientAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volumeScale = 0.75;
  private staticGain: GainNode | null = null;
  private staticStarted = false;

  setVolume(vol: number): void {
    this.volumeScale = Math.max(0, Math.min(1, vol));
  }

  /**
   * リアルタイムのVHS／ノークリップ／危機ノイズ（ザーッという静電気音）を制御する
   */
  setStaticNoiseLevel(level: number): void {
    const clamped = Math.max(0, Math.min(1, level));
    if (clamped <= 0.02) {
      if (this.staticGain && this.ctx) {
        this.staticGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
      return;
    }
    // AudioContext が既にユーザー操作で起動済みの場合のみ鳴らす
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;

    if (!this.staticStarted) {
      this.staticStarted = true;
      const sampleRate = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sampleRate * 2, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1800;
      filter.Q.value = 0.65;

      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
      this.staticGain = gain;
    }

    if (this.staticGain) {
      const targetGain = clamped * 0.11 * this.volumeScale;
      this.staticGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.08);
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  playTone(freq: number, duration = 0.12, type: OscillatorType = 'sine', gain = 0.08): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    g.gain.setValueAtTime(Math.max(0.0001, gain * this.volumeScale), ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  playPickup(): void {
    this.playTone(580, 0.09, 'triangle', 0.08);
    setTimeout(() => this.playTone(840, 0.12, 'triangle', 0.08), 65);
  }

  playUseItem(): void {
    this.playTone(440, 0.1, 'sine', 0.08);
    setTimeout(() => this.playTone(660, 0.14, 'sine', 0.07), 80);
  }

  playFlashlightClick(): void {
    this.playTone(950, 0.04, 'square', 0.05);
  }

  playAxolotlRescue(): void {
    this.playTone(523, 0.12, 'triangle', 0.1);
    setTimeout(() => this.playTone(659, 0.12, 'triangle', 0.1), 90);
    setTimeout(() => this.playTone(1046, 0.25, 'triangle', 0.1), 180);
  }

  playDanger(): void {
    this.playTone(110, 0.25, 'sawtooth', 0.1);
  }

  playLevelClear(): void {
    this.playTone(440, 0.12, 'sine', 0.09);
    setTimeout(() => this.playTone(554, 0.12, 'sine', 0.09), 100);
    setTimeout(() => this.playTone(659, 0.22, 'sine', 0.09), 200);
  }
}
