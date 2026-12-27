import {
  DIFFICULTY_LIST,
  FLASHLIGHT_MAX_SECONDS,
  type DifficultyId,
} from '@backrooms/shared';
import type { InventoryManager } from '../inventory/InventoryManager';

export interface MainMenuCallbacks {
  onStartGame: (difficulty: DifficultyId) => void;
  onOpenBag: () => void;
  onOpenCrane: () => void;
}

export class MainMenu {
  readonly root: HTMLDivElement;
  private selectedDifficulty: DifficultyId = 'easy';
  private readonly inventory: InventoryManager;
  private readonly callbacks: MainMenuCallbacks;

  private readonly summaryEl: HTMLDivElement;
  private readonly diffContainerEl: HTMLDivElement;

  constructor(inventory: InventoryManager, callbacks: MainMenuCallbacks) {
    this.inventory = inventory;
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.className = 'main-menu-overlay';
    this.root.innerHTML = `
      <div class="main-menu-card">
        <div class="menu-title-block">
          <div class="menu-kicker">3D WORLD × 2D ITEMS ／ 全機種対応</div>
          <h1>BACKROOMS <span>3999</span></h1>
          <p class="menu-desc">Fandom Wiki ルートを辿り、徘徊するエンティティを掻い潜って <strong>Level 3999 (The True Ending)</strong> を目指せ。</p>
        </div>

        <div class="menu-carryover-bar" data-summary></div>

        <div class="menu-section-title">難易度選択（Fandom Wiki ルート → Level 3999 ゴール）</div>
        <div class="difficulty-grid" data-diff-grid></div>

        <div class="menu-actions">
          <button class="btn btn-primary btn-lg" data-action="start">▶ 探索開始（持ち込み可）</button>
          <button class="btn btn-accent btn-lg" data-action="bag">🎒 カバン整理</button>
          <button class="btn btn-secondary btn-lg" data-action="crane">🕹️ クレーンゲーム</button>
        </div>

        <div class="menu-footer-note">
          PC: WASD移動 / マウスドラッグ視点 / Shiftダッシュ / Bカバン / Fライト / E使用<br/>
          スマホ・タブレット: 左スティック移動 / 右スワイプ視点 / 下部ボタンで手持ち切替・使用・途中退出可能
        </div>
      </div>
    `;

    this.summaryEl = this.root.querySelector('[data-summary]')!;
    this.diffContainerEl = this.root.querySelector('[data-diff-grid]')!;

    this.root.querySelector('[data-action="start"]')?.addEventListener('click', () => {
      this.callbacks.onStartGame(this.selectedDifficulty);
    });
    this.root.querySelector('[data-action="bag"]')?.addEventListener('click', () => {
      this.callbacks.onOpenBag();
    });
    this.root.querySelector('[data-action="crane"]')?.addEventListener('click', () => {
      this.callbacks.onOpenCrane();
    });

    this.inventory.onChange(() => this.renderSummary());
    this.renderDifficulties();
    this.renderSummary();
  }

  show(): void {
    this.root.classList.remove('hidden');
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
    const totalItems = this.inventory.items.length + (this.inventory.mainHand ? 1 : 0);
    const flPct = Math.round((this.inventory.flashlightSeconds / FLASHLIGHT_MAX_SECONDS) * 100);
    const smallBag = this.inventory.smallBagUnlocked ? '解放済(15×15)' : '未解放';
    this.summaryEl.innerHTML = `
      <span>🎒 持ち越しアイテム: <strong>${totalItems}個</strong></span>
      <span>📦 小さいカバン: <strong>${smallBag}</strong></span>
      <span>🔦 懐中電灯: <strong>${flPct}%</strong></span>
      <span>🪙 クレーンコイン: <strong>${this.inventory.craneCredits}</strong></span>
    `;
  }
}
