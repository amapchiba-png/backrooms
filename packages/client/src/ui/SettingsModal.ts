import type { MusicPlaylist } from '../audio/MusicPlaylist';
import type {
  EnemyAppearanceMode,
  LevelHintMode,
  PlushTextureMode,
  SettingsManager,
} from '../core/SettingsManager';

export class SettingsModal {
  readonly root: HTMLDivElement;
  private readonly settings: SettingsManager;
  private readonly playlist: MusicPlaylist;
  private readonly onClose: () => void;

  private readonly iconScaleInput: HTMLInputElement;
  private readonly iconScaleVal: HTMLSpanElement;
  private readonly levelScaleInput: HTMLInputElement;
  private readonly levelScaleVal: HTMLSpanElement;
  private readonly hintModeSelect: HTMLSelectElement;
  private readonly enemyStyleSelect: HTMLSelectElement;
  private readonly plushStyleSelect: HTMLSelectElement;
  private readonly itemBgSelect: HTMLSelectElement;
  private readonly motionSicknessSelect: HTMLSelectElement;
  private readonly masterVolInput: HTMLInputElement;
  private readonly sfxVolInput: HTMLInputElement;
  private readonly hpRatioInput: HTMLInputElement;
  private readonly masterVolVal: HTMLSpanElement;
  private readonly sfxVolVal: HTMLSpanElement;
  private readonly hpRatioVal: HTMLSpanElement;
  private readonly playlistListEl: HTMLDivElement;
  private readonly fileInput: HTMLInputElement;

