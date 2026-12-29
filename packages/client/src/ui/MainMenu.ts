import {
  DIFFICULTY_LIST,
  FLASHLIGHT_MAX_SECONDS,
  type DifficultyId,
} from '@backrooms/shared';
import type { InventoryManager } from '../inventory/InventoryManager';
import { fetchLatestUpdateInfo, type UpdateChangelog } from './UpdateNotesModal';

export interface MainMenuCallbacks {
  onStartGame: (difficulty: DifficultyId) => void;
  onStartTestRoom: () => void;
  onOpenBag: () => void;
  onOpenCrane: () => void;
  onOpenShop: () => void;
  onOpenMaps: () => void;
  onOpenEncyclopedia: () => void;
  onOpenBackupCode: () => void;
  onOpenAdminWarp: () => void;
  onOpenSettings: () => void;
  onShowUpdateModal: (hasUpdate: boolean, changelog: UpdateChangelog | null) => void;
  onProfileChange: (playerName: string, roomId: string, serverUrl: string) => void;
}

export class MainMenu {
  readonly root: HTMLDivElement;
  private selectedDifficulty: DifficultyId = 'easy';
  private readonly inventory: InventoryManager;
  private readonly callbacks: MainMenuCallbacks;

  private readonly summaryEl: HTMLDivElement;
  private readonly diffContainerEl: HTMLDivElement;
  private readonly nameInput: HTMLInputElement;
  private readonly roomInput: HTMLInputElement;
  private readonly partyInput: HTMLInputElement;
  private readonly serverUrlInput: HTMLInputElement;
  private readonly onlineStatusEl: HTMLSpanElement;
  private readonly updateBtn: HTMLButtonElement;
  private readonly installAppBtn: HTMLButtonElement;
  private deferredInstallPrompt: {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
  } | null = null;
  private updateAvailable = false;

  constructor(inventory: InventoryManager, callbacks: MainMenuCallbacks) {
    this.inventory = inventory;
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.className = 'main-menu-overlay';
    this.root.innerHTML = `
      <div class="main-menu-card">
        <div class="menu-title-block">
          <div class="menu-kicker">3D WORLD × 2D ITEMS ／ 全機種対応 ／ オンライン対応</div>
          <h1>BACKROOMS <span>3999</span></h1>
          <p class="menu-desc">Fandom Wiki ルートを辿り、徘徊する10種のエンティティを掻い潜って <strong>Level 3999 (The True Ending)</strong> を目指せ。</p>
        </div>

        <div class="menu-online-bar">
          <div class="online-field">
            <label>👤 プレイヤー名</label>
            <input type="text" data-player-name maxlength="24" placeholder="Wanderer" />
          </div>
          <div class="online-field">
            <label>🌐 オンラインルーム名</label>
            <input type="text" data-room-id maxlength="24" placeholder="default" />
          </div>
          <div class="online-field">
            <label>🤝 パーティー名（簡単〜難しいで一緒の進行）</label>
            <input type="text" data-party-name maxlength="24" placeholder="空欄=ソロ / 例: チームA" />
          </div>
          <div class="online-field">
            <label>🔌 サーバーURL（任意・外部オンライン時）</label>
            <input type="text" data-server-url maxlength="120" placeholder="例: wss://your-server.onrender.com/ws" />
          </div>
          <span class="online-pill" data-online-status>🌐 オンライン待機中</span>
        </div>

        <div class="menu-carryover-bar" data-summary></div>

        <div class="menu-section-title">難易度選択（Fandom Wiki ルート → Level 3999 ゴール）</div>
        <div class="difficulty-grid" data-diff-grid></div>

        <div class="menu-actions">
          <button class="btn btn-primary btn-lg" data-action="start">▶ 探索開始（持ち込み可）</button>
          <button class="btn btn-secondary btn-lg" data-action="test-room">🧪 試し部屋に入る</button>
          <button class="btn btn-accent btn-lg" data-action="bag">🎒 カバン＆かご整理</button>
          <button class="btn btn-secondary btn-lg" data-action="shop">🏪 売店</button>
          <button class="btn btn-secondary btn-lg" data-action="maps">🗺️ 地図を見る</button>
          <button class="btn btn-secondary btn-lg" data-action="encyclopedia">📖 図鑑（敵・アイテム）</button>
          <button class="btn btn-secondary btn-lg" data-action="crane">🕹️ クレーンゲーム</button>
          <button class="btn btn-secondary btn-lg" data-action="settings">⚙️ 設定・音楽</button>
          <button class="btn btn-accent btn-lg" data-action="backup-code">💾 セーブデータの読み込み・引継ぎ</button>
          <button class="btn btn-secondary btn-lg" data-action="admin-warp">🔐 管理者ワープ</button>
          <button class="btn btn-accent btn-lg" data-action="install-app">📲 ホーム画面 / デスクトップに追加</button>
          <button class="btn btn-secondary btn-lg" data-action="check-update">🔄 更新確認</button>
        </div>

        <div class="menu-footer-note">
          PC: WASD移動 / 画面どこでも左クリックドラッグで視点回転 / Shiftダッシュ / Bカバン / Fライト / E使用<br/>
          スマホ・タブレット: 左スティック移動 / 右スワイプ視点 / 逃走中はスタミナ無限！
        </div>
      </div>
    `;

    this.summaryEl = this.root.querySelector('[data-summary]')!;
    this.diffContainerEl = this.root.querySelector('[data-diff-grid]')!;
    this.nameInput = this.root.querySelector('[data-player-name]')!;
    this.roomInput = this.root.querySelector('[data-room-id]')!;
    this.partyInput = this.root.querySelector('[data-party-name]')!;
    this.serverUrlInput = this.root.querySelector('[data-server-url]')!;
    this.onlineStatusEl = this.root.querySelector('[data-online-status]')!;
    this.updateBtn = this.root.querySelector('[data-action="check-update"]')!;
    this.installAppBtn = this.root.querySelector('[data-action="install-app"]')!;

    const isStandaloneApp =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    if (isStandaloneApp) {
      this.installAppBtn.textContent = '✅ アプリとして起動中';
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredInstallPrompt = e as unknown as {
        prompt: () => Promise<void>;
        userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
      };
      this.installAppBtn.textContent = '📲 アプリとしてインストール（1タップ）';
    });

