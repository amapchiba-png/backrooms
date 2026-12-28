import {
  ITEM_DEFINITIONS,
  ITEM_TYPE_LIST,
  LEVEL_CATALOG,
  type ItemCategory,
} from '@backrooms/shared';
import { getItemIconDataUrl } from '../inventory/ItemArt';

interface EntityLoreEntry {
  id: string;
  name: string;
  enName: string;
  emoji: string;
  danger: '高' | '中' | '極高' | '特殊';
  levels: string;
  description: string;
  countermeasure: string;
}

const ENTITY_ENTRIES: EntityLoreEntry[] = [
  {
    id: 'bacteria',
    name: 'バクテリア',
    enName: 'Bacteria',
    emoji: '🦠',
    danger: '高',
    levels: 'Level 0 / 23 / 150 / 998 / 3500',
    description:
      '長身2.7mほどの黒い針金と触手が絡み合ったような不気味な存在。ロビーや迷宮を徘徊し、視界に入ると長い手足を振り回して追ってくる。',
    countermeasure:
      '逃走中はスタミナ無限！角を曲がって視線を切るか、ライオンぬい（減速）／ワニぬい（捕食）で対処しよう。',
  },
  {
    id: 'skin_stealer',
    name: 'スキンスティーラー',
    enName: 'Skin-Stealer',
    emoji: '🧟',
    danger: '高',
    levels: 'Level 1 [2/4・3/4] / Level 9',
    description:
      '青白くまだらな肌と窪んだ眼窩・大きく裂けた口を持つ人型エンティティ。立体駐車場を徘徊し、獲物を見つけると執拗に追跡する。',
    countermeasure:
      'Level 1 ステージ2の安全地帯に入り扉を閉めて3.5秒待つと襲いが解除される！ウーパールーパーぬいも有効。',
  },
  {
    id: 'smiler',
    name: 'スマイラー',
    enName: 'Smiler',
    emoji: '😈',
    danger: '極高',
    levels: 'Level 1 [4/4 停電] / Level 2 / 6 / 188 / 500 / 1000 / 3000 / 3998',
    description:
      '漆黒の闇オーラの中から、白く光る両目とギザギザの歯が並ぶ三日月スマイルだけが浮かび上がる最凶クラスのエンティティ。',
    countermeasure:
      'Level 1 ステージ4では停電中のみ出現！停電したら「ト」の字型の安全地帯へ逃げ込めば絶対に入ってこられない。',
  },
  {
    id: 'hound',
    name: 'ハウンド',
    enName: 'Hound',
    emoji: '🐕',
    danger: '高',
    levels: 'Level 3（専用） / Level 19 / 66 / 797 / 2000',
    description:
      '青白い無毛の皮膚と顔を覆う長い黒髪を持つ四足歩行の獣。素早い動きで発電所や暗い通路を駆け回る。',
    countermeasure:
      '弱点は「強い光」！懐中電灯（またはライト付きぬいぐるみ）の光を3回当てると怯えて全力で逃げていく！',
  },
  {
    id: 'partygoer',
    name: 'パーティーゴアー',
    enName: 'Partygoer',
    emoji: '🎈',
    danger: '高',
    levels: 'Level 40 / 52 / 399 / 2500',
    description:
      '黄色い革のような皮膚に赤いスマイルマークが描かれた不気味な存在。ネオンアーケードや学校の廊下に出没する。',
    countermeasure:
      'ジュース（小・中・大）や猫のぬいぐるみで距離を取り、複数の出口から素早く脱出しよう。',
  },
  {
    id: 'deathmoth',
    name: 'デスモス',
    enName: 'Deathmoth',
    emoji: '🦋',
    danger: '中',
    levels: 'Level 5（テラーホテル）',
    description:
      '巨大な羽を高速で羽ばたかせながら宙を浮遊する蛾型エンティティ。暗いホテルの廊下を素早く滑空して迫る。',
    countermeasure:
      '広い大廊下で見通しを確保しつつ、視界に入ったらダッシュで距離を離してボイラー階段を目指そう。',
  },
  {
    id: 'clump',
    name: 'クランプ',
    enName: 'Clump',
    emoji: '🕸️',
    danger: '中',
    levels: 'Level 8（地下洞窟網）',
    description:
      '肉塊の核から6本もの長い手足がうねるように生えた異形の塊。移動速度はやや遅いが、狭い洞窟で鉢合わせると危険。',
    countermeasure:
      '速度が遅めなので、懐中電灯で早めに見つけて回り込めば安全に回避できる。',
  },
  {
    id: 'wretch',
    name: 'レッチ',
    enName: 'Wretch',
    emoji: '🩸',
    danger: '極高',
    levels: 'Level 666',
    description:
      '赤黒く変質した狂暴な人型エンティティ。極めて高い移動速度で獲物を追い詰める。',
    countermeasure:
      'ジュース大（50秒スタミナ無限＆加速）やワニのぬいぐるみ・ウーパールーパーぬいを準備して挑もう。',
  },
  {
    id: 'faceling',
    name: 'フェイスリング',
    enName: 'Faceling',
    emoji: '👤',
    danger: '特殊',
    levels: 'Level 4 / 10 / 11 / 906（安全階層）',
    description:
      '目や口のないのっぺらぼうの人型存在。安全階層に生息する個体は基本的に無害で襲ってこない。',
    countermeasure:
      '安全階層では敵が襲ってこないため、正気度の回復や段ボールからの物資補給に専念できる。',
  },
  {
    id: 'shadow',
    name: 'シャドウ',
    enName: 'Shadow Entity',
    emoji: '🌑',
    danger: '中',
    levels: 'Level 14 / 94 / 200 / 1500',
    description:
      '半透明の黒い影のような姿で音もなく忍び寄る存在。暗い階層や霧の濃いエリアでは見落としやすい。',
    countermeasure:
      '光る両目を目印に早めに見つけ、懐中電灯で照らしながら距離を取ろう。',
  },
  {
    id: 'level7_fish',
    name: 'Level 7 の巨大深海魚',
    enName: 'Thing on Level 7',
    emoji: '🦈',
    danger: '極高',
    levels: 'Level 7（濃霧の海）',
    description:
      'Level 7 のゴールに近づき霧が濃くなった海域に潜む巨大な深海魚。泳いでいる人間を海面下から丸呑みにする。',
    countermeasure:
      'スタート地点の桟橋にある「ボート」に乗っていれば絶対に襲われない！潜水時は途中の家で潜水用ヘルメットを装着しよう。',
  },
];

