export interface PlaylistTrack {
  id: string;
  name: string;
  kind: 'builtin' | 'file';
  builtinPreset?: 'lobby_hum' | 'deep_drone' | 'poolrooms_ambient';
  objectUrl?: string;
}

type PlaylistListener = () => void;

export class MusicPlaylist {
  tracks: PlaylistTrack[] = [
    {
      id: 'builtin_lobby',
      name: '🎵 Level 0: Fluorescent Hum（内蔵）',
      kind: 'builtin',
      builtinPreset: 'lobby_hum',
    },
    {
      id: 'builtin_drone',
      name: '🎵 Deep Hallways: Dark Drone（内蔵）',
      kind: 'builtin',
      builtinPreset: 'deep_drone',
    },
    {
      id: 'builtin_pool',
      name: '🎵 Level 37: Poolrooms Echo（内蔵）',
      kind: 'builtin',
      builtinPreset: 'poolrooms_ambient',
    },
  ];

  currentIndex = 0;
  isPlaying = false;

  private volume = 0.45;
  private audioEl: HTMLAudioElement;
  private synthCtx: AudioContext | null = null;
  private synthGain: GainNode | null = null;
  private synthOscs: OscillatorNode[] = [];
  private readonly listeners = new Set<PlaylistListener>();

  constructor() {
    this.audioEl = new Audio();
    this.audioEl.addEventListener('ended', () => {
      this.next();
    });
  }

  onChange(listener: PlaylistListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const l of this.listeners) l();
  }

  setEffectiveVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.audioEl.volume = this.volume;
    if (this.synthGain && this.synthCtx) {
      this.synthGain.gain.setTargetAtTime(this.volume * 0.14, this.synthCtx.currentTime, 0.05);
    }
  }

  addFiles(files: FileList | File[]): void {
    const arr = Array.from(files);
    for (const file of arr) {
      const url = URL.createObjectURL(file);
      this.tracks.push({
        id: `file_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        name: `📁 ${file.name}`,
        kind: 'file',
        objectUrl: url,
      });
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
    if (removed.objectUrl) {
      URL.revokeObjectURL(removed.objectUrl);
    }
    if (this.tracks.length === 0) {
      this.stop();
      this.currentIndex = 0;
    } else if (this.currentIndex >= this.tracks.length) {
      this.currentIndex = this.tracks.length - 1;
      if (this.isPlaying) this.playIndex(this.currentIndex);
    } else if (this.currentIndex === index && this.isPlaying) {
      this.playIndex(this.currentIndex);
    }
    this.emit();
  }

  playIndex(index: number): void {
    if (this.tracks.length === 0) return;
    this.currentIndex = ((index % this.tracks.length) + this.tracks.length) % this.tracks.length;
    this.stopSources();

    const track = this.tracks[this.currentIndex];
    this.isPlaying = true;

    if (track.kind === 'file' && track.objectUrl) {
      this.audioEl.src = track.objectUrl;
      this.audioEl.volume = this.volume;
      void this.audioEl.play().catch(() => {
        this.isPlaying = false;
        this.emit();
      });
    } else {
      this.startBuiltinSynth(track.builtinPreset ?? 'lobby_hum');
    }
    this.emit();
  }

  togglePlay(): void {
    if (this.isPlaying) {
      this.stop();
    } else {
      this.playIndex(this.currentIndex);
    }
  }

  next(): void {
    if (this.tracks.length === 0) return;
    this.playIndex(this.currentIndex + 1);
  }

  prev(): void {
    if (this.tracks.length === 0) return;
    this.playIndex(this.currentIndex - 1);
  }

  stop(): void {
    this.isPlaying = false;
    this.stopSources();
    this.emit();
  }

  private stopSources(): void {
    this.audioEl.pause();
    for (const osc of this.synthOscs) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Ignore
      }
    }
    this.synthOscs = [];
  }

  private startBuiltinSynth(preset: 'lobby_hum' | 'deep_drone' | 'poolrooms_ambient'): void {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!this.synthCtx) {
      this.synthCtx = new AudioCtx();
    }
    if (this.synthCtx.state === 'suspended') {
      void this.synthCtx.resume();
    }

    const gain = this.synthCtx.createGain();
    gain.gain.value = this.volume * 0.14;
    gain.connect(this.synthCtx.destination);
    this.synthGain = gain;

    const freqs =
      preset === 'lobby_hum'
        ? [60, 120, 180.4]
        : preset === 'deep_drone'
          ? [46, 69, 92.5]
          : [174.6, 220, 261.6];
    const types: OscillatorType[] =
      preset === 'poolrooms_ambient' ? ['sine', 'sine', 'triangle'] : ['sawtooth', 'sine', 'triangle'];

    freqs.forEach((f, idx) => {
      const osc = this.synthCtx!.createOscillator();
      const filter = this.synthCtx!.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = preset === 'poolrooms_ambient' ? 650 : 280;
      osc.type = types[idx % types.length];
      osc.frequency.value = f;
      osc.connect(filter);
      filter.connect(gain);
      osc.start();
      this.synthOscs.push(osc);
    });
  }
}
