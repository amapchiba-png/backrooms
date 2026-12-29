import {
  DIFFICULTY_LIST,
  FLASHLIGHT_MAX_SECONDS,
  type DifficultyId,
} from '@backrooms/shared';
import type { InventoryManager } from '../inventory/InventoryManager';
import { normalizeSerialCode, STARTER_1000_SERIAL_CODE } from './PlayRoomsModal';
import { fetchLatestUpdateInfo, type UpdateChangelog } from './UpdateNotesModal';

export interface MainMenuCallbacks {
  onStartGame: (difficulty: DifficultyId) => void;
  onStartTestRoom: () => void;
  onOpenBag: () => void;
  onOpenCrane: () => void;
  onOpenEntityBreeding: () => void;
  onOpenCoinPusher: () => void;
  onOpenExchange: () => void;
  onOpenWeaponLab: () => void;
  onOpenCookingLab: () => void;
  onOpenShop: () => void;
  onOpenMaps: () => void;
  onOpenEncyclopedia: () => void;
  onOpenBackupCode: () => void;
  onOpenSerialCode: () => void;
  onOpenAdminWarp: () => void;
  onOpenSettings: () => void;
  onMenuCamModeChange: (mode: 'auto' | 'overview' | 'p0' | 'p1' | 'p2') => void;
  onMenuCamDrag: (dx: number, dy: number) => void;
  onUnlockVoice: () => void;
  onShowUpdateModal: (hasUpdate: boolean, changelog: UpdateChangelog | null) => void;
  onProfileChange: (playerName: string, roomId: string, serverUrl: string) => void;
}

type MenuSubView = 'home' | 'play' | 'fun' | 'settings';

export class MainMenu {
  readonly root: HTMLDivElement;
  private selectedDifficulty: DifficultyId = 'easy';
  private activeSubView: MenuSubView = 'home';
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
  private readonly serialBadgeEl: HTMLSpanElement;

  private readonly homeCenterEl: HTMLDivElement;
  private readonly movieBadgeEl: HTMLDivElement;
  private readonly povHudEl: HTMLDivElement;
  private readonly povCrosshairEl: HTMLDivElement;
  private readonly povSanityEl: HTMLDivElement;
  private readonly povStaminaEl: HTMLDivElement;
  private readonly speechBoxEl: HTMLDivElement;
  private readonly speechQueueEl: HTMLDivElement;
  private readonly playPanelEl: HTMLDivElement;
  private readonly funPanelEl: HTMLDivElement;
  private readonly settingsPanelEl: HTMLDivElement;

  private deferredInstallPrompt: {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
  } | null = null;
  private updateAvailable = false;

