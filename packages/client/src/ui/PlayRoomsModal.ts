import { ITEM_DEFINITIONS, type ItemTypeId } from '@backrooms/shared';
import {
  RED_COIN_VALUE,
  type CraftedEntityWeapon,
  type InventoryManager,
} from '../inventory/InventoryManager';
import { getItemIconDataUrl } from '../inventory/ItemArt';
import { COOKED_DISH_CATALOG, getBreedEntitySpec } from './EntityBreedingModal';

/* =========================================================
 * 1. 両替機 (コイン ⇄ 赤いコイン)
 * ========================================================= */
export class ExchangeModal {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly onClose: () => void;
  private readonly balanceEl: HTMLDivElement;
  private readonly msgEl: HTMLDivElement;

  constructor(inventory: InventoryManager, onClose: () => void) {
    this.inventory = inventory;
    this.onClose = onClose;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card" style="width:min(560px,100%);">
        <div class="modal-header">
          <div>
            <h2>💱 両替機</h2>
            <p class="modal-sub">通常コイン ${RED_COIN_VALUE}枚 ⇄ 赤いコイン 1枚 をいつでも相互に両替できます。</p>
          </div>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>

        <div class="menu-carryover-bar" data-ex-balance></div>
        <div class="play-status-banner" data-ex-msg>両替したい方向を選んでください。</div>

        <div class="play-grid" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr));">
          <div class="play-card">
            <div class="play-card-title">🪙 → 🔴 赤いコインへ両替</div>
            <div class="play-card-sub">通常コイン ${RED_COIN_VALUE}枚 で 赤いコイン 1枚</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
              <button type="button" class="btn btn-primary btn-small" data-to-red="1">1枚両替 (50🪙)</button>
              <button type="button" class="btn btn-primary btn-small" data-to-red="5">5枚両替 (250🪙)</button>
              <button type="button" class="btn btn-accent btn-small" data-to-red="all">全部両替</button>
            </div>
          </div>

          <div class="play-card">
            <div class="play-card-title">🔴 → 🪙 通常コインへ両替</div>
            <div class="play-card-sub">赤いコイン 1枚 で 通常コイン ${RED_COIN_VALUE}枚</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
              <button type="button" class="btn btn-danger btn-small" data-to-gold="1">1枚両替 (+50🪙)</button>
              <button type="button" class="btn btn-danger btn-small" data-to-gold="5">5枚両替 (+250🪙)</button>
              <button type="button" class="btn btn-accent btn-small" data-to-gold="all">全部両替</button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.balanceEl = this.root.querySelector('[data-ex-balance]')!;
    this.msgEl = this.root.querySelector('[data-ex-msg]')!;
    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());

    this.root.querySelectorAll<HTMLButtonElement>('[data-to-red]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.toRed!;
        const count =
          mode === 'all' ? Math.floor(this.inventory.craneCredits / RED_COIN_VALUE) : Number(mode);
        if (count <= 0 || !this.inventory.exchangeCoinsToRed(count)) {
          this.msgEl.textContent = `⚠ 通常コインが足りません（最低 ${RED_COIN_VALUE}枚 必要です）`;
        } else {
          this.msgEl.textContent = `✅ 通常コイン ${count * RED_COIN_VALUE}枚 → 🔴赤いコイン ${count}枚 に両替しました！`;
        }
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-to-gold]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.toGold!;
        const count = mode === 'all' ? this.inventory.redCoins : Number(mode);
        if (count <= 0 || !this.inventory.exchangeRedToCoins(count)) {
          this.msgEl.textContent = '⚠ 赤いコインが足りません！';
        } else {
          this.msgEl.textContent = `✅ 🔴赤いコイン ${count}枚 → 🪙通常コイン ${count * RED_COIN_VALUE}枚 に両替しました！`;
        }
        this.render();
      });
    });

    this.inventory.onChange(() => this.render());
  }

  open(): void {
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.root.classList.add('hidden');
    this.onClose();
  }

  private render(): void {
    this.balanceEl.innerHTML = `
      <span>🪙 通常コイン: <strong>${this.inventory.craneCredits}枚</strong></span>
      <span>🔴 赤いコイン: <strong>${this.inventory.redCoins}枚</strong>（${this.inventory.redCoins * RED_COIN_VALUE}コイン分）</span>
      <span>🔵 青いコイン: <strong>${this.inventory.blueCoins}枚</strong></span>
    `;
  }
}

