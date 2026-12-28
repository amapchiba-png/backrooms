import type { InventoryManager } from '../inventory/InventoryManager';

export interface BackupCodeModalCallbacks {
  onSaveToServer: (code: string, payload: string) => void;
  onLoadFromServer: (code: string) => void;
  onClose: () => void;
}

export class BackupCodeModal {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly callbacks: BackupCodeModalCallbacks;
  private readonly codeEl: HTMLElement;
  private readonly statusEl: HTMLDivElement;
  private readonly inputEl: HTMLInputElement;

  constructor(inventory: InventoryManager, callbacks: BackupCodeModalCallbacks) {
    this.inventory = inventory;
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card helper-modal-card">
        <div class="modal-header">
          <div>
            <h2>💾 セーブデータのバックアップ＆読み込み</h2>
            <p class="modal-sub">別の端末・ブラウザ・アプリでも同じセーブデータで続きから遊べます</p>
          </div>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>

        <div class="section-label" style="margin-bottom:6px;">🔑 あなたのバックアップコード</div>
        <div class="shop-balance-bar" style="margin-bottom:10px;border-color:#38bdf8;">
          <strong style="font-size:18px;letter-spacing:1px;color:#7dd3fc;" data-my-code>BK-XXXX-XXXX</strong>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-small btn-primary" data-copy-short>📋 コードをコピー</button>
            <button type="button" class="btn btn-small btn-accent" data-sync-cloud>☁️ クラウドへ最新保存</button>
          </div>
        </div>

        <div style="margin-bottom:14px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <small class="modal-sub">※いつでも確実に引き継ぎたい場合は「完全オフラインコード」もコピーできます</small>
          <button type="button" class="btn btn-small btn-secondary" data-copy-offline>📦 完全オフラインコードをコピー</button>
        </div>

        <div class="helper-form" style="padding-top:12px;border-top:1px solid rgba(148,163,184,0.25);">
          <label>📥 セーブデータの読み込み（バックアップコードを入力）</label>
          <input type="text" data-load-input placeholder="BK-XXXX-XXXX または BKSAVE1:... を貼り付け" />
          <div class="shop-status" data-backup-status></div>
          <button type="button" class="btn btn-primary" data-action="load-save">📥 セーブデータを読み込む</button>
        </div>
      </div>
    `;

    this.codeEl = this.root.querySelector('[data-my-code]')!;
    this.statusEl = this.root.querySelector('[data-backup-status]')!;
    this.inputEl = this.root.querySelector('[data-load-input]')!;

    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());

    this.root.querySelector('[data-copy-short]')?.addEventListener('click', () => {
      const code = this.inventory.backupCode;
      void navigator.clipboard?.writeText(code);
      this.callbacks.onSaveToServer(code, this.inventory.exportBackupJson());
      this.setStatus(`📋 バックアップコード「${code}」をコピー＆クラウド保存しました！`);
    });

    this.root.querySelector('[data-sync-cloud]')?.addEventListener('click', () => {
      const code = this.inventory.backupCode;
      this.callbacks.onSaveToServer(code, this.inventory.exportBackupJson());
      this.setStatus(`☁️ 「${code}」のセーブデータをクラウドへ送信中...`);
    });

    this.root.querySelector('[data-copy-offline]')?.addEventListener('click', () => {
      const offline = this.inventory.exportOfflineBackupCode();
      void navigator.clipboard?.writeText(offline);
      this.setStatus('📦 完全オフラインコード（BKSAVE1:...）をコピーしました！どの端末でも読み込めます！');
    });

    this.root.querySelector('[data-action="load-save"]')?.addEventListener('click', () => {
      const val = this.inputEl.value.trim();
      if (!val) {
        this.setStatus('⚠ バックアップコードを入力してください。');
        return;
      }
      if (val.startsWith('BKSAVE1:') || val.startsWith('{')) {
        const res = this.inventory.importBackupData(val);
        if (res.ok) {
          this.codeEl.textContent = this.inventory.backupCode;
          this.setStatus('✅ セーブデータを読み込みました！カバン・コイン・地図が復元されました！');
          this.inputEl.value = '';
        } else {
          this.setStatus(`❌ ${res.reason ?? '読み込みに失敗しました'}`);
        }
        return;
      }
      // 短いコード（BK-XXXX-XXXX）はサーバーから読み込み
      this.setStatus(`☁️ コード「${val.toUpperCase()}」をサーバーから検索中...`);
      this.callbacks.onLoadFromServer(val.toUpperCase());
    });
  }

  open(): void {
    this.codeEl.textContent = this.inventory.backupCode;
    this.statusEl.textContent = '';
    this.inputEl.value = '';
    this.root.classList.remove('hidden');
    // 開いた時に自動で最新データをクラウドへバックアップしておく
    this.callbacks.onSaveToServer(this.inventory.backupCode, this.inventory.exportBackupJson());
  }

  close(): void {
    this.root.classList.add('hidden');
    this.callbacks.onClose();
  }

  setStatus(text: string): void {
    this.statusEl.textContent = text;
  }

  handleServerLoaded(ok: boolean, payload?: string, error?: string): void {
    if (!ok || !payload) {
      this.setStatus(`❌ ${error ?? 'セーブデータが見つかりませんでした'}`);
      return;
    }
    const res = this.inventory.importBackupData(payload);
    if (res.ok) {
      this.codeEl.textContent = this.inventory.backupCode;
      this.setStatus('✅ セーブデータを復元しました！そのまま続きからプレイできます！');
      this.inputEl.value = '';
    } else {
      this.setStatus(`❌ ${res.reason ?? '復元に失敗しました'}`);
    }
  }
}
