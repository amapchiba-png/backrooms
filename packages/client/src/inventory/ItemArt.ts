import { ITEM_DEFINITIONS, type ItemTypeId } from '@backrooms/shared';
import * as THREE from 'three';

const dataUrlCache = new Map<ItemTypeId, string>();
const textureCache = new Map<ItemTypeId, THREE.Texture>();
const imageLoader = new THREE.TextureLoader();

const HIGH_RES_PLUSH_IMAGES = new Set<ItemTypeId>([
  'axolotl_plush',
  'dog_plush',
  'cat_plush',
  'turtle_plush',
  'dolphin_plush',
  'lion_plush',
  'crocodile_plush',
  'bird_plush',
]);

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

    case 'battery_case': {
      // Tactical yellow-and-black battery storage box (holds 20 batteries)
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.6 * s;
      ctx.beginPath();
      ctx.roundRect(12 * s, 10 * s, 40 * s, 44 * s, 6 * s);
      ctx.fill();
      ctx.stroke();

      // Inner grid of miniature batteries
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 3; col++) {
          ctx.fillStyle = '#facc15';
          ctx.fillRect((17 + col * 11) * s, (15 + row * 9) * s, 7 * s, 6 * s);
        }
      }
      // Latch
      ctx.fillStyle = '#eab308';
      ctx.fillRect(26 * s, 50 * s, 12 * s, 4 * s);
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
      // Extra-kawaii chibi pink Axolotl plushie with sparkling eyes & heart tummy!
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 4.2 * s;
      const gills = [
        [16, 20, 7, 14],
        [14, 27, 5, 26],
        [16, 34, 8, 38],
        [48, 20, 57, 14],
        [50, 27, 59, 26],
        [48, 34, 56, 38],
      ];
      for (const [x1, y1, x2, y2] of gills) {
        ctx.beginPath();
        ctx.moveTo(x1 * s, y1 * s);
        ctx.lineTo(x2 * s, y2 * s);
        ctx.stroke();
      }
      // Round plush body
      ctx.fillStyle = '#fce7f3';
      ctx.strokeStyle = '#be185d';
      ctx.lineWidth = 2.4 * s;
      ctx.beginPath();
      ctx.ellipse(32 * s, 45 * s, 14 * s, 12 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Little stubby paws
      ctx.fillStyle = '#fbcfe8';
      ctx.beginPath();
      ctx.ellipse(21 * s, 47 * s, 4.5 * s, 3.5 * s, -0.4, 0, Math.PI * 2);
      ctx.ellipse(43 * s, 47 * s, 4.5 * s, 3.5 * s, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Heart belly patch
      ctx.fillStyle = '#f9a8d4';
      ctx.beginPath();
      ctx.arc(32 * s, 46 * s, 6 * s, 0, Math.PI * 2);
      ctx.fill();
      // Big chibi head
      ctx.fillStyle = '#fbcfe8';
      ctx.beginPath();
      ctx.ellipse(32 * s, 27 * s, 17 * s, 14 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Big sparkling kawaii eyes
      for (const ex of [24.5, 39.5]) {
        ctx.fillStyle = '#1e1b4b';
        ctx.beginPath();
        ctx.arc(ex * s, 26.5 * s, 3.4 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc((ex - 1.1) * s, 25.3 * s, 1.3 * s, 0, Math.PI * 2);
        ctx.arc((ex + 1.0) * s, 27.6 * s, 0.7 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      // Rosy cheeks
      ctx.fillStyle = 'rgba(244, 63, 94, 0.42)';
      ctx.beginPath();
      ctx.ellipse(19.5 * s, 31 * s, 3.6 * s, 2.2 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(44.5 * s, 31 * s, 3.6 * s, 2.2 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      // Cute "w" smile
      ctx.strokeStyle = '#9d174d';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.arc(29.5 * s, 30.5 * s, 2.5 * s, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.arc(34.5 * s, 30.5 * s, 2.5 * s, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
      break;
    }

    case 'dog_plush': {
      // Fluffy kawaii Shiba/Puppy plushie with floppy ears & red ribbon!
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2.4 * s;
      // Floppy ears
      ctx.beginPath();
      ctx.ellipse(14 * s, 25 * s, 6 * s, 11 * s, 0.35, 0, Math.PI * 2);
      ctx.ellipse(50 * s, 25 * s, 6 * s, 11 * s, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Round plush body
      ctx.fillStyle = '#fcd34d';
      ctx.beginPath();
      ctx.ellipse(32 * s, 46 * s, 13 * s, 11 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Cream belly
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.ellipse(32 * s, 47 * s, 8 * s, 7 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      // Big head
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.ellipse(32 * s, 26 * s, 16 * s, 14 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Cream muzzle
      ctx.fillStyle = '#fffbeb';
      ctx.beginPath();
      ctx.ellipse(32 * s, 31 * s, 9 * s, 6.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      // Sparkling eyes
      for (const ex of [25, 39]) {
        ctx.fillStyle = '#1f2937';
        ctx.beginPath();
        ctx.arc(ex * s, 24.5 * s, 3.2 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc((ex - 1) * s, 23.4 * s, 1.2 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      // Cute nose & happy mouth
      ctx.fillStyle = '#451a03';
      ctx.beginPath();
      ctx.ellipse(32 * s, 29 * s, 2.8 * s, 2 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(32 * s, 33.5 * s, 2.4 * s, 0, Math.PI);
      ctx.fill();
      // Red collar ribbon
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(23 * s, 38 * s, 18 * s, 4 * s);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(32 * s, 41 * s, 2.8 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'cat_plush': {
      // Adorable pastel kitty plushie with pointy ears, whiskers & pink blush!
      ctx.fillStyle = '#fdf2f8';
      ctx.strokeStyle = '#831843';
      ctx.lineWidth = 2.4 * s;
      // Pointy cat ears
      ctx.beginPath();
      ctx.moveTo(16 * s, 22 * s);
      ctx.lineTo(14 * s, 8 * s);
      ctx.lineTo(27 * s, 15 * s);
      ctx.closePath();
      ctx.moveTo(48 * s, 22 * s);
      ctx.lineTo(50 * s, 8 * s);
      ctx.lineTo(37 * s, 15 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Pink inner ears
      ctx.fillStyle = '#f9a8d4';
      ctx.beginPath();
      ctx.moveTo(17.5 * s, 19 * s);
      ctx.lineTo(16.5 * s, 11.5 * s);
      ctx.lineTo(24 * s, 16 * s);
      ctx.closePath();
      ctx.moveTo(46.5 * s, 19 * s);
      ctx.lineTo(47.5 * s, 11.5 * s);
      ctx.lineTo(40 * s, 16 * s);
      ctx.closePath();
      ctx.fill();
      // Body
      ctx.fillStyle = '#fce7f3';
      ctx.beginPath();
      ctx.ellipse(32 * s, 46 * s, 12.5 * s, 10.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Head
      ctx.fillStyle = '#fff1f2';
      ctx.beginPath();
      ctx.ellipse(32 * s, 27 * s, 16.5 * s, 13.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Eyes
      for (const ex of [24.5, 39.5]) {
        ctx.fillStyle = '#312e81';
        ctx.beginPath();
        ctx.arc(ex * s, 26.5 * s, 3.3 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc((ex - 1) * s, 25.3 * s, 1.3 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      // Rosy cheeks + cat ":3" mouth + whiskers
      ctx.fillStyle = 'rgba(244, 114, 182, 0.45)';
      ctx.beginPath();
      ctx.ellipse(19 * s, 30.5 * s, 3 * s, 2 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(45 * s, 30.5 * s, 3 * s, 2 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#9d174d';
      ctx.lineWidth = 1.8 * s;
      ctx.beginPath();
      ctx.arc(29.8 * s, 31 * s, 2.2 * s, 0, Math.PI);
      ctx.arc(34.2 * s, 31 * s, 2.2 * s, 0, Math.PI);
      ctx.stroke();
      break;
    }

    case 'turtle_plush': {
      // Chibi round pastel green turtle plushie with shiny shell!
      ctx.fillStyle = '#86efac';
      ctx.strokeStyle = '#14532d';
      ctx.lineWidth = 2.4 * s;
      // Cute stubby flippers
      ctx.beginPath();
      ctx.ellipse(14 * s, 43 * s, 6 * s, 4 * s, -0.4, 0, Math.PI * 2);
      ctx.ellipse(50 * s, 43 * s, 6 * s, 4 * s, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Dome shell
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(32 * s, 42 * s, 16 * s, Math.PI, 0);
      ctx.lineTo(48 * s, 48 * s);
      ctx.lineTo(16 * s, 48 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Shell spots
      ctx.fillStyle = '#bbf7d0';
      ctx.beginPath();
      ctx.arc(26 * s, 36 * s, 3.5 * s, 0, Math.PI * 2);
      ctx.arc(38 * s, 36 * s, 3.5 * s, 0, Math.PI * 2);
      ctx.arc(32 * s, 31 * s, 3 * s, 0, Math.PI * 2);
      ctx.fill();
      // Cute round head
      ctx.fillStyle = '#86efac';
      ctx.beginPath();
      ctx.ellipse(32 * s, 24 * s, 13 * s, 11 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Sparkling eyes & smile
      for (const ex of [26.5, 37.5]) {
        ctx.fillStyle = '#1f2937';
        ctx.beginPath();
        ctx.arc(ex * s, 23 * s, 2.9 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc((ex - 0.9) * s, 22 * s, 1.1 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(244, 114, 182, 0.42)';
      ctx.beginPath();
      ctx.ellipse(22 * s, 26.5 * s, 2.6 * s, 1.7 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(42 * s, 26.5 * s, 2.6 * s, 1.7 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'dolphin_plush': {
      // Cute sky-blue chibi dolphin plushie with little star badge!
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#0c4a6e';
      ctx.lineWidth = 2.4 * s;
      // Fins
      ctx.beginPath();
      ctx.ellipse(14 * s, 38 * s, 7 * s, 4 * s, -0.5, 0, Math.PI * 2);
      ctx.ellipse(50 * s, 38 * s, 7 * s, 4 * s, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Dorsal fin
      ctx.beginPath();
      ctx.moveTo(28 * s, 14 * s);
      ctx.quadraticCurveTo(35 * s, 4 * s, 39 * s, 15 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Chubby round dolphin body
      ctx.fillStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.ellipse(32 * s, 34 * s, 17 * s, 19 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Soft white belly
      ctx.fillStyle = '#f0f9ff';
      ctx.beginPath();
      ctx.ellipse(32 * s, 41 * s, 11 * s, 10 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      // Sparkling eyes & rosy cheeks
      for (const ex of [24.5, 39.5]) {
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(ex * s, 28 * s, 3.2 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc((ex - 1) * s, 27 * s, 1.2 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(244, 114, 182, 0.45)';
      ctx.beginPath();
      ctx.ellipse(19.5 * s, 32 * s, 3 * s, 1.9 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(44.5 * s, 32 * s, 3 * s, 1.9 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      // Happy smile
      ctx.strokeStyle = '#0369a1';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.arc(32 * s, 32 * s, 4.5 * s, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      break;
    }

    case 'lion_plush': {
      // Fluffy sunflower-mane chibi lion plushie!
      ctx.fillStyle = '#ea580c';
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 2.2 * s;
      // Scalloped fluffy mane petals
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc((32 + Math.cos(a) * 15) * s, (27 + Math.sin(a) * 14) * s, 6.5 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Body
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.ellipse(32 * s, 47 * s, 12 * s, 10 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Face
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.ellipse(32 * s, 27 * s, 13.5 * s, 12.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Eyes
      for (const ex of [26, 38]) {
        ctx.fillStyle = '#1f2937';
        ctx.beginPath();
        ctx.arc(ex * s, 26 * s, 3 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc((ex - 0.9) * s, 25 * s, 1.1 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      // Cute triangle nose & cheeks
      ctx.fillStyle = '#9a3412';
      ctx.beginPath();
      ctx.moveTo(29.5 * s, 29.5 * s);
      ctx.lineTo(34.5 * s, 29.5 * s);
      ctx.lineTo(32 * s, 32.5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(244, 63, 94, 0.38)';
      ctx.beginPath();
      ctx.ellipse(22 * s, 30.5 * s, 2.8 * s, 1.8 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(42 * s, 30.5 * s, 2.8 * s, 1.8 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'crocodile_plush': {
      // Chibi adorable mint-green crocodile plushie with tiny white teeth!
      ctx.fillStyle = '#22c55e';
      ctx.strokeStyle = '#14532d';
      ctx.lineWidth = 2.4 * s;
      // Round plush body
      ctx.beginPath();
      ctx.ellipse(32 * s, 45 * s, 14 * s, 11 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Cream striped belly
      ctx.fillStyle = '#dcfce7';
      ctx.beginPath();
      ctx.ellipse(32 * s, 46 * s, 8.5 * s, 7.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      // Big cute croc head
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.ellipse(32 * s, 26 * s, 18 * s, 13 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Cute eye bumps
      for (const ex of [24, 40]) {
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.arc(ex * s, 17 * s, 5 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1f2937';
        ctx.beginPath();
        ctx.arc(ex * s, 18 * s, 2.9 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc((ex - 0.9) * s, 17 * s, 1.1 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      // Cute tiny zigzag teeth smile
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(22 * s, 31 * s);
      ctx.lineTo(25 * s, 35 * s);
      ctx.lineTo(28 * s, 31 * s);
      ctx.lineTo(32 * s, 35 * s);
      ctx.lineTo(36 * s, 31 * s);
      ctx.lineTo(39 * s, 35 * s);
      ctx.lineTo(42 * s, 31 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Blush
      ctx.fillStyle = 'rgba(244, 114, 182, 0.45)';
      ctx.beginPath();
      ctx.ellipse(18 * s, 28 * s, 3 * s, 1.8 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(46 * s, 28 * s, 3 * s, 1.8 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'bird_plush': {
      // Adorable round pastel bluebird plushie with tiny wings & yellow beak!
      ctx.fillStyle = '#60a5fa';
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 2.4 * s;
      // Cute fluffy wings
      ctx.beginPath();
      ctx.ellipse(13 * s, 35 * s, 7 * s, 10 * s, 0.3, 0, Math.PI * 2);
      ctx.ellipse(51 * s, 35 * s, 7 * s, 10 * s, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Round chubby bird body
      ctx.fillStyle = '#93c5fd';
      ctx.beginPath();
      ctx.ellipse(32 * s, 35 * s, 17 * s, 18 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Cream chest
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(32 * s, 43 * s, 11 * s, 9 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      // Head tuft feathers
      ctx.fillStyle = '#60a5fa';
      ctx.beginPath();
      ctx.ellipse(30 * s, 14 * s, 3 * s, 5 * s, -0.2, 0, Math.PI * 2);
      ctx.ellipse(35 * s, 15 * s, 2.5 * s, 4.5 * s, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Sparkling eyes
      for (const ex of [24.5, 39.5]) {
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(ex * s, 28 * s, 3.2 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc((ex - 1) * s, 26.8 * s, 1.2 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      // Rosy cheeks
      ctx.fillStyle = 'rgba(244, 114, 182, 0.45)';
      ctx.beginPath();
      ctx.ellipse(19 * s, 32 * s, 3 * s, 1.9 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(45 * s, 32 * s, 3 * s, 1.9 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      // Cute golden beak
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.moveTo(28 * s, 31 * s);
      ctx.lineTo(36 * s, 31 * s);
      ctx.lineTo(32 * s, 36.5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'letter': {
      // Cream envelope sealed with a pink heart!
      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 2.4 * s;
      ctx.beginPath();
      ctx.roundRect(10 * s, 16 * s, 44 * s, 32 * s, 5 * s);
      ctx.fill();
      ctx.stroke();
      // Envelope flap
      ctx.beginPath();
      ctx.moveTo(11 * s, 18 * s);
      ctx.lineTo(32 * s, 34 * s);
      ctx.lineTo(53 * s, 18 * s);
      ctx.stroke();
      // Heart seal
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(30 * s, 33 * s, 3.2 * s, 0, Math.PI * 2);
      ctx.arc(34 * s, 33 * s, 3.2 * s, 0, Math.PI * 2);
      ctx.moveTo(27 * s, 34.5 * s);
      ctx.lineTo(32 * s, 40 * s);
      ctx.lineTo(37 * s, 34.5 * s);
      ctx.fill();
      break;
    }

    case 'cloth': {
      // Folded pastel pink/cream fluffy fabric
      ctx.fillStyle = '#fbcfe8';
      ctx.strokeStyle = '#9d174d';
      ctx.lineWidth = 2.4 * s;
      ctx.beginPath();
      ctx.roundRect(12 * s, 16 * s, 40 * s, 32 * s, 7 * s);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#f472b6';
      ctx.lineWidth = 2 * s;
      ctx.setLineDash([4 * s, 3 * s]);
      ctx.strokeRect(17 * s, 21 * s, 30 * s, 22 * s);
      ctx.setLineDash([]);
      break;
    }

    case 'needle': {
      // Shiny silver sewing needle + pink thread
      ctx.strokeStyle = '#f472b6';
      ctx.lineWidth = 2.5 * s;
      ctx.beginPath();
      ctx.moveTo(42 * s, 18 * s);
      ctx.bezierCurveTo(56 * s, 26 * s, 42 * s, 48 * s, 54 * s, 54 * s);
      ctx.stroke();

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 3.5 * s;
      ctx.beginPath();
      ctx.moveTo(14 * s, 52 * s);
      ctx.lineTo(46 * s, 12 * s);
      ctx.stroke();
      break;
    }

    case 'sewing_kit': {
      // Cute pink sewing box with spool & pincushion
      ctx.fillStyle = '#db2777';
      ctx.strokeStyle = '#500724';
      ctx.lineWidth = 2.4 * s;
      ctx.beginPath();
      ctx.roundRect(10 * s, 18 * s, 44 * s, 34 * s, 7 * s);
      ctx.fill();
      ctx.stroke();
      // Lid handle
      ctx.beginPath();
      ctx.arc(32 * s, 18 * s, 8 * s, Math.PI, 0);
      ctx.stroke();
      // White heart emblem + spool
      ctx.fillStyle = '#fce7f3';
      ctx.beginPath();
      ctx.arc(24 * s, 35 * s, 7 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.fillRect(36 * s, 27 * s, 10 * s, 16 * s);
      ctx.strokeRect(36 * s, 27 * s, 10 * s, 16 * s);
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
  if (HIGH_RES_PLUSH_IMAGES.has(itemType)) {
    return `./plushies/${itemType}.png?v=2`;
  }
  let cached = dataUrlCache.get(itemType);
  if (!cached) {
    const canvas = drawItemToCanvas(itemType, 128);
    cached = canvas.toDataURL('image/png');
    dataUrlCache.set(itemType, cached);
  }
  return cached;
}

export function getItemSpriteTexture(itemType: ItemTypeId): THREE.Texture {
  let cached = textureCache.get(itemType);
  if (!cached) {
    if (HIGH_RES_PLUSH_IMAGES.has(itemType)) {
      cached = imageLoader.load(`./plushies/${itemType}.png?v=2`);
      cached.colorSpace = THREE.SRGBColorSpace;
    } else {
      const canvas = drawItemToCanvas(itemType, 128);
      cached = new THREE.CanvasTexture(canvas);
      cached.colorSpace = THREE.SRGBColorSpace;
      cached.needsUpdate = true;
    }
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

let mapTextureCache: THREE.CanvasTexture | null = null;

export function getMapSpriteTexture(): THREE.CanvasTexture {
  if (mapTextureCache) return mapTextureCache;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const s = size / 64;

  // Soft golden aura
  const grad = ctx.createRadialGradient(32 * s, 32 * s, 4 * s, 32 * s, 32 * s, 30 * s);
  grad.addColorStop(0, 'rgba(253, 224, 71, 0.7)');
  grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Folded parchment map
  ctx.fillStyle = '#fef3c7';
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 2.6 * s;
  ctx.beginPath();
  ctx.moveTo(10 * s, 16 * s);
  ctx.lineTo(25 * s, 12 * s);
  ctx.lineTo(39 * s, 17 * s);
  ctx.lineTo(54 * s, 13 * s);
  ctx.lineTo(54 * s, 48 * s);
  ctx.lineTo(39 * s, 52 * s);
  ctx.lineTo(25 * s, 47 * s);
  ctx.lineTo(10 * s, 51 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Fold creases
  ctx.strokeStyle = 'rgba(146, 64, 14, 0.45)';
  ctx.lineWidth = 1.6 * s;
  ctx.beginPath();
  ctx.moveTo(25 * s, 12 * s);
  ctx.lineTo(25 * s, 47 * s);
  ctx.moveTo(39 * s, 17 * s);
  ctx.lineTo(39 * s, 52 * s);
  ctx.stroke();

  // Dashed route + X exit mark
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 2.2 * s;
  ctx.setLineDash([3 * s, 3 * s]);
  ctx.beginPath();
  ctx.moveTo(16 * s, 42 * s);
  ctx.quadraticCurveTo(30 * s, 32 * s, 45 * s, 26 * s);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.moveTo(42 * s, 22 * s);
  ctx.lineTo(49 * s, 29 * s);
  ctx.moveTo(49 * s, 22 * s);
  ctx.lineTo(42 * s, 29 * s);
  ctx.stroke();

  mapTextureCache = new THREE.CanvasTexture(canvas);
  mapTextureCache.colorSpace = THREE.SRGBColorSpace;
  mapTextureCache.needsUpdate = true;
  return mapTextureCache;
}
