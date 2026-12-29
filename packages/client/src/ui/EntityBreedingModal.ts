import { ITEM_DEFINITIONS, type ItemTypeId } from '@backrooms/shared';
import type { InventoryManager, OwnedBreedEntity } from '../inventory/InventoryManager';
import { getItemIconDataUrl } from '../inventory/ItemArt';

export interface BreedableEntitySpec {
  archetype: string;
  name: string;
  emoji: string;
  basePower: number;
  specialty: string;
}

export const BREEDABLE_ENTITIES: BreedableEntitySpec[] = [
  { archetype: 'bacteria', name: 'バクテリア', emoji: '🦠', basePower: 14, specialty: '迷宮の探索スピードが速い' },
  { archetype: 'hound', name: 'ハウンド', emoji: '🐕', basePower: 16, specialty: '討伐力が高く敵を倒しやすい' },
  { archetype: 'skin_stealer', name: 'スキンスティーラー', emoji: '🧟', basePower: 15, specialty: 'アイテム探索が得意' },
  { archetype: 'smiler', name: 'スマイラー', emoji: '😈', basePower: 18, specialty: '暗闇の奥からレアを発見' },
  { archetype: 'partygoer', name: 'パーティーゴアー', emoji: '🎈', basePower: 13, specialty: '特殊段ボールを見つけやすい' },
  { archetype: 'deathmoth', name: 'デスモス', emoji: '🦋', basePower: 14, specialty: '高所のアイテムを持ち帰る' },
  { archetype: 'clump', name: 'クランプ', emoji: '🕸️', basePower: 17, specialty: '重い荷物やコインに強い' },
  { archetype: 'kitty', name: 'キティ', emoji: '🎀', basePower: 12, specialty: 'ぬいぐるみ好きで幸運が高い' },
  { archetype: 'jerry', name: 'ジェリー', emoji: '🦜', basePower: 12, specialty: '青いコインを見つけるのが得意' },
  { archetype: 'partypooper', name: 'パーティープーパー', emoji: '😢', basePower: 13, specialty: '安全にアイテムを回収する' },
];

export interface BreedBattleEnemySpec {
  archetype: string;
  name: string;
  emoji: string;
  power: number;
  rewardBonusLuck: number;
  note: string;
}

/** 育成ゲームの冒険で戦う相手として選択・変更できる敵一覧 */
export const BREED_BATTLE_ENEMIES: BreedBattleEnemySpec[] = [
  { archetype: 'bacteria', name: 'バクテリア', emoji: '🦠', power: 20, rewardBonusLuck: 0, note: '入門向け・安定して倒しやすい' },
  { archetype: 'deathmoth', name: 'デスモス', emoji: '🦋', power: 26, rewardBonusLuck: 6, note: '素早いが倒せば羽チップ素材に' },
  { archetype: 'partygoer', name: 'パーティーゴアー', emoji: '🎈', power: 32, rewardBonusLuck: 12, note: '特殊段ボールの発見率UP' },
  { archetype: 'hound', name: 'ハウンド', emoji: '🐕', power: 38, rewardBonusLuck: 14, note: '攻撃力が高い四足獣' },
  { archetype: 'skin_stealer', name: 'スキンスティーラー', emoji: '🧟', power: 46, rewardBonusLuck: 18, note: '強敵・レアアイテムが出やすい' },
  { archetype: 'clump', name: 'クランプ', emoji: '🕸️', power: 54, rewardBonusLuck: 22, note: 'タフな肉塊・煮込み素材に最高' },
  { archetype: 'smiler', name: 'スマイラー', emoji: '😈', power: 66, rewardBonusLuck: 30, note: '極危険・青いコイン率大幅UP' },
  { archetype: 'wretch', name: 'レッチ', emoji: '🩸', power: 78, rewardBonusLuck: 38, note: '最凶クラス・武器と料理で挑もう' },
];

export function getBreedEntitySpec(archetype: string): BreedableEntitySpec {
  return BREEDABLE_ENTITIES.find((e) => e.archetype === archetype) ?? BREEDABLE_ENTITIES[0];
}