/* =========================================================
 * 2. 武器開発室 (フェイスリングにアイテムを渡して育成ゲーム用武器を作成)
 * ========================================================= */
function buildWeaponFromItem(typeId: ItemTypeId): Omit<CraftedEntityWeapon, 'id'> {
  const def = ITEM_DEFINITIONS[typeId];
  switch (typeId) {
    case 'battery':
    case 'battery_case':
      return {
        name: typeId === 'battery_case' ? '高圧バッテリーキャノン' : 'スタン電池ブレード',
        emoji: '⚡',
        attack: typeId === 'battery_case' ? 30 : 14,
        luck: typeId === 'battery_case' ? 14 : 6,
        sourceItem: typeId,
        description: 'フェイスリングが電池のエネルギーを圧縮して鍛えた電撃武器。',
      };
    case 'plush_light':
    case 'light_case':
      return {
        name: typeId === 'light_case' ? '閃光レーザーランチャー' : 'フラッシュスピア',
        emoji: '🔦',
        attack: typeId === 'light_case' ? 32 : 16,
        luck: typeId === 'light_case' ? 18 : 10,
        sourceItem: typeId,
        description: '暗闇の敵を怯ませる強烈な光刃。レア発見率もアップ！',
      };
    case 'needle':
    case 'cloth':
    case 'sewing_kit':
      return {
        name: typeId === 'sewing_kit' ? '裁縫マスターの銀糸鞭' : '強化ニードルダガー',
        emoji: '🪡',
        attack: typeId === 'sewing_kit' ? 28 : 13,
        luck: 12,
        sourceItem: typeId,
        description: '素早い連撃で敵を絡め取る精密武器。',
      };
    case 'almond_water':
    case 'juice':
    case 'juice_medium':
    case 'juice_small':
    case 'energy_bar':
      return {
        name: `${def.shortName}・スプラッシュ砲`,
        emoji: '🧪',
        attack: typeId === 'juice' ? 20 : 12,
        luck: 14,
        sourceItem: typeId,
        description: '飲料の成分を濃縮した不思議な推進ランチャー。',
      };
    case 'pen':
    case 'eraser':
    case 'paper':
    case 'pencil_case':
      return {
        name: 'インクの書き換えランス',
        emoji: '✒️',
        attack: 15,
        luck: 16,
        sourceItem: typeId,
        description: '空間の法則を少しだけ書き換えてお宝を引き寄せる武器。',
      };
    default:
      if (def.category === 'plush') {
        return {
          name: `${def.shortName}の守護ハンマー`,
          emoji: '🧸',
          attack: 26,
          luck: 24,
          sourceItem: typeId,
          description: 'ぬいぐるみの不思議な加護を宿した超幸運＆高火力武器！',
        };
      }
      return {
        name: `${def.shortName}カスタムギア`,
        emoji: '🔧',
        attack: 18,
        luck: 10,
        sourceItem: typeId,
        description: 'フェイスリングが丁寧に改造してくれた特製エンティティ装備。',
      };
  }
}

export class WeaponLabModal {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly onClose: () => void;
  private readonly bodyEl: HTMLDivElement;
  private readonly logEl: HTMLDivElement;
  private lastLog =
    '👤 フェイスリング（大人）が無言で優しく頷いている…。カバンのアイテムを1つ渡すと、エンティティ育成ゲーム用の武器を作ってくれる！';