    window.addEventListener('appinstalled', () => {
      this.deferredInstallPrompt = null;
      this.installAppBtn.textContent = '✅ アプリをインストール済み';
    });

    this.installAppBtn.addEventListener('click', () => {
      if (isStandaloneApp) {
        window.alert(
          '✅ 現在、ブラウザ枠なしの「アプリモード」で起動しています！\n\nもしアイコンが古いままの場合は、一度ホーム画面／デスクトップの古いアイコンを削除してから再度インストールすると新しいアイコンに更新されます。',
        );
        return;
      }
      if (this.deferredInstallPrompt) {
        void this.deferredInstallPrompt.prompt().then(() => {
          this.deferredInstallPrompt = null;
        });
      } else {
        const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
        const isAndroid = /android/i.test(navigator.userAgent);
        if (isIos) {
          window.alert(
            '📱 iPhone / iPad で「アプリ」として使う方法：\n\n1. 必ず「Safari」でこのページを開く（LINE内ブラウザやChromeではWebのままになります）\n2. 画面下の「共有ボタン（□に↑）」をタップ\n3.「ホーム画面に追加」→「追加」をタップ\n\n追加されたアイコンから開くと、URLバーなしのフルスクリーンアプリとして起動します！',
          );
        } else if (isAndroid) {
          window.alert(
            '📱 Android で「アプリ」として使う方法：\n\n1.「Chrome」でこのページを開く\n2. 右上の「︙」メニュー →「アプリをインストール」（または「ホーム画面に追加 → インストール」）をタップ\n\n※「ショートカットを作成」ではなく「インストール」を選ぶと、ブラウザではなくアプリとして起動します！',
          );
        } else {
          window.alert(
            '💻 PC で「アプリ」として追加・アイコン更新する方法：\n\n・Chrome / Edge のアドレスバー右端にある「インストール（🖥️↓）」をクリックしてください。\n・すでに古いアイコンが入っている場合は、一度アンインストールしてから入れ直すと新しいシンプルなアイコンになります！',
          );
        }
      }
    });

    this.nameInput.value = this.inventory.playerName;
    this.roomInput.value = this.inventory.roomId;
    this.partyInput.value = this.inventory.partyName;
    this.serverUrlInput.value = this.inventory.serverUrl;

    const commitProfile = () => {
      this.inventory.setPlayerProfile(
        this.nameInput.value,
        this.roomInput.value,
        this.serverUrlInput.value,
        this.partyInput.value,
      );
      this.callbacks.onProfileChange(
        this.inventory.playerName,
        this.inventory.roomId,
        this.inventory.serverUrl,
      );
    };
    this.nameInput.addEventListener('change', commitProfile);
    this.roomInput.addEventListener('change', commitProfile);
    this.partyInput.addEventListener('change', commitProfile);
    this.serverUrlInput.addEventListener('change', commitProfile);

