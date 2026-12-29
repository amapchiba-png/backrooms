import { ITEM_DEFINITIONS, type ItemTypeId } from '@backrooms/shared';
import type { InventoryManager, OwnedBreedEntity } from '../inventory/InventoryManager';
import { getItemIconDataUrl } from '../inventory/ItemArt';

/**
 * 各エンティティの特徴を残しつつ丸っこくて可愛い2D「ゆるキャラ」を描くヘルパー
 */
function drawYuruEntity(
  ctx: CanvasRenderingContext2D,
  archetype: string,
  scale: number,
  facing: 'right' | 'left',
  t: number,
): void {
  ctx.save();
  ctx.scale(facing === 'right' ? scale : -scale, scale);

  const drawCheeks = (y: number, sep: number, color = 'rgba(251, 113, 133, 0.55)') => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(-sep, y, 4.5, 2.8, 0, 0, Math.PI * 2);
    ctx.ellipse(sep, y, 4.5, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  const drawCuteEyes = (y: number, sep: number, eyeColor = '#0f172a', shine = true) => {
    ctx.fillStyle = eyeColor;
    ctx.beginPath();
    ctx.arc(-sep, y, 3.2, 0, Math.PI * 2);
    ctx.arc(sep, y, 3.2, 0, Math.PI * 2);
    ctx.fill();
    if (shine) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-sep + 1.1, y - 1.1, 1.1, 0, Math.PI * 2);
      ctx.arc(sep + 1.1, y - 1.1, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  /** ぷにぷに可愛い手と足を描く（トコトコ歩行＆パタパタ腕振りアニメ付き） */
  const drawYuruLimbs = (
    fill: string,
    stroke: string,
    opts?: {
      armX?: number;
      armY?: number;
      armLen?: number;
      armR?: number;
      legX?: number;
      legY?: number;
      legLen?: number;
      legR?: number;
      handFill?: string;
      footFill?: string;
    },
  ) => {
    const armX = opts?.armX ?? 14;
    const armY = opts?.armY ?? 2;
    const armLen = opts?.armLen ?? 8.5;
    const armR = opts?.armR ?? 4.2;
    const legX = opts?.legX ?? 7;
    const legY = opts?.legY ?? 15;
    const legLen = opts?.legLen ?? 8.5;
    const legR = opts?.legR ?? 4.6;
    const swing = Math.sin(t * 8.5);

    ctx.lineWidth = 2.2;
    // 左足・右足（トコトコ歩く）
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.translate(side * legX, legY);
      ctx.rotate(side * swing * 0.36);
      ctx.fillStyle = opts?.footFill ?? fill;
      ctx.strokeStyle = stroke;
      ctx.beginPath();
      ctx.ellipse(0, legLen * 0.55, legR, legLen * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 左手・右手（パタパタ振る）
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.translate(side * armX, armY);
      ctx.rotate(side * (0.45 - swing * 0.38));
      ctx.fillStyle = opts?.handFill ?? fill;
      ctx.strokeStyle = stroke;
      ctx.beginPath();
      ctx.ellipse(side * armLen * 0.5, 0, armLen * 0.62, armR, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.lineWidth = 2.4;
  };

  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (archetype) {
    case 'bacteria': {
      // もじゃもじゃ黒い毛玉風のゆるバクテリア（手足付き）
      drawYuruLimbs('#18181b', '#3f3f46', { armX: 15, armY: 3, legX: 7.5, legY: 16 });
      ctx.fillStyle = '#18181b';
      ctx.strokeStyle = '#3f3f46';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.sin(t * 4 + i) * 0.12;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 24, Math.sin(a) * 22);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(0, 0, 17, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawCuteEyes(-3, 5.5, '#fef08a', true);
      drawCheeks(3, 9.5);
      // ちょこんと口
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(1, 3, 3, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      break;
    }

    case 'hound': {
      // 垂れ黒髪が可愛いわんこ風ゆるハウンド（トコトコ4本足＋前足パタパタ）
      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = '#475569';
      // トコトコ動く4本足
      const legs: Array<[number, number]> = [
        [-12, 0],
        [-5, Math.PI],
        [5, 0],
        [12, Math.PI],
      ];
      for (const [lx, phase] of legs) {
        ctx.save();
        ctx.translate(lx, 14);
        ctx.rotate(Math.sin(t * 9 + phase) * 0.35);
        ctx.beginPath();
        ctx.ellipse(0, 4.5, 3.8, 5.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.ellipse(0, 4, 19, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 頭＆ふわふわ黒髪前髪
      ctx.beginPath();
      ctx.arc(8, -5, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.arc(8, -9, 13.5, Math.PI, Math.PI * 2);
      ctx.lineTo(19, -2);
      ctx.lineTo(12, -6);
      ctx.lineTo(7, -1);
      ctx.lineTo(1, -6);
      ctx.lineTo(-4, -2);
      ctx.closePath();
      ctx.fill();
      drawCuteEyes(-3, 4.2, '#facc15', true);
      drawCheeks(2, 8.5);
      break;
    }

    case 'skin_stealer': {
      // パッチワーク縫い目のあるとぼけ顔ゆるスキンスティーラー（手足付き）
      drawYuruLimbs('#e7d7c1', '#785a46', { armX: 13, armY: 2, legX: 7, legY: 16 });
      ctx.fillStyle = '#e7d7c1';
      ctx.strokeStyle = '#785a46';
      ctx.beginPath();
      ctx.roundRect(-14, -18, 28, 36, 13);
      ctx.fill();
      ctx.stroke();
      // 可愛い縫い目ステッチ
      ctx.strokeStyle = '#9a3412';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-12, 5);
      ctx.lineTo(12, 5);
      for (let sx = -8; sx <= 8; sx += 5) {
        ctx.moveTo(sx, 2.5);
        ctx.lineTo(sx, 7.5);
      }
      ctx.stroke();
      drawCuteEyes(-6, 5.5, '#1e293b', true);
      drawCheeks(-1, 9.5);
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.ellipse(1, 1, 4.5, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'smiler': {
      // まんまる漆黒お化け＋ニッコリ光るスマイルのゆるスマイラー（手足付き）
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.beginPath();
      ctx.arc(0, 0, 22 + Math.sin(t * 5) * 1.5, 0, Math.PI * 2);
      ctx.fill();
      drawYuruLimbs('#09090b', '#475569', { armX: 15, armY: 3, legX: 7, legY: 15 });
      ctx.fillStyle = '#09090b';
      ctx.strokeStyle = '#334155';
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 輝くまんまる目とニッコリ三日月スマイル
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-5, -5, 3.6, 0, Math.PI * 2);
      ctx.arc(6, -5, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(1, 1, 9, 0.12 * Math.PI, 0.88 * Math.PI);
      ctx.stroke();
      drawCheeks(2, 11, 'rgba(147, 197, 253, 0.4)');
      break;
    }

    case 'partygoer': {
      // 黄色いもちもちボディ＋赤い手描きスマイルのゆるパーティーゴアー（手足付き）
      drawYuruLimbs('#facc15', '#a16207', { armX: 14, armY: 2, legX: 7.5, legY: 16 });
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#a16207';
      ctx.beginPath();
      ctx.roundRect(-15, -18, 30, 36, 14);
      ctx.fill();
      ctx.stroke();
      drawCuteEyes(-6, 5.5, '#b91c1c', false);
      ctx.strokeStyle = '#b91c1c';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(1, -1, 7.5, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      drawCheeks(1, 10, 'rgba(239, 68, 68, 0.35)');
      break;
    }

    case 'deathmoth': {
      // もふもふ羽のまんまる蛾ゆるデスモス（ちっちゃな手足付き）
      drawYuruLimbs('#6b4f35', '#4a3525', { armX: 10, armY: 4, armLen: 7.5, armR: 3.6, legX: 5.5, legY: 13, legLen: 7.5, legR: 3.8 });
      const flap = Math.sin(t * 14) * 0.25;
      ctx.fillStyle = '#c49a6c';
      ctx.strokeStyle = '#5c4028';
      ctx.save();
      ctx.rotate(-0.2 + flap);
      ctx.beginPath();
      ctx.ellipse(-15, -2, 13, 9, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.rotate(0.2 - flap);
      ctx.beginPath();
      ctx.ellipse(15, -2, 13, 9, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      // もふもふ胴体
      ctx.fillStyle = '#6b4f35';
      ctx.beginPath();
      ctx.ellipse(0, 1, 11, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 触角
      ctx.strokeStyle = '#4a3525';
      ctx.beginPath();
      ctx.moveTo(-4, -12);
      ctx.quadraticCurveTo(-9, -20, -12, -18);
      ctx.moveTo(4, -12);
      ctx.quadraticCurveTo(9, -20, 12, -18);
      ctx.stroke();
      drawCuteEyes(-3, 4.5, '#fef08a', true);
      drawCheeks(2, 7.5);
      break;
    }

    case 'clump': {
      // ぷにぷにタコ足風のゆるクランプ（しっかり動く手足付き）
      drawYuruLimbs('#b94a4a', '#5c1818', { armX: 14, armY: 2, legX: 7.5, legY: 14 });
      ctx.fillStyle = '#b94a4a';
      ctx.strokeStyle = '#5c1818';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.sin(t * 5 + i) * 0.15;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * 16, Math.sin(a) * 14 + 2, 6.5, 4.2, a, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawCuteEyes(-3, 5, '#fef08a', true);
      drawCheeks(3, 9, 'rgba(254, 202, 202, 0.5)');
      break;
    }

    case 'wretch': {
      // ぷんすか赤オニ風のゆるレッチ（手足付き）
      drawYuruLimbs('#991b1b', '#450a0a', { armX: 14, armY: 2, legX: 7.5, legY: 15 });
      ctx.fillStyle = '#991b1b';
      ctx.strokeStyle = '#450a0a';
      ctx.beginPath();
      ctx.roundRect(-15, -17, 30, 34, 13);
      ctx.fill();
      ctx.stroke();
      // 小さなツノ
      ctx.fillStyle = '#fca5a5';
      ctx.beginPath();
      ctx.moveTo(-9, -15);
      ctx.lineTo(-13, -23);
      ctx.lineTo(-4, -17);
      ctx.moveTo(9, -15);
      ctx.lineTo(13, -23);
      ctx.lineTo(4, -17);
      ctx.fill();
      drawCuteEyes(-4, 5.5, '#fef08a', true);
      // ぷんすか眉
      ctx.strokeStyle = '#450a0a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-9, -9);
      ctx.lineTo(-2, -7);
      ctx.moveTo(9, -9);
      ctx.lineTo(2, -7);
      ctx.stroke();
      drawCheeks(2, 10, 'rgba(252, 165, 165, 0.45)');
      break;
    }

    case 'kitty': {
      // ピンクのリボンをつけたのっぽ黒猫風ゆるキティ（すらっと可愛い手足付き）
      drawYuruLimbs('#18181b', '#3f3f46', { armX: 10.5, armY: 2, armLen: 9.5, armR: 3.6, legX: 5.5, legY: 19, legLen: 9.5, legR: 3.8 });
      ctx.fillStyle = '#18181b';
      ctx.strokeStyle = '#3f3f46';
      ctx.beginPath();
      ctx.roundRect(-11, -21, 22, 42, 11);
      ctx.fill();
      ctx.stroke();
      // ピンクのリボン
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.ellipse(-5, 0, 5.5, 3.8, -0.2, 0, Math.PI * 2);
      ctx.ellipse(5, 0, 5.5, 3.8, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ec4899';
      ctx.beginPath();
      ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
      ctx.fill();
      drawCuteEyes(-10, 4.5, '#fbcfe8', true);
      drawCheeks(-5, 8, 'rgba(244, 114, 182, 0.55)');
      break;
    }

    case 'jerry': {
      // まんまる青いインコゆるジェリー（パタパタ翼の手＋オレンジの足付き）
      drawYuruLimbs('#0ea5e9', '#0369a1', {
        armX: 14,
        armY: 1,
        armLen: 9.5,
        armR: 4.5,
        legX: 6,
        legY: 13,
        legLen: 7.5,
        legR: 3.6,
        footFill: '#f97316',
      });
      ctx.fillStyle = '#0ea5e9';
      ctx.strokeStyle = '#0369a1';
      ctx.beginPath();
      ctx.ellipse(0, 0, 16, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 黄色いお腹
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.ellipse(3, 5, 9, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      // くちばし
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(13, -2);
      ctx.lineTo(22, 1);
      ctx.lineTo(13, 4);
      ctx.closePath();
      ctx.fill();
      drawCuteEyes(-4, 4.5, '#0f172a', true);
      drawCheeks(1, 9);
      break;
    }

    case 'party_destroyer': {
      // 特製料理で覚醒した「パーティーデストロイヤー」：紅蓮オーラ＋黒赤バトルパーカー＋黄金スパイク＋力強い手足！
      const auraR = 25 + Math.sin(t * 10) * 2.5;
      const auraG = ctx.createRadialGradient(0, 0, 6, 0, 0, auraR);
      auraG.addColorStop(0, 'rgba(251, 146, 60, 0.7)');
      auraG.addColorStop(0.6, 'rgba(239, 68, 68, 0.45)');
      auraG.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = auraG;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();

      drawYuruLimbs('#991b1b', '#facc15', {
        armX: 15,
        armY: 3,
        armLen: 10,
        armR: 4.8,
        legX: 8,
        legY: 17,
        legLen: 9.5,
        legR: 5,
        handFill: '#facc15',
        footFill: '#18181b',
      });

      // 深紅＆黒のバトルパーカー
      ctx.fillStyle = '#991b1b';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(-16, -19, 32, 38, 13);
      ctx.fill();
      ctx.stroke();

      // 黄金のスパイク肩当て
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#713f12';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-17, -6);
      ctx.lineTo(-24, -14);
      ctx.lineTo(-14, -14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(17, -6);
      ctx.lineTo(24, -14);
      ctx.lineTo(14, -14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 漆黒の覚醒仮面
      ctx.fillStyle = '#09090b';
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(2, -5, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 燃える黄金の吊り目＋ギザギザの不敵なスマイル >=D
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(-5, -9);
      ctx.lineTo(0, -6);
      ctx.lineTo(-4, -5);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(9, -9);
      ctx.lineTo(4, -6);
      ctx.lineTo(8, -5);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(-1, 3);
      ctx.lineTo(2, 0.5);
      ctx.lineTo(5, 3);
      ctx.lineTo(8, 0);
      ctx.stroke();
      break;
    }

    case 'partypooper':
    default: {
      // 青いパーカー＆悲しげ「=(」仮面のゆるパーティープーパー（手足付き）
      drawYuruLimbs('#2563eb', '#1e3a8a', { armX: 14, armY: 3, legX: 7.5, legY: 16, footFill: '#1e293b' });
      ctx.fillStyle = '#2563eb';
      ctx.strokeStyle = '#1e3a8a';
      ctx.beginPath();
      ctx.roundRect(-15, -18, 30, 36, 14);
      ctx.fill();
      ctx.stroke();
      // 黒い仮面
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(2, -5, 11.5, 0, Math.PI * 2);
      ctx.fill();
      // 水色の悲しい顔 =(
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(-2, -7.5, 2.2, 0, Math.PI * 2);
      ctx.arc(6, -7.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(2, 2, 5.5, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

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

export const PARTY_DESTROYER_SPEC: BreedableEntitySpec = {
  archetype: 'party_destroyer',
  name: 'パーティーデストロイヤー',
  emoji: '💥',
  basePower: 34,
  specialty: '特製料理で覚醒！圧倒的攻撃力で敵を粉砕する破壊神',
};

export function getBreedEntitySpec(archetype: string): BreedableEntitySpec {
  if (archetype === 'party_destroyer') return PARTY_DESTROYER_SPEC;
  return BREEDABLE_ENTITIES.find((e) => e.archetype === archetype) ?? BREEDABLE_ENTITIES[0];
}

export function getBreedBattleEnemySpec(archetype: string | undefined): BreedBattleEnemySpec {
  return BREED_BATTLE_ENEMIES.find((e) => e.archetype === archetype) ?? BREED_BATTLE_ENEMIES[0];
}

const ADVENTURE_LOOT_POOL: ItemTypeId[] = [
  'almond_water',
  'medkit',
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

const SPECIALTY_DISH_ITEM_IDS: ItemTypeId[] = [
  'entity_dish',
  'dish_bacteria_pasta',
  'dish_hound_grill',
  'dish_skin_stealer_steak',
  'dish_smiler_curry',
  'dish_partygoer_cake',
  'dish_deathmoth_chips',
  'dish_clump_stew',
  'dish_wretch_ramen',
];

const FEEDABLE_FOOD_IDS: ItemTypeId[] = [
  'almond_water',
  'juice_small',
  'juice_medium',
  'juice',
  'energy_bar',
  ...SPECIALTY_DISH_ITEM_IDS,
];

export const COOKED_DISH_CATALOG: Record<
  string,
  {
    name: string;
    emoji: string;
    itemTypeId: ItemTypeId;
    exploreEffect: string;
    powerBonus: number;
    luckBonus: number;
    speedCutSec: number;
  }
> = {
  bacteria_pasta: {
    name: 'バクテリアの黒ゴマ風パスタ',
    emoji: '🍝',
    itemTypeId: 'dish_bacteria_pasta',
    exploreEffect: '全回復＋40秒間 速度+35%＆スタミナ無限',
    powerBonus: 18,
    luckBonus: 12,
    speedCutSec: 35,
  },
  hound_grill: {
    name: 'ハウンドの香草グリル',
    emoji: '🍖',
    itemTypeId: 'dish_hound_grill',
    exploreEffect: 'スタミナ全快＆正気度+60＋35秒間 超高速+60%',
    powerBonus: 26,
    luckBonus: 10,
    speedCutSec: 40,
  },
  skin_stealer_steak: {
    name: 'スキンスティーラーの熟成ステーキ',
    emoji: '🥩',
    itemTypeId: 'dish_skin_stealer_steak',
    exploreEffect: '全回復＋18秒間 無敵シールド（敵に捕まらない）',
    powerBonus: 24,
    luckBonus: 14,
    speedCutSec: 35,
  },
  smiler_curry: {
    name: 'スマイラーの漆黒スパイスカレー',
    emoji: '🍛',
    itemTypeId: 'dish_smiler_curry',
    exploreEffect: '全回復＋懐中電灯フル充電＋25秒間 速度+35%',
    powerBonus: 32,
    luckBonus: 22,
    speedCutSec: 50,
  },
  partygoer_cake: {
    name: 'パーティーゴアーの特製ケーキ',
    emoji: '🍰',
    itemTypeId: 'dish_partygoer_cake',
    exploreEffect: '全回復＋コイン15枚獲得＋25秒間 ジャンプ力UP',
    powerBonus: 20,
    luckBonus: 26,
    speedCutSec: 45,
  },
  deathmoth_chips: {
    name: 'デスモスのサクサク羽チップ',
    emoji: '🦋',
    itemTypeId: 'dish_deathmoth_chips',
    exploreEffect: 'スタミナ全快＋45秒間 ジャンプ力大幅UP＆速度+30%',
    powerBonus: 18,
    luckBonus: 18,
    speedCutSec: 45,
  },
  clump_stew: {
    name: 'クランプの濃厚煮込みシチュー',
    emoji: '🍲',
    itemTypeId: 'dish_clump_stew',
    exploreEffect: '全回復＋60秒間 正気度減少無効＆うずくまり即復活',
    powerBonus: 28,
    luckBonus: 16,
    speedCutSec: 40,
  },
  wretch_ramen: {
    name: 'レッチの激辛スタミナラーメン',
    emoji: '🍜',
    itemTypeId: 'dish_wretch_ramen',
    exploreEffect: '全回復＋45秒間 無敵＆速度+55%＆スタミナ無限＆ジャンプUP',
    powerBonus: 36,
    luckBonus: 18,
    speedCutSec: 55,
  },
};

function getDishSpecByItemType(typeId: ItemTypeId) {
  return Object.values(COOKED_DISH_CATALOG).find((d) => d.itemTypeId === typeId);
}

interface BattlePopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
}

interface BattleSlash {
  x: number;
  y: number;
  dir: 1 | -1;
  color: string;
  life: number;
}

const ARENA_W = 580;
const ARENA_H = 178;

export class EntityBreedingModal {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly onClose: () => void;
  private readonly bodyEl: HTMLDivElement;
  private readonly logEl: HTMLDivElement;
  private readonly battleWrapEl: HTMLDivElement;
  private readonly battleCanvas: HTMLCanvasElement;
  private readonly bctx: CanvasRenderingContext2D;
  private tickTimer: number | null = null;
  private rafId: number | null = null;
  private lastRafTs = 0;
  private animTime = 0;
  private attackCooldown = 0.7;
  private enemyAttackCooldown = 1.55;
  private leaderDash = 0;
  private enemyDash = 0;
  private leaderHurt = 0;
  private enemyHurt = 0;
  private leaderHpRatio = 1;
  private enemyHpRatio = 1;
  private lastBattleResult: 'none' | 'win' | 'lose' = 'none';
  private resultBannerTimer = 0;
  private popups: BattlePopup[] = [];
  private slashes: BattleSlash[] = [];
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
        <div data-battle-wrap style="display:flex;justify-content:center;">
          <canvas width="${ARENA_W}" height="${ARENA_H}" data-battle-canvas style="width:100%;max-width:580px;height:auto;border-radius:12px;border:1px solid rgba(250,204,21,0.4);background:#1b170a;"></canvas>
        </div>
        <div class="play-status-banner" data-breed-log></div>
        <div data-breed-body style="max-height:52vh;overflow-y:auto;padding-right:4px;"></div>
      </div>
    `;

    this.bodyEl = this.root.querySelector('[data-breed-body]')!;
    this.logEl = this.root.querySelector('[data-breed-log]')!;
    this.battleWrapEl = this.root.querySelector('[data-battle-wrap]')!;
    this.battleCanvas = this.root.querySelector('[data-battle-canvas]')!;
    this.bctx = this.battleCanvas.getContext('2d')!;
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

    this.lastRafTs = performance.now();
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    const loop = (ts: number) => {
      if (this.root.classList.contains('hidden')) return;
      const dt = Math.min(0.05, Math.max(0.004, (ts - this.lastRafTs) / 1000));
      this.lastRafTs = ts;
      this.stepBattleAnim(dt);
      this.drawBattleArena();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  close(): void {
    this.root.classList.add('hidden');
    if (this.tickTimer !== null) {
      window.clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.onClose();
  }

  private stepBattleAnim(dt: number): void {
    this.animTime += dt;
    this.leaderDash = Math.max(0, this.leaderDash - dt * 3.4);
    this.enemyDash = Math.max(0, this.enemyDash - dt * 3.4);
    this.leaderHurt = Math.max(0, this.leaderHurt - dt * 3.8);
    this.enemyHurt = Math.max(0, this.enemyHurt - dt * 3.8);
    if (this.resultBannerTimer > 0) {
      this.resultBannerTimer = Math.max(0, this.resultBannerTimer - dt);
      if (this.resultBannerTimer <= 0) {
        this.lastBattleResult = 'none';
      }
    }

    const b = this.inventory.entityBreeding;
    const adv = b.adventure;
    const isFighting = Boolean(adv?.active && b.companions.length > 0 && Date.now() < adv.endsAt);

    if (isFighting && adv) {
      const totalDur = Math.max(1000, adv.endsAt - adv.startedAt);
      const prog = Math.max(0, Math.min(1, (Date.now() - adv.startedAt) / totalDur));
      const foe = getBreedBattleEnemySpec(adv.targetEnemy ?? b.selectedTargetEnemy);
      const winRate = this.calcLeaderWinRate(foe.power, adv.powerBonus);

      // 冒険の進行に合わせて敵とリーダーのHPバーが白熱した攻防を描く
      this.enemyHpRatio = Math.max(0.12, 1 - prog * 0.85 + Math.sin(this.animTime * 2.1) * 0.04);
      const dangerCurve = (1 - winRate) * 0.72;
      this.leaderHpRatio = Math.max(
        0.18,
        1 - prog * (0.28 + dangerCurve) + Math.cos(this.animTime * 1.9) * 0.04,
      );

      this.attackCooldown -= dt;
      if (this.attackCooldown <= 0) {
        this.attackCooldown = 0.85 + Math.random() * 0.55;
        this.leaderDash = 1;
        this.enemyHurt = 1;
        const dmg = Math.max(6, Math.round(this.calcLeaderAndTeamPower(adv.powerBonus).totalBattlePower * (0.35 + Math.random() * 0.25)));
        this.slashes.push({ x: ARENA_W * 0.72, y: 108, dir: 1, color: '#fef08a', life: 0.32 });
        this.popups.push({
          x: ARENA_W * 0.72 + (Math.random() - 0.5) * 24,
          y: 76,
          vy: -42,
          text: `-${dmg}`,
          color: '#fde047',
          life: 0.75,
        });
      }

      this.enemyAttackCooldown -= dt;
      if (this.enemyAttackCooldown <= 0) {
        this.enemyAttackCooldown = 1.25 + Math.random() * 0.75;
        this.enemyDash = 1;
        this.leaderHurt = 1;
        const eDmg = Math.max(4, Math.round(foe.power * (0.22 + Math.random() * 0.2)));
        this.slashes.push({ x: ARENA_W * 0.28, y: 108, dir: -1, color: '#f87171', life: 0.32 });
        this.popups.push({
          x: ARENA_W * 0.28 + (Math.random() - 0.5) * 24,
          y: 76,
          vy: -42,
          text: `-${eDmg}`,
          color: '#fca5a5',
          life: 0.75,
        });
      }
    } else if (this.lastBattleResult === 'win') {
      this.enemyHpRatio = 0;
      this.leaderHpRatio = Math.max(0.45, this.leaderHpRatio);
    } else if (this.lastBattleResult === 'lose') {
      this.leaderHpRatio = 0;
      this.enemyHpRatio = Math.max(0.25, this.enemyHpRatio);
    } else {
      this.leaderHpRatio = 1;
      this.enemyHpRatio = 1;
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) this.popups.splice(i, 1);
    }
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.life -= dt;
      if (s.life <= 0) this.slashes.splice(i, 1);
    }
  }

  private drawBattleArena(): void {
    const ctx = this.bctx;
    const b = this.inventory.entityBreeding;
    this.battleWrapEl.classList.toggle('hidden', b.companions.length === 0);
    if (b.companions.length === 0) return;

    const adv = b.adventure;
    const isFighting = Boolean(adv?.active && Date.now() < adv.endsAt);
    const isReadyToClaim = Boolean(adv?.active && Date.now() >= adv.endsAt);
    const leader = b.companions[0];
    const leaderWeapon = leader.weaponId ? b.weapons.find((w) => w.id === leader.weaponId) : undefined;
    const foe = getBreedBattleEnemySpec(adv?.active ? adv.targetEnemy : b.selectedTargetEnemy);

    ctx.clearRect(0, 0, ARENA_W, ARENA_H);

    // 1. Backrooms Level 0 風 2D背景（黄色い壁紙＋縦ストライプ＋床＋蛍光灯）
    const wallG = ctx.createLinearGradient(0, 0, 0, 128);
    wallG.addColorStop(0, '#5a4d1e');
    wallG.addColorStop(1, '#8c7a32');
    ctx.fillStyle = wallG;
    ctx.fillRect(0, 0, ARENA_W, 128);

    ctx.fillStyle = 'rgba(40, 32, 8, 0.22)';
    for (let x = 0; x < ARENA_W; x += 36) {
      ctx.fillRect(x, 0, 10, 128);
    }
    // 天井の蛍光灯（ほのかにチラつく）
    const flicker = Math.sin(this.animTime * 23) > 0.94 ? 0.5 : 0.92;
    ctx.fillStyle = `rgba(254, 249, 195, ${flicker})`;
    for (const lx of [110, 290, 470]) {
      ctx.fillRect(lx - 32, 6, 64, 7);
    }

    // 床と巾木
    ctx.fillStyle = '#3f3518';
    ctx.fillRect(0, 124, ARENA_W, 6);
    const floorG = ctx.createLinearGradient(0, 130, 0, ARENA_H);
    floorG.addColorStop(0, '#5c5024');
    floorG.addColorStop(1, '#2c250e');
    ctx.fillStyle = floorG;
    ctx.fillRect(0, 130, ARENA_W, ARENA_H - 130);

    // 2. 上部バトルステータスバー（タイトル＆進行度）
    ctx.fillStyle = 'rgba(10, 14, 24, 0.72)';
    ctx.fillRect(10, 16, ARENA_W - 20, 26);
    ctx.strokeStyle = isFighting ? 'rgba(250, 204, 21, 0.55)' : 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(10, 16, ARENA_W - 20, 26);

    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (isFighting && adv) {
      const remSec = Math.max(0, Math.ceil((adv.endsAt - Date.now()) / 1000));
      const m = Math.floor(remSec / 60);
      const s = remSec % 60;
      ctx.fillStyle = '#fef08a';
      ctx.fillText(`⚔️ BATTLE LIVE!  👑${leader.nickname} vs ${foe.name}  (残り ${m}:${String(s).padStart(2, '0')})`, ARENA_W / 2, 29);
    } else if (isReadyToClaim) {
      ctx.fillStyle = '#86efac';
      ctx.fillText(`🎉 戦闘終了！下の「結果＆報酬を受け取る」ボタンを押そう！`, ARENA_W / 2, 29);
    } else if (this.lastBattleResult === 'win') {
      ctx.fillStyle = '#86efac';
      ctx.fillText(`🏆 VICTORY!! 👑${leader.nickname} が ${foe.name} を撃破しました！`, ARENA_W / 2, 29);
    } else if (this.lastBattleResult === 'lose') {
      ctx.fillStyle = '#fca5a5';
      ctx.fillText(`💥 リーダー敗北…代わりに 🧴アーモンドウォーター を獲得！`, ARENA_W / 2, 29);
    } else {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(`🧭 出撃待機中 — 飲食・ぬいぐるみ・料理を渡すとバトル開始！`, ARENA_W / 2, 29);
    }

    // 3. 左側：仲間エンティティ全員（何体いても全員出撃！）＋ 👑リーダー（可愛いゆるキャラ2D描画）
    const allies = b.companions.slice(1);
    const allyCount = allies.length;
    const allyScale = allyCount <= 4 ? 0.72 : allyCount <= 8 ? 0.58 : 0.48;
    const cols = Math.max(1, Math.min(4, Math.ceil(allyCount / 2)));
    allies.forEach((ally, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const spacingX = Math.min(34, 128 / Math.max(1, cols));
      const baseAx = 26 + col * spacingX + (row % 2) * 10;
      const baseAy = 140 - Math.min(3, row) * 18;
      const ax = baseAx + Math.sin(this.animTime * 4.2 + idx * 0.9) * (isFighting ? 8 : 2.5) + this.leaderDash * 22;
      const hop = Math.abs(Math.sin(this.animTime * (isFighting ? 7.5 : 3.2) + idx * 1.1)) * (isFighting ? 9 : 4);
      const ay = baseAy - hop;

      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.ellipse(ax, baseAy + 14 * allyScale, 15 * allyScale, 4.5 * allyScale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(ax, ay);
      drawYuruEntity(ctx, ally.archetype, allyScale, 'right', this.animTime + idx * 0.7);
      ctx.restore();
    });

    // 👑リーダー描画（可愛いゆるキャラ）
    const lBaseX = 184;
    const lX = lBaseX + this.leaderDash * 135 - this.leaderHurt * 18;
    const lJump =
      this.lastBattleResult === 'win'
        ? Math.abs(Math.sin(this.animTime * 9)) * 20
        : isFighting
          ? Math.abs(Math.sin(this.animTime * 7.5)) * 11
          : Math.sin(this.animTime * 3) * 3;
    const lY = 120 - lJump;

    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath();
    ctx.ellipse(lX, 146, 24, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(lX, lY);
    if (this.lastBattleResult === 'lose') {
      ctx.rotate(-Math.PI / 2);
      ctx.translate(-12, 6);
    } else if (this.leaderHurt > 0.2) {
      ctx.rotate(-0.22 * this.leaderHurt);
    }
    drawYuruEntity(ctx, leader.archetype, 1.15, 'right', this.animTime);
    if (this.lastBattleResult !== 'lose') {
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('👑', 0, -34);
    }
    if (leaderWeapon && this.lastBattleResult !== 'lose') {
      ctx.save();
      ctx.translate(24, -2);
      ctx.rotate(this.leaderDash * 0.9 - 0.25);
      ctx.font = '22px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(leaderWeapon.emoji, 0, 0);
      ctx.restore();
    }
    ctx.restore();

    // 失敗時は救護のアーモンドウォーターを表示
    if (this.lastBattleResult === 'lose') {
      const wy = 114 + Math.sin(this.animTime * 6) * 4;
      ctx.font = '28px sans-serif';
      ctx.fillText('🧴', lX + 46, wy);
    }

    // リーダーHPバー
    this.drawHpBar(ctx, 130, 52, 108, 10, this.leaderHpRatio, '#4ade80', `👑 ${leader.nickname}`);

    // 4. 右側：選択中の対戦相手の敵（可愛いゆるキャラ2D描画！）
    const eBaseX = ARENA_W - 144;
    const eX = eBaseX - this.enemyDash * 135 + this.enemyHurt * 18;
    const eBob = isFighting ? Math.abs(Math.sin(this.animTime * 6.5 + 1)) * 10 : Math.sin(this.animTime * 2.6) * 3;
    const eY = 116 - eBob;

    if (this.lastBattleResult !== 'win') {
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.ellipse(eX, 146, 28, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(eX, eY);
      if (this.enemyHurt > 0.2) {
        ctx.rotate(0.24 * this.enemyHurt);
      }
      drawYuruEntity(ctx, foe.archetype, 1.32, 'left', this.animTime + 1.2);
      ctx.restore();
    } else {
      ctx.font = '30px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('💫', eBaseX, 118 + Math.sin(this.animTime * 8) * 6);
    }

    // 敵HPバー
    this.drawHpBar(ctx, ARENA_W - 216, 52, 116, 10, this.enemyHpRatio, '#ef4444', `${foe.name} (強さ${foe.power})`);

    // 5. 斬撃エフェクト＆ダメージ数字ポップアップ
    for (const s of this.slashes) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.life / 0.32);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.x - 22 * s.dir, s.y - 22);
      ctx.lineTo(s.x + 22 * s.dir, s.y + 20);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s.x - 10 * s.dir, s.y - 26);
      ctx.lineTo(s.x + 26 * s.dir, s.y + 8);
      ctx.stroke();
      ctx.restore();
    }

    for (const p of this.popups) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 0.75));
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 3;
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    }
  }

  private drawHpBar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    ratio: number,
    color: string,
    label: string,
  ): void {
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(label, x, y - 2);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * Math.max(0, Math.min(1, ratio))), h - 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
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
    this.lastBattleResult = 'none';
    this.resultBannerTimer = 0;
    this.leaderHpRatio = 1;
    this.enemyHpRatio = 1;
    this.setLog(
      `🚀 👑リーダー率いる <strong>${b.companions.length}体</strong> が「${label}」を受け取り、<strong>${foe.emoji} ${foe.name}</strong> の討伐冒険へ出発しました！`,
    );
    this.render();
  }

  /** 特製料理類を受け取ったパーティープーパーを「パーティーデストロイヤー」へ進化させる！ */
  private evolvePartypoopersToDestroyer(specificId?: string): number {
    const b = this.inventory.entityBreeding;
    let evolved = 0;
    for (const comp of b.companions) {
      if (comp.archetype !== 'partypooper') continue;
      if (specificId && comp.id !== specificId) continue;
      comp.archetype = 'party_destroyer';
      if (comp.nickname.includes('パーティープーパー')) {
        comp.nickname = comp.nickname.replace('パーティープーパー', 'パーティーデストロイヤー');
      } else {
        comp.nickname = `パーティーデストロイヤー (${comp.nickname})`;
      }
      evolved++;
    }
    return evolved;
  }

  /** パーティープーパー単体に特製料理を直接渡してパーティーデストロイヤーへ進化させる */
  private feedDishToPartypooperDirectly(entityId: string): void {
    const b = this.inventory.entityBreeding;
    const comp = b.companions.find((c) => c.id === entityId && c.archetype === 'partypooper');
    if (!comp) return;

    // 1. まずカバンにある特製料理類を探す
    const bagDish = this.inventory.items.find((i) => SPECIALTY_DISH_ITEM_IDS.includes(i.typeId));
    let usedDishName = '';
    if (bagDish) {
      usedDishName = ITEM_DEFINITIONS[bagDish.typeId].name;
      this.inventory.removeItem(bagDish.instanceId);
    } else {
      // 2. カバンになければ料理ストックから消費
      const stockEntry = Object.entries(b.cookedDishes).find(([, qty]) => qty > 0);
      if (!stockEntry) return;
      const [dishId, qty] = stockEntry;
      const spec = COOKED_DISH_CATALOG[dishId];
      usedDishName = spec ? `${spec.emoji}${spec.name}` : '特製料理';
      b.cookedDishes[dishId] = qty - 1;
      if (b.cookedDishes[dishId] <= 0) delete b.cookedDishes[dishId];
    }

    this.evolvePartypoopersToDestroyer(entityId);
    this.inventory.commitBreedingState();
    this.setLog(
      `💥 <strong>覚醒進化！！</strong> パーティープーパーに「${usedDishName}」を渡したところ、<strong>💥パーティーデストロイヤー</strong> へと進化し、基本攻撃力が <strong>13 → 34（+21）</strong> に大幅アップしました！！`,
    );
    this.render();
  }

  private feedBagItem(typeId: ItemTypeId): void {
    const inst = this.inventory.items.find((i) => i.typeId === typeId);
    if (!inst) return;
    const def = ITEM_DEFINITIONS[typeId];
    this.inventory.removeItem(inst.instanceId);
    const isDish = SPECIALTY_DISH_ITEM_IDS.includes(typeId);
    const dishSpec = getDishSpecByItemType(typeId);
    const isPlush = def.category === 'plush';
    const evolvedCount = isDish ? this.evolvePartypoopersToDestroyer() : 0;
    const durationSec = dishSpec
      ? Math.max(45, 120 - dishSpec.speedCutSec)
      : isDish
        ? 75
        : isPlush
          ? 90
          : 120;
    const powerBonus = dishSpec ? dishSpec.powerBonus : isDish ? 30 : isPlush ? 22 : 10;
    const luckBonus = dishSpec ? dishSpec.luckBonus : isDish ? 24 : isPlush ? 25 : 8;
    this.startAdventure(def.name, durationSec, powerBonus, luckBonus);
    if (evolvedCount > 0) {
      this.setLog(
        `💥 <strong>覚醒進化！！</strong> 特製料理「${def.name}」を食べたパーティープーパー(${evolvedCount}体)が <strong>💥パーティーデストロイヤー</strong> へ進化して攻撃力が大幅アップ！！そのまま冒険へ突撃した！`,
      );
    }
  }

  private feedCookedDish(dishId: string): void {
    const b = this.inventory.entityBreeding;
    const count = b.cookedDishes[dishId] ?? 0;
    const spec = COOKED_DISH_CATALOG[dishId];
    if (count <= 0 || !spec) return;
    b.cookedDishes[dishId] = count - 1;
    if (b.cookedDishes[dishId] <= 0) delete b.cookedDishes[dishId];
    const evolvedCount = this.evolvePartypoopersToDestroyer();
    this.startAdventure(
      `${spec.emoji} ${spec.name}`,
      Math.max(45, 120 - spec.speedCutSec),
      spec.powerBonus,
      spec.luckBonus,
    );
    if (evolvedCount > 0) {
      this.setLog(
        `💥 <strong>覚醒進化！！</strong> 特製料理「${spec.emoji}${spec.name}」を食べたパーティープーパー(${evolvedCount}体)が <strong>💥パーティーデストロイヤー</strong> へ進化して攻撃力が大幅アップ！！そのまま冒険へ突撃した！`,
      );
    }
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
      this.lastBattleResult = 'lose';
      this.resultBannerTimer = 6.0;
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

    // 2.5 時々「青い箱」が出る！（使うと追加したいエンティティを自分で選べる！）
    const blueBoxChance = Math.min(0.65, 0.24 + totalLuck * 0.007);
    let gotBlueBoxes = 0;
    if (Math.random() < blueBoxChance) {
      gotBlueBoxes = 1;
      b.blueBoxes = (b.blueBoxes ?? 0) + 1;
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
    this.lastBattleResult = 'win';
    this.resultBannerTimer = 6.0;
    this.inventory.commitBreedingState();

    const parts: string[] = [];
    parts.push(`⚔️ ${foe.emoji}${foe.name}×${defeatCount} 討伐！`);
    if (gotNames.length > 0)
      parts.push(
        `🎒 アイテム×${gotNames.length}（${gotNames.slice(0, 6).join('・')}${gotNames.length > 6 ? ' ほか' : ''}）`,
      );
    if (overflowCoins > 0) parts.push(`🪙 カバン満杯還元 +${overflowCoins}コイン`);
    if (gotBoxes > 0) parts.push(`📦 特殊な段ボール×${gotBoxes}`);
    if (gotBlueBoxes > 0) parts.push(`🟦 青い箱×${gotBlueBoxes}（好きな仲間を選べる！）`);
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

  private useBlueBoxToAdd(archetype: string): void {
    const b = this.inventory.entityBreeding;
    const count = b.blueBoxes ?? 0;
    if (count <= 0) return;
    b.blueBoxes = count - 1;
    const spec = getBreedEntitySpec(archetype);
    const sameCount = b.companions.filter((c) => c.archetype === archetype).length + 1;
    b.companions.push({
      id: `ent_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      archetype,
      nickname: `${spec.name} #${sameCount}`,
      level: 1,
      weaponId: null,
    });
    this.inventory.commitBreedingState();
    this.setLog(
      `🟦 青い箱を使用！選んだ <strong>${spec.emoji} ${spec.name}</strong> が仲間になった！（合計 ${b.companions.length}体）`,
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
      <span>📦 段ボール: <strong>${b.specialBoxes}個</strong></span>
      <span>🟦 青い箱: <strong>${b.blueBoxes ?? 0}個</strong></span>
      <span>🔵 青コイン: <strong>${this.inventory.blueCoins}枚</strong></span>
      <span>🥩 倒した敵: <strong>${defeatedTotal}体分</strong></span>
    `;
    this.bodyEl.appendChild(topBar);

    // 青い箱（好きなエンティティを選んで追加できる！）
    if ((b.blueBoxes ?? 0) > 0) {
      const blueSection = document.createElement('div');
      blueSection.className = 'play-highlight-box';
      blueSection.style.borderColor = '#38bdf8';
      blueSection.style.background = 'rgba(12, 74, 110, 0.42)';
      blueSection.style.flexDirection = 'column';
      blueSection.style.alignItems = 'stretch';
      blueSection.innerHTML = `
        <div>
          <strong>🟦 青い箱を ${b.blueBoxes}個 所持中！ — 追加したい好きなエンティティを選んで仲間にしよう！</strong>
        </div>
        <div class="play-chip-list" data-blue-box-picker></div>
      `;
      const picker = blueSection.querySelector('[data-blue-box-picker]')!;
      for (const spec of BREEDABLE_ENTITIES) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-primary btn-small';
        btn.textContent = `${spec.emoji} ${spec.name}を追加`;
        btn.addEventListener('click', () => this.useBlueBoxToAdd(spec.archetype));
        picker.appendChild(btn);
      }
      this.bodyEl.appendChild(blueSection);
    }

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
          const isDish = SPECIALTY_DISH_ITEM_IDS.includes(typeId);
          const dishSpec = getDishSpecByItemType(typeId);
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `btn ${isDish ? 'btn-primary' : isPlush ? 'btn-accent' : 'btn-secondary'} btn-small`;
          btn.style.cssText = 'display:inline-flex;align-items:center;gap:6px;';
          const bonusText = dishSpec
            ? `時短・戦力+${dishSpec.powerBonus}`
            : isDish
              ? '75秒・戦力+30'
              : isPlush
                ? '90秒・戦力+22'
                : '2分・戦力+10';
          btn.innerHTML = `
            <img src="${getItemIconDataUrl(typeId)}" alt="" style="width:20px;height:20px;object-fit:contain;" />
            <span>${def.shortName} ×${qty} (${bonusText})</span>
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

    const hasAnySpecialtyDish =
      this.inventory.items.some((i) => SPECIALTY_DISH_ITEM_IDS.includes(i.typeId)) ||
      Object.values(b.cookedDishes).some((qty) => qty > 0);

    const grid = document.createElement('div');
    grid.className = 'play-grid';
    b.companions.forEach((comp, idx) => {
      const isLeader = idx === 0;
      const spec = getBreedEntitySpec(comp.archetype);
      const card = document.createElement('div');
      card.className = 'play-card';
      if (comp.archetype === 'party_destroyer') {
        card.style.borderColor = '#ef4444';
        card.style.background = 'rgba(75, 16, 16, 0.78)';
      } else if (isLeader) {
        card.style.borderColor = '#facc15';
        card.style.background = 'rgba(56, 44, 14, 0.72)';
      }
      // すでに他のエンティティが使っている（装備中の）武器は選択肢から消す！
      const availableWeapons = b.weapons.filter(
        (w) => comp.weaponId === w.id || !b.companions.some((o) => o.id !== comp.id && o.weaponId === w.id),
      );
      const weaponOptions = [
        `<option value="">武器なし（素手）</option>`,
        ...availableWeapons.map(
          (w) =>
            `<option value="${w.id}" ${comp.weaponId === w.id ? 'selected' : ''}>${w.emoji} ${w.name} (攻+${w.attack}/運+${w.luck})</option>`,
        ),
      ].join('');
      const equipped = b.weapons.find((w) => w.id === comp.weaponId);
      const totalPow = spec.basePower + comp.level * (isLeader ? 3 : 2) + (equipped?.attack ?? 0);

      const evolveBtnHtml =
        comp.archetype === 'partypooper'
          ? hasAnySpecialtyDish
            ? `<button type="button" class="btn btn-danger btn-small" data-evolve-pd>🍽️ 特製料理を渡す → 💥パーティーデストロイヤーに進化！</button>`
            : `<div style="font-size:11px;color:#fca5a5;">💡 料理開発室の特製料理を渡すと💥パーティーデストロイヤーに進化（攻撃力大幅UP）！</div>`
          : '';

      card.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="font-size:26px;">${spec.emoji}</span>
          <div>
            <div class="play-card-title">${isLeader ? '👑 [リーダー] ' : ''}${comp.nickname}</div>
            <div class="play-card-sub">Lv.${comp.level} ／ 戦力 ${totalPow}${isLeader ? '（倒れると冒険失敗）' : '（リーダーを援護）'}</div>
          </div>
        </div>
        <select class="play-select" data-weapon-sel>${weaponOptions}</select>
        ${evolveBtnHtml}
      `;
      card.querySelector<HTMLSelectElement>('[data-weapon-sel]')?.addEventListener('change', (e) => {
        this.equipWeapon(comp.id, (e.target as HTMLSelectElement).value);
      });
      card.querySelector('[data-evolve-pd]')?.addEventListener('click', () => {
        this.feedDishToPartypooperDirectly(comp.id);
      });
      grid.appendChild(card);
    });
    this.bodyEl.appendChild(grid);
  }
}