  constructor(inventory: InventoryManager, onClose: () => void) {
    this.inventory = inventory;
    this.onClose = onClose;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card shop-modal-card">
        <div class="modal-header">
          <div>
            <h2>⚒️ 武器開発室（フェイスリング工房）</h2>
            <p class="modal-sub">フェイスリングに色々なアイテムを渡すと、エンティティ育成ゲームで装備できる強力な武器を作ってくれます！</p>
          </div>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>
        <div class="play-status-banner" data-wl-log></div>
        <div data-wl-body style="max-height:62vh;overflow-y:auto;padding-right:4px;"></div>
      </div>
    `;

    this.bodyEl = this.root.querySelector('[data-wl-body]')!;
    this.logEl = this.root.querySelector('[data-wl-log]')!;
    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
  }

  open(): void {
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.root.classList.add('hidden');
    this.onClose();
  }

  private craftWithItem(typeId: ItemTypeId): void {
    const inst = this.inventory.items.find((i) => i.typeId === typeId);
    if (!inst) return;
    this.inventory.removeItem(inst.instanceId);
    const spec = buildWeaponFromItem(typeId);
    const weapon: CraftedEntityWeapon = {
      id: `wp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      ...spec,
    };
    this.inventory.entityBreeding.weapons.push(weapon);
    this.inventory.commitBreedingState();
    this.lastLog = `⚒️ フェイスリングが <strong>${weapon.emoji} ${weapon.name}</strong>（攻撃+${weapon.attack} / 幸運+${weapon.luck}）を作ってくれた！育成ゲームで仲間に装備させよう！`;
    this.render();
  }

  private render(): void {
    this.logEl.innerHTML = this.lastLog;
    this.bodyEl.innerHTML = '';

    // 渡せるアイテム一覧
    const title1 = document.createElement('h3');
    title1.style.cssText = 'margin-bottom:8px;color:#7dd3fc;';
    title1.textContent = '🎒 フェイスリングに渡すアイテムを選ぶ（1個消費）';
    this.bodyEl.appendChild(title1);

    const counts = new Map<ItemTypeId, number>();
    for (const item of this.inventory.items) {
      counts.set(item.typeId, (counts.get(item.typeId) ?? 0) + 1);
    }

    const chipWrap = document.createElement('div');
    chipWrap.className = 'play-chip-list';
    if (counts.size === 0) {
      chipWrap.innerHTML =
        '<div style="font-size:12.5px;color:#94a3b8;">カバンにアイテムがありません。探索やクレーンゲーム・育成ゲームでアイテムを集めよう！</div>';
    } else {
      for (const [typeId, qty] of counts.entries()) {
        const def = ITEM_DEFINITIONS[typeId];
        const preview = buildWeaponFromItem(typeId);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-secondary btn-small';
        btn.style.cssText = 'display:inline-flex;align-items:center;gap:6px;';
        btn.innerHTML = `
          <img src="${getItemIconDataUrl(typeId)}" alt="" style="width:20px;height:20px;object-fit:contain;" />
          <span>${def.shortName}×${qty} → ${preview.emoji}攻+${preview.attack}/運+${preview.luck}</span>
        `;
        btn.addEventListener('click', () => this.craftWithItem(typeId));
        chipWrap.appendChild(btn);
      }
    }
    this.bodyEl.appendChild(chipWrap);

    // 開発済み武器一覧
    const weapons = this.inventory.entityBreeding.weapons;
    const title2 = document.createElement('h3');
    title2.style.cssText = 'margin:16px 0 8px;color:#fef08a;';
    title2.textContent = `⚔️ 開発済みの武器（${weapons.length}本）`;
    this.bodyEl.appendChild(title2);

    if (weapons.length === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'font-size:12.5px;color:#94a3b8;';
      empty.textContent = 'まだ武器がありません。上のアイテムをフェイスリングに渡してみよう！';
      this.bodyEl.appendChild(empty);
    } else {
      const grid = document.createElement('div');
      grid.className = 'play-grid';
      for (const wp of weapons) {
        const card = document.createElement('div');
        card.className = 'play-card';
        card.innerHTML = `
          <div style="font-size:24px;">${wp.emoji}</div>
          <div class="play-card-title">${wp.name}</div>
          <div class="play-card-sub">攻撃 +${wp.attack} ／ 幸運 +${wp.luck}</div>
          <div style="font-size:11.5px;color:#94a3b8;">${wp.description}</div>
        `;
        grid.appendChild(card);
      }
      this.bodyEl.appendChild(grid);
    }
  }
}

/* =========================================================
 * 3. 料理開発室 (エンティティ育成ゲームで倒した敵を安全な料理へ変換)
 * ========================================================= */
