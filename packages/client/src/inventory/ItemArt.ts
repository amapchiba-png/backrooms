import { ITEM_DEFINITIONS, type ItemTypeId } from '@backrooms/shared';
import * as THREE from 'three';

const dataUrlCache = new Map<ItemTypeId, string>();
const textureCache = new Map<ItemTypeId, THREE.CanvasTexture>();

function drawItemToCanvas(itemType: ItemTypeId, size = 128): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const def = ITEM_DEFINITIONS[itemType];

  ctx.clearRect(0, 0, size, size);
  const s = size / 64; // base coordinate space: 64x64

  // Subtle glow backing for 2D crispness
  const grad = ctx.createRadialGradient(32 * s, 32 * s, 4 * s, 32 * s, 32 * s, 28 * s);
  grad.addColorStop(0, `${def.accentColor}44`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (itemType) {
    case 'almond_water': {
      // Bottle silhouette
      ctx.fillStyle = '#bae6fd';
      ctx.strokeStyle = '#0c4a6e';
      ctx.lineWidth = 2.5 * s;
      // Cap
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(25 * s, 7 * s, 14 * s, 7 * s);
      ctx.strokeRect(25 * s, 7 * s, 14 * s, 7 * s);
      // Neck & body
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.roundRect(19 * s, 16 * s, 26 * s, 40 * s, 6 * s);
      ctx.fill();
      ctx.stroke();
      // Water fill
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.roundRect(21 * s, 28 * s, 22 * s, 26 * s, 4 * s);
      ctx.fill();
      // Almond emblem
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.ellipse(32 * s, 36 * s, 5 * s, 8 * s, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.5 * s;
      ctx.stroke();
      // Highlight
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillRect(23 * s, 20 * s, 3 * s, 18 * s);
      break;
    }

    case 'battery': {
      // AA Battery
      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.5 * s;
      ctx.fillRect(26 * s, 8 * s, 12 * s, 6 * s);
      ctx.strokeRect(26 * s, 8 * s, 12 * s, 6 * s);

      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.roundRect(20 * s, 14 * s, 24 * s, 42 * s, 4 * s);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#facc15';
      ctx.fillRect(22 * s, 16 * s, 20 * s, 16 * s);
      // Lightning bolt
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(34 * s, 26 * s);
      ctx.lineTo(27 * s, 40 * s);
      ctx.lineTo(32 * s, 40 * s);
      ctx.lineTo(29 * s, 51 * s);
      ctx.lineTo(38 * s, 37 * s);
      ctx.lineTo(33 * s, 37 * s);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'juice': {
      // Juice carton + straw
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.moveTo(38 * s, 16 * s);
      ctx.lineTo(42 * s, 7 * s);
      ctx.lineTo(49 * s, 9 * s);
      ctx.stroke();

      ctx.fillStyle = '#fb923c';
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 2.5 * s;
      ctx.beginPath();
      ctx.roundRect(18 * s, 16 * s, 28 * s, 40 * s, 4 * s);
      ctx.fill();
      ctx.stroke();

      // Label stripe
      ctx.fillStyle = '#ffedd5';
      ctx.fillRect(20 * s, 28 * s, 24 * s, 16 * s);
      // Orange circle
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(32 * s, 36 * s, 6 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(35 * s, 29 * s, 3.5 * s, 2 * s, -0.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'energy_bar': {
      // Wrapper bar
      ctx.save();
      ctx.translate(32 * s, 32 * s);
      ctx.rotate(-0.28);
      ctx.fillStyle = '#e11d48';
      ctx.strokeStyle = '#4c0519';
      ctx.lineWidth = 2.5 * s;
      ctx.beginPath();
      ctx.roundRect(-22 * s, -12 * s, 44 * s, 24 * s, 4 * s);
      ctx.fill();
      ctx.stroke();

      // Gold stripe
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-16 * s, -8 * s, 32 * s, 16 * s);
      // Bold bolt
      ctx.fillStyle = '#be123c';
      ctx.beginPath();
      ctx.moveTo(2 * s, -7 * s);
      ctx.lineTo(-6 * s, 1 * s);
      ctx.lineTo(-1 * s, 1 * s);
      ctx.lineTo(-3 * s, 7 * s);
      ctx.lineTo(6 * s, -1 * s);
      ctx.lineTo(1 * s, -1 * s);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'small_bag': {
      // Compact tactical pouch
      ctx.fillStyle = '#7c3aed';
      ctx.strokeStyle = '#2e1065';
      ctx.lineWidth = 2.5 * s;
      // Handle
      ctx.beginPath();
      ctx.arc(32 * s, 18 * s, 9 * s, Math.PI, 0);
      ctx.stroke();
      // Main body
      ctx.beginPath();
      ctx.roundRect(14 * s, 18 * s, 36 * s, 36 * s, 7 * s);
      ctx.fill();
      ctx.stroke();
      // Pocket
      ctx.fillStyle = '#a78bfa';
      ctx.beginPath();
      ctx.roundRect(20 * s, 32 * s, 24 * s, 16 * s, 4 * s);
      ctx.fill();
      ctx.stroke();
      // Zipper
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.moveTo(22 * s, 35 * s);
      ctx.lineTo(42 * s, 35 * s);
      ctx.stroke();
      break;
    }

    case 'axolotl_plush': {
      // Cute pink Axolotl plushie!
      // External gills (frills)
      ctx.strokeStyle = '#db2777';
      ctx.lineWidth = 4 * s;
      const leftGills = [
        [17, 22, 8, 17],
        [15, 29, 6, 29],
        [17, 36, 9, 40],
      ];
      const rightGills = [
        [47, 22, 56, 17],
        [49, 29, 58, 29],
        [47, 36, 55, 40],
      ];
      for (const [x1, y1, x2, y2] of [...leftGills, ...rightGills]) {
        ctx.beginPath();
        ctx.moveTo(x1 * s, y1 * s);
        ctx.lineTo(x2 * s, y2 * s);
        ctx.stroke();
      }
      // Body
      ctx.fillStyle = '#fbcfe8';
      ctx.strokeStyle = '#9d174d';
      ctx.lineWidth = 2.5 * s;
      ctx.beginPath();
      ctx.ellipse(32 * s, 44 * s, 13 * s, 11 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Head
      ctx.fillStyle = '#f9a8d4';
      ctx.beginPath();
      ctx.ellipse(32 * s, 28 * s, 16 * s, 13 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Eyes
      ctx.fillStyle = '#1f2937';
      ctx.beginPath();
      ctx.arc(25 * s, 27 * s, 2.5 * s, 0, Math.PI * 2);
      ctx.arc(39 * s, 27 * s, 2.5 * s, 0, Math.PI * 2);
      ctx.fill();
      // Eye sparkle
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(24.2 * s, 26.2 * s, 0.9 * s, 0, Math.PI * 2);
      ctx.arc(38.2 * s, 26.2 * s, 0.9 * s, 0, Math.PI * 2);
      ctx.fill();
      // Smile
      ctx.strokeStyle = '#9d174d';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.arc(32 * s, 30 * s, 5 * s, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
      // Blush
      ctx.fillStyle = 'rgba(244,63,94,0.35)';
      ctx.beginPath();
      ctx.ellipse(21 * s, 31 * s, 3 * s, 1.8 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(43 * s, 31 * s, 3 * s, 1.8 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'transceiver':
    case 'group_transceiver': {
      const isGroup = itemType === 'group_transceiver';
      // Antenna
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.moveTo(23 * s, 20 * s);
      ctx.lineTo(23 * s, 6 * s);
      ctx.stroke();
      if (isGroup) {
        // Signal waves
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 2 * s;
        ctx.beginPath();
        ctx.arc(23 * s, 8 * s, 6 * s, -0.9, 0.4);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(23 * s, 8 * s, 10 * s, -0.8, 0.3);
        ctx.stroke();
      }
      // Radio body
      ctx.fillStyle = isGroup ? '#0f766e' : '#1f2937';
      ctx.strokeStyle = isGroup ? '#5eead4' : '#4ade80';
      ctx.lineWidth = 2.5 * s;
      ctx.beginPath();
      ctx.roundRect(18 * s, 18 * s, 28 * s, 39 * s, 5 * s);
      ctx.fill();
      ctx.stroke();
      // Screen
      ctx.fillStyle = isGroup ? '#99f6e4' : '#86efac';
      ctx.fillRect(22 * s, 23 * s, 20 * s, 11 * s);
      // Speaker grille
      ctx.fillStyle = '#0f172a';
      for (let i = 0; i < 3; i++) {
        ctx.fillRect(23 * s, (38 + i * 5) * s, 18 * s, 2.5 * s);
      }
      break;
    }

    case 'pen': {
      ctx.save();
      ctx.translate(32 * s, 32 * s);
      ctx.rotate(0.65);
      // Pen body
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.5 * s;
      ctx.beginPath();
      ctx.roundRect(-5 * s, -22 * s, 10 * s, 36 * s, 3 * s);
      ctx.fill();
      ctx.stroke();
      // Grip
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-5 * s, 2 * s, 10 * s, 10 * s);
      // Tip
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(-5 * s, 14 * s);
      ctx.lineTo(5 * s, 14 * s);
      ctx.lineTo(0, 24 * s);
      ctx.closePath();
      ctx.fill();
      // Clip
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.moveTo(5 * s, -18 * s);
      ctx.lineTo(8 * s, -18 * s);
      ctx.lineTo(8 * s, -4 * s);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'eraser': {
      // Classic two-tone plastic eraser in sleeve
      ctx.save();
      ctx.translate(32 * s, 32 * s);
      ctx.rotate(-0.22);
      // White rubber part
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.5 * s;
      ctx.beginPath();
      ctx.roundRect(-20 * s, -14 * s, 40 * s, 28 * s, 4 * s);
      ctx.fill();
      ctx.stroke();
      // Blue paper sleeve
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(-6 * s, -14 * s, 26 * s, 28 * s);
      ctx.strokeRect(-6 * s, -14 * s, 26 * s, 28 * s);
      // White & black stripes on sleeve
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-6 * s, -3 * s, 26 * s, 6 * s);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-6 * s, 5 * s, 26 * s, 5 * s);
      ctx.restore();
      break;
    }

    case 'paper': {
      // Crisp white sheet of paper with folded corner & lines
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.5 * s;
      ctx.beginPath();
      ctx.moveTo(14 * s, 8 * s);
      ctx.lineTo(40 * s, 8 * s);
      ctx.lineTo(50 * s, 18 * s);
      ctx.lineTo(50 * s, 56 * s);
      ctx.lineTo(14 * s, 56 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Folded corner
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(40 * s, 8 * s);
      ctx.lineTo(40 * s, 18 * s);
      ctx.lineTo(50 * s, 18 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Lines
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2 * s;
      for (let y = 26; y <= 46; y += 7) {
        ctx.beginPath();
        ctx.moveTo(20 * s, y * s);
        ctx.lineTo(44 * s, y * s);
        ctx.stroke();
      }
      break;
    }
  }

  return canvas;
}

export function getItemIconDataUrl(itemType: ItemTypeId): string {
  let cached = dataUrlCache.get(itemType);
  if (!cached) {
    const canvas = drawItemToCanvas(itemType, 128);
    cached = canvas.toDataURL('image/png');
    dataUrlCache.set(itemType, cached);
  }
  return cached;
}

export function getItemSpriteTexture(itemType: ItemTypeId): THREE.CanvasTexture {
  let cached = textureCache.get(itemType);
  if (!cached) {
    const canvas = drawItemToCanvas(itemType, 128);
    cached = new THREE.CanvasTexture(canvas);
    cached.colorSpace = THREE.SRGBColorSpace;
    cached.needsUpdate = true;
    textureCache.set(itemType, cached);
  }
  return cached;
}

let coinTextureCache: THREE.CanvasTexture | null = null;

export function getCoinSpriteTexture(): THREE.CanvasTexture {
  if (coinTextureCache) return coinTextureCache;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const s = size / 64;

  // Golden glow
  const grad = ctx.createRadialGradient(32 * s, 32 * s, 4 * s, 32 * s, 32 * s, 30 * s);
  grad.addColorStop(0, 'rgba(250, 204, 21, 0.75)');
  grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Outer coin rim
  ctx.fillStyle = '#eab308';
  ctx.strokeStyle = '#854d0e';
  ctx.lineWidth = 3 * s;
  ctx.beginPath();
  ctx.arc(32 * s, 32 * s, 21 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner circle
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(32 * s, 32 * s, 16 * s, 0, Math.PI * 2);
  ctx.fill();

  // Star / C emblem
  ctx.fillStyle = '#a16207';
  ctx.font = `bold ${22 * s}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', 32 * s, 33 * s);

  coinTextureCache = new THREE.CanvasTexture(canvas);
  coinTextureCache.colorSpace = THREE.SRGBColorSpace;
  coinTextureCache.needsUpdate = true;
  return coinTextureCache;
}

let basketTextureCache: THREE.CanvasTexture | null = null;
let keyTextureCache: THREE.CanvasTexture | null = null;

export function getBasketSpriteTexture(): THREE.CanvasTexture {
  if (basketTextureCache) return basketTextureCache;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const s = size / 64;

  // Handle
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 4 * s;
  ctx.beginPath();
  ctx.arc(32 * s, 26 * s, 14 * s, Math.PI, 0);
  ctx.stroke();

  // Basket body
  ctx.fillStyle = '#065f46';
  ctx.strokeStyle = '#6ee7b7';
  ctx.lineWidth = 3 * s;
  ctx.beginPath();
  ctx.moveTo(10 * s, 26 * s);
  ctx.lineTo(54 * s, 26 * s);
  ctx.lineTo(48 * s, 54 * s);
  ctx.lineTo(16 * s, 54 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Lattice lines
  ctx.strokeStyle = 'rgba(110, 231, 183, 0.5)';
  ctx.lineWidth = 2 * s;
  for (let x = 22; x <= 42; x += 10) {
    ctx.beginPath();
    ctx.moveTo(x * s, 28 * s);
    ctx.lineTo(x * s, 52 * s);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(13 * s, 40 * s);
  ctx.lineTo(51 * s, 40 * s);
  ctx.stroke();

  basketTextureCache = new THREE.CanvasTexture(canvas);
  basketTextureCache.colorSpace = THREE.SRGBColorSpace;
  basketTextureCache.needsUpdate = true;
  return basketTextureCache;
}

export function getKeySpriteTexture(): THREE.CanvasTexture {
  if (keyTextureCache) return keyTextureCache;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const s = size / 64;

  ctx.strokeStyle = '#fef08a';
  ctx.fillStyle = '#eab308';
  ctx.lineWidth = 4 * s;
  // Key ring
  ctx.beginPath();
  ctx.arc(20 * s, 32 * s, 11 * s, 0, Math.PI * 2);
  ctx.stroke();
  // Shaft
  ctx.beginPath();
  ctx.moveTo(31 * s, 32 * s);
  ctx.lineTo(56 * s, 32 * s);
  ctx.moveTo(46 * s, 32 * s);
  ctx.lineTo(46 * s, 43 * s);
  ctx.moveTo(53 * s, 32 * s);
  ctx.lineTo(53 * s, 41 * s);
  ctx.stroke();

  keyTextureCache = new THREE.CanvasTexture(canvas);
  keyTextureCache.colorSpace = THREE.SRGBColorSpace;
  keyTextureCache.needsUpdate = true;
  return keyTextureCache;
}