    this.root.querySelector('[data-action="start"]')?.addEventListener('click', () => {
      commitProfile();
      this.callbacks.onStartGame(this.selectedDifficulty);
    });
    this.root.querySelector('[data-action="test-room"]')?.addEventListener('click', () => {
      commitProfile();
      this.callbacks.onStartTestRoom();
    });
    this.updateBtn.addEventListener('click', () => {
      if (this.updateAvailable) {
        window.location.reload();
      } else {
        void this.checkForUpdate(true);
      }
    });

    // 起動時にもバックグラウンドで更新をチェック
    void this.checkForUpdate(false);
    this.root.querySelector('[data-action="bag"]')?.addEventListener('click', () => {
      this.callbacks.onOpenBag();
    });
    this.root.querySelector('[data-action="shop"]')?.addEventListener('click', () => {
      this.callbacks.onOpenShop();
    });
    this.root.querySelector('[data-action="maps"]')?.addEventListener('click', () => {
      this.callbacks.onOpenMaps();
    });
    this.root.querySelector('[data-action="encyclopedia"]')?.addEventListener('click', () => {
      this.callbacks.onOpenEncyclopedia();
    });
    this.root.querySelector('[data-action="crane"]')?.addEventListener('click', () => {
      this.callbacks.onOpenCrane();
    });
    this.root.querySelector('[data-action="settings"]')?.addEventListener('click', () => {
      this.callbacks.onOpenSettings();
    });
    this.root.querySelector('[data-action="backup-code"]')?.addEventListener('click', () => {
      this.callbacks.onOpenBackupCode();
    });
    this.root.querySelector('[data-action="admin-warp"]')?.addEventListener('click', () => {
      this.callbacks.onOpenAdminWarp();
    });

    this.inventory.onChange(() => this.renderSummary());
    this.renderDifficulties();
    this.renderSummary();
  }

  setOnlineStatus(text: string): void {
    this.onlineStatusEl.textContent = text;
  }

  private async checkForUpdate(manual: boolean): Promise<void> {
    if (manual) {
      this.updateBtn.textContent = '🔄 更新確認中...';
    }
    const { hasUpdate, changelog } = await fetchLatestUpdateInfo();
    if (hasUpdate) {
      this.updateAvailable = true;
      this.updateBtn.textContent = '✨ 新しい更新あり！内容を見る';
      this.updateBtn.classList.remove('btn-secondary');
      this.updateBtn.classList.add('btn-primary');
    } else if (manual) {
      this.updateBtn.textContent = '🔄 更新確認';
    }
    if (manual) {
      this.callbacks.onShowUpdateModal(hasUpdate, changelog);
    }
  }

  show(): void {
    this.root.classList.remove('hidden');
    this.nameInput.value = this.inventory.playerName;
    this.roomInput.value = this.inventory.roomId;
    this.renderSummary();
  }

  hide(): void {
    this.root.classList.add('hidden');
  }

  private renderDifficulties(): void {
    this.diffContainerEl.innerHTML = '';
    for (const diff of DIFFICULTY_LIST) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `diff-card diff-${diff.id} ${this.selectedDifficulty === diff.id ? 'active' : ''}`;
      card.innerHTML = `
        <div class="diff-top">
          <span class="diff-label">${diff.label}</span>
          <span class="diff-badge">${diff.badge}</span>
        </div>
        <div class="diff-count">${diff.maxLevelsNote}</div>
        <div class="diff-desc">${diff.description}</div>
      `;
      card.addEventListener('click', () => {
        this.selectedDifficulty = diff.id;
        this.renderDifficulties();
      });
      this.diffContainerEl.appendChild(card);
    }
  }

  private renderSummary(): void {
    const totalItems = this.inventory.getTotalItemCount();
    const flPct = Math.round((this.inventory.flashlightSeconds / FLASHLIGHT_MAX_SECONDS) * 100);
    const smallBag = `${this.inventory.smallBagCount}/3個 (15×15)`;
    const basketCount = this.inventory.basket.length;
    this.summaryEl.innerHTML = `
      <span>🎒 持ち越し: <strong>${totalItems}個</strong></span>
      <span>🧺 かご: <strong>${basketCount}/6個</strong></span>
      <span>📦 小カバン: <strong>${smallBag}</strong></span>
      <span>🔦 ライト: <strong>${flPct}%</strong></span>
      <span>🪙 コイン: <strong>${this.inventory.craneCredits}</strong></span>
    `;
  }
}