const ENEMY_TO_DISH: Record<string, string> = {
  bacteria: 'bacteria_pasta',
  hound: 'hound_grill',
  skin_stealer: 'skin_stealer_steak',
  smiler: 'smiler_curry',
  partygoer: 'partygoer_cake',
  deathmoth: 'deathmoth_chips',
  clump: 'clump_stew',
  wretch: 'wretch_ramen',
};

export class CookingLabModal {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly onClose: () => void;
  private readonly bodyEl: HTMLDivElement;
  private readonly logEl: HTMLDivElement;
  private lastLog =
    '🍳 エンティティ育成ゲームで倒した敵を美味しい料理に変えてくれる部屋です。<strong>※安全性に問題はない！</strong>';

  constructor(inventory: InventoryManager, onClose: () => void) {
    this.inventory = inventory;
    this.onClose = onClose;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card shop-modal-card">
        <div class="modal-header">
          <div>
            <h2>🍳 料理開発室 <span style="font-size:12px;padding:3px 8px;border-radius:999px;background:#14532d;color:#86efac;vertical-align:middle;">✅ 安全性に問題はない</span></h2>
            <p class="modal-sub">エンティティ育成ゲームで倒した敵を絶品料理へ調理！作った料理は育成ゲームの超強化エサにも、探索用の飲食アイテムにも変換できます。</p>
          </div>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>
        <div class="play-status-banner" data-ck-log></div>
        <div data-ck-body style="max-height:62vh;overflow-y:auto;padding-right:4px;"></div>
      </div>
    `;

    this.bodyEl = this.root.querySelector('[data-ck-body]')!;
    this.logEl = this.root.querySelector('[data-ck-log]')!;
    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
  }

  open(): void {
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.root.classList.add('hidden');
    this.onClose();
  }

  private cookEnemy(archetype: string): void {
    const b = this.inventory.entityBreeding;
    const count = b.defeatedEnemies[archetype] ?? 0;
    const dishId = ENEMY_TO_DISH[archetype] ?? 'bacteria_pasta';
    const dish = COOKED_DISH_CATALOG[dishId];
    if (count <= 0 || !dish) return;

    b.defeatedEnemies[archetype] = count - 1;
    if (b.defeatedEnemies[archetype] <= 0) delete b.defeatedEnemies[archetype];
    // 調理した料理は対応する専用 7×7 特製料理アイテムとしてカバンへ入れる！入らなければ料理ストックに保管
    const addedToBag = this.inventory.addItem(dish.itemTypeId);
    if (addedToBag) {
      this.inventory.commitBreedingState();
      this.lastLog = `🍳 <strong>${dish.emoji} ${dish.name}</strong> が完成し、<strong>7×7 サイズの特製料理</strong>としてカバンに入りました！（効果：${dish.exploreEffect} ／ ※安全性に問題はない！）`;
    } else {
      b.cookedDishes[dishId] = (b.cookedDishes[dishId] ?? 0) + 1;
      this.inventory.commitBreedingState();
      this.lastLog = `🍳 <strong>${dish.emoji} ${dish.name}</strong> が完成！（カバンに7×7の空きがないため料理ストックへ保管しました。空きを作ってからカバンへ入れられます）`;
    }
    this.render();
  }

  private packDishForExploration(dishId: string): void {
    const b = this.inventory.entityBreeding;
    const count = b.cookedDishes[dishId] ?? 0;
    const dish = COOKED_DISH_CATALOG[dishId];
    if (count <= 0 || !dish) return;
    // 対応する 7×7 の特製料理アイテムとしてカバンへ入れる！
    const added = this.inventory.addItem(dish.itemTypeId);
    if (!added) {
      this.lastLog = '⚠ カバンに 7×7 の空きスペースがありません！カバンを整理してからもう一度試してね。';
      this.render();
      return;
    }
    b.cookedDishes[dishId] = count - 1;
    if (b.cookedDishes[dishId] <= 0) delete b.cookedDishes[dishId];
    this.inventory.commitBreedingState();
    this.lastLog = `🍽️ ${dish.emoji} ${dish.name} を <strong>7×7 の特製料理</strong>としてカバンに入れました！（効果：${dish.exploreEffect} ／ 安全性に問題はない！）`;
    this.render();
  }

  private render(): void {
    this.logEl.innerHTML = this.lastLog;
    this.bodyEl.innerHTML = '';
    const b = this.inventory.entityBreeding;

    const title1 = document.createElement('h3');
    title1.style.cssText = 'margin-bottom:8px;color:#7dd3fc;';
    title1.textContent = '🥩 倒した敵を料理に変える';
    this.bodyEl.appendChild(title1);

    const defeatedEntries = Object.entries(b.defeatedEnemies).filter(([, n]) => n > 0);
    if (defeatedEntries.length === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'font-size:12.5px;color:#94a3b8;margin-bottom:12px;';
      empty.textContent =
        'まだ倒した敵がありません。エンティティ育成ゲームで仲間を冒険させると、敵を倒して持って帰ってきます！';
      this.bodyEl.appendChild(empty);
    } else {
      const grid = document.createElement('div');
      grid.className = 'play-grid';
      for (const [archetype, qty] of defeatedEntries) {
        const foe = getBreedEntitySpec(archetype);
        const dishId = ENEMY_TO_DISH[archetype] ?? 'bacteria_pasta';
        const dish = COOKED_DISH_CATALOG[dishId];
        const card = document.createElement('div');
        card.className = 'play-card';
        card.innerHTML = `
          <div class="play-card-title">${foe.emoji} ${foe.name} ×${qty}</div>
          <div class="play-card-sub">→ ${dish.emoji} ${dish.name}</div>
          <div style="font-size:11px;color:#fde047;">🍽️ 探索効果: ${dish.exploreEffect}</div>
          <div style="font-size:11px;color:#86efac;">⚔️ 育成: 戦力+${dish.powerBonus} / 幸運+${dish.luckBonus} / 時短-${dish.speedCutSec}秒</div>
          <div style="font-size:10.5px;color:#fca5a5;">💥 パーティープーパーに渡すとパーティーデストロイヤーに進化！</div>
          <button type="button" class="btn btn-primary btn-small">🍳 調理する（安全）</button>
        `;
        card.querySelector('button')?.addEventListener('click', () => this.cookEnemy(archetype));
        grid.appendChild(card);
      }
      this.bodyEl.appendChild(grid);
    }

    const title2 = document.createElement('h3');
    title2.style.cssText = 'margin:16px 0 8px;color:#fef08a;';
    title2.textContent = '🍽️ 完成した料理ストック';
    this.bodyEl.appendChild(title2);

    const dishEntries = Object.entries(b.cookedDishes).filter(([, n]) => n > 0);
    if (dishEntries.length === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'font-size:12.5px;color:#94a3b8;';
      empty.textContent = 'まだ完成した料理がありません。上の敵素材から調理してみよう！';
      this.bodyEl.appendChild(empty);
    } else {
      const grid = document.createElement('div');
      grid.className = 'play-grid';
      for (const [dishId, qty] of dishEntries) {
        const dish = COOKED_DISH_CATALOG[dishId];
        if (!dish) continue;
        const card = document.createElement('div');
        card.className = 'play-card';
        card.innerHTML = `
          <div style="font-size:24px;">${dish.emoji}</div>
          <div class="play-card-title">${dish.name} ×${qty}</div>
          <div style="font-size:11px;color:#fde047;">🍽️ 探索効果: ${dish.exploreEffect}</div>
          <div class="play-card-sub">育成でそのまま渡せます（パーティープーパー進化OK）！</div>
          <button type="button" class="btn btn-secondary btn-small">🍽️ 7×7でカバンへ入れる</button>
        `;
        card.querySelector('button')?.addEventListener('click', () => this.packDishForExploration(dishId));
        grid.appendChild(card);
      }
      this.bodyEl.appendChild(grid);
    }
  }
}


/* =========================================================
 * 4. プレイ画面からも開ける「🎮 遊ぶ」ハブモーダル
 * ========================================================= */
export interface PlayHubCallbacks {
  onOpenCrane: () => void;
  onOpenBreeding: () => void;
  onOpenCoinPusher: () => void;
  onOpenExchange: () => void;
  onOpenWeaponLab: () => void;
  onOpenCookingLab: () => void;
  onOpenShop: () => void;
  onClose: () => void;
}

export class PlayHubModal {
  readonly root: HTMLDivElement;
  private readonly callbacks: PlayHubCallbacks;

  constructor(callbacks: PlayHubCallbacks) {
    this.callbacks = callbacks;
    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card shop-modal-card" style="width:min(760px,100%);">
        <div class="modal-header">
          <div>
            <h2>🎮 遊ぶ — ミニゲーム＆開発室</h2>
            <p class="modal-sub">探索の途中でもクレーンゲーム・育成ゲーム・コインプッシャー・両替機・武器＆料理開発室を利用できます！</p>
          </div>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>
        <div class="menu-fun-grid">
          <button type="button" class="menu-fun-card" data-hub="crane">
            <div class="menu-fun-ico">🕹️</div>
            <div class="menu-fun-title">クレーンゲーム</div>
            <div class="menu-fun-desc">コインでアイテムやぬいぐるみをキャッチ！</div>
          </button>
          <button type="button" class="menu-fun-card" data-hub="breeding">
            <div class="menu-fun-ico">🥚</div>
            <div class="menu-fun-title">エンティティ育成ゲーム</div>
            <div class="menu-fun-desc">2Dバトル＆冒険でアイテム・特殊段ボール・青い箱・青いコインを獲得</div>
          </button>
          <button type="button" class="menu-fun-card" data-hub="pusher">
            <div class="menu-fun-ico">🪙</div>
            <div class="menu-fun-title">コインプッシャー</div>
            <div class="menu-fun-desc">赤いコイン(50枚分)・青いコイン(赤×12枚=600枚分)を押し落とせ！</div>
          </button>
          <button type="button" class="menu-fun-card" data-hub="exchange">
            <div class="menu-fun-ico">💱</div>
            <div class="menu-fun-title">両替機</div>
            <div class="menu-fun-desc">通常コイン50枚 ⇄ 赤いコイン1枚 を相互両替</div>
          </button>
          <button type="button" class="menu-fun-card" data-hub="weapon">
            <div class="menu-fun-ico">⚒️</div>
            <div class="menu-fun-title">武器開発室</div>
            <div class="menu-fun-desc">フェイスリングにアイテムを渡して育成用武器を開発</div>
          </button>
          <button type="button" class="menu-fun-card" data-hub="cooking">
            <div class="menu-fun-ico">🍳</div>
            <div class="menu-fun-title">料理開発室</div>
            <div class="menu-fun-desc">倒した敵を7×7の絶品料理へ（※安全性に問題はない）</div>
          </button>
          <button type="button" class="menu-fun-card" data-hub="shop">
            <div class="menu-fun-ico">🏪</div>
            <div class="menu-fun-title">売店</div>
            <div class="menu-fun-desc">医療キットや探索アイテムを購入</div>
          </button>
        </div>
      </div>
    `;

    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    const launch = (fn: () => void) => {
      this.root.classList.add('hidden');
      fn();
    };
    this.root.querySelector('[data-hub="crane"]')?.addEventListener('click', () => launch(this.callbacks.onOpenCrane));
    this.root.querySelector('[data-hub="breeding"]')?.addEventListener('click', () => launch(this.callbacks.onOpenBreeding));
    this.root.querySelector('[data-hub="pusher"]')?.addEventListener('click', () => launch(this.callbacks.onOpenCoinPusher));
    this.root.querySelector('[data-hub="exchange"]')?.addEventListener('click', () => launch(this.callbacks.onOpenExchange));
    this.root.querySelector('[data-hub="weapon"]')?.addEventListener('click', () => launch(this.callbacks.onOpenWeaponLab));
    this.root.querySelector('[data-hub="cooking"]')?.addEventListener('click', () => launch(this.callbacks.onOpenCookingLab));
    this.root.querySelector('[data-hub="shop"]')?.addEventListener('click', () => launch(this.callbacks.onOpenShop));
  }

  open(): void {
    this.root.classList.remove('hidden');
  }

  close(): void {
    this.root.classList.add('hidden');
    this.callbacks.onClose();
  }
}
