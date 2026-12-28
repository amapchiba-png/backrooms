export interface UpdateChangelog {
  version: string;
  title: string;
  items: string[];
}

export interface UpdateModalOptions {
  hasUpdate: boolean;
  changelog: UpdateChangelog | null;
  onApplyReload: () => void;
  onClose: () => void;
}

export async function fetchLatestUpdateInfo(): Promise<{
  hasUpdate: boolean;
  changelog: UpdateChangelog | null;
}> {
  let hasUpdate = false;
  let changelog: UpdateChangelog | null = null;

  try {
    const currentScript =
      document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute('src') ??
      '';
    const [htmlRes, logRes] = await Promise.all([
      fetch(`./index.html?t=${Date.now()}`, { cache: 'no-store' }),
      fetch(`./changelog.json?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null),
    ]);

    if (htmlRes.ok) {
      const html = await htmlRes.text();
      const match = html.match(/src="([^"]+\.js)"/);
      const latestScript = match?.[1] ?? '';
      if (currentScript && latestScript && currentScript !== latestScript) {
        hasUpdate = true;
      }
    }

    if (logRes && logRes.ok) {
      const parsed = (await logRes.json()) as Partial<UpdateChangelog>;
      if (parsed && Array.isArray(parsed.items)) {
        changelog = {
          version: typeof parsed.version === 'string' ? parsed.version : 'latest',
          title: typeof parsed.title === 'string' ? parsed.title : '最新アップデート内容',
          items: parsed.items.filter((x): x is string => typeof x === 'string'),
        };
      }
    }
  } catch {
    // Offline or local dev fallback
  }

  return { hasUpdate, changelog };
}

export class UpdateNotesModal {
  readonly root: HTMLDivElement;
  private readonly bodyEl: HTMLDivElement;
  private onApplyReload: (() => void) | null = null;
  private onCloseCb: (() => void) | null = null;

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card helper-modal-card">
        <div class="modal-header">
          <div>
            <h2>🔄 アップデート情報</h2>
            <p class="modal-sub">今回の更新で追加・変更された要素を確認できます</p>
          </div>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>
        <div data-update-body></div>
      </div>
    `;

    this.bodyEl = this.root.querySelector('[data-update-body]')!;
    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
  }

  open(opts: UpdateModalOptions): void {
    this.onApplyReload = opts.onApplyReload;
    this.onCloseCb = opts.onClose;

    const statusBadge = opts.hasUpdate
      ? `<div class="shop-balance-bar" style="margin-bottom:12px;border-color:#4ade80;">
           <span>✨ <strong>新しい更新があります！</strong>（下のボタンで最新版を読み込めます）</span>
         </div>`
      : `<div class="shop-balance-bar" style="margin-bottom:12px;">
           <span>✅ <strong>現在最新版です</strong>（強制再読み込みも可能です）</span>
         </div>`;

    const versionLine = opts.changelog
      ? `<div class="section-label" style="margin-bottom:8px;">📋 ${opts.changelog.title} (${opts.changelog.version})</div>`
      : `<div class="section-label" style="margin-bottom:8px;">📋 更新内容</div>`;

    const itemsHtml =
      opts.changelog && opts.changelog.items.length > 0
        ? `<ul style="margin:0 0 14px 0;padding-left:18px;display:flex;flex-direction:column;gap:6px;font-size:13px;line-height:1.5;max-height:46vh;overflow-y:auto;">
             ${opts.changelog.items.map((line) => `<li>${line}</li>`).join('')}
           </ul>`
        : `<p class="modal-sub" style="margin-bottom:14px;">更新内容の説明文を取得できませんでした（再読み込みで最新版を適用できます）。</p>`;

    this.bodyEl.innerHTML = `
      ${statusBadge}
      ${versionLine}
      ${itemsHtml}
      <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
        <button type="button" class="btn btn-secondary" data-u-cancel>閉じる</button>
        <button type="button" class="btn ${opts.hasUpdate ? 'btn-primary' : 'btn-accent'}" data-u-reload>
          ${opts.hasUpdate ? '✨ 更新を適用して再読み込み' : '🔄 最新版を再読み込み'}
        </button>
      </div>
    `;

    this.bodyEl.querySelector('[data-u-cancel]')?.addEventListener('click', () => this.close());
    this.bodyEl.querySelector('[data-u-reload]')?.addEventListener('click', () => {
      const fn = this.onApplyReload;
      this.root.classList.add('hidden');
      if (fn) fn();
    });

    this.root.classList.remove('hidden');
  }

  close(): void {
    this.root.classList.add('hidden');
    if (this.onCloseCb) {
      const cb = this.onCloseCb;
      this.onCloseCb = null;
      cb();
    }
  }
}
