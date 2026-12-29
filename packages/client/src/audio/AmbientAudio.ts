export class AmbientAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volumeScale = 0.75;
  private staticGain: GainNode | null = null;
  private staticStarted = false;
  private noiseBuffer: AudioBuffer | null = null;

  setVolume(vol: number): void {
    this.volumeScale = Math.max(0, Math.min(1, vol));
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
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
      const src = this.ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(this.ctx);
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
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playFilteredNoise(
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    gainPeak: number,
    q = 1.0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freqStart, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

    const g = ctx.createGain();
    const peak = Math.max(0.0001, gainPeak * this.volumeScale);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + Math.min(0.04, duration * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(now, Math.random() * 0.5, duration + 0.02);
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

  playJump(boosted = false): void {
    this.playTone(boosted ? 260 : 195, 0.08, 'triangle', 0.075);
    setTimeout(() => this.playTone(boosted ? 460 : 320, 0.11, 'sine', 0.06), 45);
  }

  playFlashlightClick(): void {
    this.playFilteredNoise(0.045, 'highpass', 2400, 1200, 0.14, 1.5);
    this.playTone(1050, 0.035, 'square', 0.045);
  }

  /** 三菱製エレベーター風の澄んだ電子ベル音を鳴らすヘルパー（倍音＋上品な余韻） */
  private playMitsubishiBellNote(freq: number, duration: number, gainPeak: number, delaySec = 0): void {
    if (this.muted || this.volumeScale <= 0.001) return;
    this.ensureContext();
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delaySec;

    // 基音（サイン波）＋透明感を出す2倍音・3倍音
    const harmonics: Array<[number, number, number]> = [
      [1, gainPeak, duration],
      [2, gainPeak * 0.24, duration * 0.62],
      [3, gainPeak * 0.08, duration * 0.35],
    ];
    for (const [mul, gPeak, dur] of harmonics) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * mul, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(gPeak * this.volumeScale, t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    }
  }

  /** 三菱製エレベーターの滑らかなVVVFインバーター制御ドアモーター音（約1.85秒） */
  private playMitsubishiInverterSweep(closing: boolean, delaySec = 0): void {
    if (this.muted || this.volumeScale <= 0.001) return;
    this.ensureContext();
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delaySec;

    // 静かで上品に加減速するインバーター音（ウィィーーン…スッ）
    const osc = this.ctx.createOscillator();
    const sub = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    sub.type = 'triangle';

    const fStart = closing ? 260 : 240;
    const fPeak = closing ? 465 : 495;
    const fEnd = closing ? 185 : 210;

    osc.frequency.setValueAtTime(fStart, t0);
    osc.frequency.linearRampToValueAtTime(fPeak, t0 + 0.55);
    osc.frequency.setValueAtTime(fPeak, t0 + 1.15);
    osc.frequency.linearRampToValueAtTime(fEnd, t0 + 1.72);

    sub.frequency.setValueAtTime(fStart * 0.5, t0);
    sub.frequency.linearRampToValueAtTime(fPeak * 0.5, t0 + 0.55);
    sub.frequency.setValueAtTime(fPeak * 0.5, t0 + 1.15);
    sub.frequency.linearRampToValueAtTime(fEnd * 0.5, t0 + 1.72);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(0.042 * this.volumeScale, t0 + 0.18);
    gain.gain.setValueAtTime(0.036 * this.volumeScale, t0 + 1.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.76);

    osc.connect(gain);
    sub.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    sub.start(t0);
    osc.stop(t0 + 1.8);
    sub.stop(t0 + 1.8);
  }

  /** 三菱製エレベーター風の女性アナウンス音声（アクシーズ／ネクスキューブ風の上品で落ち着いた日本語アナウンス） */
  speakElevatorAnnouncement(text: string, delayMs = 0): void {
    if (this.muted || this.volumeScale <= 0.02) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const speakNow = () => {
      if (this.muted || this.volumeScale <= 0.02) return;
      try {
        const synth = window.speechSynthesis;
        if (synth.paused) synth.resume();
        const voices =
          this.cachedJaVoices.length > 0
            ? this.cachedJaVoices
            : synth.getVoices().filter((v) => v.lang && v.lang.toLowerCase().startsWith('ja'));
        const isMobile = this.isMobileDevice();
        const safeVoices = isMobile ? voices.filter((v) => v.localService) : voices;
        // 三菱製エレベーターの澄んだ女性アナウンスに近い日本語女性音声を優先選択
        const preferredFemaleRe = /(nanami|kyoko|haruka|ayumi|sayaka|o-ren|google 日本語|female|woman)/i;
        const chosenVoice =
          safeVoices.find((v) => preferredFemaleRe.test(v.name)) ??
          (safeVoices.length > 0 ? safeVoices[0] : null);

        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'ja-JP';
        utter.volume = Math.max(0.12, Math.min(1, this.volumeScale * 0.96));
        // 上品で聞き取りやすい三菱エレベーター風の落ち着いた音程・速度
        utter.pitch = isMobile ? 1.1 : 1.12;
        utter.rate = isMobile ? 0.96 : 0.93;
        if (chosenVoice) {
          utter.voice = chosenVoice;
        }
        this.activeUtterances.push(utter);
        const removeRef = () => {
          const pos = this.activeUtterances.indexOf(utter);
          if (pos !== -1) this.activeUtterances.splice(pos, 1);
        };
        utter.onstart = () => {
          this.voiceUnlocked = true;
        };
        utter.onend = removeRef;
        utter.onerror = removeRef;
        synth.speak(utter);
      } catch {
        // Ignore unsupported speechSynthesis environments
      }
    };
    if (delayMs > 0) {
      window.setTimeout(speakNow, delayMs);
    } else {
      speakNow();
    }
  }

  /** 三菱製エレベーターの到着チャイム＋アナウンス音声 */
  playElevatorArrival(floorLabel?: string): void {
    this.playElevatorChime();
    const msg = floorLabel
      ? `${floorLabel}に、到着しました。ドアが開きます。`
      : '到着しました。ドアが開きます。';
    this.speakElevatorAnnouncement(msg, 460);
  }

  /** 三菱製エレベーターの電動スライド扉音（到着チャイム／閉扉確認音＋インバーター静音モーター＋三菱風アナウンス音声＋ソフト着床音） */
  playElevatorDoor(closing: boolean, announcement?: string): void {
    if (!closing) {
      // 開扉時：三菱製の澄んだ到着チャイム「ポーン・ポーーーン♪」＋三菱風開扉アナウンス
      this.playElevatorChime();
      this.speakElevatorAnnouncement(announcement ?? 'ドアが開きます。', 440);
    } else {
      // 閉扉時：三菱製の戸閉め確認電子音「ピッ♪」＋三菱風閉扉アナウンス
      this.playMitsubishiBellNote(1046.5, 0.16, 0.085, 0);
      this.speakElevatorAnnouncement(announcement ?? 'ドアが閉まります。ご注意ください。', 180);
    }

    // 滑らかなVVVFインバーター制御ドアモーター音＋静かなレールの滑り音
    this.playMitsubishiInverterSweep(closing, 0.08);
    this.playFilteredNoise(1.75, 'bandpass', closing ? 620 : 520, closing ? 320 : 680, 0.065, 2.4);

    // 閉まりきり / 開ききりの三菱らしい柔らかいソフトストップ音「コトッ／トンッ」
    setTimeout(() => {
      this.playFilteredNoise(0.11, 'lowpass', 380, 95, 0.14, 0.9);
      this.playTone(closing ? 96 : 118, 0.11, 'sine', 0.075);
    }, 1780);
  }

  /** 三菱製エレベーターの到着・解錠チャイム（澄んだ「ポーン・ポーーーン♪」E5→C5電子ベル） */
  playElevatorChime(): void {
    this.playMitsubishiBellNote(659.25, 0.65, 0.125, 0);
    this.playMitsubishiBellNote(523.25, 1.15, 0.13, 0.27);
  }

  /** 避難部屋（シェルター）の重い金属扉の開閉音 */
  playShelterDoor(closing: boolean): void {
    this.playFilteredNoise(1.2, 'bandpass', closing ? 580 : 420, closing ? 260 : 620, 0.15, 1.4);
    this.playTone(closing ? 160 : 140, 0.9, 'triangle', 0.04);
    setTimeout(() => {
      // 重いラッチが掛かるガシャン音
      this.playFilteredNoise(0.16, 'lowpass', 720, 140, 0.24, 0.9);
      this.playTone(closing ? 95 : 130, 0.14, 'square', 0.06);
    }, 1150);
  }

  /** 鍵を拾った時の金属ジャラッ＆キラッ音 */
  playKeyPickup(): void {
    this.playTone(1760, 0.08, 'sine', 0.08);
    setTimeout(() => this.playTone(2349, 0.1, 'sine', 0.08), 55);
    setTimeout(() => this.playTone(3136, 0.14, 'triangle', 0.07), 110);
    this.playFilteredNoise(0.12, 'highpass', 3600, 2200, 0.09, 2.0);
  }

  /** 鍵穴に鍵を差し込んで回すガチャッ音 */
  playKeyInsert(): void {
    this.playFilteredNoise(0.09, 'bandpass', 2200, 1400, 0.15, 2.2);
    this.playTone(920, 0.06, 'square', 0.05);
    setTimeout(() => {
      this.playFilteredNoise(0.11, 'bandpass', 1500, 900, 0.17, 1.6);
      this.playTone(540, 0.09, 'triangle', 0.08);
    }, 130);
  }

  /** 重い扉の解錠音 */
  playDoorUnlock(): void {
    this.playKeyInsert();
    setTimeout(() => {
      this.playFilteredNoise(0.35, 'lowpass', 620, 140, 0.22, 1.0);
      this.playTone(130, 0.28, 'triangle', 0.1);
      this.playElevatorChime();
    }, 240);
  }

  /** 施錠・ハズレ扉のガタガタッ音 */
  playDoorLocked(): void {
    this.playFilteredNoise(0.08, 'bandpass', 600, 240, 0.18, 1.4);
    this.playTone(125, 0.07, 'square', 0.06);
    setTimeout(() => {
      this.playFilteredNoise(0.09, 'bandpass', 540, 200, 0.18, 1.4);
      this.playTone(108, 0.08, 'square', 0.06);
    }, 110);
  }

  /** 段ボール箱を開けるバリバリ音 */
  playCardboardOpen(): void {
    this.playFilteredNoise(0.24, 'bandpass', 1400, 680, 0.18, 1.1);
    setTimeout(() => {
      this.playFilteredNoise(0.18, 'bandpass', 1800, 950, 0.14, 1.2);
    }, 120);
  }

  /** 歩行・ダッシュ時の自然な足音 */
  playFootstep(sprinting: boolean): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const pitch = (sprinting ? 210 : 175) + (Math.random() - 0.5) * 35;
    this.playFilteredNoise(
      sprinting ? 0.07 : 0.085,
      'lowpass',
      sprinting ? 620 : 420,
      110,
      sprinting ? 0.12 : 0.075,
      0.8,
    );
    this.playTone(pitch, 0.045, 'sine', sprinting ? 0.035 : 0.022);
  }

  /** コイン獲得・投入時のチャリン音 */
  playCoin(): void {
    this.playTone(1568, 0.08, 'sine', 0.08);
    setTimeout(() => this.playTone(2093, 0.16, 'sine', 0.08), 65);
  }

  playAxolotlRescue(): void {
    this.playTone(523, 0.12, 'triangle', 0.1);
    setTimeout(() => this.playTone(659, 0.12, 'triangle', 0.1), 90);
    setTimeout(() => this.playTone(1046, 0.25, 'triangle', 0.1), 180);
  }

  playDanger(): void {
    this.playTone(110, 0.25, 'sawtooth', 0.1);
  }

  /** 日本語の略語・特殊発音・ネットスラング・数字表記を自然な読み上げ用テキストへ整える */
  private normalizeJapaneseSpeechText(raw: string): string {
    return raw
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
      .replace(/BACKROOMS1000/gi, 'バックルームズ、せん')
      .replace(/BACKROOMS/gi, 'バックルームズ')
      .replace(/THE LOBBY/gi, 'ザ ロビー')
      .replace(/LEVEL\s*0\b/gi, 'レベルゼロ')
      .replace(/LEVEL\s*(\d+)/gi, 'レベル$1')
      .replace(/3999/g, 'さんきゅうきゅうきゅう')
      .replace(/特料/g, 'とくりょう')
      .replace(/パスポ/g, 'ぱすぽ')
      .replace(/エレベ/g, 'えれべ')
      .replace(/メディキット/g, 'めでぃきっと')
      .replace(/エネバー/g, 'えねばー')
      .replace(/アーモンド水/g, 'あーもんどすい')
      .replace(/猫ぬい/g, 'ねこぬい')
      .replace(/犬ぬい/g, 'いぬぬい')
      .replace(/イルカぬい/g, 'いるかぬい')
      .replace(/ワニぬい/g, 'わにぬい')
      .replace(/ライオンぬい/g, 'らいおんぬい')
      .replace(/鳥ぬい/g, 'とりぬい')
      .replace(/カワウソぬい/g, 'かわうそぬい')
      .replace(/りょ(?=[！!。、\s]|$)/g, 'りょっ')
      .replace(/草(?=[！!。、wｗ\s]|$)/g, 'くさっ')
      .replace(/何パー/g, 'なんパー')
      .replace(/(\d+)パー/g, '$1パーセント')
      .replace(/(\d+)\s*[×x]\s*(\d+)/g, '$1かける$2')
      .replace(/(\d+)\s*\/\s*(\d+)/g, '$2ぶんの$1')
      .replace(/POV/gi, 'ピーオーブイ')
      .replace(/[ｗw]+(?=$|[、。！？\s」』])/g, '、ふふっ')
      .replace(/…+/g, '、')
      .replace(/「|」|『|』|（[^）]*）|\([^)]*\)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /** 無線機（トランシーバー）の軽い発信音＋日本語音声合成で探索員の声を再生（音程・抑揚・特殊発音対応） */
  speakRadioLine(
    speaker: string,
    text: string,
    tone: 'normal' | 'alert' | 'item' = 'normal',
    opts?: {
      interrupt?: boolean;
      onEnd?: () => void;
      emotion?: 'normal' | 'question' | 'scared' | 'excited' | 'calm' | 'alert';
      personality?: 'calm' | 'scared' | 'slang' | 'hot' | 'curious';
      /** キューに新しい会話が溜まっている時の早口ブースト */
      rateBoost?: number;
    },
  ): void {
    const finishOnce = (() => {
      let called = false;
      return () => {
        if (called) return;
        called = true;
        opts?.onEnd?.();
      };
    })();

    if (this.muted || this.volumeScale <= 0.02) {
      return;
    }
    // 無線機の「ピッ・ザッ」発信音（AudioContextが既に起動済みなら鳴る）
    if (this.ctx && this.ctx.state === 'running') {
      this.playTone(tone === 'alert' ? 1280 : 980, 0.045, 'square', 0.028);
      this.playFilteredNoise(0.06, 'bandpass', 2400, 1600, 0.045, 2.0);
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      if (opts?.interrupt) {
        // 別の話へ乗り移る・緊急割り込み時は前の話し合いを止めて即座に切り替える
        synth.cancel();
      } else if (synth.paused) {
        synth.resume();
      }

      const normalized = this.normalizeJapaneseSpeechText(text);
      if (!normalized) {
        finishOnce();
        return;
      }

      // 待機が2件以上（早口モード）の時はフレーズ分割の無音ポーズを省いて一気にテンポよく読む！
      const isFastCatchup = (opts?.rateBoost ?? 0) >= 0.4;
      const rawChunks = isFastCatchup
        ? [normalized]
        : normalized
            .split(/(?<=[。！？!?])/)
            .map((c) => c.trim())
            .filter((c) => c.length > 0);
      const chunks = rawChunks.length > 0 ? rawChunks : [normalized];

      const baseSpeaker = speaker.startsWith('Hazmat-1')
        ? 1
        : speaker.startsWith('Hazmat-2')
          ? 2
          : 3;
      let basePitch = baseSpeaker === 1 ? 0.84 : baseSpeaker === 2 ? 1.24 : 1.02;
      let baseRate = (baseSpeaker === 1 ? 1.08 : baseSpeaker === 2 ? 1.14 : 1.11) + (opts?.rateBoost ?? 0);

      // 性格による声の音程・テンポ差
      if (opts?.personality === 'scared') {
        basePitch += 0.12;
        baseRate += 0.08;
      } else if (opts?.personality === 'hot') {
        basePitch += 0.06;
        baseRate += 0.1;
      } else if (opts?.personality === 'slang') {
        basePitch += 0.08;
        baseRate += 0.07;
      } else if (opts?.personality === 'calm') {
        basePitch -= 0.07;
        baseRate -= 0.05;
      } else if (opts?.personality === 'curious') {
        basePitch += 0.05;
      }

      // 感情による全体シフト
      const emo = opts?.emotion ?? (tone === 'alert' ? 'alert' : 'normal');
      if (emo === 'alert' || emo === 'scared') {
        basePitch += 0.12;
        baseRate += 0.12;
      } else if (emo === 'question') {
        basePitch += 0.07;
        baseRate += 0.03;
      } else if (emo === 'excited') {
        basePitch += 0.08;
        baseRate += 0.1;
      } else if (emo === 'calm') {
        basePitch -= 0.05;
        baseRate -= 0.04;
      }

      const voices =
        this.cachedJaVoices.length > 0
          ? this.cachedJaVoices
          : synth.getVoices().filter((v) => v.lang && v.lang.toLowerCase().startsWith('ja'));
      const isMobile = this.isMobileDevice();
      // モバイルでは localService の日本語音声のみ安全に指定し、なければ lang='ja-JP' に任せる（無音バグ回避！）
      const safeVoices = isMobile ? voices.filter((v) => v.localService) : voices;
      const chosenVoice = safeVoices.length > 0 ? safeVoices[(baseSpeaker - 1) % safeVoices.length] : null;

      // モバイルでは複数分割すると2つ目以降が止まる端末があるため1発で確実に再生する
      const finalChunks = isMobile ? [normalized] : chunks;

      finalChunks.forEach((chunk, idx) => {
        const utter = new SpeechSynthesisUtterance(chunk);
        utter.lang = 'ja-JP';
        utter.volume = Math.max(0.05, Math.min(1, this.volumeScale * 0.92));

        let p = basePitch;
        let r = baseRate;
        if (/[？?]/.test(chunk)) {
          p += 0.15;
          r += 0.03;
        } else if (/[！!]/.test(chunk)) {
          p += 0.09;
          r += 0.08;
        } else if (/^(うう|ふぅ|くっ|あー)/.test(chunk)) {
          p -= 0.1;
          r -= 0.09;
        } else if (/〜|ー/.test(chunk)) {
          r -= 0.05;
        }

        // モバイルでは極端なピッチ・レートで無音になる機種があるため安全な範囲へクランプ
        utter.pitch = isMobile
          ? Math.max(0.8, Math.min(1.38, p))
          : Math.max(0.62, Math.min(1.65, p));
        utter.rate = isMobile
          ? Math.max(0.92, Math.min(1.55, r))
          : Math.max(0.85, Math.min(2.05, r));
        if (chosenVoice) {
          utter.voice = chosenVoice;
        }

        // GCによる途中消滅を防止するため参照を保持
        this.activeUtterances.push(utter);
        let started = false;
        const removeRef = () => {
          const pos = this.activeUtterances.indexOf(utter);
          if (pos !== -1) this.activeUtterances.splice(pos, 1);
        };
        utter.onstart = () => {
          started = true;
          this.voiceUnlocked = true;
        };
        utter.onend = () => {
          removeRef();
          if (idx === finalChunks.length - 1) finishOnce();
        };
        utter.onerror = () => {
          removeRef();
          if (idx === finalChunks.length - 1) finishOnce();
        };
        synth.speak(utter);

        // モバイルでOSのTTSが400ms経っても開始しなかった場合、フォールバックの無線トーク音を鳴らす
        if (isMobile && idx === 0) {
          window.setTimeout(() => {
            if (!started) {
              this.playRadioVoiceFallback(baseSpeaker, chunk.length, emo);
            }
          }, 420);
        }
      });
    } catch {
      // Ignore speech synthesis errors on unsupported environments
    }
  }

  private voiceUnlocked = false;
  private cachedJaVoices: SpeechSynthesisVoice[] = [];
  /** Chrome/Safari の GC バグで SpeechSynthesisUtterance が途中消滅するのを防ぐ参照保持配列 */
  private activeUtterances: SpeechSynthesisUtterance[] = [];

  private isMobileDevice(): boolean {
    if (typeof navigator === 'undefined') return false;
    return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  }

  /** スマホ（iOS Safari / Android Chrome）の音声合成ロックをユーザータップ内で確実に解除する */
  unlockRadioVoice(sampleLine?: string): void {
    this.ensureContext();
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!sampleLine && this.voiceUnlocked) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      const loadVoices = () => {
        const list = synth.getVoices();
        if (list.length > 0) {
          this.cachedJaVoices = list.filter((v) => v.lang && v.lang.toLowerCase().startsWith('ja'));
        }
      };
      loadVoices();
      if ('onvoiceschanged' in synth) {
        synth.onvoiceschanged = loadVoices;
      }
      if (synth.paused) synth.resume();
      if (sampleLine) {
        synth.cancel();
      }
      // 空文字・volume=0 だと iOS/Android でアンロックされないため、実文字＋非ゼロ音量で発火する
      const u = new SpeechSynthesisUtterance(sampleLine ?? 'あ');
      u.lang = 'ja-JP';
      u.volume = sampleLine ? Math.max(0.25, Math.min(1, this.volumeScale * 0.9)) : 0.01;
      u.rate = sampleLine ? 1.12 : 2.0;
      const localJa = this.cachedJaVoices.find((v) => v.localService);
      if (localJa) u.voice = localJa;
      this.activeUtterances.push(u);
      const cleanup = () => {
        const idx = this.activeUtterances.indexOf(u);
        if (idx !== -1) this.activeUtterances.splice(idx, 1);
      };
      u.onstart = () => {
        this.voiceUnlocked = true;
      };
      u.onend = cleanup;
      u.onerror = cleanup;
      synth.speak(u);
      if (sampleLine) {
        this.voiceUnlocked = true;
      }
    } catch {
      // Ignore unsupported environments
    }
  }

  /** モバイル等でOSのTTSが鳴らない場合のフォールバック：3人それぞれの声色高さで喋る無線トーク音 */
  private playRadioVoiceFallback(baseSpeaker: number, textLen: number, emotion: string): void {
    if (this.muted || this.volumeScale <= 0.02) return;
    if (!this.ctx || this.ctx.state !== 'running') return;
    const baseFreq = baseSpeaker === 1 ? 260 : baseSpeaker === 2 ? 410 : 330;
    const syllables = Math.max(3, Math.min(12, Math.ceil(textLen / 3)));
    for (let i = 0; i < syllables; i++) {
      const delayMs = i * 95;
      const pitchShift =
        emotion === 'question' && i === syllables - 1
          ? 1.25
          : emotion === 'alert' || emotion === 'scared'
            ? 1.15 + (i % 2) * 0.1
            : 0.94 + ((i * 37) % 10) * 0.02;
      window.setTimeout(() => {
        if (this.muted) return;
        this.playTone(baseFreq * pitchShift, 0.065, 'triangle', 0.045);
      }, delayMs);
    }
  }

  isRadioSpeaking(): boolean {
    if (this.muted || this.volumeScale <= 0.02) return false;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
    try {
      return window.speechSynthesis.speaking || window.speechSynthesis.pending;
    } catch {
      return false;
    }
  }

  stopRadioVoice(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  playLevelClear(): void {
    this.playTone(440, 0.12, 'sine', 0.09);
    setTimeout(() => this.playTone(554, 0.12, 'sine', 0.09), 100);
    setTimeout(() => this.playTone(659, 0.22, 'sine', 0.09), 200);
  }
}
