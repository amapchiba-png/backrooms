import * as THREE from 'three';

export interface EnemyPBRMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
}

export type EnemyMaterialPreset =
  | 'skin_stealer'
  | 'hound_skin'
  | 'hound_hair'
  | 'bacteria_wire'
  | 'partygoer_suit'
  | 'wretch_flesh'
  | 'clump_flesh'
  | 'duller_skin'
  | 'faceling_skin'
  | 'shadow_mist'
  | 'hoodie_blue'
  | 'pants_dark'
  | 'robe_purple'
  | 'gold_mask'
  | 'dark_mask'
  | 'dress_white'
  | 'kitty_velvet'
  | 'moth_body'
  | 'parrot_blue'
  | 'parrot_belly'
  | 'window_wood'
  | 'window_glass'
  | 'deep_fish_skin';

/** Deterministic PRNG so textures look consistent and crisp */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function addFinePixelGrain(
  ctx: CanvasRenderingContext2D,
  size: number,
  strength: number,
  seed: number,
): void {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  let s = seed >>> 0;
  for (let i = 0; i < d.length; i += 4) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const n = ((s >>> 24) / 255 - 0.5) * strength * 2;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

function drawBlotches(
  ctx: CanvasRenderingContext2D,
  size: number,
  count: number,
  colors: string[],
  minR: number,
  maxR: number,
  minA: number,
  maxA: number,
  rand: () => number,
): void {
  for (let i = 0; i < count; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = minR + rand() * (maxR - minR);
    const col = colors[Math.floor(rand() * colors.length)];
    const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = minA + rand() * (maxA - minA);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawVeins(
  ctx: CanvasRenderingContext2D,
  size: number,
  count: number,
  color: string,
  width: number,
  alpha: number,
  rand: () => number,
): void {
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.globalAlpha = alpha;
  for (let i = 0; i < count; i++) {
    let x = rand() * size;
    let y = rand() * size;
    ctx.lineWidth = width * (0.6 + rand() * 0.8);
    ctx.beginPath();
    ctx.moveTo(x, y);
    const steps = 4 + Math.floor(rand() * 5);
    let ang = rand() * Math.PI * 2;
    for (let s = 0; s < steps; s++) {
      ang += (rand() - 0.5) * 1.1;
      const len = 10 + rand() * 22;
      x += Math.cos(ang) * len;
      y += Math.sin(ang) * len;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawPores(
  ctx: CanvasRenderingContext2D,
  size: number,
  count: number,
  color: string,
  alpha: number,
  rand: () => number,
): void {
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  for (let i = 0; i < count; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.7 + rand() * 1.3;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawStitches(
  ctx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  size: number,
  rand: () => number,
): void {
  for (let s = 0; s < 3; s++) {
    const y0 = size * (0.2 + s * 0.3 + (rand() - 0.5) * 0.08);
    ctx.strokeStyle = 'rgba(55, 18, 18, 0.7)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    for (let x = 16; x <= size; x += 16) {
      ctx.lineTo(x, y0 + Math.sin(x * 0.06 + s) * 5);
    }
    ctx.stroke();

    bumpCtx.strokeStyle = '#282828';
    bumpCtx.lineWidth = 3;
    bumpCtx.beginPath();
    bumpCtx.moveTo(0, y0);
    for (let x = 16; x <= size; x += 16) {
      bumpCtx.lineTo(x, y0 + Math.sin(x * 0.06 + s) * 5);
    }
    bumpCtx.stroke();

    // Cross stitches
    ctx.strokeStyle = 'rgba(30, 14, 14, 0.8)';
    ctx.lineWidth = 1.4;
    bumpCtx.strokeStyle = '#d4d4d4';
    bumpCtx.lineWidth = 1.6;
    for (let x = 10; x < size; x += 14) {
      const yy = y0 + Math.sin(x * 0.06 + s) * 5;
      ctx.beginPath();
      ctx.moveTo(x - 2, yy - 6);
      ctx.lineTo(x + 2, yy + 6);
      ctx.stroke();

      bumpCtx.beginPath();
      bumpCtx.moveTo(x - 2, yy - 6);
      bumpCtx.lineTo(x + 2, yy + 6);
      bumpCtx.stroke();
    }
  }
}

function drawFabricWeave(
  ctx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  size: number,
  baseHex: string,
  darkHex: string,
  lightHex: string,
  rand: () => number,
): void {
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bumpCtx.fillStyle = '#808080';
  bumpCtx.fillRect(0, 0, size, size);

  // Fine cross-hatch cloth weave
  for (let y = 0; y < size; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(0, y, size, 2);
    bumpCtx.fillStyle = y % 8 === 0 ? '#727272' : '#8e8e8e';
    bumpCtx.fillRect(0, y, size, 2);
  }
  for (let x = 0; x < size; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.03)';
    ctx.fillRect(x, 0, 2, size);
    bumpCtx.fillStyle = x % 8 === 0 ? '#767676' : '#8a8a8a';
    bumpCtx.fillRect(x, 0, 2, size);
  }

  // Soft folds & wear
  drawBlotches(ctx, size, 28, [darkHex, lightHex], 18, 56, 0.08, 0.18, rand);
  // Subtle vertical crease highlights/shadows
  for (let i = 0; i < 6; i++) {
    const cx = rand() * size;
    const g = ctx.createLinearGradient(cx - 14, 0, cx + 14, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.45, 'rgba(0,0,0,0.16)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.08)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 14, 0, 28, size);

    const bg = bumpCtx.createLinearGradient(cx - 12, 0, cx + 12, 0);
    bg.addColorStop(0, 'rgba(128,128,128,0)');
    bg.addColorStop(0.5, 'rgba(50,50,50,0.5)');
    bg.addColorStop(1, 'rgba(128,128,128,0)');
    bumpCtx.fillStyle = bg;
    bumpCtx.fillRect(cx - 12, 0, 24, size);
  }
}

function finalizeTexture(canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

const presetCache = new Map<EnemyMaterialPreset, EnemyPBRMaps>();

/**
 * 敵ごとのリアルなPBRテクスチャセット（アルベド + バンプ + ラフネス）を生成＆キャッシュ
 */
export function getEnemyPBRMaps(preset: EnemyMaterialPreset): EnemyPBRMaps {
  const cached = presetCache.get(preset);
  if (cached) return cached;

  const size = 256;
  const [albedoC, ctx] = makeCanvas(size);
  const [bumpC, bctx] = makeCanvas(size);
  const [roughC, rctx] = makeCanvas(size);
  let hasRoughness = false;

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#b0b0b0';
  rctx.fillRect(0, 0, size, size);

  const seed = Array.from(preset).reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 17);
  const rand = mulberry32(seed);

  switch (preset) {
    case 'skin_stealer': {
      // 青白くまだらな皮膚・血管・あざ・縫合跡・脂ぎった濡れムラ
      ctx.fillStyle = '#cbbba6';
      ctx.fillRect(0, 0, size, size);
      drawBlotches(ctx, size, 48, ['#8f7d6a', '#6e7378', '#7d4d42', '#dfd2c0'], 12, 46, 0.14, 0.28, rand);
      drawVeins(ctx, size, 26, '#4c5b6e', 1.6, 0.34, rand);
      drawVeins(ctx, size, 14, '#6b2323', 1.2, 0.26, rand);
      drawPores(ctx, size, 320, '#3a2d24', 0.22, rand);
      drawPores(bctx, size, 360, '#505050', 0.45, rand);
      drawVeins(bctx, size, 24, '#b8b8b8', 2.2, 0.4, rand);
      drawStitches(ctx, bctx, size, rand);

      hasRoughness = true;
      rctx.fillStyle = '#a8a8a8';
      rctx.fillRect(0, 0, size, size);
      drawBlotches(rctx, size, 32, ['#555555', '#d8d8d8'], 16, 48, 0.25, 0.45, rand);
      break;
    }

    case 'hound_skin': {
      // 無毛の湿った灰青色皮膚・浮き出た静脈・ひっかき傷・土汚れ
      ctx.fillStyle = '#8c9298';
      ctx.fillRect(0, 0, size, size);
      drawBlotches(ctx, size, 55, ['#4e555e', '#3c2e2a', '#a8adb3', '#5c3434'], 10, 42, 0.14, 0.32, rand);
      drawVeins(ctx, size, 32, '#2d3748', 1.8, 0.42, rand);
      drawVeins(ctx, size, 12, '#6b1d1d', 1.1, 0.3, rand);
      drawPores(ctx, size, 260, '#1f2937', 0.2, rand);
      drawVeins(bctx, size, 34, '#c4c4c4', 2.6, 0.5, rand);
      // Scratches
      for (let i = 0; i < 12; i++) {
        const sx = rand() * size;
        const sy = rand() * size;
        const ang = rand() * Math.PI * 2;
        const len = 18 + rand() * 34;
        ctx.strokeStyle = 'rgba(72, 18, 18, 0.52)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
        ctx.stroke();

        bctx.strokeStyle = '#303030';
        bctx.lineWidth = 2;
        bctx.beginPath();
        bctx.moveTo(sx, sy);
        bctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
        bctx.stroke();
      }
      hasRoughness = true;
      rctx.fillStyle = '#8f8f8f';
      rctx.fillRect(0, 0, size, size);
      drawBlotches(rctx, size, 36, ['#444444', '#c8c8c8'], 12, 40, 0.25, 0.5, rand);
      break;
    }

    case 'hound_hair': {
      // 濡れて束になった長い黒髪ストランド
      ctx.fillStyle = '#0c0c0f';
      ctx.fillRect(0, 0, size, size);
      for (let x = 0; x < size; x += 2) {
        const shade = Math.floor(10 + rand() * 24);
        ctx.strokeStyle = `rgb(${shade},${shade},${shade + 3})`;
        ctx.lineWidth = 1 + rand() * 1.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.bezierCurveTo(
          x + (rand() - 0.5) * 10,
          size * 0.35,
          x + (rand() - 0.5) * 10,
          size * 0.7,
          x + (rand() - 0.5) * 6,
          size,
        );
        ctx.stroke();

        const bVal = Math.floor(70 + rand() * 115);
        bctx.strokeStyle = `rgb(${bVal},${bVal},${bVal})`;
        bctx.lineWidth = 1.5;
        bctx.beginPath();
        bctx.moveTo(x, 0);
        bctx.lineTo(x + (rand() - 0.5) * 6, size);
        bctx.stroke();
      }
      break;
    }

    case 'bacteria_wire': {
      // 絡み合った黒い生体ケーブル・錆びた針金・タールのぬめり
      ctx.fillStyle = '#0d0d10';
      ctx.fillRect(0, 0, size, size);
      bctx.fillStyle = '#484848';
      bctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 65; i++) {
        const y = rand() * size;
        const w = 1.5 + rand() * 3.8;
        const shade = Math.floor(18 + rand() * 38);
        ctx.strokeStyle = i % 9 === 0 ? '#2b1c14' : `rgb(${shade},${shade},${shade + 4})`;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(
          size * 0.33,
          y + (rand() - 0.5) * 34,
          size * 0.66,
          y + (rand() - 0.5) * 34,
          size,
          y + (rand() - 0.5) * 20,
        );
        ctx.stroke();

        bctx.strokeStyle = i % 2 === 0 ? '#d8d8d8' : '#a8a8a8';
        bctx.lineWidth = w + 0.8;
        bctx.beginPath();
        bctx.moveTo(0, y);
        bctx.bezierCurveTo(
          size * 0.33,
          y + (rand() - 0.5) * 34,
          size * 0.66,
          y + (rand() - 0.5) * 34,
          size,
          y + (rand() - 0.5) * 20,
        );
        bctx.stroke();
      }
      hasRoughness = true;
      rctx.fillStyle = '#707070';
      rctx.fillRect(0, 0, size, size);
      drawBlotches(rctx, size, 30, ['#282828', '#c0c0c0'], 14, 42, 0.3, 0.5, rand);
      break;
    }

    case 'partygoer_suit': {
      // 皺の寄った古い黄色い革/ラテックススーツ＋黒ずみ・血シミ・縫い目
      ctx.fillStyle = '#d4b038';
      ctx.fillRect(0, 0, size, size);
      drawBlotches(ctx, size, 45, ['#9b7718', '#5c4212', '#e4c85c', '#6e1d1d'], 14, 48, 0.12, 0.28, rand);
      // Leather grain + creases
      for (let i = 0; i < 30; i++) {
        const x1 = rand() * size;
        const y1 = rand() * size;
        const ang = rand() * Math.PI * 2;
        const len = 18 + rand() * 44;
        ctx.strokeStyle = 'rgba(65, 45, 8, 0.25)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 + Math.cos(ang) * len, y1 + Math.sin(ang) * len);
        ctx.stroke();

        bctx.strokeStyle = '#4c4c4c';
        bctx.lineWidth = 2.4;
        bctx.beginPath();
        bctx.moveTo(x1, y1);
        bctx.lineTo(x1 + Math.cos(ang) * len, y1 + Math.sin(ang) * len);
        bctx.stroke();
      }
      drawPores(bctx, size, 400, '#6a6a6a', 0.35, rand);
      hasRoughness = true;
      rctx.fillStyle = '#929292';
      rctx.fillRect(0, 0, size, size);
      drawBlotches(rctx, size, 28, ['#525252', '#cccccc'], 18, 50, 0.25, 0.45, rand);
      break;
    }

    case 'wretch_flesh': {
      // 炭化・血に濡れた露出した筋繊維と亀裂
      ctx.fillStyle = '#5c1414';
      ctx.fillRect(0, 0, size, size);
      drawBlotches(ctx, size, 50, ['#2a0909', '#8b1e1e', '#171111', '#a82828'], 12, 42, 0.18, 0.38, rand);
      // Muscle striations
      for (let y = 0; y < size; y += 5) {
        ctx.strokeStyle = y % 10 === 0 ? 'rgba(160, 32, 32, 0.36)' : 'rgba(20, 4, 4, 0.42)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(size * 0.33, y + 6, size * 0.66, y - 6, size, y);
        ctx.stroke();

        bctx.strokeStyle = y % 10 === 0 ? '#c4c4c4' : '#3a3a3a';
        bctx.lineWidth = 2.4;
        bctx.beginPath();
        bctx.moveTo(0, y);
        bctx.bezierCurveTo(size * 0.33, y + 6, size * 0.66, y - 6, size, y);
        bctx.stroke();
      }
      drawVeins(ctx, size, 22, '#1a0404', 2, 0.5, rand);
      hasRoughness = true;
      rctx.fillStyle = '#585858';
      rctx.fillRect(0, 0, size, size);
      drawBlotches(rctx, size, 30, ['#222222', '#a8a8a8'], 14, 42, 0.3, 0.55, rand);
      break;
    }

    case 'clump_flesh': {
      // 濡れた肉塊・粘膜・血管網
      ctx.fillStyle = '#753333';
      ctx.fillRect(0, 0, size, size);
      drawBlotches(ctx, size, 60, ['#451212', '#9e4747', '#2b0d0d', '#b8685c'], 10, 38, 0.18, 0.38, rand);
      drawVeins(ctx, size, 34, '#360707', 2.0, 0.46, rand);
      drawVeins(bctx, size, 34, '#d4d4d4', 3.0, 0.55, rand);
      drawBlotches(bctx, size, 35, ['#b4b4b4', '#404040'], 10, 32, 0.3, 0.5, rand);
      hasRoughness = true;
      rctx.fillStyle = '#484848';
      rctx.fillRect(0, 0, size, size);
      drawBlotches(rctx, size, 30, ['#1e1e1e', '#949494'], 14, 38, 0.3, 0.55, rand);
      break;
    }

    case 'duller_skin': {
      // 死蝋・石膏のような滑らかで不気味な灰色肌＋微細亀裂
      ctx.fillStyle = '#687382';
      ctx.fillRect(0, 0, size, size);
      drawBlotches(ctx, size, 40, ['#475569', '#94a3b8', '#334155'], 16, 52, 0.14, 0.26, rand);
      drawVeins(ctx, size, 16, '#334155', 1.1, 0.28, rand);
      drawVeins(bctx, size, 16, '#484848', 1.5, 0.35, rand);
      break;
    }

    case 'faceling_skin': {
      // 自然な肌理と微妙な血色ムラ
      ctx.fillStyle = '#d8c3ae';
      ctx.fillRect(0, 0, size, size);
      drawBlotches(ctx, size, 36, ['#c4ab92', '#e8d8c6', '#b89b84'], 18, 52, 0.12, 0.22, rand);
      drawPores(ctx, size, 240, '#8c725c', 0.12, rand);
      drawPores(bctx, size, 240, '#6c6c6c', 0.22, rand);
      break;
    }

    case 'shadow_mist': {
      // 渦巻く半透明の闇の霧
      ctx.fillStyle = '#080b14';
      ctx.fillRect(0, 0, size, size);
      drawBlotches(ctx, size, 48, ['#1e1b4b', '#020617', '#312e81', '#0f172a'], 18, 60, 0.2, 0.42, rand);
      break;
    }

    case 'hoodie_blue': {
      drawFabricWeave(ctx, bctx, size, '#1d4ed8', '#172554', '#3b82f6', rand);
      break;
    }

    case 'pants_dark': {
      drawFabricWeave(ctx, bctx, size, '#1e293b', '#0f172a', '#334155', rand);
      break;
    }

    case 'robe_purple': {
      drawFabricWeave(ctx, bctx, size, '#5b21b6', '#2e1065', '#7c3aed', rand);
      // Subtle golden trim lines
      ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
      ctx.fillRect(0, size - 18, size, 6);
      break;
    }

    case 'gold_mask': {
      ctx.fillStyle = '#d4a62a';
      ctx.fillRect(0, 0, size, size);
      drawBlotches(ctx, size, 36, ['#926814', '#f8d76c', '#5c400b'], 12, 46, 0.16, 0.3, rand);
      drawVeins(ctx, size, 12, '#422c07', 1, 0.3, rand);
      drawVeins(bctx, size, 12, '#404040', 1.4, 0.4, rand);
      break;
    }

    case 'dark_mask': {
      ctx.fillStyle = '#111827';
      ctx.fillRect(0, 0, size, size);
      drawBlotches(ctx, size, 24, ['#030712', '#1f2937'], 16, 48, 0.2, 0.35, rand);
      break;
    }

    case 'dress_white': {
      drawFabricWeave(ctx, bctx, size, '#f1f5f9', '#cbd5e1', '#ffffff', rand);
      break;
    }

    case 'kitty_velvet': {
      ctx.fillStyle = '#09090e';
      ctx.fillRect(0, 0, size, size);
      drawBlotches(ctx, size, 32, ['#181826', '#030305'], 18, 52, 0.18, 0.32, rand);
      break;
    }

    case 'moth_body': {
      // 蛾の毛深い体毛とキチン質
      ctx.fillStyle = '#3f3124';
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 480; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const len = 5 + rand() * 10;
        const shade = rand() > 0.5 ? '#5c4835' : '#261d14';
        ctx.strokeStyle = shade;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rand() - 0.5) * 3, y + len);
        ctx.stroke();

        bctx.strokeStyle = rand() > 0.5 ? '#c4c4c4' : '#4a4a4a';
        bctx.lineWidth = 1.2;
        bctx.beginPath();
        bctx.moveTo(x, y);
        bctx.lineTo(x + (rand() - 0.5) * 3, y + len);
        bctx.stroke();
      }
      break;
    }

    case 'parrot_blue': {
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(0, 0, size, size);
      // Layered feather barbs
      for (let row = 0; row < size; row += 16) {
        const off = ((row / 16) % 2) * 12;
        for (let col = -12; col < size + 12; col += 24) {
          ctx.fillStyle = rand() > 0.4 ? '#0369a1' : '#0ea5e9';
          ctx.beginPath();
          ctx.ellipse(col + off, row, 12, 10, 0, 0, Math.PI);
          ctx.fill();
          ctx.strokeStyle = 'rgba(224,242,254,0.22)';
          ctx.lineWidth = 1;
          ctx.stroke();

          bctx.strokeStyle = '#b4b4b4';
          bctx.lineWidth = 1.5;
          bctx.beginPath();
          bctx.ellipse(col + off, row, 12, 10, 0, 0, Math.PI);
          bctx.stroke();
        }
      }
      break;
    }

    case 'parrot_belly': {
      ctx.fillStyle = '#eab308';
      ctx.fillRect(0, 0, size, size);
      drawBlotches(ctx, size, 30, ['#ca8a04', '#fde047'], 12, 34, 0.16, 0.3, rand);
      break;
    }

    case 'window_wood': {
      // 古びて塗装の剥がれた木枠
      ctx.fillStyle = '#3e2112';
      ctx.fillRect(0, 0, size, size);
      for (let x = 0; x < size; x += 6) {
        ctx.strokeStyle = x % 12 === 0 ? 'rgba(20,10,4,0.4)' : 'rgba(110,68,38,0.24)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.bezierCurveTo(x + 4, size * 0.35, x - 4, size * 0.7, x, size);
        ctx.stroke();
        bctx.strokeStyle = x % 12 === 0 ? '#505050' : '#a8a8a8';
        bctx.lineWidth = 2;
        bctx.beginPath();
        bctx.moveTo(x, 0);
        bctx.lineTo(x, size);
        bctx.stroke();
      }
      drawBlotches(ctx, size, 24, ['#1c0f08', '#5c3a24'], 12, 36, 0.18, 0.32, rand);
      break;
    }

    case 'window_glass': {
      // 曇りと結露・ひびのある暗い窓ガラス
      ctx.fillStyle = '#0c1524';
      ctx.fillRect(0, 0, size, size);
      drawBlotches(ctx, size, 36, ['#1e293b', '#334155', '#020617'], 16, 56, 0.18, 0.36, rand);
      // Condensation streaks
      for (let i = 0; i < 18; i++) {
        const x = rand() * size;
        const y = rand() * size * 0.5;
        const len = 30 + rand() * 80;
        const g = ctx.createLinearGradient(x, y, x, y + len);
        g.addColorStop(0, 'rgba(148, 163, 184, 0.25)');
        g.addColorStop(1, 'rgba(148, 163, 184, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, 2.5, len);
      }
      // Subtle crack
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(size * 0.18, size * 0.15);
      ctx.lineTo(size * 0.34, size * 0.42);
      ctx.lineTo(size * 0.28, size * 0.65);
      ctx.moveTo(size * 0.34, size * 0.42);
      ctx.lineTo(size * 0.54, size * 0.49);
      ctx.stroke();
      break;
    }

    case 'deep_fish_skin': {
      // 深海魚の濡れた鱗と傷
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, size, size);
      for (let row = 0; row < size; row += 14) {
        const off = ((row / 14) % 2) * 8;
        for (let col = -8; col < size + 8; col += 16) {
          ctx.strokeStyle = 'rgba(71, 85, 105, 0.38)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(col + off, row, 8, 0, Math.PI);
          ctx.stroke();
          bctx.strokeStyle = '#bcbcbc';
          bctx.lineWidth = 1.6;
          bctx.beginPath();
          bctx.arc(col + off, row, 8, 0, Math.PI);
          bctx.stroke();
        }
      }
      drawBlotches(ctx, size, 28, ['#1e293b', '#020617', '#334155'], 14, 44, 0.2, 0.35, rand);
      hasRoughness = true;
      rctx.fillStyle = '#3c3c3c';
      rctx.fillRect(0, 0, size, size);
      drawBlotches(rctx, size, 24, ['#181818', '#787878'], 16, 44, 0.25, 0.45, rand);
      break;
    }
  }

  addFinePixelGrain(ctx, size, 10, seed + 101);
  addFinePixelGrain(bctx, size, 18, seed + 202);

  const maps: EnemyPBRMaps = {
    map: finalizeTexture(albedoC, true),
    bumpMap: finalizeTexture(bumpC, false),
    roughnessMap: hasRoughness ? finalizeTexture(roughC, false) : undefined,
  };
  presetCache.set(preset, maps);
  return maps;
}

let cachedMothWingTex: THREE.CanvasTexture | null = null;
let cachedMothWingBump: THREE.CanvasTexture | null = null;

/**
 * デスモス専用：翅脈・鱗粉・不気味な目玉模様・自然な輪郭（透過）を持つリアルな蛾の羽テクスチャ
 */
export function getDeathmothWingTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  if (cachedMothWingTex && cachedMothWingBump) {
    return { map: cachedMothWingTex, bumpMap: cachedMothWingBump };
  }

  const size = 256;
  const [c, ctx] = makeCanvas(size);
  const [bc, bctx] = makeCanvas(size);
  ctx.clearRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Wing silhouette (root on left x=8, tip on right x=244)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(8, size * 0.42);
  ctx.bezierCurveTo(size * 0.25, size * 0.08, size * 0.78, size * 0.04, size * 0.96, size * 0.24);
  ctx.bezierCurveTo(size * 0.99, size * 0.48, size * 0.82, size * 0.72, size * 0.62, size * 0.76);
  ctx.bezierCurveTo(size * 0.7, size * 0.88, size * 0.44, size * 0.96, size * 0.22, size * 0.84);
  ctx.bezierCurveTo(size * 0.12, size * 0.76, 8, size * 0.62, 8, size * 0.42);
  ctx.closePath();

  const wg = ctx.createLinearGradient(8, 0, size * 0.96, size);
  wg.addColorStop(0, '#3a2c1e');
  wg.addColorStop(0.35, '#8c6b42');
  wg.addColorStop(0.7, '#6b4c2a');
  wg.addColorStop(1, '#261a10');
  ctx.fillStyle = wg;
  ctx.fill();
  ctx.clip();

  const rand = mulberry32(99173);
  // Powdery scale bands
  drawBlotches(ctx, size, 45, ['#b89562', '#3d2817', '#d1b37c', '#1f140c'], 10, 34, 0.16, 0.34, rand);

  // Dark wing veins radiating from root
  ctx.strokeStyle = 'rgba(28, 18, 10, 0.72)';
  bctx.strokeStyle = '#d6d6d6';
  for (let i = 0; i < 8; i++) {
    const ty = size * (0.14 + i * 0.1);
    const tx = size * (0.94 - Math.abs(i - 3) * 0.08);
    ctx.lineWidth = i < 2 ? 3.2 : 1.8;
    ctx.beginPath();
    ctx.moveTo(8, size * 0.48);
    ctx.quadraticCurveTo(size * 0.45, (size * 0.48 + ty) * 0.5, tx, ty);
    ctx.stroke();

    bctx.lineWidth = ctx.lineWidth + 1;
    bctx.beginPath();
    bctx.moveTo(8, size * 0.48);
    bctx.quadraticCurveTo(size * 0.45, (size * 0.48 + ty) * 0.5, tx, ty);
    bctx.stroke();
  }

  // Eerie eyespot on wing
  const ex = size * 0.62;
  const ey = size * 0.42;
  const eg = ctx.createRadialGradient(ex, ey, 4, ex, ey, 30);
  eg.addColorStop(0, '#0a0806');
  eg.addColorStop(0.42, '#1f160d');
  eg.addColorStop(0.62, '#d4a652');
  eg.addColorStop(0.84, '#4a2c12');
  eg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = eg;
  ctx.beginPath();
  ctx.arc(ex, ey, 30, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 240, 200, 0.55)';
  ctx.beginPath();
  ctx.arc(ex - 5, ey - 5, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  addFinePixelGrain(bctx, size, 22, 8821);

  cachedMothWingTex = new THREE.CanvasTexture(c);
  cachedMothWingTex.colorSpace = THREE.SRGBColorSpace;
  cachedMothWingTex.anisotropy = 4;

  cachedMothWingBump = new THREE.CanvasTexture(bc);
  return { map: cachedMothWingTex, bumpMap: cachedMothWingBump };
}

let cachedPartygoerFaceTex: THREE.CanvasTexture | null = null;

/**
 * パーティーゴアー専用：黄色い革肌に滲んだ血のような手描きスマイルを描いた顔テクスチャ
 */
export function getPartygoerFaceTexture(): THREE.CanvasTexture {
  if (cachedPartygoerFaceTex) return cachedPartygoerFaceTex;

  const size = 256;
  const [c, ctx] = makeCanvas(size);
  const rand = mulberry32(4411);

  ctx.fillStyle = '#d4b038';
  ctx.fillRect(0, 0, size, size);
  drawBlotches(ctx, size, 40, ['#9b7718', '#5c4212', '#e4c85c'], 12, 42, 0.14, 0.28, rand);

  // Hand-drawn smeared crimson smile centered on front face (u=0.25..0.75 in sphere UV -> x=size*0.5)
  const cx = size * 0.5;
  const cy = size * 0.5;

  // Smeared dark red eyes
  for (const ox of [-26, 26]) {
    const eg = ctx.createRadialGradient(cx + ox, cy - 18, 2, cx + ox, cy - 18, 12);
    eg.addColorStop(0, '#5a0909');
    eg.addColorStop(0.6, '#991b1b');
    eg.addColorStop(1, 'rgba(153,27,27,0)');
    ctx.fillStyle = eg;
    ctx.beginPath();
    ctx.arc(cx + ox, cy - 18, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wide jagged painted smile with slight drip
  ctx.strokeStyle = '#8a0f0f';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy - 4, 34, 0.18 * Math.PI, 0.82 * Math.PI);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(120, 12, 12, 0.5)';
  ctx.lineWidth = 2.5;
  for (const dx of [-18, 4, 20]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx, cy + 26);
    ctx.lineTo(cx + dx + (rand() - 0.5) * 4, cy + 44 + rand() * 14);
    ctx.stroke();
  }

  addFinePixelGrain(ctx, size, 10, 4412);
  cachedPartygoerFaceTex = new THREE.CanvasTexture(c);
  cachedPartygoerFaceTex.colorSpace = THREE.SRGBColorSpace;
  cachedPartygoerFaceTex.anisotropy = 4;
  return cachedPartygoerFaceTex;
}

/**
 * プリセットから bumpScale / roughness / metalness を調整した MeshStandardMaterial を生成するヘルパー
 */
export function createEnemyPBRMaterial(
  preset: EnemyMaterialPreset,
  opts?: {
    roughness?: number;
    metalness?: number;
    bumpScale?: number;
    transparent?: boolean;
    opacity?: number;
    emissive?: number;
    emissiveIntensity?: number;
    side?: THREE.Side;
  },
): THREE.MeshStandardMaterial {
  const maps = getEnemyPBRMaps(preset);
  return new THREE.MeshStandardMaterial({
    map: maps.map,
    bumpMap: maps.bumpMap,
    bumpScale: opts?.bumpScale ?? 0.032,
    roughnessMap: maps.roughnessMap,
    roughness: opts?.roughness ?? (maps.roughnessMap ? 0.92 : 0.72),
    metalness: opts?.metalness ?? 0.06,
    transparent: opts?.transparent ?? false,
    opacity: opts?.opacity ?? 1,
    emissive: opts?.emissive !== undefined ? new THREE.Color(opts.emissive) : undefined,
    emissiveIntensity: opts?.emissiveIntensity ?? 0,
    side: opts?.side ?? THREE.FrontSide,
  });
}