  constructor(inventory: InventoryManager, callbacks: MainMenuCallbacks) {
    this.inventory = inventory;
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.className = 'main-menu-overlay main-menu-movie-bg';
    this.root.innerHTML = `
      <div class="menu-shell">
        <!-- 上部：プレイヤーやサーバーなどの設定枠 -->
        <header class="menu-top-bar">
          <div class="menu-top-brand">
            <span class="menu-live-dot"></span>
            <span class="menu-top-title">BACKROOMS <strong>3999</strong></span>
            <span class="online-pill" data-online-status>🌐 オンライン待機中</span>
          </div>
          <div class="menu-online-bar compact">
            <div class="online-field">
              <label>👤 プレイヤー名</label>
              <input type="text" data-player-name maxlength="24" placeholder="Wanderer" />
            </div>
            <div class="online-field">
              <label>🌐 ルーム名</label>
              <input type="text" data-room-id maxlength="24" placeholder="default" />
            </div>
            <div class="online-field">
              <label>🤝 パーティー名</label>
              <input type="text" data-party-name maxlength="24" placeholder="空欄=ソロ" />
            </div>
            <div class="online-field">
              <label>🔌 サーバーURL</label>
              <input type="text" data-server-url maxlength="120" placeholder="wss://..." />
            </div>
          </div>
          <div class="menu-carryover-bar compact" data-summary></div>
        </header>

        <!-- メインステージ：左メニュー / 中央ムービー＆サブパネル / 右メニュー -->
        <div class="menu-stage">
          <!-- 左メニュー -->
          <nav class="menu-side-col menu-side-left">
            <button type="button" class="menu-side-btn primary" data-nav="play">
              <span class="menu-side-ico">▶</span>
              <span>プレイ</span>
            </button>
            <button type="button" class="menu-side-btn accent" data-action="bag">
              <span class="menu-side-ico">🎒</span>
              <span>カバン＆かご整理</span>
            </button>
            <button type="button" class="menu-side-btn" data-action="maps">
              <span class="menu-side-ico">🗺️</span>
              <span>地図を見る</span>
            </button>
            <button type="button" class="menu-side-btn" data-action="admin-warp">
              <span class="menu-side-ico">🔐</span>
              <span>管理者ワープ</span>
            </button>
          </nav>

          <!-- 中央エリア：通常時は背景の俯瞰ムービー／時々一人称プレイ画面＆会話を見せる -->
          <main class="menu-center-stage">
            <div class="menu-home-center" data-view-home>
              <div class="menu-movie-badge" data-movie-badge>🎥 CAM-01 // HAZMAT TEAM LIVE</div>
              <div class="menu-cam-switcher" data-cam-switcher>
                <button type="button" class="menu-cam-btn active" data-cam-mode="auto">🔄 自動</button>
                <button type="button" class="menu-cam-btn" data-cam-mode="overview">🎥 俯瞰</button>
                <button type="button" class="menu-cam-btn" data-cam-mode="p0">👤 1視点</button>
                <button type="button" class="menu-cam-btn" data-cam-mode="p1">👤 2視点</button>
                <button type="button" class="menu-cam-btn" data-cam-mode="p2">👤 3視点</button>
                <button type="button" class="menu-cam-btn" data-action="unlock-voice" title="スマホで声が聞こえない時はここをタップ！">🔊 声ON</button>
              </div>
              <!-- 時々切り替わる一人称プレイ画面風の軽量HUDオーバーレイ -->
              <div class="menu-pov-hud hidden" data-pov-hud>
                <div class="menu-pov-bars">
                  <div class="menu-pov-row"><span>正気度</span><div class="menu-pov-track"><div class="menu-pov-fill sanity" data-pov-sanity style="width:88%;"></div></div></div>
                  <div class="menu-pov-row"><span>スタミナ</span><div class="menu-pov-track"><div class="menu-pov-fill stamina" data-pov-stamina style="width:76%;"></div></div></div>
                </div>
                <div class="menu-pov-crosshair" data-pov-crosshair>+</div>
              </div>
              <div class="menu-speech-feed" data-speech-feed></div>
              <div class="menu-speech-queue" data-speech-queue></div>
              <div class="menu-hero-title">
                <h1>BACKROOMS <span>3999</span></h1>
                <p>中央を長押し＆ドラッグで視点回転 ／ 熟練コース順でチーム探索中</p>
              </div>
            </div>

            <!-- 「プレイ」サブ画面 -->
            <section class="menu-subpanel hidden" data-view-play>
              <div class="menu-subpanel-head">
                <h2>▶ プレイ — 難易度選択</h2>
                <button type="button" class="btn btn-secondary btn-small" data-back-home>← 戻る</button>
              </div>
              <div class="difficulty-grid" data-diff-grid></div>
              <div class="menu-subpanel-actions">
                <button type="button" class="btn btn-primary btn-lg" data-action="start">▶ 探索開始（持ち込み可）</button>
                <button type="button" class="btn btn-secondary btn-lg" data-action="test-room">🧪 試し部屋に入る</button>
                <button type="button" class="btn btn-accent btn-lg" data-action="bag-from-play">🎒 カバン＆かご整理</button>
                <button type="button" class="btn btn-secondary btn-lg" data-back-home>← 戻る</button>
              </div>
            </section>

            <!-- 「遊ぶ」サブ画面 -->
            <section class="menu-subpanel hidden" data-view-fun>
              <div class="menu-subpanel-head">
                <h2>🎮 遊ぶ — ミニゲーム＆開発室</h2>
                <button type="button" class="btn btn-secondary btn-small" data-back-home>← 戻る</button>
              </div>
              <div class="menu-fun-grid">
                <button type="button" class="menu-fun-card" data-action="crane">
                  <div class="menu-fun-ico">🕹️</div>
                  <div class="menu-fun-title">クレーンゲーム</div>
                  <div class="menu-fun-desc">コインでアイテムやぬいぐるみをキャッチ！</div>
                </button>
                <button type="button" class="menu-fun-card" data-action="breeding">
                  <div class="menu-fun-ico">🥚</div>
                  <div class="menu-fun-title">エンティティ育成ゲーム</div>
                  <div class="menu-fun-desc">飲食・ぬいぐるみを渡して冒険！アイテム・特殊段ボール・青いコインを持ち帰る</div>
                </button>
                <button type="button" class="menu-fun-card" data-action="coin-pusher">
                  <div class="menu-fun-ico">🪙</div>
                  <div class="menu-fun-title">コインプッシャー</div>
                  <div class="menu-fun-desc">赤いコイン(50枚分)や青いコイン(赤×12枚=600枚分)を押し落とせ！</div>
                </button>
                <button type="button" class="menu-fun-card" data-action="exchange">
                  <div class="menu-fun-ico">💱</div>
                  <div class="menu-fun-title">両替機</div>
                  <div class="menu-fun-desc">通常コイン50枚 ⇄ 赤いコイン1枚 をいつでも両替</div>
                </button>
                <button type="button" class="menu-fun-card" data-action="weapon-lab">
                  <div class="menu-fun-ico">⚒️</div>
                  <div class="menu-fun-title">武器開発室</div>
                  <div class="menu-fun-desc">フェイスリングにアイテムを渡して育成ゲーム用の武器を作成</div>
                </button>
                <button type="button" class="menu-fun-card" data-action="cooking-lab">
                  <div class="menu-fun-ico">🍳</div>
                  <div class="menu-fun-title">料理開発室</div>
                  <div class="menu-fun-desc">倒した敵を絶品料理へ変換（※安全性に問題はない）</div>
                </button>
                <button type="button" class="menu-fun-card" data-action="shop">
                  <div class="menu-fun-ico">🏪</div>
                  <div class="menu-fun-title">売店</div>
                  <div class="menu-fun-desc">コインで探索アイテムやヘッドホンを購入</div>
                </button>
              </div>
              <div style="display:flex;justify-content:flex-end;margin-top:6px;">
                <button type="button" class="btn btn-secondary" data-back-home>← 戻る</button>
              </div>
            </section>

            <!-- 「設定」サブ画面 -->
            <section class="menu-subpanel hidden" data-view-settings>
              <div class="menu-subpanel-head">
                <h2>⚙️ 設定</h2>
                <button type="button" class="btn btn-secondary btn-small" data-back-home>← 戻る</button>
              </div>
              <div class="menu-settings-stack">
                <button type="button" class="btn btn-accent btn-lg" data-action="backup-code">💾 セーブデータの読み込み・引継ぎ</button>
                <button type="button" class="btn btn-primary btn-lg" data-action="serial-code-settings">🎁 シリアルナンバー入力（初回1000🪙特典あり）</button>
                <button type="button" class="btn btn-secondary btn-lg" data-action="install-app">📲 ホーム画面 / デスクトップに追加</button>
                <button type="button" class="btn btn-primary btn-lg" data-action="settings-modal">⚙️ 設定・音楽</button>
                <button type="button" class="btn btn-secondary btn-lg" data-action="check-update">🔄 更新確認</button>
                <button type="button" class="btn btn-secondary" data-back-home>← 戻る</button>
              </div>
            </section>
          </main>

          <!-- 右メニュー -->
          <nav class="menu-side-col menu-side-right">
            <button type="button" class="menu-side-btn" data-action="encyclopedia">
              <span class="menu-side-ico">📖</span>
              <span>図鑑</span>
            </button>
            <button type="button" class="menu-side-btn accent" data-nav="fun">
              <span class="menu-side-ico">🎮</span>
              <span>遊ぶ</span>
            </button>
            <button type="button" class="menu-side-btn" data-nav="settings">
              <span class="menu-side-ico">⚙️</span>
              <span>設定</span>
            </button>
            <button type="button" class="menu-side-btn primary" data-action="serial-code" style="position:relative;">
              <span class="menu-side-ico">🎁</span>
              <span>シリアルコード</span>
              <span data-serial-badge style="font-size:10px;padding:2px 6px;border-radius:999px;background:#facc15;color:#1c1917;font-weight:800;margin-left:auto;">1000🪙</span>
            </button>
          </nav>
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
    this.serialBadgeEl = this.root.querySelector('[data-serial-badge]')!;

    this.homeCenterEl = this.root.querySelector('[data-view-home]')!;
    this.movieBadgeEl = this.root.querySelector('[data-movie-badge]')!;
    this.povHudEl = this.root.querySelector('[data-pov-hud]')!;
    this.povCrosshairEl = this.root.querySelector('[data-pov-crosshair]')!;
    this.povSanityEl = this.root.querySelector('[data-pov-sanity]')!;
    this.povStaminaEl = this.root.querySelector('[data-pov-stamina]')!;
    this.speechBoxEl = this.root.querySelector('[data-speech-feed]')!;
    this.speechQueueEl = this.root.querySelector('[data-speech-queue]')!;
    this.playPanelEl = this.root.querySelector('[data-view-play]')!;
    this.funPanelEl = this.root.querySelector('[data-view-fun]')!;
    this.settingsPanelEl = this.root.querySelector('[data-view-settings]')!;

    const isElectronApp = /electron/i.test(navigator.userAgent);
    const isStandaloneApp =
      isElectronApp ||
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    if (isElectronApp) {
      this.installAppBtn.textContent = '🖥️ 単体デスクトップアプリで起動中（Edge不要）';
    } else if (isStandaloneApp) {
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
      this.installAppBtn.textContent = '✅ アプリとして起動中';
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
            '📱 iPhone / iPad で「アプリ」として使う方法：\n\n1. 必ず「Safari」でこのページを開く\n2. 画面下の「共有ボタン（□に↑）」をタップ\n3.「ホーム画面に追加」→「追加」をタップ',
          );
        } else if (isAndroid) {
          window.alert(
            '📱 Android で「アプリ」として使う方法：\n\n1.「Chrome」でこのページを開く\n2. 右上の「︙」メニュー →「アプリをインストール」をタップ',
          );
        } else {
          window.alert(
            '💻 PC で「アプリ」として追加する方法：\n\n・Chrome / Edge のアドレスバー右端にある「インストール（🖥️↓）」をクリックしてください。',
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

    // サブ画面ナビゲーション
    this.root.querySelectorAll<HTMLButtonElement>('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.nav as MenuSubView;
        this.setSubView(this.activeSubView === target ? 'home' : target);
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-back-home]').forEach((btn) => {
      btn.addEventListener('click', () => this.setSubView('home'));
    });

    // 各ボタンのハンドラ
    this.root.querySelector('[data-action="start"]')?.addEventListener('click', () => {
      commitProfile();
      this.callbacks.onStartGame(this.selectedDifficulty);
    });
    this.root.querySelector('[data-action="test-room"]')?.addEventListener('click', () => {
      commitProfile();
      this.callbacks.onStartTestRoom();
    });
    this.root.querySelector('[data-action="bag"]')?.addEventListener('click', () => this.callbacks.onOpenBag());
    this.root.querySelector('[data-action="bag-from-play"]')?.addEventListener('click', () => this.callbacks.onOpenBag());
    this.root.querySelector('[data-action="maps"]')?.addEventListener('click', () => this.callbacks.onOpenMaps());
    this.root.querySelector('[data-action="admin-warp"]')?.addEventListener('click', () => this.callbacks.onOpenAdminWarp());
    this.root.querySelector('[data-action="encyclopedia"]')?.addEventListener('click', () => this.callbacks.onOpenEncyclopedia());

    this.root.querySelector('[data-action="crane"]')?.addEventListener('click', () => this.callbacks.onOpenCrane());
    this.root.querySelector('[data-action="breeding"]')?.addEventListener('click', () => this.callbacks.onOpenEntityBreeding());
    this.root.querySelector('[data-action="coin-pusher"]')?.addEventListener('click', () => this.callbacks.onOpenCoinPusher());
    this.root.querySelector('[data-action="exchange"]')?.addEventListener('click', () => this.callbacks.onOpenExchange());
    this.root.querySelector('[data-action="weapon-lab"]')?.addEventListener('click', () => this.callbacks.onOpenWeaponLab());
    this.root.querySelector('[data-action="cooking-lab"]')?.addEventListener('click', () => this.callbacks.onOpenCookingLab());
    this.root.querySelector('[data-action="shop"]')?.addEventListener('click', () => this.callbacks.onOpenShop());

    this.root.querySelector('[data-action="backup-code"]')?.addEventListener('click', () => this.callbacks.onOpenBackupCode());
    this.root.querySelector('[data-action="serial-code"]')?.addEventListener('click', () => this.callbacks.onOpenSerialCode());
    this.root.querySelector('[data-action="serial-code-settings"]')?.addEventListener('click', () => this.callbacks.onOpenSerialCode());
    this.root.querySelector('[data-action="settings-modal"]')?.addEventListener('click', () => this.callbacks.onOpenSettings());

    const camBtns = Array.from(this.root.querySelectorAll<HTMLButtonElement>('[data-cam-mode]'));
    camBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.camMode as 'auto' | 'overview' | 'p0' | 'p1' | 'p2';
        camBtns.forEach((b) => b.classList.toggle('active', b === btn));
        this.callbacks.onMenuCamModeChange(mode);
      });
    });

    const voiceBtn = this.root.querySelector<HTMLButtonElement>('[data-action="unlock-voice"]');
    voiceBtn?.addEventListener('click', () => {
      this.callbacks.onUnlockVoice();
      voiceBtn.classList.add('active');
      voiceBtn.textContent = '🔊 声ON中';
    });

    // 中央エリアを長押ししながらドラッグすると3Dカメラを自在に回転！
    let camDragPointerId: number | null = null;
    let camDragLastX = 0;
    let camDragLastY = 0;
    this.homeCenterEl.addEventListener('pointerdown', (e) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, input, select, textarea, a')) return;
      camDragPointerId = e.pointerId;
      camDragLastX = e.clientX;
      camDragLastY = e.clientY;
      this.homeCenterEl.classList.add('dragging');
      try {
        this.homeCenterEl.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure
      }
    });
    this.homeCenterEl.addEventListener('pointermove', (e) => {
      if (camDragPointerId !== e.pointerId) return;
      const dx = e.clientX - camDragLastX;
      const dy = e.clientY - camDragLastY;
      camDragLastX = e.clientX;
      camDragLastY = e.clientY;
      this.callbacks.onMenuCamDrag(dx, dy);
    });
    const endCamDrag = (e: PointerEvent) => {
      if (camDragPointerId !== e.pointerId) return;
      camDragPointerId = null;
      this.homeCenterEl.classList.remove('dragging');
    };
    this.homeCenterEl.addEventListener('pointerup', endCamDrag);
    this.homeCenterEl.addEventListener('pointercancel', endCamDrag);

    this.updateBtn.addEventListener('click', () => {
      if (this.updateAvailable) {
        window.location.reload();
      } else {
        void this.checkForUpdate(true);
      }
    });

    void this.checkForUpdate(false);

    this.inventory.onChange(() => this.renderSummary());
    this.renderDifficulties();
    this.renderSummary();
    this.setSubView('home');
  }

  private setSubView(view: MenuSubView): void {
    this.activeSubView = view;
    this.homeCenterEl.classList.toggle('hidden', view !== 'home');
    this.playPanelEl.classList.toggle('hidden', view !== 'play');
    this.funPanelEl.classList.toggle('hidden', view !== 'fun');
    this.settingsPanelEl.classList.toggle('hidden', view !== 'settings');

    this.root.querySelectorAll<HTMLButtonElement>('[data-nav]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.nav === view);
    });
  }

  setOnlineStatus(text: string): void {
    this.onlineStatusEl.textContent = text;
  }

  setMovieStatus(text: string): void {
    if (this.movieBadgeEl.textContent !== text) {
      this.movieBadgeEl.textContent = text;
    }
  }

  setMoviePovMode(active: boolean, sanityPct = 90, staminaPct = 80): void {
    this.povHudEl.classList.toggle('hidden', !active);
    this.povCrosshairEl.classList.toggle('hidden', !active);
    if (active) {
      this.povSanityEl.style.width = `${Math.max(10, Math.min(100, Math.round(sanityPct)))}%`;
      this.povStaminaEl.style.width = `${Math.max(10, Math.min(100, Math.round(staminaPct)))}%`;
    }
  }

  pushMovieDialogue(speaker: string, text: string, tone: 'normal' | 'alert' | 'item' = 'normal'): void {
    // 前の行の発話中ハイライトを外し、上から下へ順番に追加して最新行をハイライトする
    this.speechBoxEl.querySelectorAll('.menu-speech-line.is-speaking').forEach((el) => {
      el.classList.remove('is-speaking');
    });
    const line = document.createElement('div');
    line.className = `menu-speech-line tone-${tone} is-speaking`;
    line.innerHTML = `<span class="menu-speech-speaker">🔊 ${speaker}</span><span class="menu-speech-text">「${text}」</span>`;
    this.speechBoxEl.appendChild(line);
    while (this.speechBoxEl.children.length > 3) {
      this.speechBoxEl.removeChild(this.speechBoxEl.firstElementChild!);
    }
  }

  /** 今話している行の下に「これから話す予定のセリフ」を表示（1件=少し早口 / 2件以上=早口モード） */
  setUpcomingMovieDialogue(
    upcoming: Array<{ speaker: string; text: string }>,
    speedTier: 0 | 1 | 2,
  ): void {
    if (upcoming.length === 0) {
      this.speechQueueEl.innerHTML = '';
      return;
    }
    const preview = upcoming.slice(0, 3);
    const badge =
      speedTier >= 2
        ? `<span class="menu-speech-fast-badge">⏩⏩ 早口モード（待機 ${upcoming.length}件・追いつき中）</span>`
        : speedTier === 1
          ? `<span class="menu-speech-wait-badge">⏩ 少し早口（次の話あり）</span>`
          : `<span class="menu-speech-wait-badge">⏳ 次の会話（待機 ${upcoming.length}件）</span>`;
    const rows = preview
      .map(
        (u) =>
          `<div class="menu-speech-upcoming-line"><span>${u.speaker}</span>「${u.text}」</div>`,
      )
      .join('');
    this.speechQueueEl.innerHTML = `${badge}${rows}`;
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
    const companions = this.inventory.entityBreeding.companions.length;
    this.summaryEl.innerHTML = `
      <span>🎒 持ち越し: <strong>${totalItems}個</strong></span>
      <span>🔦 ライト: <strong>${flPct}%</strong></span>
      <span>🪙 コイン: <strong>${this.inventory.craneCredits}</strong></span>
      <span>🔴 赤コイン: <strong>${this.inventory.redCoins}</strong></span>
      <span>🔵 青コイン: <strong>${this.inventory.blueCoins}</strong></span>
      <span>👾 育成仲間: <strong>${companions}体</strong></span>
    `;
    const starterClaimed = this.inventory.redeemedSerialCodes.some(
      (c) => normalizeSerialCode(c) === normalizeSerialCode(STARTER_1000_SERIAL_CODE),
    );
    this.serialBadgeEl.classList.toggle('hidden', starterClaimed);
  }
}
