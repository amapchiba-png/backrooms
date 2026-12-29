import type { LevelDefinition } from '@backrooms/shared';
import * as THREE from 'three';

function createCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function addNoise(ctx: CanvasRenderingContext2D, size: number, alpha = 0.08): void {
  const step = 4;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const v = Math.random() > 0.5 ? 255 : 0;
      ctx.fillStyle = `rgba(${v},${v},${v},${Math.random() * alpha})`;
      ctx.fillRect(x, y, step, step);
    }
  }
}

function addFineGrain(ctx: CanvasRenderingContext2D, size: number, strength = 14): void {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  // Fast deterministic-feeling fine grain (zero fillRect calls!)
  let seed = 1337;
  for (let i = 0; i < d.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const n = ((seed >>> 24) / 255 - 0.5) * strength * 2;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

function addVerticalWallAO(ctx: CanvasRenderingContext2D, size: number, topAlpha = 0.22, bottomAlpha = 0.34): void {
  const topG = ctx.createLinearGradient(0, 0, 0, size * 0.18);
  topG.addColorStop(0, `rgba(0,0,0,${topAlpha})`);
  topG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topG;
  ctx.fillRect(0, 0, size, size * 0.18);

  const botG = ctx.createLinearGradient(0, size * 0.72, 0, size);
  botG.addColorStop(0, 'rgba(0,0,0,0)');
  botG.addColorStop(1, `rgba(0,0,0,${bottomAlpha})`);
  ctx.fillStyle = botG;
  ctx.fillRect(0, size * 0.72, size, size * 0.28);
}

export function createWallTexture(def: LevelDefinition): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = createCanvas(size);

  ctx.fillStyle = def.wallColor;
  ctx.fillRect(0, 0, size, size);

  switch (def.pattern) {
    case 'wallpaper': {
      // リアルなBackrooms Level 0 の湿ったヴィンテージ壁紙（織り目・継ぎ目・水ジミ・立体巾木）
      // 1. 細かな壁紙の縦織りストライプ
      for (let x = 0; x < size; x += 48) {
        ctx.fillStyle = def.wallAccent;
        ctx.globalAlpha = 0.22;
        ctx.fillRect(x, 0, 14, size);
        ctx.fillStyle = 'rgba(255,250,210,0.08)';
        ctx.globalAlpha = 1;
        ctx.fillRect(x + 14, 0, 4, size);
      }
      // 2. クラシックなBackrooms矢印・菱形ダマスク模様
      ctx.fillStyle = def.wallAccent;
      ctx.globalAlpha = 0.24;
      for (let y = 24; y < size - 48; y += 64) {
        const rowShift = ((y / 64) % 2) * 32;
        for (let x = 24; x < size; x += 64) {
          const px = (x + rowShift) % size;
          ctx.beginPath();
          ctx.moveTo(px, y - 16);
          ctx.lineTo(px + 11, y);
          ctx.lineTo(px, y + 16);
          ctx.lineTo(px - 11, y);
          ctx.closePath();
          ctx.fill();
          ctx.fillRect(px - 2, y - 24, 4, 48);
        }
      }
      ctx.globalAlpha = 1;

      // 3. 壁紙ロールの縦の継ぎ目（うっすら影と剥がれ感）
      for (const sx of [128, 256, 384]) {
        ctx.fillStyle = 'rgba(40, 32, 12, 0.26)';
        ctx.fillRect(sx, 0, 2, size - 42);
        ctx.fillStyle = 'rgba(255, 252, 220, 0.14)';
        ctx.fillRect(sx + 2, 0, 2, size - 42);
      }

      // 4. 下部から這い上がる湿気・水ジミと上部のかすかな汚れ
      for (let i = 0; i < 9; i++) {
        const sx = (i * 67 + 29) % size;
        const sr = 28 + (i % 4) * 18;
        const g = ctx.createRadialGradient(sx, size - 44, 4, sx, size - 44, sr * 1.4);
        g.addColorStop(0, 'rgba(62, 50, 18, 0.34)');
        g.addColorStop(1, 'rgba(62, 50, 18, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(sx - sr * 1.4, size - 44 - sr * 1.4, sr * 2.8, sr * 2.8);
      }

      // 5. 天井の見切り縁＆下部の立体木製巾木（ハイライト＋落ち影付き）
      ctx.fillStyle = 'rgba(38, 32, 16, 0.5)';
      ctx.fillRect(0, 0, size, 10);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.fillRect(0, size - 46, size, 5);
      const baseG = ctx.createLinearGradient(0, size - 42, 0, size);
      baseG.addColorStop(0, '#5a4c28');
      baseG.addColorStop(0.14, '#736235');
      baseG.addColorStop(0.26, '#3f341a');
      baseG.addColorStop(1, '#261f0e');
      ctx.fillStyle = baseG;
      ctx.fillRect(0, size - 42, size, 42);
      break;
    }

    case 'concrete': {
      // リアルな打ち放しコンクリート壁（型枠目地・Pコン穴・雨垂れシミ・擦れた黄黒ゼブラ安全帯）
      ctx.strokeStyle = 'rgba(20, 24, 30, 0.45)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, size - 4, size - 4);
      ctx.beginPath();
      ctx.moveTo(0, size / 2);
      ctx.lineTo(size, size / 2);
      ctx.moveTo(size / 2, 0);
      ctx.lineTo(size / 2, size);
      ctx.stroke();

      // Pコン（セパレーター穴）＋下に垂れる微細な水跡
      for (const py of [64, 192, 320]) {
        for (const px of [64, 192, 320, 448]) {
          ctx.fillStyle = 'rgba(15, 20, 26, 0.55)';
          ctx.beginPath();
          ctx.arc(px, py, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
          ctx.beginPath();
          ctx.arc(px + 1, py + 1, 3, 0, Math.PI * 2);
          ctx.fill();
          const drip = ctx.createLinearGradient(px, py + 4, px, py + 48);
          drip.addColorStop(0, 'rgba(20, 24, 28, 0.25)');
          drip.addColorStop(1, 'rgba(20, 24, 28, 0)');
          ctx.fillStyle = drip;
          ctx.fillRect(px - 3, py + 4, 6, 44);
        }
      }

      // 駐車場の黄黒ゼブラ安全帯（下部・やや擦れたリアル感）
      const bandY = size - 92;
      const bandH = 50;
      ctx.fillStyle = '#cfa00c';
      ctx.fillRect(0, bandY, size, bandH);
      ctx.fillStyle = '#1b222c';
      for (let x = -bandH; x < size + bandH; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, bandY + bandH);
        ctx.lineTo(x + 28, bandY + bandH);
        ctx.lineTo(x + 56, bandY);
        ctx.lineTo(x + 28, bandY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#2d3540';
      ctx.fillRect(0, size - 42, size, 42);
      break;
    }

    case 'pipes': {
      // リアルな配管壁（立体陰影の金属パイプ＋留め具フランジ＋錆垂れ）
      for (const y of [88, 236, 390]) {
        // 壁に落ちる影
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.fillRect(0, y + 34, size, 12);
        // 円筒グラデーションパイプ
        const pg = ctx.createLinearGradient(0, y, 0, y + 36);
        pg.addColorStop(0, '#2a2e33');
        pg.addColorStop(0.28, '#9ca3af');
        pg.addColorStop(0.55, def.wallAccent);
        pg.addColorStop(1, '#181a1d');
        ctx.fillStyle = pg;
        ctx.fillRect(0, y, size, 36);
        // フランジ留め具
        for (const fx of [96, 352]) {
          ctx.fillStyle = '#1f2937';
          ctx.fillRect(fx, y - 4, 16, 44);
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.fillRect(fx + 3, y - 2, 4, 40);
        }
      }
      break;
    }

    case 'brick': {
      // 立体的なレンガ壁（1個ずつの色ムラ・目地の陰影・ベベル）
      const rowH = 48;
      const brickW = 102;
      ctx.fillStyle = '#1f1c1a';
      ctx.fillRect(0, 0, size, size);
      for (let r = 0; r * rowH < size + rowH; r++) {
        const y = r * rowH;
        const offset = r % 2 === 0 ? 0 : brickW / 2;
        for (let c = -1; c * brickW < size + brickW; c++) {
          const x = c * brickW + offset;
          ctx.fillStyle = def.wallColor;
          ctx.fillRect(x + 3, y + 3, brickW - 6, rowH - 6);
          // 微妙な明暗差
          const shade = ((r * 13 + c * 29) & 7) - 3;
          ctx.fillStyle = shade >= 0 ? `rgba(255,255,255,${shade * 0.025})` : `rgba(0,0,0,${-shade * 0.04})`;
          ctx.fillRect(x + 3, y + 3, brickW - 6, rowH - 6);
          // 上ハイライト・下シャドウ
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(x + 3, y + 3, brickW - 6, 3);
          ctx.fillStyle = 'rgba(0,0,0,0.24)';
          ctx.fillRect(x + 3, y + rowH - 6, brickW - 6, 3);
        }
      }
      break;
    }

    case 'office': {
      // オフィスパーティション＆塗装石膏ボード壁
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      for (const sx of [16, 272]) {
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 3;
        ctx.strokeRect(sx, 36, 224, size - 130);
        ctx.strokeStyle = 'rgba(0,0,0,0.2)';
        ctx.strokeRect(sx + 2, 38, 224, size - 130);
      }
      ctx.fillStyle = def.wallAccent;
      ctx.fillRect(0, size - 52, size, 52);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(0, size - 52, size, 3);
      break;
    }

    case 'hotel': {
      for (let x = 0; x < size; x += 44) {
        ctx.fillStyle = def.wallAccent;
        ctx.globalAlpha = 0.34;
        ctx.fillRect(x, 0, 14, size - 120);
      }
      ctx.globalAlpha = 1;
      // 金のモールディング＋腰壁パネル
      const goldG = ctx.createLinearGradient(0, size - 136, 0, size - 118);
      goldG.addColorStop(0, '#f3d89b');
      goldG.addColorStop(0.5, '#b8924a');
      goldG.addColorStop(1, '#5e461d');
      ctx.fillStyle = goldG;
      ctx.fillRect(0, size - 136, size, 18);
      ctx.fillStyle = '#2b1812';
      ctx.fillRect(0, size - 118, size, 118);
      ctx.strokeStyle = 'rgba(200,169,110,0.35)';
      ctx.lineWidth = 3;
      ctx.strokeRect(24, size - 100, size - 48, 82);
      break;
    }

    case 'tiles': {
      // リアルなセラミックタイル（目地の深さ・微妙な光沢ムラ）
      const step = 64;
      for (let y = 0; y < size; y += step) {
        for (let x = 0; x < size; x += step) {
          const tint = ((x * 7 + y * 13) % 5) * 0.018;
          ctx.fillStyle = `rgba(255,255,255,${tint})`;
          ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.fillRect(x + 2, y + 2, step - 4, 3);
          ctx.fillStyle = 'rgba(0,0,0,0.14)';
          ctx.fillRect(x + 2, y + step - 4, step - 4, 2);
        }
      }
      ctx.strokeStyle = def.wallAccent;
      ctx.lineWidth = 4;
      for (let i = 0; i <= size; i += step) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, size);
        ctx.moveTo(0, i);
        ctx.lineTo(size, i);
        ctx.stroke();
      }
      break;
    }

    case 'neon': {
      ctx.strokeStyle = def.wallAccent;
      ctx.lineWidth = 8;
      ctx.strokeRect(22, 22, size - 44, size - 44);
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = def.wallAccent;
      ctx.fillRect(0, size * 0.25, size, 10);
      ctx.fillRect(0, size * 0.75, size, 10);
      ctx.globalAlpha = 1;
      break;
    }

    case 'wood': {
      for (let x = 0; x < size; x += 64) {
        const shade = ((x / 64) % 3) * 0.05;
        ctx.fillStyle = `rgba(0,0,0,${shade})`;
        ctx.fillRect(x, 0, 64, size);
        ctx.strokeStyle = 'rgba(0,0,0,0.38)';
        ctx.lineWidth = 3;
        ctx.strokeRect(x, 0, 64, size);
        // 木目ライン
        ctx.strokeStyle = 'rgba(0,0,0,0.12)';
        ctx.lineWidth = 1.5;
        for (let g = 10; g < 60; g += 12) {
          ctx.beginPath();
          ctx.moveTo(x + g, 0);
          ctx.bezierCurveTo(x + g + 4, size * 0.35, x + g - 4, size * 0.7, x + g, size);
          ctx.stroke();
        }
      }
      break;
    }

    case 'stone':
    case 'crimson':
    case 'void': {
      const step = 128;
      for (let y = 0; y < size; y += step) {
        for (let x = 0; x < size; x += step) {
          ctx.strokeStyle = 'rgba(0,0,0,0.48)';
          ctx.lineWidth = 5;
          ctx.strokeRect(x + 4, y + 4, step - 8, step - 8);
          ctx.strokeStyle = 'rgba(255,255,255,0.12)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 8, y + 8, step - 16, step - 16);
        }
      }
      break;
    }
  }

  addVerticalWallAO(ctx, size, 0.2, 0.32);
  addFineGrain(ctx, size, 13);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/**
 * 壁の物理的な凹凸・ざらつきを光に反射させる軽量バンプマップ（256px）
 */
export function createWallBumpTexture(def: LevelDefinition): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  switch (def.pattern) {
    case 'wallpaper':
      // 壁紙の縦織り・継ぎ目・巾木の段差
      ctx.fillStyle = '#929292';
      for (let x = 0; x < size; x += 24) ctx.fillRect(x, 0, 7, size);
      ctx.fillStyle = '#404040';
      for (const sx of [64, 128, 192]) ctx.fillRect(sx, 0, 2, size - 21);
      ctx.fillStyle = '#c8c8c8';
      ctx.fillRect(0, size - 21, size, 21);
      break;
    case 'brick':
      ctx.fillStyle = '#282828';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#b8b8b8';
      for (let r = 0; r * 24 < size + 24; r++) {
        const off = r % 2 === 0 ? 0 : 25;
        for (let c = -1; c * 51 < size + 51; c++) {
          ctx.fillRect(c * 51 + off + 2, r * 24 + 2, 47, 20);
        }
      }
      break;
    case 'tiles':
      ctx.fillStyle = '#bcbcbc';
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = '#303030';
      ctx.lineWidth = 3;
      for (let i = 0; i <= size; i += 32) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, size);
        ctx.moveTo(0, i);
        ctx.lineTo(size, i);
        ctx.stroke();
      }
      break;
    case 'concrete':
      ctx.strokeStyle = '#383838';
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, size - 4, size - 4);
      ctx.beginPath();
      ctx.moveTo(0, size / 2);
      ctx.lineTo(size, size / 2);
      ctx.moveTo(size / 2, 0);
      ctx.lineTo(size / 2, size);
      ctx.stroke();
      break;
    default:
      break;
  }

  addFineGrain(ctx, size, 28);
  const bump = new THREE.CanvasTexture(canvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  return bump;
}

