import {
  ITEM_DEFINITIONS,
  ITEM_TYPE_LIST,
  LEVEL_CATALOG,
  type ItemCategory,
} from '@backrooms/shared';
import * as THREE from 'three';
import {
  EnemyManager,
  animateEnemyWalkPreview,
  type EnemyPreviewModel,
} from '../entities/EnemyManager';
import { getItemIconDataUrl } from '../inventory/ItemArt';

interface Entity3DPreviewSlot {
  entityId: string;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  pivot: THREE.Group;
  model: EnemyPreviewModel;
  yaw: number;
  pitch: number;
}

interface EntityLoreEntry {
  id: string;
  name: string;
  enName: string;
  emoji: string;
  danger: '高' | '中' | '極高' | '特殊' | '友好';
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
    name: 'フェイスリング（大人）',
    enName: 'Adult Faceling',
    emoji: '👤',
    danger: '友好',
    levels: 'Level 4 / Level 11（安全階層）',
    description:
      '目や口のないのっぺらぼうの人型存在。大人の個体は非常に温厚で友好的な住民のように街やオフィスを歩いており、一切襲ってこない。',
    countermeasure:
      '近づくと安心感で正気度が少しずつ回復する！安全階層で落ち着いて探索しよう。',
  },
  {
    id: 'kitty',
    name: 'キティ（Entity 974）',
    enName: 'Kitty / Mr. Kitty',
    emoji: '🎀',
    danger: '友好',
    levels: 'Level 974（キティの家）',
    description:
      '身長3mを超える細長い漆黒の姿をした友好的なエンティティ。見た目は少し不思議だがとても優しく、可愛いぬいぐるみやピンクの部屋が大好き。',
    countermeasure:
      '絶対に攻撃してこない優しい存在。そばにいるだけで正気度が回復し、見守ってくれる。',
  },
  {
    id: 'blanche',
    name: 'ブランチ（Entity 140）',
    enName: 'Lady Blanche',
    emoji: '📚',
    danger: '友好',
    levels: 'Level 906（シグナス書庫）',
    description:
      '純白のドレスと長い黒髪を持つ穏やかな書庫の主。迷い込んだ旅人を温かく迎え入れ、知識と安らぎを与えてくれる友好的なエンティティ。',
    countermeasure:
      '完全に友好的な存在。近くにいるだけで正気度が大きく回復し、次の階層へ向かう準備ができる。',
  },
  {
    id: 'jerry',
    name: 'ジェリー（Entity 7）',
    enName: 'Jerry the Blue Bird',
    emoji: '🦜',
    danger: '友好',
    levels: 'Level 11 / Level 37（安全階層）',
    description:
      '鮮やかな青い羽を持つ美しいオウム型のエンティティ。安全な街やプールルームの上空を優雅に羽ばたきながら旅人を癒やしてくれる。',
    countermeasure:
      '可愛がってあげるととても友好的！そばで羽ばたく姿を見ると正気度が回復する。',
  },
  {
    id: 'partypooper',
    name: 'パーティープーパー（Entity 68）',
    enName: 'Partypooper',
    emoji: '😢',
    danger: '友好',
    levels: 'Level 4 / Level 11 / Level 399 / Level 3999',
    description:
      '青いパーカーに悲しい顔「=(」の仮面をつけた、パーティーゴアーの宿敵にして非常に友好的なエンティティ。迷い込んだ旅人を助け、危険を知らせてくれる。',
    countermeasure:
      '完全に味方の存在！近づくと正気度が回復し、パーティーゴアーへの注意を教えてくれる。',
  },
  {
    id: 'game_master',
    name: 'ゲームマスター（Entity 99）',
    enName: 'The Game Master',
    emoji: '🎩',
    danger: '友好',
    levels: 'Level 40 / Level 399 / Level 3999（ゲームホール）',
    description:
      '紫のローブと黄金の仮面を纏う遊戯ホールの主。ルールを守る旅人に対しては友好的で、アーケードやゲーム空間を静かに見守っている。',
    countermeasure:
      '安全なアーケード階層では襲ってこない。そばにいると不思議な高揚感で正気度が回復する。',
  },
  {
    id: 'duller',
    name: 'ダルラー（Entity 14）',
    enName: 'Duller',
    emoji: '👁️',
    danger: '高',
    levels: 'Level 2 / Level 19 / Level 500',
    description:
      '目鼻のない滑らかな灰色の肌と異常に長い手足を持つ人型エンティティ。壁や物陰から音もなくすり抜けて現れ、獲物を静かに追い詰める。',
    countermeasure:
      '足音が聞こえにくいので周囲をこまめに確認しよう。見つけたらジュースやライオンぬいで距離を取ろう。',
  },
  {
    id: 'window_entity',
    name: 'ウィンドウ（Entity 2）',
    enName: 'Window',
    emoji: '🪟',
    danger: '中',
    levels: 'Level 188（中庭）/ Level 19',
    description:
      '一見普通の窓のように見えるが、奥に潜む影が光る目で獲物を誘い込み、近づいた者を窓の奥へ引きずり込もうとする罠型エンティティ。',
    countermeasure:
      '怪しく光る窓枠には近づきすぎないこと！距離を取って通り過ぎよう。',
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
  private sharedRenderer: THREE.WebGLRenderer | null = null;
  private previewSlots: Entity3DPreviewSlot[] = [];
  private previewRaf: number | null = null;
  private previewStartMs = 0;

  constructor(onClose: () => void) {
    this.onClose = onClose;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card shop-modal-card">
        <div class="modal-header">
          <div>
            <h2>📖 Backrooms 図鑑</h2>
            <p class="modal-sub">エンティティ（敵）の習性・弱点、全アイテムの実物アイコン・効果・サイズ、各階層の攻略情報を確認できます</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <button type="button" class="btn btn-secondary btn-small" data-action="toggle-item-bg">🎨 背景: 白/黒</button>
            <button class="btn btn-secondary" data-action="close">閉じる</button>
          </div>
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
    this.root.querySelector('[data-action="toggle-item-bg"]')?.addEventListener('click', () => {
      const next = !document.documentElement.classList.contains('item-bg-white');
      document.documentElement.classList.toggle('item-bg-white', next);
      try {
        const raw = localStorage.getItem('backrooms_settings_v1');
        const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
        parsed.itemBgWhite = next;
        localStorage.setItem('backrooms_settings_v1', JSON.stringify(parsed));
      } catch {
        // ignore
      }
    });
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
    this.stop3DPreviews();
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

  private ensureSharedRenderer(): THREE.WebGLRenderer {
    if (!this.sharedRenderer) {
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(160, 160, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.sharedRenderer = renderer;
    }
    return this.sharedRenderer;
  }

  private stop3DPreviews(): void {
    if (this.previewRaf !== null) {
      cancelAnimationFrame(this.previewRaf);
      this.previewRaf = null;
    }
    this.previewSlots = [];
  }

  private start3DPreviewLoop(): void {
    if (this.previewRaf !== null) cancelAnimationFrame(this.previewRaf);
    this.previewStartMs = performance.now();
    const renderer = this.ensureSharedRenderer();

    const tick = (now: number) => {
      if (this.root.classList.contains('hidden') || this.activeTab !== 'entities') {
        this.previewRaf = null;
        return;
      }
      const elapsed = (now - this.previewStartMs) / 1000;
      for (const slot of this.previewSlots) {
        animateEnemyWalkPreview(slot.model, slot.entityId, elapsed);
        slot.pivot.rotation.y = slot.yaw;
        slot.pivot.rotation.x = slot.pitch;
        renderer.render(slot.scene, slot.camera);
        slot.ctx.clearRect(0, 0, slot.canvas.width, slot.canvas.height);
        slot.ctx.drawImage(renderer.domElement, 0, 0, slot.canvas.width, slot.canvas.height);
      }
      this.previewRaf = requestAnimationFrame(tick);
    };
    this.previewRaf = requestAnimationFrame(tick);
  }

  private createEntity3DPreviewSlot(
    entityId: string,
    canvas: HTMLCanvasElement,
  ): Entity3DPreviewSlot {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xffffff);

    const ambient = new THREE.AmbientLight(0xffffff, 1.35);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(2.5, 4.5, 4.0);
    const rimLight = new THREE.DirectionalLight(0xe0f2fe, 0.55);
    rimLight.position.set(-2.5, 2.0, -3.0);
    scene.add(ambient, keyLight, rimLight);

    const pivot = new THREE.Group();
    const model = EnemyManager.createPreviewModel(entityId);

    // Center & auto-frame each 3D enemy model cleanly inside the 1:1 icon
    const box = new THREE.Box3().setFromObject(model.group);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z, 0.8);

    const holder = new THREE.Group();
    model.group.position.set(-center.x, -center.y, -center.z);
    holder.add(model.group);
    // Keep walk bounce relative to centered holder
    const wrapper: EnemyPreviewModel = {
      group: holder,
      wings: model.wings,
      animParts: model.animParts,
      fishTail: model.fishTail,
    };
    pivot.add(holder);
    scene.add(pivot);

    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
    const dist = maxDim * 1.85;
    camera.position.set(0, maxDim * 0.08, dist);
    camera.lookAt(0, 0, 0);

    const slot: Entity3DPreviewSlot = {
      entityId,
      canvas,
      ctx: canvas.getContext('2d')!,
      scene,
      camera,
      pivot,
      model: wrapper,
      yaw: entityId === 'level7_fish' ? 0.55 : 0.25,
      pitch: 0.08,
    };

    // Swipe / drag on the enemy icon to rotate in 3D!
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    canvas.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      dragging = true;
      lastX = ev.clientX;
      lastY = ev.clientY;
      canvas.setPointerCapture(ev.pointerId);
      canvas.classList.add('dragging');
    });
    canvas.addEventListener('pointermove', (ev) => {
      if (!dragging) return;
      const dx = ev.clientX - lastX;
      const dy = ev.clientY - lastY;
      lastX = ev.clientX;
      lastY = ev.clientY;
      slot.yaw += dx * 0.018;
      slot.pitch = Math.max(-0.75, Math.min(0.75, slot.pitch + dy * 0.012));
    });
    const endDrag = () => {
      dragging = false;
      canvas.classList.remove('dragging');
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    return slot;
  }

  private render(): void {
    this.stop3DPreviews();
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
    this.previewSlots = [];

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
              : e.danger === '友好'
                ? '#10b981'
                : '#4ade80';
      const dangerLabel = e.danger === '友好' ? '💚 友好（無害）' : `危険度: ${e.danger}`;
      card.innerHTML = `
        <div class="enc-3d-wrap">
          <canvas class="enc-3d-canvas" width="160" height="160" style="border-color:${dangerColor};"></canvas>
          <span class="enc-3d-hint">↻ スワイプで回転</span>
        </div>
        <div class="shop-card-body">
          <div class="shop-item-name">
            ${e.name} <small style="opacity:0.75;">(${e.enName})</small>
            <span style="margin-left:6px;padding:1px 6px;border-radius:6px;font-size:11px;background:${dangerColor}28;color:${dangerColor};border:1px solid ${dangerColor};">${dangerLabel}</span>
          </div>
          <div class="shop-item-desc" style="margin-top:3px;"><strong>出現:</strong> ${e.levels}</div>
          <div class="shop-item-desc" style="margin-top:3px;">${e.description}</div>
          <div class="shop-item-desc" style="margin-top:4px;color:#fde047;"><strong>💡 対処法:</strong> ${e.countermeasure}</div>
        </div>
      `;
      grid.appendChild(card);
      const canvas = card.querySelector<HTMLCanvasElement>('.enc-3d-canvas')!;
      this.previewSlots.push(this.createEntity3DPreviewSlot(e.id, canvas));
    }

    this.start3DPreviewLoop();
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
      if (typeId === 'mini_container_3') continue;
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
        <img class="shop-item-img enc-item-img" src="${getItemIconDataUrl(typeId)}" alt="${def.name}" />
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
