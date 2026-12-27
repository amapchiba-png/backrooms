export interface PlaylistTrack {
  id: string;
  name: string;
  objectUrl: string;
}

type PlaylistListener = () => void;

/**
 * レベル固有BGM（レベル滞在中は消せない）＋ ヘッドホン用音楽プレイリスト（headphoneRatio : 1 で再生）
 */
export class MusicPlaylist {
  tracks: PlaylistTrack[] = [];
  currentIndex = 0;
  headphonesWorn = false;
  isPlayingHeadphoneTrack = false;

  private masterVolume = 0.85;
  private headphoneRatio = 9; // default 9:1
  private activeLevelId: string | null = null;

  private readonly audioEl: HTMLAudioElement;
  private levelCtx: AudioContext | null = null;
  private levelGain: GainNode | null = null;
  private levelOscs: OscillatorNode[] = [];
  private readonly listeners = new Set<PlaylistListener>();

  constructor() {
    this.audioEl = new Audio();
    this.audioEl.addEventListener('ended', () => {
      if (this.headphonesWorn && this.tracks.length > 0) {
        this.next();
      }
    });
  }

  onChange(listener: PlaylistListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const l of this.listeners) l();
  }

  /**
   * 音量とヘッドホン比率（headphoneRatio : 1）を適用する
   */
  setAudioMix(masterVolume: number, headphoneRatio: number): void {
    this.masterVolume = Math.max(0, Math.min(1, masterVolume));
    this.headphoneRatio = Math.max(1, Math.min(10, Math.round(headphoneRatio)));
    this.applyGains();
  }

  /**
   * 現在のゲーム音（レベルBGM・SE）の比率係数を返す
   * ヘッドホンで音楽を流している時は 1 / (ratio + 1) （9:1なら 0.1）
   */
  getGameAudioFactor(): number {
    if (this.headphonesWorn && this.isPlayingHeadphoneTrack) {
      return 1 / (this.headphoneRatio + 1);
    }
    return 1.0;
  }

  private applyGains(): void {
    const headphoneActive = this.headphonesWorn && this.isPlayingHeadphoneTrack;
    const hpShare = headphoneActive ? this.headphoneRatio / (this.headphoneRatio + 1) : 0;
    const levelShare = headphoneActive ? 1 / (this.headphoneRatio + 1) : 1.0;

    this.audioEl.volume = Math.max(0, Math.min(1, this.masterVolume * hpShare));

    if (this.levelGain && this.levelCtx) {
      // レベル固有音楽は滞在中は絶対に 0 にならない（最小限の環境音を保つ）
      const targetGain = Math.max(0.012, this.masterVolume * 0.13 * levelShare);
      this.levelGain.gain.setTargetAtTime(targetGain, this.levelCtx.currentTime, 0.08);
    }
  }

  /**
   * レベル固有の音楽を開始する（そのレベルにいる間は消せない）
   */
  startLevelMusic(levelId: string): void {
    if (this.activeLevelId === levelId && this.levelOscs.length > 0) {
      this.applyGains();
      return;
    }
    this.stopLevelMusic();
    this.activeLevelId = levelId;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!this.levelCtx) {
      this.levelCtx = new AudioCtx();
    }
    if (this.levelCtx.state === 'suspended') {
      void this.levelCtx.resume();
    }

    const gain = this.levelCtx.createGain();
    gain.gain.value = 0.08;
    gain.connect(this.levelCtx.destination);
    this.levelGain = gain;

    const profile = this.getLevelSoundProfile(levelId);
    profile.freqs.forEach((f, idx) => {
      const osc = this.levelCtx!.createOscillator();
      const filter = this.levelCtx!.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = profile.cutoff;
      osc.type = profile.types[idx % profile.types.length];
      osc.frequency.value = f;
      osc.connect(filter);
      filter.connect(gain);
      osc.start();
      this.levelOscs.push(osc);
    });

    this.applyGains();
  }

  stopLevelMusic(): void {
    this.activeLevelId = null;
    for (const osc of this.levelOscs) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Ignore
      }
    }
    this.levelOscs = [];
  }

  private getLevelSoundProfile(levelId: string): {
    freqs: number[];
    types: OscillatorType[];
    cutoff: number;
  } {
    if (levelId === 'level-0') {
      // Classic buzzing fluorescent hum
      return { freqs: [60, 120, 180.5], types: ['sawtooth', 'sine', 'triangle'], cutoff: 260 };
    }
    if (levelId === 'level-37' || levelId === 'level-974') {
      // Serene Poolrooms / Safe oasis harmonic chord
      return { freqs: [174.6, 220, 261.6], types: ['sine', 'sine', 'triangle'], cutoff: 620 };
    }
    if (levelId === 'level-11') {
      // Endless City distant wind & hum
      return { freqs: [82.4, 123.5, 164.8], types: ['triangle', 'sine', 'sine'], cutoff: 380 };
    }
    if (levelId === 'level-6' || levelId === 'level-94' || levelId === 'level-666') {
      // Deep oppressive dark drone
      return { freqs: [38, 57, 76.5], types: ['sawtooth', 'triangle', 'sine'], cutoff: 180 };
    }
    if (levelId === 'level-3999' || levelId === 'level-399' || levelId === 'level-40') {
      // Bright arcade synth pad
      return { freqs: [196, 246.9, 293.7], types: ['triangle', 'sine', 'sine'], cutoff: 760 };
    }
    return { freqs: [52, 78, 104.5], types: ['triangle', 'sine', 'sine'], cutoff: 300 };
  }

  addFiles(files: FileList | File[]): void {
    for (const file of Array.from(files)) {
      const url = URL.createObjectURL(file);
      this.tracks.push({
        id: `hp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        objectUrl: url,
      });
    }
    // If headphones are already worn and nothing was playing, auto-start newly added track
    if (this.headphonesWorn && !this.isPlayingHeadphoneTrack && this.tracks.length > 0) {
      this.playIndex(this.tracks.length - 1);
      return;
    }
    this.emit();
  }

  moveTrack(index: number, delta: -1 | 1): void {
    const target = index + delta;
    if (target < 0 || target >= this.tracks.length) return;
    const [moved] = this.tracks.splice(index, 1);
    this.tracks.splice(target, 0, moved);

    if (this.currentIndex === index) {
      this.currentIndex = target;
    } else if (this.currentIndex === target) {
      this.currentIndex = index;
    }
    this.emit();
  }

  removeTrack(index: number): void {
    if (index < 0 || index >= this.tracks.length) return;
    const [removed] = this.tracks.splice(index, 1);
    URL.revokeObjectURL(removed.objectUrl);

    if (this.tracks.length === 0) {
      this.audioEl.pause();
      this.isPlayingHeadphoneTrack = false;
      this.currentIndex = 0;
      this.applyGains();
    } else if (this.currentIndex >= this.tracks.length) {
      this.currentIndex = this.tracks.length - 1;
      if (this.headphonesWorn && this.isPlayingHeadphoneTrack) {
        this.playIndex(this.currentIndex);
      }
    } else if (this.currentIndex === index && this.headphonesWorn && this.isPlayingHeadphoneTrack) {
      this.playIndex(this.currentIndex);
    }
    this.emit();
  }

  wearHeadphones(): void {
    this.headphonesWorn = true;
    if (this.tracks.length > 0) {
      this.playIndex(this.currentIndex);
    } else {
      this.applyGains();
      this.emit();
    }
  }

  /**
   * ヘッドホンを外すと音楽が止まり、レベル固有音楽が元の音量に戻る
   */
  removeHeadphones(): void {
    this.headphonesWorn = false;
    this.isPlayingHeadphoneTrack = false;
    this.audioEl.pause();
    this.applyGains();
    this.emit();
  }

  playIndex(index: number): void {
    if (this.tracks.length === 0) return;
    this.currentIndex = ((index % this.tracks.length) + this.tracks.length) % this.tracks.length;
    const track = this.tracks[this.currentIndex];
    this.headphonesWorn = true;
    this.isPlayingHeadphoneTrack = true;
    this.audioEl.src = track.objectUrl;
    this.applyGains();
    void this.audioEl.play().catch(() => {
      this.isPlayingHeadphoneTrack = false;
      this.applyGains();
      this.emit();
    });
    this.emit();
  }

  next(): void {
    if (this.tracks.length === 0) return;
    this.playIndex(this.currentIndex + 1);
  }

  prev(): void {
    if (this.tracks.length === 0) return;
    this.playIndex(this.currentIndex - 1);
  }
}