type EncyclopediaTab = 'entities' | 'items' | 'levels';

export class EncyclopediaModal {
  readonly root: HTMLDivElement;
  private readonly onClose: () => void;
  private readonly bodyEl: HTMLDivElement;
  private readonly tabBtns: NodeListOf<HTMLButtonElement>;
  private activeTab: EncyclopediaTab = 'entities';
  private itemFilter: 'all' | ItemCategory = 'all';

  constructor(onClose: () => void) {
    this.onClose = onClose;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card shop-modal-card">
        <div class="modal-header">
          <div>
            <h2>📖 Backrooms 図鑑</h2>
            <p class="modal-sub">エンティティ（敵）の習性・弱点、全アイテムの効果・サイズ、各階層の攻略情報を確認できます</p>
          </div>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
          <button type="button" class="btn btn-primary btn-small" data-enc-tab="entities">👾 敵（エンティティ）</button>
          <button type="button" class="btn btn-secondary btn-small" data-enc-tab="items">🎒 アイテム一覧</button>
          <button type="button" class="btn btn-secondary btn-small" data-enc-tab="levels">🗺️ 階層ガイド</button>
        </div>

        <div data-enc-body style="max-height:62vh;overflow-y:auto;padding-right:4px;"></div>
      </div>
    `;

    this.bodyEl = this.root.querySelector('[data-enc-body]')!;
    this.tabBtns = this.root.querySelectorAll('[data-enc-tab]');

    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = (btn.dataset.encTab as EncyclopediaTab) ?? 'entities';
        this.syncTabs();
        this.render();
      });
    });
  }

  open(initialTab?: EncyclopediaTab): void {
    if (initialTab) this.activeTab = initialTab;
    this.syncTabs();
    this.render();
    this.root.classList.remove('hidden');
  }

  close(): void {
    this.root.classList.add('hidden');
    this.onClose();
  }

  private syncTabs(): void {
    this.tabBtns.forEach((btn) => {
      const active = btn.dataset.encTab === this.activeTab;
      btn.classList.toggle('btn-primary', active);
      btn.classList.toggle('btn-secondary', !active);
    });
  }

  private render(): void {
    if (this.activeTab === 'entities') {
      this.renderEntities();
    } else if (this.activeTab === 'items') {
      this.renderItems();
    } else {
      this.renderLevels();
    }
  }

  private renderEntities(): void {
    this.bodyEl.innerHTML = `<div class="shop-grid" data-ent-grid></div>`;
    const grid = this.bodyEl.querySelector('[data-ent-grid]')!;
    for (const e of ENTITY_ENTRIES) {
      const card = document.createElement('div');
      card.className = 'shop-card';
      card.style.alignItems = 'flex-start';
      const dangerColor =
        e.danger === '極高'
          ? '#ef4444'
          : e.danger === '高'
            ? '#f59e0b'
            : e.danger === '中'
              ? '#38bdf8'
              : '#4ade80';
      card.innerHTML = `
        <div class="shop-icon-emoji" style="font-size:32px;">${e.emoji}</div>
        <div class="shop-card-body">
          <div class="shop-item-name">
            ${e.name} <small style="opacity:0.75;">(${e.enName})</small>
            <span style="margin-left:6px;padding:1px 6px;border-radius:6px;font-size:11px;background:${dangerColor}28;color:${dangerColor};border:1px solid ${dangerColor};">危険度: ${e.danger}</span>
          </div>
          <div class="shop-item-desc" style="margin-top:3px;"><strong>出現:</strong> ${e.levels}</div>
          <div class="shop-item-desc" style="margin-top:3px;">${e.description}</div>
          <div class="shop-item-desc" style="margin-top:4px;color:#fde047;"><strong>💡 対処法:</strong> ${e.countermeasure}</div>
        </div>
      `;
      grid.appendChild(card);
    }
  }

  private renderItems(): void {
    const filters: Array<{ id: 'all' | ItemCategory; label: string }> = [
      { id: 'all', label: 'すべて' },
      { id: 'consumable', label: '🥤 飲食類' },
      { id: 'plush', label: '🧸 ぬいぐるみ' },
      { id: 'bag', label: '🎒 カバン' },
      { id: 'helper', label: '🧰 お助け・入れ物' },
      { id: 'battery', label: '🔋 電池' },
      { id: 'material', label: '🧵 素材' },
    ];

    this.bodyEl.innerHTML = `
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;" data-item-filters></div>
      <div class="shop-grid" data-item-grid></div>
    `;
    const filterRow = this.bodyEl.querySelector('[data-item-filters]')!;
    for (const f of filters) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `btn btn-small ${this.itemFilter === f.id ? 'btn-accent' : 'btn-secondary'}`;
      b.textContent = f.label;
      b.addEventListener('click', () => {
        this.itemFilter = f.id;
        this.renderItems();
      });
      filterRow.appendChild(b);
    }

    const grid = this.bodyEl.querySelector('[data-item-grid]')!;
    for (const typeId of ITEM_TYPE_LIST) {
      const def = ITEM_DEFINITIONS[typeId];
      if (this.itemFilter !== 'all' && def.category !== this.itemFilter) continue;
      const metaParts: string[] = [`サイズ: ${def.width}×${def.height}`];
      if (def.twoHanded) metaParts.push('両手持ち');
      if (def.shopPrice) metaParts.push(`売店: 🪙${def.shopPrice}`);
      if (def.batteriesRequired) metaParts.push(`電池: ${def.batteriesRequired}個`);
      if (def.clothCost) metaParts.push(`裁縫布: ${def.clothCost}枚`);

      const card = document.createElement('div');
      card.className = 'shop-card';
      card.innerHTML = `
        <img class="shop-item-img" src="${getItemIconDataUrl(typeId)}" alt="${def.name}" />
        <div class="shop-card-body">
          <div class="shop-item-name">${def.name}</div>
          <div class="shop-item-desc" style="color:#7dd3fc;margin-bottom:2px;">${metaParts.join(' ｜ ')}</div>
          <div class="shop-item-desc">${def.description}</div>
        </div>
      `;
      grid.appendChild(card);
    }
  }

  private renderLevels(): void {
    this.bodyEl.innerHTML = `<div class="shop-grid" data-lvl-grid></div>`;
    const grid = this.bodyEl.querySelector('[data-lvl-grid]')!;
    for (const lvl of Object.values(LEVEL_CATALOG)) {
      if (lvl.id === 'test-room') continue;
      const card = document.createElement('div');
      card.className = 'shop-card';
      const badge = lvl.isGoal
        ? '<span style="color:#67e8f9;font-weight:700;">🏆 ゴール階層</span>'
        : lvl.isSafeLevel
          ? '<span style="color:#4ade80;font-weight:700;">🛡 安全階層</span>'
          : `<span style="color:#fb923c;">⚠ 敵出現 (${lvl.enemyStyle})</span>`;
      card.innerHTML = `
        <div class="shop-card-body">
          <div class="shop-item-name">${lvl.levelNumber}: ${lvl.name} <small style="margin-left:6px;">${badge}</small></div>
          <div class="shop-item-desc">${lvl.subtitle}</div>
          <div class="shop-item-desc" style="margin-top:3px;color:#fde047;"><strong>🚪 脱出ヒント:</strong> ${lvl.fandomRouteHint}</div>
        </div>
      `;
      grid.appendChild(card);
    }
  }
}