  constructor(settings: SettingsManager, playlist: MusicPlaylist, onClose: () => void) {
    this.settings = settings;
    this.playlist = playlist;
    this.onClose = onClose;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card settings-modal-card">
        <div class="modal-header">
          <h2>⚙️ 設定</h2>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>

        <div class="settings-section">
          <h3>🖥️ 表示・攻略ヒント設定</h3>
          <div class="setting-row">
            <label>アイコンの大きさ: <strong data-icon-scale-val>100%</strong></label>
            <input type="range" min="0.5" max="1.4" step="0.05" data-icon-scale />
          </div>
          <div class="setting-row">
            <label>今のレベル内容の大きさ（左上表示）: <strong data-level-scale-val>100%</strong></label>
            <input type="range" min="0.5" max="1.4" step="0.05" data-level-scale />
          </div>
          <div class="setting-row">
            <label>左上のレベル攻略ヒント表示</label>
            <select data-hint-mode>
              <option value="full">詳細表示（Fandom Wiki ルートヒントあり）</option>
              <option value="compact">簡易表示（レベル名と進行のみ）</option>
              <option value="hidden">非表示（ヒントを隠して没入プレイ）</option>
            </select>
          </div>
          <div class="setting-row">
            <label>敵の見た目（モデル切替）</label>
            <select data-enemy-style>
              <option value="escape">Escape the Backrooms 風（ホラーモデル）</option>
              <option value="classic">クラシック（以前のシンプルな見た目に戻す）</option>
            </select>
          </div>
          <div class="setting-row">
            <label>ぬいぐるみのテクスチャ</label>
            <select data-plush-style>
              <option value="normal">普通（ワニぬい風の可愛いイラスト）</option>
              <option value="realistic">リアル（ふわふわ立体ぬいぐるみ）</option>
              <option value="legacy">旧（初期の2D手描きアイコン）</option>
            </select>
          </div>
          <div class="setting-row">
            <label>アイテムの背景色（見えにくい時に白へ変更）</label>
            <select data-item-bg>
              <option value="dark">ダーク（標準）</option>
              <option value="white">白背景（実写アイテムを見やすくする）</option>
            </select>
          </div>
          <div class="setting-row">
            <label>🌀 3D酔い対策モード</label>
            <select data-motion-sickness>
              <option value="off">OFF（標準）</option>
              <option value="on">ON（中央ドット固定・揺れ軽減・広視野角・視点回転マイルド）</option>
            </select>
          </div>
        </div>

        <div class="settings-section">
          <h3>🔊 音量</h3>
          <div class="setting-row">
            <label>全体音量: <strong data-master-val>85%</strong></label>
            <input type="range" min="0" max="1" step="0.05" data-master-vol />
          </div>
          <div class="setting-row">
            <label>効果音 (SE) 音量: <strong data-sfx-val>80%</strong></label>
            <input type="range" min="0" max="1" step="0.05" data-sfx-vol />
          </div>
          <div class="setting-row">
            <label>ヘッドホン音楽の比率（対 ゲーム音 1）: <strong data-hp-ratio-val>9 : 1</strong></label>
            <input type="range" min="1" max="10" step="1" data-hp-ratio />
            <small class="setting-hint">※レベル固有の音楽はそのレベルにいる間は消せません。ヘッドホン装着時は「設定した比率(1〜10) : ゲーム音 1」で流れます。</small>
          </div>
        </div>

        <div class="settings-section">
          <h3>🎧 ヘッドホンの音楽（売店でヘッドホン購入後に使用可）</h3>
          <div class="playlist-controls">
            <button class="btn btn-secondary btn-small" data-action="prev">⏮ 前</button>
            <button class="btn btn-secondary btn-small" data-action="next">⏭ 次</button>
            <label class="btn btn-accent btn-small file-upload-btn">
              ＋ ヘッドホン用音楽ファイルを追加
              <input type="file" accept="audio/*" multiple data-audio-upload hidden />
            </label>
          </div>
          <div class="playlist-list" data-playlist-list></div>
        </div>
      </div>
    `;

    this.iconScaleInput = this.root.querySelector('[data-icon-scale]')!;
    this.iconScaleVal = this.root.querySelector('[data-icon-scale-val]')!;
    this.levelScaleInput = this.root.querySelector('[data-level-scale]')!;
    this.levelScaleVal = this.root.querySelector('[data-level-scale-val]')!;
    this.hintModeSelect = this.root.querySelector('[data-hint-mode]')!;
    this.enemyStyleSelect = this.root.querySelector('[data-enemy-style]')!;
    this.plushStyleSelect = this.root.querySelector('[data-plush-style]')!;
    this.itemBgSelect = this.root.querySelector('[data-item-bg]')!;
    this.motionSicknessSelect = this.root.querySelector('[data-motion-sickness]')!;
    this.masterVolInput = this.root.querySelector('[data-master-vol]')!;
    this.sfxVolInput = this.root.querySelector('[data-sfx-vol]')!;
    this.hpRatioInput = this.root.querySelector('[data-hp-ratio]')!;
    this.masterVolVal = this.root.querySelector('[data-master-val]')!;
    this.sfxVolVal = this.root.querySelector('[data-sfx-val]')!;
    this.hpRatioVal = this.root.querySelector('[data-hp-ratio-val]')!;
    this.playlistListEl = this.root.querySelector('[data-playlist-list]')!;
    this.fileInput = this.root.querySelector('[data-audio-upload]')!;

    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.root.querySelector('[data-action="prev"]')?.addEventListener('click', () => this.playlist.prev());
    this.root.querySelector('[data-action="next"]')?.addEventListener('click', () => this.playlist.next());

    this.fileInput.addEventListener('change', () => {
      if (this.fileInput.files && this.fileInput.files.length > 0) {
        this.playlist.addFiles(this.fileInput.files);
        this.fileInput.value = '';
      }
    });

    this.iconScaleInput.addEventListener('input', () => {
      this.settings.update({ iconScale: parseFloat(this.iconScaleInput.value) });
      this.syncUi();
    });
    this.levelScaleInput.addEventListener('input', () => {
      this.settings.update({ levelInfoScale: parseFloat(this.levelScaleInput.value) });
      this.syncUi();
    });
    this.hintModeSelect.addEventListener('change', () => {
      this.settings.update({ hintMode: this.hintModeSelect.value as LevelHintMode });
    });
    this.enemyStyleSelect.addEventListener('change', () => {
      this.settings.update({ enemyAppearance: this.enemyStyleSelect.value as EnemyAppearanceMode });
    });
    this.plushStyleSelect.addEventListener('change', () => {
      this.settings.update({ plushTextureMode: this.plushStyleSelect.value as PlushTextureMode });
    });
    this.itemBgSelect.addEventListener('change', () => {
      this.settings.update({ itemBgWhite: this.itemBgSelect.value === 'white' });
    });
    this.motionSicknessSelect.addEventListener('change', () => {
      this.settings.update({ motionSicknessMode: this.motionSicknessSelect.value === 'on' });
    });
    this.masterVolInput.addEventListener('input', () => {
      this.settings.update({ masterVolume: parseFloat(this.masterVolInput.value) });
      this.syncUi();
    });
    this.sfxVolInput.addEventListener('input', () => {
      this.settings.update({ sfxVolume: parseFloat(this.sfxVolInput.value) });
      this.syncUi();
    });
    this.hpRatioInput.addEventListener('input', () => {
      this.settings.update({ headphoneRatio: parseInt(this.hpRatioInput.value, 10) });
      this.syncUi();
    });

    this.playlist.onChange(() => this.renderPlaylist());
    this.syncUi();
    this.renderPlaylist();
  }

  open(): void {
    this.syncUi();
    this.renderPlaylist();
    this.root.classList.remove('hidden');
  }

  close(): void {
    this.root.classList.add('hidden');
    this.onClose();
  }

  private syncUi(): void {
    const s = this.settings.current;
    this.iconScaleInput.value = String(s.iconScale);
    this.iconScaleVal.textContent = `${Math.round(s.iconScale * 100)}%`;
    this.levelScaleInput.value = String(s.levelInfoScale);
    this.levelScaleVal.textContent = `${Math.round(s.levelInfoScale * 100)}%`;
    this.hintModeSelect.value = s.hintMode;
    this.enemyStyleSelect.value = s.enemyAppearance;
    this.plushStyleSelect.value = s.plushTextureMode;
    this.itemBgSelect.value = s.itemBgWhite ? 'white' : 'dark';
    this.motionSicknessSelect.value = s.motionSicknessMode ? 'on' : 'off';
    this.masterVolInput.value = String(s.masterVolume);
    this.masterVolVal.textContent = `${Math.round(s.masterVolume * 100)}%`;
    this.sfxVolInput.value = String(s.sfxVolume);
    this.sfxVolVal.textContent = `${Math.round(s.sfxVolume * 100)}%`;
    this.hpRatioInput.value = String(s.headphoneRatio);
    this.hpRatioVal.textContent = `${s.headphoneRatio} : 1`;
  }

  private renderPlaylist(): void {
    this.playlistListEl.innerHTML = '';

    if (this.playlist.tracks.length === 0) {
      this.playlistListEl.innerHTML = `<div class="playlist-empty">曲が登録されていません。「＋ ヘッドホン用音楽ファイルを追加」から入れられます。</div>`;
      return;
    }

    this.playlist.tracks.forEach((track, idx) => {
      const row = document.createElement('div');
      row.className = `playlist-row ${idx === this.playlist.currentIndex && this.playlist.isPlayingHeadphoneTrack ? 'playing' : ''}`;
      row.innerHTML = `
        <button type="button" class="playlist-track-name" data-play-idx="${idx}">
          ${idx + 1}. 🎵 ${track.name}
        </button>
        <div class="playlist-row-btns">
          <button type="button" class="btn btn-small btn-secondary" data-up="${idx}" ${idx === 0 ? 'disabled' : ''}>▲</button>
          <button type="button" class="btn btn-small btn-secondary" data-down="${idx}" ${idx === this.playlist.tracks.length - 1 ? 'disabled' : ''}>▼</button>
          <button type="button" class="btn btn-small btn-danger" data-del="${idx}">✕</button>
        </div>
      `;
      row.querySelector('[data-play-idx]')?.addEventListener('click', () => {
        this.playlist.playIndex(idx);
      });
      row.querySelector('[data-up]')?.addEventListener('click', () => {
        this.playlist.moveTrack(idx, -1);
      });
      row.querySelector('[data-down]')?.addEventListener('click', () => {
        this.playlist.moveTrack(idx, 1);
      });
      row.querySelector('[data-del]')?.addEventListener('click', () => {
        this.playlist.removeTrack(idx);
      });
      this.playlistListEl.appendChild(row);
    });
  }
}
