import type { MusicPlaylist } from '../audio/MusicPlaylist';
import type { SettingsManager } from '../core/SettingsManager';

export class HeadphoneModal {
  readonly root: HTMLDivElement;
  private readonly playlist: MusicPlaylist;
  private readonly settings: SettingsManager;
  private readonly onClose: () => void;
  private readonly listEl: HTMLDivElement;
  private readonly ratioInfoEl: HTMLDivElement;
  private readonly fileInput: HTMLInputElement;
  private isOpen = false;

  constructor(playlist: MusicPlaylist, settings: SettingsManager, onClose: () => void) {
    this.playlist = playlist;
    this.settings = settings;
    this.onClose = onClose;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card helper-modal-card">
        <div class="modal-header">
          <div>
            <h2>🎧 ヘッドホン（音楽プレイヤー）</h2>
            <p class="modal-sub">好きな音楽ファイルを入れて、順番変更や再生ができます</p>
          </div>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>

        <div class="hp-ratio-banner" data-ratio-info>現在の比率: ヘッドホン 9 : 1 ゲーム音</div>

        <div class="playlist-controls">
          <button class="btn btn-secondary btn-small" data-action="prev">⏮ 前</button>
          <button class="btn btn-secondary btn-small" data-action="next">⏭ 次</button>
          <label class="btn btn-accent btn-small file-upload-btn">
            ＋ 音楽ファイルを入れる
            <input type="file" accept="audio/*" multiple data-hp-upload hidden />
          </label>
          <button class="btn btn-danger btn-small" data-action="remove-hp">🎧 ヘッドホンを外す</button>
        </div>

        <div class="playlist-list" data-hp-list></div>
      </div>
    `;

    this.listEl = this.root.querySelector('[data-hp-list]')!;
    this.ratioInfoEl = this.root.querySelector('[data-ratio-info]')!;
    this.fileInput = this.root.querySelector('[data-hp-upload]')!;

    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.root.querySelector('[data-action="prev"]')?.addEventListener('click', () => this.playlist.prev());
    this.root.querySelector('[data-action="next"]')?.addEventListener('click', () => this.playlist.next());
    this.root.querySelector('[data-action="remove-hp"]')?.addEventListener('click', () => {
      this.playlist.removeHeadphones();
      this.close();
    });

    this.fileInput.addEventListener('change', () => {
      if (this.fileInput.files && this.fileInput.files.length > 0) {
        this.playlist.addFiles(this.fileInput.files);
        this.fileInput.value = '';
      }
    });

    this.playlist.onChange(() => {
      if (this.isOpen) this.render();
    });
  }

  open(): void {
    this.isOpen = true;
    this.playlist.wearHeadphones();
    this.render();
    this.root.classList.remove('hidden');
  }

  close(): void {
    this.isOpen = false;
    this.root.classList.add('hidden');
    this.onClose();
  }

  private render(): void {
    const ratio = this.settings.current.headphoneRatio;
    this.ratioInfoEl.textContent = `🎧 装着中 ｜ 比率: ヘッドホン ${ratio} : 1 ゲーム音（設定で1〜10まで調整可）`;
    this.listEl.innerHTML = '';

    if (this.playlist.tracks.length === 0) {
      this.listEl.innerHTML = `<div class="playlist-empty">まだ音楽が入っていません。「＋ 音楽ファイルを入れる」から曲を追加してください！</div>`;
      return;
    }

    this.playlist.tracks.forEach((track, idx) => {
      const row = document.createElement('div');
      row.className = `playlist-row ${idx === this.playlist.currentIndex && this.playlist.isPlayingHeadphoneTrack ? 'playing' : ''}`;
      row.innerHTML = `
        <button type="button" class="playlist-track-name" data-play="${idx}">
          ${idx + 1}. 🎵 ${track.name}
        </button>
        <div class="playlist-row-btns">
          <button type="button" class="btn btn-small btn-secondary" data-up="${idx}" ${idx === 0 ? 'disabled' : ''}>▲</button>
          <button type="button" class="btn btn-small btn-secondary" data-down="${idx}" ${idx === this.playlist.tracks.length - 1 ? 'disabled' : ''}>▼</button>
          <button type="button" class="btn btn-small btn-danger" data-del="${idx}">✕</button>
        </div>
      `;
      row.querySelector('[data-play]')?.addEventListener('click', () => this.playlist.playIndex(idx));
      row.querySelector('[data-up]')?.addEventListener('click', () => this.playlist.moveTrack(idx, -1));
      row.querySelector('[data-down]')?.addEventListener('click', () => this.playlist.moveTrack(idx, 1));
      row.querySelector('[data-del]')?.addEventListener('click', () => this.playlist.removeTrack(idx));
      this.listEl.appendChild(row);
    });
  }
}
