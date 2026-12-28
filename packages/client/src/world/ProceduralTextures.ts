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

export function createWallTexture(def: LevelDefinition): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = createCanvas(size);

  ctx.fillStyle = def.wallColor;
  ctx.fillRect(0, 0, size, size);

  switch (def.pattern) {
    case 'wallpaper': {
      // Classic Backrooms striped & damp wallpaper
      ctx.fillStyle = def.wallAccent;
      for (let x = 0; x < size; x += 32) {
        ctx.globalAlpha = 0.25;
        ctx.fillRect(x, 0, 10, size);
      }
      ctx.globalAlpha = 0.22;
      for (let y = 16; y < size; y += 48) {
        for (let x = 16; x < size; x += 48) {
          ctx.beginPath();
          ctx.moveTo(x, y - 10);
          ctx.lineTo(x + 8, y);
          ctx.lineTo(x, y + 10);
          ctx.lineTo(x - 8, y);
          ctx.closePath();
          ctx.fill();
        }
      }
      // Baseboard & water stain
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = '#3b3319';
      ctx.fillRect(0, size - 22, size, 22);
      ctx.globalAlpha = 1;
      break;
    }

    case 'concrete': {
      // 地下・立体駐車場のコンクリート壁（型枠パネル＋下部の黄色＆黒ゼブラ安全帯）
      ctx.strokeStyle = def.wallAccent;
      ctx.lineWidth = 3;
      ctx.strokeRect(4, 4, size - 8, size - 8);
      ctx.beginPath();
      ctx.moveTo(0, size / 2);
      ctx.lineTo(size, size / 2);
      ctx.moveTo(size / 2, 0);
      ctx.lineTo(size / 2, size);
      ctx.stroke();

      // 駐車場の黄黒ゼブラライン（下部）
      const bandY = size - 46;
      const bandH = 26;
      ctx.fillStyle = '#d9a404';
      ctx.fillRect(0, bandY, size, bandH);
      ctx.fillStyle = '#1f2937';
      for (let x = -bandH; x < size + bandH; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, bandY + bandH);
        ctx.lineTo(x + 14, bandY + bandH);
        ctx.lineTo(x + 28, bandY);
        ctx.lineTo(x + 14, bandY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#374151';
      ctx.fillRect(0, size - 20, size, 20);
      break;
    }

    case 'pipes': {
      ctx.fillStyle = def.wallAccent;
      for (const y of [44, 118, 196]) {
        ctx.fillRect(0, y, size, 18);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(0, y + 2, size, 4);
        ctx.fillStyle = def.wallAccent;
      }
      break;
    }

    case 'brick': {
      ctx.strokeStyle = def.wallAccent;
      ctx.lineWidth = 4;
      const rowH = 32;
      for (let y = 0; y < size; y += rowH) {
        const offset = (y / rowH) % 2 === 0 ? 0 : 32;
        for (let x = -32; x < size + 32; x += 64) {
          ctx.strokeRect(x + offset, y, 64, rowH);
        }
      }
      break;
    }

    case 'office': {
      ctx.fillStyle = def.wallAccent;
      ctx.fillRect(0, size - 26, size, 26);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(18, 24, size - 36, size - 72);
      break;
    }

    case 'hotel': {
      ctx.fillStyle = def.wallAccent;
      for (let x = 0; x < size; x += 24) {
        ctx.globalAlpha = 0.35;
        ctx.fillRect(x, 0, 8, size);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#c8a96e';
      ctx.fillRect(0, size - 68, size, 8);
      ctx.fillStyle = '#2d1a14';
      ctx.fillRect(0, size - 60, size, 60);
      break;
    }

    case 'tiles': {
      ctx.strokeStyle = def.wallAccent;
      ctx.lineWidth = 3;
      const step = 32;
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
      ctx.lineWidth = 5;
      ctx.strokeRect(12, 12, size - 24, size - 24);
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = def.wallAccent;
      ctx.fillRect(0, size * 0.25, size, 6);
      ctx.fillRect(0, size * 0.75, size, 6);
      ctx.globalAlpha = 1;
      break;
    }

    case 'wood': {
      ctx.strokeStyle = def.wallAccent;
      ctx.lineWidth = 3;
      for (let x = 0; x < size; x += 32) {
        ctx.strokeRect(x, 0, 32, size);
      }
      break;
    }

    case 'stone':
    case 'crimson':
    case 'void': {
      ctx.strokeStyle = def.wallAccent;
      ctx.lineWidth = 3;
      for (let y = 0; y < size; y += 64) {
        for (let x = 0; x < size; x += 64) {
          ctx.strokeRect(x + 4, y + 4, 56, 56);
        }
      }
      break;
    }
  }

  addNoise(ctx, size, 0.09);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/**
 * Level 0 ノークリップ壁専用：他の壁より明らかに解像度が低く荒い（ドット粗め＋強いノイズ＋歪み縞）テクスチャ
 */
export function createRoughNoclipWallTexture(def: LevelDefinition): THREE.CanvasTexture {
  const size = 28; // 通常の256pxに対して極端に粗い28px + NearestFilterでザラザラ＆ブロック荒れ！
  const [canvas, ctx] = createCanvas(size);

  ctx.fillStyle = def.wallColor;
  ctx.fillRect(0, 0, size, size);

  // 歪んでズレた粗い縦縞
  ctx.fillStyle = def.wallAccent;
  for (let x = 0; x < size; x += 4) {
    ctx.globalAlpha = 0.45;
    ctx.fillRect(x, 0, 2, size);
  }
  // 強いブロックノイズ＆暗いシミ・グリッチ横線
  ctx.globalAlpha = 1;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.random();
      if (r < 0.22) {
        ctx.fillStyle = 'rgba(28, 22, 8, 0.48)';
        ctx.fillRect(x, y, 1, 1);
      } else if (r < 0.36) {
        ctx.fillStyle = 'rgba(255, 248, 180, 0.32)';
        ctx.fillRect(x, y, 1, 1);
      }
    }
    if (y % 7 === 3) {
      ctx.fillStyle = 'rgba(15, 12, 4, 0.35)';
      ctx.fillRect(0, y, size, 1);
    }
  }
  // 粗い巾木
  ctx.fillStyle = '#29220e';
  ctx.fillRect(0, size - 3, size, 3);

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