export function getBreedBattleEnemySpec(archetype: string | undefined): BreedBattleEnemySpec {
  return BREED_BATTLE_ENEMIES.find((e) => e.archetype === archetype) ?? BREED_BATTLE_ENEMIES[0];
}

const ADVENTURE_LOOT_POOL: ItemTypeId[] = [
  'almond_water',
  'battery',
  'juice_small',
  'juice_medium',
  'juice',
  'energy_bar',
  'plush_light',
  'cloth',
  'needle',
  'pen',
  'eraser',
  'paper',
  'battery_case',
  'light_case',
  'axolotl_plush',
  'dog_plush',
  'cat_plush',
  'turtle_plush',
  'dolphin_plush',
  'lion_plush',
  'crocodile_plush',
  'bird_plush',
  'otter_plush',
];

const FEEDABLE_FOOD_IDS: ItemTypeId[] = [
  'almond_water',
  'juice_small',
  'juice_medium',
  'juice',
  'energy_bar',
];

export const COOKED_DISH_CATALOG: Record<
  string,
  { name: string; emoji: string; powerBonus: number; luckBonus: number; speedCutSec: number }
> = {
  bacteria_pasta: { name: 'バクテリアの黒ゴマ風パスタ', emoji: '🍝', powerBonus: 18, luckBonus: 12, speedCutSec: 35 },
  hound_grill: { name: 'ハウンドの香草グリル', emoji: '🍖', powerBonus: 26, luckBonus: 10, speedCutSec: 40 },
  skin_stealer_steak: { name: 'スキンスティーラーの熟成ステーキ', emoji: '🥩', powerBonus: 24, luckBonus: 14, speedCutSec: 35 },
  smiler_curry: { name: 'スマイラーの漆黒スパイスカレー', emoji: '🍛', powerBonus: 32, luckBonus: 22, speedCutSec: 50 },
  partygoer_cake: { name: 'パーティーゴアーの特製ケーキ', emoji: '🍰', powerBonus: 20, luckBonus: 26, speedCutSec: 45 },
  deathmoth_chips: { name: 'デスモスのサクサク羽チップ', emoji: '🦋', powerBonus: 18, luckBonus: 18, speedCutSec: 45 },
  clump_stew: { name: 'クランプの濃厚煮込みシチュー', emoji: '🍲', powerBonus: 28, luckBonus: 16, speedCutSec: 40 },
  wretch_ramen: { name: 'レッチの激辛スタミナラーメン', emoji: '🍜', powerBonus: 36, luckBonus: 18, speedCutSec: 55 },
};

export class EntityBreedingModal {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly onClose: () => void;
  private readonly bodyEl: HTMLDivElement;
  private readonly logEl: HTMLDivElement;
  private tickTimer: number | null = null;
  private lastLog =
    '最初のエンティティが「👑リーダー」になります！戦う敵を選び、飲食類やぬいぐるみを渡して冒険へ送り出そう（リーダーがやられると失敗・代わりにアーモンドウォーターがもらえます）。';

