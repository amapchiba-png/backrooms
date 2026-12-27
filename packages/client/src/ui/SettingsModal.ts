import type { MusicPlaylist } from '../audio/MusicPlaylist';
import type { LevelHintMode, SettingsManager } from '../core/SettingsManager';

export class SettingsModal {
  readonly root: HTMLDivElement;
  private readonly settings: SettingsManager;
  private readonly playlist: MusicPlaylist;
  private readonly onClose: () => void;

  private readonly iconScaleInput: HTMLInputElement;
  private readonly iconScaleVal: HTMLSpanElement;
  private readonly hintModeSelect: HTMLSelectElement;
  private readonly masterVolInput: HTMLInputElement;
  private readonly bgmVolInput: HTMLInputElement;
  private readonly sfxVolInput: HTMLInputElement;
  private readonly masterVolVal: HTMLSpanElement;
  private readonly bgmVolVal: HTMLSpanElement;
  private readonly sfxVolVal: HTMLSpanElement;
  private readonly playlistListEl: HTMLDivElement;
  private readonly playToggleBtn: HTMLButtonElement;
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
          <h2>⚙️ 設定 & 音楽プレイリスト</h2>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>

        <div class="settings-section">
          <h3>🖥️ 表示・攻略ヒント設定</h3>
          <div class="setting-row">
            <label>アイコンの大きさ: <strong data-icon-scale-val>100%</strong></label>
            <input type="range" min="0.75" max="1.4" step="0.05" data-icon-scale />
          </div>
          <div class="setting-row">
            <label>左上のレベル攻略ヒント表示</label>
            <select data-hint-mode>
              <option value="full">詳細表示（Fandom Wiki ルートヒントあり）</option>
              <option value="compact">簡易表示（レベル名と進行のみ）</option>
              <option value="hidden">非表示（ヒントを隠して没入プレイ）</option>
            </select>
          </div>
        </div>

        <div class="settings-section">
          <h3>🔊 音量調整</h3>
          <div class="setting-row">
            <label>全体音量: <strong data-master-val>80%</strong></label>
            <input type="range" min="0" max="1" step="0.05" data-master-vol />
          </div>
          <div class="setting-row">
            <label>BGM 音量: <strong data-bgm-val>55%</strong></label>
            <input type="range" min="0" max="1" step="0.05" data-bgm-vol />
          </div>
          <div class="setting-row">
            <label>効果音 (SE) 音量: <strong data-sfx-val>75%</strong></label>
            <input type="range" min="0" max="1" step="0.05" data-sfx-vol />
          </div>
        </div>

        <div class="settings-section">
          <h3>🎵 音楽プレイリスト（ファイル追加・順番変更可）</h3>
          <div class="playlist-controls">
            <button class="btn btn-secondary btn-small" data-action="prev">⏮ 前</button>
            <button class="btn btn-primary btn-small" data-action="play">▶ 再生</button>
            <button class="btn btn-secondary btn-small" data-action="next">⏭ 次</button>
            <label class="btn btn-accent btn-small file-upload-btn">
              ＋ 音楽ファイルを追加
              <input type="file" accept="audio/*" multiple data-audio-upload hidden />
            </label>
          </div>
          <div class="playlist-list" data-playlist-list></div>
        </div>
      </div>
    `;

    this.iconScaleInput = this.root.querySelector('[data-icon-scale]')!;
    this.iconScaleVal = this.root.querySelector('[data-icon-scale-val]')!;
    this.hintModeSelect = this.root.querySelector('[data-hint-mode]')!;
    this.masterVolInput = this.root.querySelector('[data-master-vol]')!;
    this.bgmVolInput = this.root.querySelector('[data-bgm-vol]')!;
    this.sfxVolInput = this.root.querySelector('[data-sfx-vol]')!;
    this.masterVolVal = this.root.querySelector('[data-master-val]')!;
    this.bgmVolVal = this.root.querySelector('[data-bgm-val]')!;
    this.sfxVolVal = this.root.querySelector('[data-sfx-val]')!;
    this.playlistListEl = this.root.querySelector('[data-playlist-list]')!;
    this.playToggleBtn = this.root.querySelector('[data-action="play"]')!;
    this.fileInput = this.root.querySelector('[data-audio-upload]')!;

    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.root.querySelector('[data-action="prev"]')?.addEventListener('click', () => this.playlist.prev());
    this.root.querySelector('[data-action="next"]')?.addEventListener('click', () => this.playlist.next());
    this.playToggleBtn.addEventListener('click', () => this.playlist.togglePlay());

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
    this.hintModeSelect.addEventListener('change', () => {
      this.settings.update({ hintMode: this.hintModeSelect.value as LevelHintMode });
    });
    this.masterVolInput.addEventListener('input', () => {
      this.settings.update({ masterVolume: parseFloat(this.masterVolInput.value) });
      this.syncUi();
    });
    this.bgmVolInput.addEventListener('input', () => {
      this.settings.update({ bgmVolume: parseFloat(this.bgmVolInput.value) });
      this.syncUi();
    });
    this.sfxVolInput.addEventListener('input', () => {
      this.settings.update({ sfxVolume: parseFloat(this.sfxVolInput.value) });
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
    this.hintModeSelect.value = s.hintMode;
    this.masterVolInput.value = String(s.masterVolume);
    this.masterVolVal.textContent = `${Math.round(s.masterVolume * 100)}%`;
    this.bgmVolInput.value = String(s.bgmVolume);
    this.bgmVolVal.textContent = `${Math.round(s.bgmVolume * 100)}%`;
    this.sfxVolInput.value = String(s.sfxVolume);
    this.sfxVolVal.textContent = `${Math.round(s.sfxVolume * 100)}%`;
  }

  private renderPlaylist(): void {
    this.playToggleBtn.textContent = this.playlist.isPlaying ? '⏸ 停止' : '▶ 再生';
    this.playlistListEl.innerHTML = '';

    if (this.playlist.tracks.length === 0) {
      this.playlistListEl.innerHTML = `<div class="playlist-empty">曲がありません。「＋ 音楽ファイルを追加」から追加できます。</div>`;
      return;
    }

    this.playlist.tracks.forEach((track, idx) => {
      const row = document.createElement('div');
      row.className = `playlist-row ${idx === this.playlist.currentIndex && this.playlist.isPlaying ? 'playing' : ''}`;
      row.innerHTML = `
        <button type="button" class="playlist-track-name" data-play-idx="${idx}">
          ${idx + 1}. ${track.name}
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