/**
 * Level 0 ノークリップ壁専用：他の壁（512pxリアル質感）と一目で違う
 * 極粗10×10モザイクドット＋強い砂嵐ノイズ＋ズレた歪みテクスチャ
 */
export function createRoughNoclipWallTexture(def: LevelDefinition): THREE.CanvasTexture {
  const size = 10; // 通常の512pxに対して極端に粗い10px（約40cm角の巨大ブロック荒れ！）
  const [canvas, ctx] = createCanvas(size);

  ctx.fillStyle = def.wallColor;
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.random();
      if (r < 0.3) {
        ctx.fillStyle = '#120f05';
      } else if (r < 0.54) {
        ctx.fillStyle = '#52481a';
      } else if (r < 0.76) {
        ctx.fillStyle = '#c4b456';
      } else if (r < 0.9) {
        ctx.fillStyle = '#fef9c3';
      } else {
        ctx.fillStyle = '#71717a';
      }
      ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.fillStyle = '#120f05';
  ctx.fillRect(0, size - 1, size, 1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export function createFloorTexture(def: LevelDefinition): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);
  ctx.fillStyle = def.floorColor;
  ctx.fillRect(0, 0, size, size);

  if (def.pattern === 'concrete') {
    // 駐車場のコンクリート床（目地ライン＋うっすらタイヤ痕）
    ctx.strokeStyle = 'rgba(20, 24, 28, 0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, size - 4, size - 4);
    ctx.fillStyle = 'rgba(15, 18, 22, 0.12)';
    ctx.fillRect(size * 0.2, 0, 24, size);
    ctx.fillRect(size * 0.72, 0, 24, size);
  } else if (def.pattern === 'tiles' || def.pattern === 'neon') {
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= size; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  }

  addNoise(ctx, size, 0.14);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export function createCeilingTexture(def: LevelDefinition): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);
  ctx.fillStyle = def.ceilingColor;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, size - 8, size - 8);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  // Fluorescent light panel in center
  ctx.fillStyle = def.isGoal ? 'rgba(220,250,255,0.85)' : 'rgba(255,252,235,0.45)';
  ctx.fillRect(size * 0.28, size * 0.36, size * 0.44, size * 0.28);

  addNoise(ctx, size, 0.06);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export function createWallNoteTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Subtle chalk/marker backing smudge
  ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
  ctx.beginPath();
  ctx.roundRect(14, 18, 484, 220, 16);
  ctx.fill();

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Handwritten-style text
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px "Segoe UI", "Hiragino Kaku Gothic ProN", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const maxCharsPerLine = 14;
  const lines: string[] = [];
  let remaining = text.trim();
  while (remaining.length > 0 && lines.length < 4) {
    lines.push(remaining.slice(0, maxCharsPerLine));
    remaining = remaining.slice(maxCharsPerLine);
  }
  if (lines.length === 0) lines.push('...');

  const lineHeight = 46;
  const startY = canvas.height / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, i) => {
    ctx.fillText(line, canvas.width / 2, startY + i * lineHeight);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createCityBuildingTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);

  // Concrete skyscraper facade
  ctx.fillStyle = '#64748b';
  ctx.fillRect(0, 0, size, size);

  // Horizontal floor ledges
  ctx.fillStyle = '#475569';
  for (let y = 0; y < size; y += 32) {
    ctx.fillRect(0, y, size, 5);
  }

  // Rows of office windows (some dimly lit, some dark reflective blue)
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 4; col++) {
      const wx = 12 + col * 62;
      const wy = 9 + row * 32;
      const lit = (row * 7 + col * 13) % 5 === 0;
      ctx.fillStyle = lit ? '#fef3c7' : '#1e3a5f';
      ctx.fillRect(wx, wy, 44, 18);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, wy, 44, 18);
      // Window reflection highlight
      if (!lit) {
        ctx.fillStyle = 'rgba(148, 197, 255, 0.22)';
        ctx.fillRect(wx + 3, wy + 2, 16, 12);
      }
    }
  }

  addNoise(ctx, size, 0.06);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export function createCityRoadTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);

  // Dark city asphalt
  ctx.fillStyle = '#374151';
  ctx.fillRect(0, 0, size, size);

  // Sidewalk curb border hint
  ctx.strokeStyle = '#6b7280';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, size - 10, size - 10);

  // Dashed white lane line
  ctx.fillStyle = 'rgba(241, 245, 249, 0.45)';
  ctx.fillRect(size / 2 - 4, 20, 8, 56);
  ctx.fillRect(size / 2 - 4, 130, 8, 56);

  addNoise(ctx, size, 0.14);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