  constructor(inventory: InventoryManager, onClose: () => void) {
    this.inventory = inventory;
    this.onClose = onClose;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card shop-modal-card">
        <div class="modal-header">
          <div>
            <h2>🥚 エンティティ育成ゲーム</h2>
            <p class="modal-sub">最初に選んだ子が👑リーダー！戦う敵を選んで冒険へ出発し、勝利すれば仲間1人につき1つアイテム等を獲得。リーダーがやられると失敗（代わりにアーモンドウォーター支給）。</p>
          </div>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>
        <div class="play-status-banner" data-breed-log></div>
        <div data-breed-body style="max-height:64vh;overflow-y:auto;padding-right:4px;"></div>
      </div>
    `;

    this.bodyEl = this.root.querySelector('[data-breed-body]')!;
    this.logEl = this.root.querySelector('[data-breed-log]')!;
    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
  }

  open(): void {
    this.root.classList.remove('hidden');
    this.render();
    if (this.tickTimer !== null) window.clearInterval(this.tickTimer);
    this.tickTimer = window.setInterval(() => {
      if (!this.root.classList.contains('hidden') && this.inventory.entityBreeding.adventure?.active) {
        this.updateTimerOnly();
      }
    }, 1000);
  }

  close(): void {
    this.root.classList.add('hidden');
    if (this.tickTimer !== null) {
      window.clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    this.onClose();
  }

  private setLog(msg: string): void {
    this.lastLog = msg;
    this.logEl.innerHTML = msg;
  }

  private updateTimerOnly(): void {
    const adv = this.inventory.entityBreeding.adventure;
    if (!adv?.active) return;
    const remMs = Math.max(0, adv.endsAt - Date.now());
    const timerSpan = this.bodyEl.querySelector<HTMLElement>('[data-adv-countdown]');
    if (remMs <= 0) {
      this.render();
      return;
    }
    if (timerSpan) {
      const sec = Math.ceil(remMs / 1000);
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      timerSpan.textContent = `${m}:${String(s).padStart(2, '0')}`;
    }
  }

  private calcLeaderAndTeamPower(extraBonus = 0): {
    leaderPower: number;
    supportPower: number;
    totalBattlePower: number;
  } {
    const b = this.inventory.entityBreeding;
    if (b.companions.length === 0) {
      return { leaderPower: 0, supportPower: 0, totalBattlePower: 0 };
    }
    const leader = b.companions[0];
    const leaderSpec = getBreedEntitySpec(leader.archetype);
    const leaderWeapon = leader.weaponId
      ? b.weapons.find((w) => w.id === leader.weaponId)
      : undefined;
    // リーダー自身の戦力（武器の攻撃力が大きく影響！）
    const leaderPower = leaderSpec.basePower + leader.level * 3 + (leaderWeapon?.attack ?? 0);

    let supportPower = 0;
    for (let i = 1; i < b.companions.length; i++) {
      const c = b.companions[i];
      const sp = getBreedEntitySpec(c.archetype);
      const wp = c.weaponId ? b.weapons.find((w) => w.id === c.weaponId) : undefined;
      supportPower += Math.round((sp.basePower + c.level * 2 + (wp?.attack ?? 0)) * 0.45);
    }

    return {
      leaderPower,
      supportPower,
      totalBattlePower: leaderPower + supportPower + extraBonus,
    };
  }

  private calcLeaderWinRate(enemyPower: number, extraBonus = 0): number {
    const { totalBattlePower } = this.calcLeaderAndTeamPower(extraBonus);
    const ratio = totalBattlePower / Math.max(1, enemyPower);
    // 敵と同等の戦力で約75%、1.5倍で95%、大きく劣ると20%まで低下
    const rate = 0.2 + (ratio / (ratio + 0.42)) * 0.78;
    return Math.max(0.18, Math.min(0.98, rate));
  }

  private pickStarter(archetype: string): void {
    const spec = getBreedEntitySpec(archetype);
    const companion: OwnedBreedEntity = {
      id: `ent_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      archetype,
      nickname: spec.name,
      level: 1,
      weaponId: null,
    };
    this.inventory.entityBreeding.companions.push(companion);
    if (!this.inventory.entityBreeding.selectedTargetEnemy) {
      this.inventory.entityBreeding.selectedTargetEnemy = 'bacteria';
    }
    this.inventory.commitBreedingState();
    this.setLog(
      `👑 <strong>${spec.emoji} ${spec.name}</strong> が最初の<strong>リーダー</strong>になりました！戦う敵を選び、飲食類やぬいぐるみを渡して冒険へ送り出そう！`,
    );
    this.render();
  }

  private selectTargetEnemy(archetype: string): void {
    this.inventory.entityBreeding.selectedTargetEnemy = archetype;
    this.inventory.commitBreedingState();
    const foe = getBreedBattleEnemySpec(archetype);
    this.setLog(`🎯 対戦する敵を <strong>${foe.emoji} ${foe.name}（強さ ${foe.power}）</strong> に変更しました！`);
    this.render();
  }

  private startAdventure(
    label: string,
    durationSec: number,
    powerBonus: number,
    luckBonus: number,
  ): void {
    const b = this.inventory.entityBreeding;
    if (b.companions.length === 0) return;
    if (b.adventure?.active) return;
    const targetEnemy = b.selectedTargetEnemy ?? 'bacteria';
    const foe = getBreedBattleEnemySpec(targetEnemy);
    const now = Date.now();
    b.adventure = {
      active: true,
      startedAt: now,
      endsAt: now + Math.max(30, durationSec) * 1000,
      boostLabel: label,
      powerBonus,
      luckBonus,
      targetEnemy,
    };
    this.inventory.commitBreedingState();
    this.setLog(
      `🚀 👑リーダー率いる <strong>${b.companions.length}体</strong> が「${label}」を受け取り、<strong>${foe.emoji} ${foe.name}</strong> の討伐冒険へ出発しました！`,
    );
    this.render();
  }

  private feedBagItem(typeId: ItemTypeId): void {
    const inst = this.inventory.items.find((i) => i.typeId === typeId);
    if (!inst) return;
    const def = ITEM_DEFINITIONS[typeId];
    this.inventory.removeItem(inst.instanceId);
    const isPlush = def.category === 'plush';
    const durationSec = isPlush ? 90 : 120;
    const powerBonus = isPlush ? 22 : 10;
    const luckBonus = isPlush ? 25 : 8;
    this.startAdventure(def.name, durationSec, powerBonus, luckBonus);
  }

  private feedCookedDish(dishId: string): void {
    const b = this.inventory.entityBreeding;
    const count = b.cookedDishes[dishId] ?? 0;
    const spec = COOKED_DISH_CATALOG[dishId];
    if (count <= 0 || !spec) return;
    b.cookedDishes[dishId] = count - 1;
    if (b.cookedDishes[dishId] <= 0) delete b.cookedDishes[dishId];
    this.startAdventure(
      `${spec.emoji} ${spec.name}`,
      Math.max(45, 120 - spec.speedCutSec),
      spec.powerBonus,
      spec.luckBonus,
    );
  }

  private claimAdventureReward(): void {
    const b = this.inventory.entityBreeding;
    const adv = b.adventure;
    if (!adv || !adv.active || Date.now() < adv.endsAt) return;

    const leader = b.companions[0];
    const leaderSpec = getBreedEntitySpec(leader.archetype);
    const foe = getBreedBattleEnemySpec(adv.targetEnemy ?? b.selectedTargetEnemy);
    const winRate = this.calcLeaderWinRate(foe.power, adv.powerBonus);
    const leaderWon = Math.random() < winRate;

    if (!leaderWon) {
      // リーダーがやられて冒険失敗！その代わりアーモンドウォーターを1個くれる！
      b.adventure = null;
      const addedWater = this.inventory.addItem('almond_water');
      if (!addedWater) {
        this.inventory.addCraneCredits(3);
      }
      this.inventory.commitBreedingState();
      this.setLog(
        `💥 <strong>冒険失敗…！</strong> 👑リーダーの <strong>${leaderSpec.emoji} ${leader.nickname}</strong> が <strong>${foe.emoji} ${foe.name}</strong> にやられて撤退しました。<br/>🧴 その代わり救護の <strong>アーモンドウォーター×1</strong>${addedWater ? 'をカバンに受け取りました！' : '（カバン満杯のため🪙+3コイン還元）'}（武器や料理でリーダーを強化して再挑戦しよう！）`,
      );
      this.render();
      return;
    }

    const partySize = b.companions.length;
    let totalLuck = adv.luckBonus + foe.rewardBonusLuck;
    for (const c of b.companions) {
      if (c.archetype === 'kitty' || c.archetype === 'jerry') totalLuck += 8;
      if (c.weaponId) {
        const wp = b.weapons.find((w) => w.id === c.weaponId);
        if (wp) totalLuck += wp.luck;
      }
      c.level += 1;
    }

    // 1. エンティティ1体につき1つアイテムを持ち帰る！
    const gotNames: string[] = [];
    let overflowCoins = 0;
    for (let i = 0; i < partySize; i++) {
      const rareBoost = Math.random() * 100 < 15 + totalLuck * 0.5;
      const pool = rareBoost ? ADVENTURE_LOOT_POOL : ADVENTURE_LOOT_POOL.slice(0, 14);
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      const added = this.inventory.addItem(chosen);
      if (added) {
        gotNames.push(ITEM_DEFINITIONS[chosen].shortName);
      } else {
        overflowCoins += 3;
      }
    }
    if (overflowCoins > 0) {
      this.inventory.addCraneCredits(overflowCoins);
    }

    // 2. 時々「特殊な段ボール」を持ち帰る
    const boxChance = Math.min(0.88, 0.32 + totalLuck * 0.008 + partySize * 0.03);
    let gotBoxes = 0;
    if (Math.random() < boxChance) {
      gotBoxes = 1 + (Math.random() < 0.22 ? 1 : 0);
      b.specialBoxes += gotBoxes;
    }

    // 3. 時々「青いコイン」をくれる
    const blueChance = Math.min(0.82, 0.28 + totalLuck * 0.009);
    let gotBlue = 0;
    if (Math.random() < blueChance) {
      gotBlue = 1;
      this.inventory.addBlueCoins(1);
    }

    // 4. 選んだ対戦相手の敵を討伐して持ち帰る！（料理開発室で使用可）
    const defeatCount = foe.power >= 54 ? 2 : 1;
    b.defeatedEnemies[foe.archetype] = (b.defeatedEnemies[foe.archetype] ?? 0) + defeatCount;

    b.adventure = null;
    this.inventory.commitBreedingState();

    const parts: string[] = [];
    parts.push(`⚔️ ${foe.emoji}${foe.name}×${defeatCount} 討伐！`);
    if (gotNames.length > 0)
      parts.push(
        `🎒 アイテム×${gotNames.length}（${gotNames.slice(0, 6).join('・')}${gotNames.length > 6 ? ' ほか' : ''}）`,
      );
    if (overflowCoins > 0) parts.push(`🪙 カバン満杯還元 +${overflowCoins}コイン`);
    if (gotBoxes > 0) parts.push(`📦 特殊な段ボール×${gotBoxes}`);
    if (gotBlue > 0) parts.push(`🔵 青いコイン×${gotBlue}`);

    this.setLog(`🎉 👑リーダー勝利で帰還！ ${parts.join(' ／ ')}`);
    this.render();
  }

  private openSpecialBox(): void {
    const b = this.inventory.entityBreeding;
    if (b.specialBoxes <= 0) return;
    b.specialBoxes -= 1;

    // 同じエンティティが高確率（75%）で出る！
    let chosenArchetype: string;
    if (b.companions.length > 0 && Math.random() < 0.75) {
      const sample = b.companions[Math.floor(Math.random() * b.companions.length)];
      chosenArchetype = sample.archetype;
    } else {
      chosenArchetype =
        BREEDABLE_ENTITIES[Math.floor(Math.random() * BREEDABLE_ENTITIES.length)].archetype;
    }

    const spec = getBreedEntitySpec(chosenArchetype);
    const sameCount = b.companions.filter((c) => c.archetype === chosenArchetype).length + 1;
    b.companions.push({
      id: `ent_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      archetype: chosenArchetype,
      nickname: `${spec.name} #${sameCount}`,
      level: 1,
      weaponId: null,
    });
    this.inventory.commitBreedingState();
    this.setLog(
      `📦 特殊な段ボールを開封！ <strong>${spec.emoji} ${spec.name}</strong> が飛び出して仲間になった！（合計 ${b.companions.length}体 → 勝利時の持ち帰りアイテムが ${b.companions.length}個 にUP！）`,
    );
    this.render();
  }

  private equipWeapon(entityId: string, weaponId: string): void {
    const b = this.inventory.entityBreeding;
    if (weaponId) {
      for (const c of b.companions) {
        if (c.weaponId === weaponId) c.weaponId = null;
      }
    }
    const target = b.companions.find((c) => c.id === entityId);
    if (target) {
      target.weaponId = weaponId || null;
      this.inventory.commitBreedingState();
      this.render();
    }
  }

  private render(): void {
    this.logEl.innerHTML = this.lastLog;
    const b = this.inventory.entityBreeding;
    this.bodyEl.innerHTML = '';

    // まだ仲間がいない場合：最初の1体（＝👑リーダー）を選択
    if (b.companions.length === 0) {
      const intro = document.createElement('div');
      intro.innerHTML = `<h3 style="margin-bottom:8px;color:#fef08a;">👑 最初のリーダーにする好きなエンティティを選んでください</h3>`;
      const grid = document.createElement('div');
      grid.className = 'play-grid';
      for (const spec of BREEDABLE_ENTITIES) {
        const card = document.createElement('div');
        card.className = 'play-card';
        card.innerHTML = `
          <div style="font-size:30px;">${spec.emoji}</div>
          <div class="play-card-title">${spec.name}</div>
          <div class="play-card-sub">戦力 ${spec.basePower} ／ ${spec.specialty}</div>
          <button type="button" class="btn btn-primary btn-small">👑 リーダーに選ぶ</button>
        `;
        card.querySelector('button')?.addEventListener('click', () => this.pickStarter(spec.archetype));
        grid.appendChild(card);
      }
      intro.appendChild(grid);
      this.bodyEl.appendChild(intro);
      return;
    }

    const leader = b.companions[0];
    const leaderSpec = getBreedEntitySpec(leader.archetype);
    const currentFoe = getBreedBattleEnemySpec(b.selectedTargetEnemy);
    const { leaderPower, supportPower, totalBattlePower } = this.calcLeaderAndTeamPower(0);
    const baseWinPct = Math.round(this.calcLeaderWinRate(currentFoe.power, 0) * 100);

    // 上部ステータスバー
    const topBar = document.createElement('div');
    topBar.className = 'menu-carryover-bar';
    topBar.style.marginBottom = '12px';
    const defeatedTotal = Object.values(b.defeatedEnemies).reduce((s, n) => s + n, 0);
    topBar.innerHTML = `
      <span>👑 リーダー: <strong>${leaderSpec.emoji}${leader.nickname}</strong> (戦力${leaderPower}${supportPower > 0 ? `+援護${supportPower}` : ''})</span>
      <span>👾 仲間: <strong>${b.companions.length}体</strong></span>
      <span>📦 特殊段ボール: <strong>${b.specialBoxes}個</strong></span>
      <span>🔵 青コイン: <strong>${this.inventory.blueCoins}枚</strong></span>
      <span>🥩 倒した敵: <strong>${defeatedTotal}体分</strong></span>
    `;
    this.bodyEl.appendChild(topBar);

    // 特殊な段ボール開封エリア
    if (b.specialBoxes > 0) {
      const boxRow = document.createElement('div');
      boxRow.className = 'play-highlight-box';
      boxRow.innerHTML = `
        <div>
          <strong>📦 特殊な段ボールを ${b.specialBoxes}個 所持中！</strong>
          <div style="font-size:12px;color:#cbd5e1;">開けると、今いる仲間と同じエンティティが高確率で出て仲間が増えます！</div>
        </div>
        <button type="button" class="btn btn-accent">📦 段ボールを開ける</button>
      `;
      boxRow.querySelector('button')?.addEventListener('click', () => this.openSpecialBox());
      this.bodyEl.appendChild(boxRow);
    }

    // 戦う敵の変更セクション
    const foeSection = document.createElement('div');
    foeSection.className = 'play-section';
    foeSection.style.marginBottom = '12px';
    const advActive = Boolean(b.adventure?.active);
    const winColor = baseWinPct >= 75 ? '#86efac' : baseWinPct >= 50 ? '#fde047' : '#fca5a5';
    foeSection.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
        <h3 style="color:#fca5a5;">⚔️ 戦う敵を選ぶ（変更可能）</h3>
        <div style="font-size:12.5px;">
          総合戦力 <strong>${totalBattlePower}</strong> vs 敵強さ <strong>${currentFoe.power}</strong>
          → リーダー勝率目安: <strong style="color:${winColor};">${baseWinPct}%</strong>
          <span style="color:#94a3b8;">（敗北時は失敗・代わりに🧴アーモンドウォーター×1）</span>
        </div>
      </div>
      <div class="play-chip-list" data-foe-picker></div>
    `;
    const foePicker = foeSection.querySelector('[data-foe-picker]')!;
    for (const foe of BREED_BATTLE_ENEMIES) {
      const selected = foe.archetype === currentFoe.archetype;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `btn ${selected ? 'btn-danger' : 'btn-secondary'} btn-small`;
      btn.disabled = advActive;
      btn.title = foe.note;
      btn.textContent = `${foe.emoji} ${foe.name} (強さ${foe.power})`;
      btn.addEventListener('click', () => this.selectTargetEnemy(foe.archetype));
      foePicker.appendChild(btn);
    }
    this.bodyEl.appendChild(foeSection);

    // 冒険ステータス＆出発エリア
    const advSection = document.createElement('div');
    advSection.className = 'play-section';
    const adv = b.adventure;
    if (adv?.active) {
      const advFoe = getBreedBattleEnemySpec(adv.targetEnemy ?? b.selectedTargetEnemy);
      const remMs = Math.max(0, adv.endsAt - Date.now());
      if (remMs <= 0) {
        advSection.innerHTML = `
          <div class="play-highlight-box" style="border-color:#4ade80;background:rgba(20,83,45,0.45);margin-bottom:0;">
            <div>
              <strong>🎉 ${advFoe.emoji}${advFoe.name} との冒険から帰還！（差し入れ: ${adv.boostLabel}）</strong>
              <div style="font-size:12px;color:#dcfce7;">👑リーダーの戦果を確認しよう！勝利で豪華報酬、敗北でも🧴アーモンドウォーターがもらえます。</div>
            </div>
            <button type="button" class="btn btn-primary" data-claim-adv>🎁 結果＆報酬を受け取る</button>
          </div>
        `;
        advSection.querySelector('[data-claim-adv]')?.addEventListener('click', () => this.claimAdventureReward());
      } else {
        const sec = Math.ceil(remMs / 1000);
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        advSection.innerHTML = `
          <div class="play-highlight-box" style="border-color:#38bdf8;margin-bottom:0;">
            <div>
              <strong>🧭 ${advFoe.emoji}${advFoe.name} 討伐へ冒険中…（差し入れ: ${adv.boostLabel}）</strong>
              <div style="font-size:12px;color:#cbd5e1;">👑リーダー率いる ${b.companions.length}体が戦っています。他のミニゲーム中も時間が進みます！</div>
            </div>
            <div style="font-size:22px;font-weight:800;color:#7dd3fc;">⏱ <span data-adv-countdown>${m}:${String(s).padStart(2, '0')}</span></div>
          </div>
        `;
      }
    } else {
      advSection.innerHTML = `<h3 style="margin-bottom:8px;color:#7dd3fc;">🍽️ 飲食類・ぬいぐるみ・料理を渡して ${currentFoe.emoji}${currentFoe.name} へ出撃！</h3>`;
      const feedRow = document.createElement('div');
      feedRow.className = 'play-chip-list';

      const counts = new Map<ItemTypeId, number>();
      for (const item of this.inventory.items) {
        const def = ITEM_DEFINITIONS[item.typeId];
        if (FEEDABLE_FOOD_IDS.includes(item.typeId) || def.category === 'plush') {
          counts.set(item.typeId, (counts.get(item.typeId) ?? 0) + 1);
        }
      }

      if (counts.size === 0 && Object.keys(b.cookedDishes).length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'font-size:12.5px;color:#94a3b8;padding:6px 0;';
        empty.textContent =
          '※カバンに飲食類（アーモンドウォーター・ジュース・エナジーバー）やぬいぐるみがありません。探索で持ち帰るか、売店・クレーンゲーム・料理開発室で入手しよう！';
        feedRow.appendChild(empty);
      } else {
        for (const [typeId, qty] of counts.entries()) {
          const def = ITEM_DEFINITIONS[typeId];
          const isPlush = def.category === 'plush';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `btn ${isPlush ? 'btn-accent' : 'btn-secondary'} btn-small`;
          btn.style.cssText = 'display:inline-flex;align-items:center;gap:6px;';
          btn.innerHTML = `
            <img src="${getItemIconDataUrl(typeId)}" alt="" style="width:20px;height:20px;object-fit:contain;" />
            <span>${def.shortName} ×${qty} (${isPlush ? '90秒・戦力+22' : '2分・戦力+10'})</span>
          `;
          btn.addEventListener('click', () => this.feedBagItem(typeId));
          feedRow.appendChild(btn);
        }

        for (const [dishId, qty] of Object.entries(b.cookedDishes)) {
          if (qty <= 0) continue;
          const dSpec = COOKED_DISH_CATALOG[dishId];
          if (!dSpec) continue;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn btn-primary btn-small';
          btn.textContent = `${dSpec.emoji} ${dSpec.name} ×${qty} (時短＆戦力+${dSpec.powerBonus})`;
          btn.addEventListener('click', () => this.feedCookedDish(dishId));
          feedRow.appendChild(btn);
        }
      }
      advSection.appendChild(feedRow);
    }
    this.bodyEl.appendChild(advSection);

    // 仲間エンティティ一覧＆武器装備
    const rosterTitle = document.createElement('h3');
    rosterTitle.style.cssText = 'margin:14px 0 8px;color:#fef08a;';
    rosterTitle.textContent = `👾 仲間のエンティティ（${b.companions.length}体・1体目が👑リーダー）`;
    this.bodyEl.appendChild(rosterTitle);

    const grid = document.createElement('div');
    grid.className = 'play-grid';
    b.companions.forEach((comp, idx) => {
      const isLeader = idx === 0;
      const spec = getBreedEntitySpec(comp.archetype);
      const card = document.createElement('div');
      card.className = 'play-card';
      if (isLeader) {
        card.style.borderColor = '#facc15';
        card.style.background = 'rgba(56, 44, 14, 0.72)';
      }
      const weaponOptions = [
        `<option value="">武器なし（素手）</option>`,
        ...b.weapons.map((w) => {
          const equippedByOther = b.companions.some((o) => o.id !== comp.id && o.weaponId === w.id);
          return `<option value="${w.id}" ${comp.weaponId === w.id ? 'selected' : ''}>${w.emoji} ${w.name} (攻+${w.attack}/運+${w.luck})${equippedByOther ? ' [他装備中]' : ''}</option>`;
        }),
      ].join('');
      const equipped = b.weapons.find((w) => w.id === comp.weaponId);
      const totalPow = spec.basePower + comp.level * (isLeader ? 3 : 2) + (equipped?.attack ?? 0);

      card.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="font-size:26px;">${spec.emoji}</span>
          <div>
            <div class="play-card-title">${isLeader ? '👑 [リーダー] ' : ''}${comp.nickname}</div>
            <div class="play-card-sub">Lv.${comp.level} ／ 戦力 ${totalPow}${isLeader ? '（倒れると冒険失敗）' : '（リーダーを援護）'}</div>
          </div>
        </div>
        <select class="play-select" data-weapon-sel>${weaponOptions}</select>
      `;
      card.querySelector<HTMLSelectElement>('[data-weapon-sel]')?.addEventListener('change', (e) => {
        this.equipWeapon(comp.id, (e.target as HTMLSelectElement).value);
      });
      grid.appendChild(card);
    });
    this.bodyEl.appendChild(grid);
  }
}
