export type LevelHintMode = 'full' | 'compact' | 'hidden';
export type EnemyAppearanceMode = 'escape' | 'classic';
export type PlushTextureMode = 'normal' | 'realistic' | 'legacy';

export interface GameSettings {
  iconScale: number; // 0.5 to 1.4
  levelInfoScale: number; // 0.5 to 1.4
  hintMode: LevelHintMode;
  enemyAppearance: EnemyAppearanceMode;
  plushTextureMode: PlushTextureMode;
  itemBgWhite: boolean;
  motionSicknessMode: boolean;
  masterVolume: number; // 0 to 1
  sfxVolume: number; // 0 to 1
  /** ヘッドホンの音楽：ゲーム音 = headphoneRatio : 1 (1〜10、デフォルト9で9:1) */
  headphoneRatio: number;
}

const SETTINGS_STORAGE_KEY = 'backrooms_settings_v1';

const DEFAULT_SETTINGS: GameSettings = {
  iconScale: 1.0,
  levelInfoScale: 1.0,
  hintMode: 'full',
  enemyAppearance: 'escape',
  plushTextureMode: 'normal',
  itemBgWhite: false,
  motionSicknessMode: false,
  masterVolume: 0.85,
  sfxVolume: 0.8,
  headphoneRatio: 9,
};

type SettingsListener = (settings: GameSettings) => void;

export class SettingsManager {
  private settings: GameSettings = { ...DEFAULT_SETTINGS };
  private readonly listeners = new Set<SettingsListener>();

  constructor() {
    this.load();
    this.applyCssVars();
  }

  get current(): GameSettings {
    return { ...this.settings };
  }

  onChange(listener: SettingsListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  update(patch: Partial<GameSettings>): void {
    this.settings = {
      ...this.settings,
      ...patch,
    };
    this.settings.iconScale = Math.max(0.5, Math.min(1.4, this.settings.iconScale));
    this.settings.levelInfoScale = Math.max(0.5, Math.min(1.4, this.settings.levelInfoScale));
    this.settings.masterVolume = Math.max(0, Math.min(1, this.settings.masterVolume));
    this.settings.sfxVolume = Math.max(0, Math.min(1, this.settings.sfxVolume));
    this.settings.headphoneRatio = Math.max(1, Math.min(10, Math.round(this.settings.headphoneRatio)));

    this.applyCssVars();
    this.save();
    for (const listener of this.listeners) {
      listener(this.current);
    }
  }

  private applyCssVars(): void {
    document.documentElement.style.setProperty('--icon-scale', String(this.settings.iconScale));
    document.documentElement.style.setProperty(
      '--level-info-scale',
      String(this.settings.levelInfoScale),
    );
    document.documentElement.classList.toggle('item-bg-white', Boolean(this.settings.itemBgWhite));
    document.documentElement.classList.toggle(
      'motion-sickness-mode',
      Boolean(this.settings.motionSicknessMode),
    );
  }

  private save(): void {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignore
    }
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      this.settings = {
        ...DEFAULT_SETTINGS,
        ...parsed,
      };
    } catch {
      this.settings = { ...DEFAULT_SETTINGS };
    }
  }
}
