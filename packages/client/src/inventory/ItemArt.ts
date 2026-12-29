import { type ItemTypeId } from '@backrooms/shared';
import * as THREE from 'three';
import type { PlushTextureMode } from '../core/SettingsManager';

const dataUrlCache = new Map<string, string>();
const textureCache = new Map<string, THREE.Texture>();
const imageLoader = new THREE.TextureLoader();

let currentPlushTextureMode: PlushTextureMode = 'normal';

export function setPlushTextureMode(mode: PlushTextureMode): void {
  currentPlushTextureMode = mode;
}

export function getPlushTextureMode(): PlushTextureMode {
  return currentPlushTextureMode;
}

const HIGH_RES_PLUSH_IMAGES = new Set<ItemTypeId>([
  'axolotl_plush',
  'dog_plush',
  'cat_plush',
  'turtle_plush',
  'dolphin_plush',
  'lion_plush',
  'crocodile_plush',
  'bird_plush',
  'otter_plush',
]);

const HIGH_RES_ITEM_IMAGES: Partial<Record<ItemTypeId, string>> = {
  almond_water: 'almond_water.png',
  energy_bar: 'energy_bar.png',
  battery: 'battery.png',
  battery_case: 'battery_case.png',
  plush_light: 'flashlight.png',
  light_case: 'light_case.png',
  small_bag: 'small_bag.png',
  large_bag: 'large_bag.png',
  mini_container: 'mini_container.png',
  mini_container_3: 'mini_container.png',
  juice: 'juice.png',
  juice_medium: 'juice_medium.png',
  juice_small: 'juice_small.png',
  letter: 'letter.png',
  paper: 'paper.png',
  cloth: 'cloth.png',
  needle: 'needle.png',
  sewing_kit: 'sewing_kit.png',
  transceiver: 'transceiver.png',
  group_transceiver: 'group_transceiver.png',
  pen: 'pen.png',
  eraser: 'eraser.png',
  pencil_case: 'pencil_case.png',
  medkit: 'medkit.png',
  entity_dish: 'entity_dish.png',
};

function drawItemToCanvas(itemType: ItemTypeId, size = 128): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);
  const s = size / 64; // base coordinate space: 64x64

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (itemType) {
    case 'almond_water': {
      // Realistic translucent bottled Almond Water with cylindrical shading, droplets & printed label
      ctx.save();
      // Soft shadow beneath bottle
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.ellipse(32 * s, 57.5 * s, 12 * s, 3 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      // Ribbed blue cap
      const capGrad = ctx.createLinearGradient(24 * s, 0, 40 * s, 0);
      capGrad.addColorStop(0, '#0369a1');
      capGrad.addColorStop(0.35, '#38bdf8');
      capGrad.addColorStop(0.7, '#0284c7');
      capGrad.addColorStop(1, '#0c4a6e');
      ctx.fillStyle = capGrad;
      ctx.strokeStyle = '#082f49';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.roundRect(24.5 * s, 6 * s, 15 * s, 6.5 * s, 2 * s);
      ctx.fill();
      ctx.stroke();
      // Cap ridges
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 0.9 * s;
      for (let rx = 27; rx <= 37; rx += 2.5) {
        ctx.beginPath();
        ctx.moveTo(rx * s, 7 * s);
        ctx.lineTo(rx * s, 11.5 * s);
        ctx.stroke();
      }

      // Bottle neck collar
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(26 * s, 12.5 * s, 12 * s, 3.5 * s);

      // Glass/PET bottle body with realistic cylindrical gradient
      const bottleGrad = ctx.createLinearGradient(18 * s, 0, 46 * s, 0);
      bottleGrad.addColorStop(0, '#93c5fd');
      bottleGrad.addColorStop(0.22, '#f0f9ff');
      bottleGrad.addColorStop(0.55, '#bae6fd');
      bottleGrad.addColorStop(0.85, '#7dd3fc');
      bottleGrad.addColorStop(1, '#0284c7');
      ctx.fillStyle = bottleGrad;
      ctx.strokeStyle = '#0c4a6e';
      ctx.lineWidth = 1.8 * s;
      ctx.beginPath();
      ctx.moveTo(26 * s, 15.5 * s);
      ctx.quadraticCurveTo(18 * s, 19 * s, 18 * s, 25 * s);
      ctx.lineTo(18 * s, 52 * s);
      ctx.quadraticCurveTo(18 * s, 56.5 * s, 23 * s, 56.5 * s);
      ctx.lineTo(41 * s, 56.5 * s);
      ctx.quadraticCurveTo(46 * s, 56.5 * s, 46 * s, 52 * s);
      ctx.lineTo(46 * s, 25 * s);
      ctx.quadraticCurveTo(46 * s, 19 * s, 38 * s, 15.5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Liquid interior with surface meniscus
      const waterGrad = ctx.createLinearGradient(19 * s, 24 * s, 45 * s, 55 * s);
      waterGrad.addColorStop(0, '#7dd3fc');
      waterGrad.addColorStop(0.45, '#38bdf8');
      waterGrad.addColorStop(1, '#0369a1');
      ctx.fillStyle = waterGrad;
      ctx.beginPath();
      ctx.roundRect(19.5 * s, 24 * s, 25 * s, 31 * s, 4 * s);
      ctx.fill();

      // Printed parchment-cream wraparound label
      const labelGrad = ctx.createLinearGradient(18.5 * s, 0, 45.5 * s, 0);
      labelGrad.addColorStop(0, '#cbd5e1');
      labelGrad.addColorStop(0.25, '#fefce8');
      labelGrad.addColorStop(0.75, '#fef9c3');
      labelGrad.addColorStop(1, '#94a3b8');
      ctx.fillStyle = labelGrad;
      ctx.fillRect(18.8 * s, 29 * s, 26.4 * s, 18 * s);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(18.8 * s, 29 * s, 26.4 * s, 2.2 * s);
      ctx.fillRect(18.8 * s, 45 * s, 26.4 * s, 2.0 * s);

      // Detailed shaded almond illustration on label
      const almGrad = ctx.createRadialGradient(30.5 * s, 36.5 * s, 1 * s, 32 * s, 38 * s, 7 * s);
      almGrad.addColorStop(0, '#f59e0b');
      almGrad.addColorStop(0.65, '#b45309');
      almGrad.addColorStop(1, '#78350f');
      ctx.fillStyle = almGrad;
      ctx.beginPath();
      ctx.ellipse(32 * s, 38 * s, 4.4 * s, 6.2 * s, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 1 * s;
      ctx.stroke();

      // Vertical glass specular highlight & condensation droplets
      ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
      ctx.beginPath();
      ctx.roundRect(21.5 * s, 20 * s, 3.2 * s, 31 * s, 1.5 * s);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      for (const [dx, dy, dr] of [
        [39, 22, 1.1],
        [41, 26, 0.85],
        [37, 50, 1.0],
        [24, 52, 0.9],
      ]) {
        ctx.beginPath();
        ctx.arc(dx * s, dy * s, dr * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      break;
    }

    case 'battery': {
      // Realistic metallic alkaline AA battery (copper top + matte black cylinder + chrome terminal)
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(32 * s, 57.5 * s, 12 * s, 2.8 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      // Chrome positive terminal nub
      const nubGrad = ctx.createLinearGradient(26 * s, 0, 38 * s, 0);
      nubGrad.addColorStop(0, '#64748b');
      nubGrad.addColorStop(0.4, '#f8fafc');
      nubGrad.addColorStop(1, '#475569');
      ctx.fillStyle = nubGrad;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.roundRect(26 * s, 7.5 * s, 12 * s, 6 * s, 2 * s);
      ctx.fill();
      ctx.stroke();

      // Main cylindrical body (matte black with vertical sheen)
      const bodyGrad = ctx.createLinearGradient(19 * s, 0, 45 * s, 0);
      bodyGrad.addColorStop(0, '#090d16');
      bodyGrad.addColorStop(0.28, '#334155');
      bodyGrad.addColorStop(0.55, '#111827');
      bodyGrad.addColorStop(1, '#020617');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.roundRect(19 * s, 13 * s, 26 * s, 43 * s, 3.5 * s);
      ctx.fill();
      ctx.stroke();

      // Copper-gold top band
      const copGrad = ctx.createLinearGradient(19.5 * s, 0, 44.5 * s, 0);
      copGrad.addColorStop(0, '#92400e');
      copGrad.addColorStop(0.3, '#fde047');
      copGrad.addColorStop(0.65, '#d97706');
      copGrad.addColorStop(1, '#78350f');
      ctx.fillStyle = copGrad;
      ctx.fillRect(19.8 * s, 14 * s, 24.4 * s, 14.5 * s);

      // Plus symbol on copper band
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(30.8 * s, 17.5 * s, 2.4 * s, 7.5 * s);
      ctx.fillRect(28.2 * s, 20.1 * s, 7.6 * s, 2.4 * s);

      // Crisp yellow lightning bolt on lower body
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(34 * s, 32 * s);
      ctx.lineTo(26.5 * s, 43.5 * s);
      ctx.lineTo(31.5 * s, 43.5 * s);
      ctx.lineTo(29 * s, 53 * s);
      ctx.lineTo(38 * s, 40.5 * s);
      ctx.lineTo(33 * s, 40.5 * s);
      ctx.closePath();
      ctx.fill();

      // Specular highlight strip
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(23 * s, 14 * s, 3 * s, 40 * s);
      ctx.restore();
      break;
    }

    case 'plush_light': {
      // Realistic compact clip-on LED light for plushies
      ctx.save();
      // Glowing light beam cone
      const beamGrad = ctx.createRadialGradient(48 * s, 24 * s, 2 * s, 50 * s, 24 * s, 18 * s);
      beamGrad.addColorStop(0, 'rgba(254, 240, 138, 0.9)');
      beamGrad.addColorStop(0.5, 'rgba(250, 204, 21, 0.35)');
      beamGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.arc(48 * s, 24 * s, 18 * s, 0, Math.PI * 2);
      ctx.fill();

      // Metallic flashlight barrel
      ctx.translate(28 * s, 36 * s);
      ctx.rotate(-0.55);
      const metalGrad = ctx.createLinearGradient(0, -8 * s, 0, 8 * s);
      metalGrad.addColorStop(0, '#94a3b8');
      metalGrad.addColorStop(0.4, '#e2e8f0');
      metalGrad.addColorStop(1, '#1e293b');
      ctx.fillStyle = metalGrad;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.8 * s;
      ctx.beginPath();
      ctx.roundRect(-18 * s, -6.5 * s, 28 * s, 13 * s, 3 * s);
      ctx.fill();
      ctx.stroke();

      // Flared LED lens head
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.roundRect(9 * s, -9.5 * s, 10 * s, 19 * s, 2.5 * s);
      ctx.fill();
      ctx.stroke();

      // Bright yellow LED lens
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.ellipse(18.5 * s, 0, 2.5 * s, 7.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      // Red power switch
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-4 * s, -8.2 * s, 6 * s, 2.5 * s);
      ctx.restore();
      break;
    }

    case 'light_case': {
      // Photorealistic 3D open tactical hard-shell organizer case with silver mini LED lights
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(32 * s, 56 * s, 24 * s, 4.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      const lidGrad = ctx.createLinearGradient(12 * s, 6 * s, 52 * s, 26 * s);
      lidGrad.addColorStop(0, '#334155');
      lidGrad.addColorStop(0.5, '#1e293b');
      lidGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = lidGrad;
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.moveTo(13 * s, 24 * s);
      ctx.lineTo(17 * s, 8 * s);
      ctx.quadraticCurveTo(32 * s, 6 * s, 47 * s, 8 * s);
      ctx.lineTo(51 * s, 24 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(16 * s, 22 * s);
      ctx.lineTo(19 * s, 10.5 * s);
      ctx.lineTo(45 * s, 10.5 * s);
      ctx.lineTo(48 * s, 22 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(148,163,184,0.12)';
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 6; c++) {
          ctx.beginPath();
          ctx.arc((20 + c * 4.8) * s, (12.8 + r * 3.4) * s, 1.4 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const bodyGrad = ctx.createLinearGradient(8 * s, 24 * s, 56 * s, 55 * s);
      bodyGrad.addColorStop(0, '#475569');
      bodyGrad.addColorStop(0.45, '#1e293b');
      bodyGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.roundRect(8 * s, 24 * s, 48 * s, 30 * s, 5 * s);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.roundRect(11.5 * s, 27 * s, 41 * s, 22.5 * s, 3 * s);
      ctx.fill();

      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 3; col++) {
          const lx = (14 + col * 12.6) * s;
          const ly = (29.5 + row * 9.5) * s;
          ctx.fillStyle = '#020617';
          ctx.beginPath();
          ctx.roundRect(lx - 0.8 * s, ly - 0.8 * s, 11.4 * s, 7.6 * s, 2 * s);
          ctx.fill();
          const tubeGrad = ctx.createLinearGradient(lx, ly, lx, ly + 6 * s);
          tubeGrad.addColorStop(0, '#e2e8f0');
          tubeGrad.addColorStop(0.35, '#94a3b8');
          tubeGrad.addColorStop(0.75, '#475569');
          tubeGrad.addColorStop(1, '#1e293b');
          ctx.fillStyle = tubeGrad;
          ctx.beginPath();
          ctx.roundRect(lx, ly, 7.8 * s, 6 * s, 1.5 * s);
          ctx.fill();
          const headGrad = ctx.createRadialGradient(
            lx + 9.2 * s,
            ly + 3 * s,
            0.4 * s,
            lx + 9.2 * s,
            ly + 3 * s,
            3 * s,
          );
          headGrad.addColorStop(0, '#ffffff');
          headGrad.addColorStop(0.5, '#fef08a');
          headGrad.addColorStop(1, '#38bdf8');
          ctx.fillStyle = headGrad;
          ctx.beginPath();
          ctx.roundRect(lx + 7.4 * s, ly + 0.5 * s, 2.6 * s, 5 * s, 1 * s);
          ctx.fill();
        }
      }

      ctx.fillStyle = '#64748b';
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 1 * s;
      ctx.beginPath();
      ctx.roundRect(17 * s, 51 * s, 7 * s, 3.8 * s, 1 * s);
      ctx.roundRect(40 * s, 51 * s, 7 * s, 3.8 * s, 1 * s);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'battery_case': {
      // Rugged hard-shell yellow & charcoal battery case with shaded cells inside
      ctx.save();
      const caseGrad = ctx.createLinearGradient(11 * s, 10 * s, 53 * s, 54 * s);
      caseGrad.addColorStop(0, '#334155');
      caseGrad.addColorStop(0.5, '#1e293b');
      caseGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = caseGrad;
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.4 * s;
      ctx.beginPath();
      ctx.roundRect(11 * s, 10 * s, 42 * s, 44 * s, 6 * s);
      ctx.fill();
      ctx.stroke();

      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 3; col++) {
          const bx = (16.5 + col * 11.2) * s;
          const by = (14.5 + row * 8.6) * s;
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(bx, by, 8 * s, 6.2 * s);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(bx, by, 3.2 * s, 6.2 * s);
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect(bx + 7.5 * s, by + 1.6 * s, 1.4 * s, 3 * s);
        }
      }
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.roundRect(24 * s, 50 * s, 16 * s, 4.5 * s, 1.5 * s);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'juice_small': {
      // Photorealistic 3D Japanese 200ml Apple Juice paper carton (紙パック) with bent white straw
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.26)';
      ctx.beginPath();
      ctx.ellipse(32 * s, 56.5 * s, 16 * s, 3.4 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3.2 * s;
      ctx.beginPath();
      ctx.moveTo(35.5 * s, 18.5 * s);
      ctx.lineTo(39 * s, 8.5 * s);
      ctx.lineTo(48.5 * s, 10.5 * s);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.1 * s;
      ctx.stroke();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 0.8 * s;
      ctx.beginPath();
      ctx.moveTo(38.2 * s, 10.3 * s);
      ctx.lineTo(40.8 * s, 11.2 * s);
      ctx.moveTo(38.8 * s, 8.8 * s);
      ctx.lineTo(41.4 * s, 9.7 * s);
      ctx.stroke();

      const topGrad = ctx.createLinearGradient(16 * s, 16 * s, 46 * s, 22 * s);
      topGrad.addColorStop(0, '#fef2f2');
      topGrad.addColorStop(1, '#fecaca');
      ctx.fillStyle = topGrad;
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(16 * s, 20.5 * s);
      ctx.lineTo(22.5 * s, 16 * s);
      ctx.lineTo(46.5 * s, 16 * s);
      ctx.lineTo(40 * s, 20.5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.ellipse(35.5 * s, 18.5 * s, 2.2 * s, 1.1 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      const frontGrad = ctx.createLinearGradient(16 * s, 20.5 * s, 40 * s, 55 * s);
      frontGrad.addColorStop(0, '#fff7ed');
      frontGrad.addColorStop(0.28, '#fef2f2');
      frontGrad.addColorStop(0.62, '#dc2626');
      frontGrad.addColorStop(1, '#991b1b');
      ctx.fillStyle = frontGrad;
      ctx.beginPath();
      ctx.moveTo(16 * s, 20.5 * s);
      ctx.lineTo(40 * s, 20.5 * s);
      ctx.lineTo(40 * s, 55 * s);
      ctx.lineTo(16 * s, 55 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const sideGrad = ctx.createLinearGradient(40 * s, 20 * s, 47 * s, 55 * s);
      sideGrad.addColorStop(0, '#b91c1c');
      sideGrad.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = sideGrad;
      ctx.beginPath();
      ctx.moveTo(40 * s, 20.5 * s);
      ctx.lineTo(46.5 * s, 16 * s);
      ctx.lineTo(46.5 * s, 50.5 * s);
      ctx.lineTo(40 * s, 55 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.moveTo(40.2 * s, 20.6 * s);
      ctx.lineTo(46.3 * s, 16.3 * s);
      ctx.lineTo(46.3 * s, 23 * s);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(16.6 * s, 21.1 * s, 22.8 * s, 5.2 * s);
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${4.1 * s}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('APPLE 100%', 28 * s, 23.8 * s);

      const appleGrad = ctx.createRadialGradient(25.5 * s, 35 * s, 1.2 * s, 28 * s, 38.5 * s, 8.5 * s);
      appleGrad.addColorStop(0, '#fca5a5');
      appleGrad.addColorStop(0.32, '#ef4444');
      appleGrad.addColorStop(0.8, '#b91c1c');
      appleGrad.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = appleGrad;
      ctx.beginPath();
      ctx.arc(25.8 * s, 38.5 * s, 5.4 * s, 0, Math.PI * 2);
      ctx.arc(30.2 * s, 38.5 * s, 5.4 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.58)';
      ctx.beginPath();
      ctx.ellipse(24.2 * s, 35.8 * s, 1.5 * s, 2.5 * s, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.moveTo(28 * s, 33.8 * s);
      ctx.lineTo(28.5 * s, 30.2 * s);
      ctx.stroke();
      ctx.fillStyle = '#16a34a';
      ctx.beginPath();
      ctx.ellipse(31.5 * s, 31.4 * s, 3.2 * s, 1.6 * s, -0.45, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fef2f2';
      ctx.font = `bold ${3.8 * s}px sans-serif`;
      ctx.fillText('200ml', 28 * s, 51.2 * s);
      ctx.restore();
      break;
    }

    case 'juice': {
      // Photorealistic 3D Japanese 1000ml (1L) Orange Juice gable-top paper carton (紙パック)
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(32 * s, 58 * s, 18 * s, 3.6 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fff7ed';
      ctx.strokeStyle = '#9a3412';
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(18 * s, 10 * s);
      ctx.lineTo(24.5 * s, 6.5 * s);
      ctx.lineTo(44.5 * s, 6.5 * s);
      ctx.lineTo(38 * s, 10 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const roofGrad = ctx.createLinearGradient(14 * s, 10 * s, 40 * s, 19 * s);
      roofGrad.addColorStop(0, '#ffedd5');
      roofGrad.addColorStop(1, '#fdba74');
      ctx.fillStyle = roofGrad;
      ctx.beginPath();
      ctx.moveTo(14 * s, 19 * s);
      ctx.lineTo(18 * s, 10 * s);
      ctx.lineTo(38 * s, 10 * s);
      ctx.lineTo(41 * s, 19 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1 * s;
      ctx.beginPath();
      ctx.ellipse(32.5 * s, 14.3 * s, 3.6 * s, 2.2 * s, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.ellipse(32.5 * s, 13.5 * s, 3.2 * s, 1.7 * s, -0.15, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ea580c';
      ctx.strokeStyle = '#9a3412';
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(41 * s, 19 * s);
      ctx.lineTo(38 * s, 10 * s);
      ctx.lineTo(44.5 * s, 6.5 * s);
      ctx.lineTo(49 * s, 15.5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const bodyGrad = ctx.createLinearGradient(14 * s, 19 * s, 41 * s, 57 * s);
      bodyGrad.addColorStop(0, '#fff7ed');
      bodyGrad.addColorStop(0.25, '#fed7aa');
      bodyGrad.addColorStop(0.65, '#f97316');
      bodyGrad.addColorStop(1, '#c2410c');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(14 * s, 19 * s);
      ctx.lineTo(41 * s, 19 * s);
      ctx.lineTo(41 * s, 57 * s);
      ctx.lineTo(14 * s, 57 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const sideGrad = ctx.createLinearGradient(41 * s, 19 * s, 49 * s, 57 * s);
      sideGrad.addColorStop(0, '#ea580c');
      sideGrad.addColorStop(1, '#9a3412');
      ctx.fillStyle = sideGrad;
      ctx.beginPath();
      ctx.moveTo(41 * s, 19 * s);
      ctx.lineTo(49 * s, 15.5 * s);
      ctx.lineTo(49 * s, 53.5 * s);
      ctx.lineTo(41 * s, 57 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ea580c';
      ctx.fillRect(14.6 * s, 19.8 * s, 25.8 * s, 6 * s);
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${4.1 * s}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ORANGE 100%', 27.5 * s, 22.9 * s);

      const orgGrad = ctx.createRadialGradient(23 * s, 35.5 * s, 1.2 * s, 25.5 * s, 38 * s, 8.5 * s);
      orgGrad.addColorStop(0, '#fef08a');
      orgGrad.addColorStop(0.35, '#fb923c');
      orgGrad.addColorStop(1, '#c2410c');
      ctx.fillStyle = orgGrad;
      ctx.beginPath();
      ctx.arc(25.5 * s, 38.5 * s, 7.2 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#16a34a';
      ctx.beginPath();
      ctx.ellipse(29.5 * s, 31.2 * s, 3.8 * s, 1.9 * s, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff7ed';
      ctx.beginPath();
      ctx.arc(32.5 * s, 43 * s, 5.5 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(32.5 * s, 43 * s, 4.5 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff7ed';
      ctx.lineWidth = 0.8 * s;
      for (let a = 0; a < 6; a++) {
        const rad = (a * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(32.5 * s, 43 * s);
        ctx.lineTo((32.5 + Math.cos(rad) * 4.5) * s, (43 + Math.sin(rad) * 4.5) * s);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.arc(22.8 * s, 35.6 * s, 1.6 * s, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fff7ed';
      ctx.font = `bold ${3.9 * s}px sans-serif`;
      ctx.fillText('1000ml', 27.5 * s, 53.2 * s);
      ctx.restore();
      break;
    }

    case 'energy_bar': {
      // Realistic metallic foil energy bar with serrated ends & chocolate peek
      ctx.save();
      ctx.translate(32 * s, 32 * s);
      ctx.rotate(-0.28);

      // Crimped foil tabs on both ends
      ctx.fillStyle = '#9f1239';
      ctx.strokeStyle = '#4c0519';
      ctx.lineWidth = 1.6 * s;
      ctx.fillRect(-26 * s, -11.5 * s, 5 * s, 23 * s);
      ctx.strokeRect(-26 * s, -11.5 * s, 5 * s, 23 * s);
      ctx.fillRect(21 * s, -11.5 * s, 5 * s, 23 * s);
      ctx.strokeRect(21 * s, -11.5 * s, 5 * s, 23 * s);

      // Metallic red foil body
      const barGrad = ctx.createLinearGradient(0, -13 * s, 0, 13 * s);
      barGrad.addColorStop(0, '#fda4af');
      barGrad.addColorStop(0.22, '#e11d48');
      barGrad.addColorStop(0.65, '#9f1239');
      barGrad.addColorStop(1, '#4c0519');
      ctx.fillStyle = barGrad;
      ctx.beginPath();
      ctx.roundRect(-21 * s, -12.5 * s, 42 * s, 25 * s, 3 * s);
      ctx.fill();
      ctx.stroke();

      // Gold metallic center label
      const goldGrad = ctx.createLinearGradient(0, -8 * s, 0, 8 * s);
      goldGrad.addColorStop(0, '#fef08a');
      goldGrad.addColorStop(0.5, '#f59e0b');
      goldGrad.addColorStop(1, '#b45309');
      ctx.fillStyle = goldGrad;
      ctx.fillRect(-16 * s, -8.5 * s, 32 * s, 17 * s);

      // Bold lightning emblem
      ctx.fillStyle = '#881337';
      ctx.beginPath();
      ctx.moveTo(2 * s, -7.5 * s);
      ctx.lineTo(-6 * s, 1 * s);
      ctx.lineTo(-1 * s, 1 * s);
      ctx.lineTo(-3 * s, 7.5 * s);
      ctx.lineTo(6 * s, -1 * s);
      ctx.lineTo(1 * s, -1 * s);
      ctx.closePath();
      ctx.fill();

      // Glossy foil reflection line
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fillRect(-19 * s, -10 * s, 38 * s, 3.2 * s);
      ctx.restore();
      break;
    }

    case 'small_bag': {
      // Realistic canvas tactical pouch with fabric shading, stitched seams & brass zipper
      ctx.save();
      ctx.strokeStyle = '#1e1b4b';
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.arc(32 * s, 18 * s, 9 * s, Math.PI, 0);
      ctx.stroke();

      const bagGrad = ctx.createLinearGradient(14 * s, 16 * s, 50 * s, 54 * s);
      bagGrad.addColorStop(0, '#8b5cf6');
      bagGrad.addColorStop(0.5, '#6d28d9');
      bagGrad.addColorStop(1, '#3b0764');
      ctx.fillStyle = bagGrad;
      ctx.strokeStyle = '#1e1b4b';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.roundRect(14 * s, 18 * s, 36 * s, 36 * s, 7 * s);
      ctx.fill();
      ctx.stroke();

      // Front zippered pocket with depth
      ctx.fillStyle = '#7c3aed';
      ctx.beginPath();
      ctx.roundRect(19 * s, 31 * s, 26 * s, 18 * s, 4 * s);
      ctx.fill();
      ctx.stroke();

      // Brass zipper & pull tab
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.2 * s;
      ctx.setLineDash([2 * s, 1.4 * s]);
      ctx.beginPath();
      ctx.moveTo(21 * s, 34.5 * s);
      ctx.lineTo(43 * s, 34.5 * s);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(39 * s, 34.5 * s, 3.5 * s, 5 * s);
      ctx.restore();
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
      // Photorealistic cream kraft paper envelope with 3D burgundy wax seal
      ctx.save();
      ctx.translate(32 * s, 32 * s);
      ctx.rotate(-0.08);
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.beginPath();
      ctx.roundRect(-22 * s, -12 * s, 46 * s, 31 * s, 3 * s);
      ctx.fill();

      const envGrad = ctx.createLinearGradient(-23 * s, -16 * s, 23 * s, 16 * s);
      envGrad.addColorStop(0, '#fffbeb');
      envGrad.addColorStop(0.5, '#fef3c7');
      envGrad.addColorStop(1, '#e7d5a8');
      ctx.fillStyle = envGrad;
      ctx.strokeStyle = '#a89060';
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.roundRect(-23 * s, -15 * s, 46 * s, 30 * s, 2.5 * s);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(146,115,65,0.45)';
      ctx.lineWidth = 1 * s;
      ctx.beginPath();
      ctx.moveTo(-22.5 * s, 14.5 * s);
      ctx.lineTo(-3 * s, -1 * s);
      ctx.moveTo(22.5 * s, 14.5 * s);
      ctx.lineTo(3 * s, -1 * s);
      ctx.stroke();

      ctx.fillStyle = 'rgba(120,85,35,0.16)';
      ctx.beginPath();
      ctx.moveTo(-22.5 * s, -14.2 * s);
      ctx.lineTo(0, 4.8 * s);
      ctx.lineTo(22.5 * s, -14.2 * s);
      ctx.closePath();
      ctx.fill();

      const flapGrad = ctx.createLinearGradient(0, -15 * s, 0, 3 * s);
      flapGrad.addColorStop(0, '#fffdf5');
      flapGrad.addColorStop(1, '#f3e2b3');
      ctx.fillStyle = flapGrad;
      ctx.strokeStyle = '#b59c6b';
      ctx.lineWidth = 1.1 * s;
      ctx.beginPath();
      ctx.moveTo(-22.8 * s, -14.8 * s);
      ctx.lineTo(0, 3 * s);
      ctx.lineTo(22.8 * s, -14.8 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.arc(0.8 * s, 3.2 * s, 6.2 * s, 0, Math.PI * 2);
      ctx.fill();
      const waxGrad = ctx.createRadialGradient(-1.8 * s, 0.2 * s, 1 * s, 0, 2.5 * s, 6.4 * s);
      waxGrad.addColorStop(0, '#f87171');
      waxGrad.addColorStop(0.45, '#dc2626');
      waxGrad.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = waxGrad;
      ctx.beginPath();
      ctx.arc(0, 2.5 * s, 5.8 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(127,29,29,0.55)';
      ctx.lineWidth = 1.1 * s;
      ctx.beginPath();
      ctx.arc(0, 2.5 * s, 3.9 * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(-2 * s, 0.5 * s, 1.5 * s, 0.9 * s, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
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
      // Photorealistic 3D open portable sewing kit with colorful thread spools, steel scissors & pincushion
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.26)';
      ctx.beginPath();
      ctx.ellipse(32 * s, 55.5 * s, 23 * s, 4 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      const lidGrad = ctx.createLinearGradient(12 * s, 8 * s, 52 * s, 24 * s);
      lidGrad.addColorStop(0, '#f1f5f9');
      lidGrad.addColorStop(1, '#cbd5e1');
      ctx.fillStyle = lidGrad;
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.roundRect(12 * s, 9 * s, 40 * s, 16 * s, 4 * s);
      ctx.fill();
      ctx.stroke();

      const trayGrad = ctx.createLinearGradient(9 * s, 22 * s, 55 * s, 54 * s);
      trayGrad.addColorStop(0, '#f8fafc');
      trayGrad.addColorStop(0.5, '#e2e8f0');
      trayGrad.addColorStop(1, '#94a3b8');
      ctx.fillStyle = trayGrad;
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.roundRect(9 * s, 22 * s, 46 * s, 31 * s, 5 * s);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.roundRect(12 * s, 25 * s, 40 * s, 25 * s, 3 * s);
      ctx.fill();

      const spoolColors = ['#ef4444', '#facc15', '#38bdf8', '#ec4899'];
      spoolColors.forEach((col, i) => {
        const sx = (14.5 + i * 6.3) * s;
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(sx, 27 * s, 4.8 * s, 1.8 * s);
        ctx.fillRect(sx, 40.5 * s, 4.8 * s, 1.8 * s);
        const sg = ctx.createLinearGradient(sx, 28.8 * s, sx + 4.8 * s, 28.8 * s);
        sg.addColorStop(0, col);
        sg.addColorStop(0.45, '#ffffff');
        sg.addColorStop(0.65, col);
        sg.addColorStop(1, '#1e293b');
        ctx.fillStyle = sg;
        ctx.fillRect(sx + 0.4 * s, 28.8 * s, 4 * s, 11.7 * s);
      });

      const pinGrad = ctx.createRadialGradient(44 * s, 32 * s, 1 * s, 45 * s, 34 * s, 6 * s);
      pinGrad.addColorStop(0, '#fb7185');
      pinGrad.addColorStop(0.6, '#dc2626');
      pinGrad.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = pinGrad;
      ctx.beginPath();
      ctx.arc(45 * s, 34 * s, 5.2 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(42 * s, 29.5 * s, 1.2 * s, 0, Math.PI * 2);
      ctx.arc(47.5 * s, 29.8 * s, 1.2 * s, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.8 * s;
      ctx.beginPath();
      ctx.moveTo(15 * s, 46.5 * s);
      ctx.lineTo(38 * s, 44.5 * s);
      ctx.moveTo(15 * s, 45 * s);
      ctx.lineTo(38 * s, 47.5 * s);
      ctx.stroke();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.arc(41.5 * s, 44.2 * s, 2.3 * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(41.5 * s, 47.8 * s, 2.3 * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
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
      // Photorealistic 3D isometric Japanese white PVC eraser in blue-white-black paper sleeve
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.beginPath();
      ctx.ellipse(33 * s, 48 * s, 22 * s, 6.5 * s, -0.15, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 0.9 * s;
      ctx.beginPath();
      ctx.moveTo(10 * s, 30 * s);
      ctx.lineTo(22 * s, 24 * s);
      ctx.lineTo(31 * s, 30 * s);
      ctx.lineTo(19 * s, 36 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const rubGrad = ctx.createLinearGradient(10 * s, 30 * s, 19 * s, 46 * s);
      rubGrad.addColorStop(0, '#f1f5f9');
      rubGrad.addColorStop(1, '#cbd5e1');
      ctx.fillStyle = rubGrad;
      ctx.beginPath();
      ctx.moveTo(10 * s, 30 * s);
      ctx.lineTo(19 * s, 36 * s);
      ctx.lineTo(19 * s, 45.5 * s);
      ctx.lineTo(10 * s, 39.5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(19 * s, 36 * s);
      ctx.lineTo(26 * s, 32.5 * s);
      ctx.lineTo(26 * s, 42 * s);
      ctx.lineTo(19 * s, 45.5 * s);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#2563eb';
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 1 * s;
      ctx.beginPath();
      ctx.moveTo(21 * s, 24.5 * s);
      ctx.lineTo(44 * s, 13.5 * s);
      ctx.lineTo(54 * s, 20 * s);
      ctx.lineTo(31 * s, 31 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(25 * s, 27.1 * s);
      ctx.lineTo(48 * s, 16.1 * s);
      ctx.lineTo(51 * s, 18.1 * s);
      ctx.lineTo(28 * s, 29.1 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(28 * s, 29.1 * s);
      ctx.lineTo(51 * s, 18.1 * s);
      ctx.lineTo(54 * s, 20 * s);
      ctx.lineTo(31 * s, 31 * s);
      ctx.closePath();
      ctx.fill();

      const sleeveSide = ctx.createLinearGradient(31 * s, 31 * s, 54 * s, 30 * s);
      sleeveSide.addColorStop(0, '#1e293b');
      sleeveSide.addColorStop(1, '#020617');
      ctx.fillStyle = sleeveSide;
      ctx.beginPath();
      ctx.moveTo(31 * s, 31 * s);
      ctx.lineTo(54 * s, 20 * s);
      ctx.lineTo(54 * s, 30 * s);
      ctx.lineTo(31 * s, 41 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(21.5 * s, 24.8 * s);
      ctx.lineTo(44 * s, 14 * s);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'paper': {
      // Photorealistic fanned stack of crisp white blank memo/A4 paper sheets with soft shadows
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.roundRect(14 * s, 12 * s, 38 * s, 45 * s, 2 * s);
      ctx.fill();

      ctx.save();
      ctx.translate(32 * s, 33 * s);
      ctx.rotate(-0.08);
      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 0.9 * s;
      ctx.fillRect(-18 * s, -22 * s, 36 * s, 44 * s);
      ctx.strokeRect(-18 * s, -22 * s, 36 * s, 44 * s);
      ctx.restore();

      ctx.save();
      ctx.translate(32 * s, 32 * s);
      ctx.rotate(0.04);
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 0.9 * s;
      ctx.fillRect(-18 * s, -22 * s, 36 * s, 44 * s);
      ctx.strokeRect(-18 * s, -22 * s, 36 * s, 44 * s);
      ctx.restore();

      const pageGrad = ctx.createLinearGradient(14 * s, 10 * s, 50 * s, 54 * s);
      pageGrad.addColorStop(0, '#ffffff');
      pageGrad.addColorStop(0.7, '#f8fafc');
      pageGrad.addColorStop(1, '#e2e8f0');
      ctx.fillStyle = pageGrad;
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1 * s;
      ctx.beginPath();
      ctx.moveTo(14 * s, 10 * s);
      ctx.lineTo(42 * s, 10 * s);
      ctx.lineTo(50 * s, 18 * s);
      ctx.lineTo(50 * s, 54 * s);
      ctx.lineTo(14 * s, 54 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(15,23,42,0.12)';
      ctx.beginPath();
      ctx.moveTo(40 * s, 10 * s);
      ctx.lineTo(40 * s, 20 * s);
      ctx.lineTo(50 * s, 20 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f1f5f9';
      ctx.beginPath();
      ctx.moveTo(42 * s, 10 * s);
      ctx.lineTo(42 * s, 18 * s);
      ctx.lineTo(50 * s, 18 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'large_bag': {
      // Sturdy expedition backpack (emerald green + tan leather straps + dual side pouches)
      ctx.fillStyle = '#065f46';
      ctx.strokeStyle = '#022c22';
      ctx.lineWidth = 2.4 * s;
      // Top handle
      ctx.beginPath();
      ctx.arc(32 * s, 14 * s, 7 * s, Math.PI, 0);
      ctx.stroke();
      // Side pouches
      ctx.beginPath();
      ctx.roundRect(8 * s, 26 * s, 9 * s, 22 * s, 3 * s);
      ctx.roundRect(47 * s, 26 * s, 9 * s, 22 * s, 3 * s);
      ctx.fill();
      ctx.stroke();
      // Main pack body
      const bagGrad = ctx.createLinearGradient(14 * s, 14 * s, 50 * s, 56 * s);
      bagGrad.addColorStop(0, '#34d399');
      bagGrad.addColorStop(0.5, '#059669');
      bagGrad.addColorStop(1, '#064e3b');
      ctx.fillStyle = bagGrad;
      ctx.beginPath();
      ctx.roundRect(14 * s, 14 * s, 36 * s, 42 * s, 7 * s);
      ctx.fill();
      ctx.stroke();
      // Top flap
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.roundRect(14 * s, 14 * s, 36 * s, 14 * s, 6 * s);
      ctx.fill();
      ctx.stroke();
      // Leather straps & gold buckles
      ctx.fillStyle = '#92400e';
      ctx.fillRect(21 * s, 14 * s, 4.5 * s, 36 * s);
      ctx.fillRect(38.5 * s, 14 * s, 4.5 * s, 36 * s);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(20 * s, 26 * s, 6.5 * s, 4 * s);
      ctx.fillRect(37.5 * s, 26 * s, 6.5 * s, 4 * s);
      // Front pocket
      ctx.fillStyle = '#047857';
      ctx.beginPath();
      ctx.roundRect(22 * s, 35 * s, 20 * s, 14 * s, 3 * s);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'otter_plush': {
      // Adorable kawaii plush otter holding a mini juice bottle
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 2.2 * s;
      // Plush tail
      ctx.fillStyle = '#92400e';
      ctx.beginPath();
      ctx.ellipse(49 * s, 47 * s, 8 * s, 4.5 * s, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Plush body
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.ellipse(32 * s, 43 * s, 15 * s, 14 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Cream belly patch
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.ellipse(32 * s, 44 * s, 9.5 * s, 9.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      // Round ears
      ctx.fillStyle = '#92400e';
      ctx.beginPath();
      ctx.arc(17 * s, 17 * s, 5.5 * s, 0, Math.PI * 2);
      ctx.arc(47 * s, 17 * s, 5.5 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Cute round head
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.ellipse(32 * s, 23 * s, 16 * s, 13.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Soft cream muzzle
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.ellipse(32 * s, 27 * s, 10 * s, 7 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      // Shiny button eyes
      ctx.fillStyle = '#1c1917';
      ctx.beginPath();
      ctx.arc(24.5 * s, 21.5 * s, 2.6 * s, 0, Math.PI * 2);
      ctx.arc(39.5 * s, 21.5 * s, 2.6 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(23.8 * s, 20.6 * s, 0.9 * s, 0, Math.PI * 2);
      ctx.arc(38.8 * s, 20.6 * s, 0.9 * s, 0, Math.PI * 2);
      ctx.fill();
      // Rosy cheeks
      ctx.fillStyle = 'rgba(244, 114, 182, 0.55)';
      ctx.beginPath();
      ctx.ellipse(19.5 * s, 25.5 * s, 2.8 * s, 1.8 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(44.5 * s, 25.5 * s, 2.8 * s, 1.8 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      // Cute nose & smile
      ctx.fillStyle = '#451a03';
      ctx.beginPath();
      ctx.ellipse(32 * s, 24.8 * s, 2.8 * s, 1.9 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.arc(29.8 * s, 27.6 * s, 2.2 * s, 0.1, Math.PI - 0.1);
      ctx.arc(34.2 * s, 27.6 * s, 2.2 * s, 0.1, Math.PI - 0.1);
      ctx.stroke();
      // Tiny paws holding mini orange juice
      ctx.fillStyle = '#fb923c';
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.roundRect(28.5 * s, 38 * s, 7 * s, 11 * s, 2 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#92400e';
      ctx.strokeStyle = '#451a03';
      ctx.beginPath();
      ctx.ellipse(25 * s, 44 * s, 4.2 * s, 3 * s, -0.3, 0, Math.PI * 2);
      ctx.ellipse(39 * s, 44 * s, 4.2 * s, 3 * s, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'pencil_case': {
      // Photorealistic 3D navy-blue woven canvas zippered pencil pouch with metal zipper pull
      ctx.save();
      ctx.translate(32 * s, 34 * s);
      ctx.rotate(-0.12);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 15 * s, 24 * s, 5 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      const pouchGrad = ctx.createLinearGradient(0, -14 * s, 0, 15 * s);
      pouchGrad.addColorStop(0, '#3b5998');
      pouchGrad.addColorStop(0.35, '#1e3a8a');
      pouchGrad.addColorStop(0.8, '#172554');
      pouchGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = pouchGrad;
      ctx.strokeStyle = '#09122c';
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.roundRect(-24 * s, -12 * s, 48 * s, 26 * s, 9 * s);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(147,197,253,0.22)';
      ctx.lineWidth = 1 * s;
      ctx.setLineDash([2 * s, 2 * s]);
      ctx.beginPath();
      ctx.roundRect(-21.5 * s, -9.5 * s, 43 * s, 21 * s, 7 * s);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-20 * s, -11.5 * s, 40 * s, 3.6 * s);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.8 * s;
      ctx.setLineDash([1.5 * s, 1.5 * s]);
      ctx.beginPath();
      ctx.moveTo(-19 * s, -9.7 * s);
      ctx.lineTo(19 * s, -9.7 * s);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1 * s;
      ctx.beginPath();
      ctx.roundRect(14 * s, -11.5 * s, 5 * s, 4 * s, 1 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.roundRect(17.5 * s, -10.5 * s, 8.5 * s, 3.4 * s, 1.5 * s);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#92400e';
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 0.8 * s;
      ctx.beginPath();
      ctx.roundRect(8 * s, 3 * s, 10 * s, 6 * s, 1.2 * s);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'mini_container': {
      // Clear-lid compartmentalized 50-slot organizer box for 1x2 small items
      ctx.strokeStyle = '#115e59';
      ctx.lineWidth = 2.2 * s;
      // Outer plastic case body
      const boxGrad = ctx.createLinearGradient(10 * s, 10 * s, 54 * s, 56 * s);
      boxGrad.addColorStop(0, '#5eead4');
      boxGrad.addColorStop(0.5, '#14b8a6');
      boxGrad.addColorStop(1, '#0f766e');
      ctx.fillStyle = boxGrad;
      ctx.beginPath();
      ctx.roundRect(10 * s, 10 * s, 44 * s, 46 * s, 6 * s);
      ctx.fill();
      ctx.stroke();
      // Top latch handle
      ctx.fillStyle = '#ccfbf1';
      ctx.beginPath();
      ctx.roundRect(24 * s, 6 * s, 16 * s, 6 * s, 2.5 * s);
      ctx.fill();
      ctx.stroke();
      // 4 translucent organizer compartments inside
      const slots: Array<[number, number, string]> = [
        [15, 16, '#facc15'], // battery
        [34, 16, '#fb923c'], // juice_small
        [15, 36, '#fef08a'], // plush_light
        [34, 36, '#cbd5e1'], // needle
      ];
      for (const [sx, sy, dotColor] of slots) {
        ctx.fillStyle = 'rgba(240, 253, 250, 0.85)';
        ctx.strokeStyle = '#0f766e';
        ctx.lineWidth = 1.5 * s;
        ctx.beginPath();
        ctx.roundRect(sx * s, sy * s, 15 * s, 15 * s, 3 * s);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = dotColor;
        ctx.beginPath();
        ctx.roundRect((sx + 4) * s, (sy + 3) * s, 7 * s, 9 * s, 2 * s);
        ctx.fill();
      }
      break;
    }

    case 'mini_container_3': {
      // Purple-accented 50-slot organizer box for 3x / x3 items
      ctx.strokeStyle = '#581c87';
      ctx.lineWidth = 2.2 * s;
      const boxGrad = ctx.createLinearGradient(10 * s, 10 * s, 54 * s, 56 * s);
      boxGrad.addColorStop(0, '#d8b4fe');
      boxGrad.addColorStop(0.5, '#a855f7');
      boxGrad.addColorStop(1, '#6b21a8');
      ctx.fillStyle = boxGrad;
      ctx.beginPath();
      ctx.roundRect(10 * s, 10 * s, 44 * s, 46 * s, 6 * s);
      ctx.fill();
      ctx.stroke();
      // Top latch handle
      ctx.fillStyle = '#f3e8ff';
      ctx.beginPath();
      ctx.roundRect(24 * s, 6 * s, 16 * s, 6 * s, 2.5 * s);
      ctx.fill();
      ctx.stroke();
      const slots: Array<[number, number, string]> = [
        [15, 16, '#fdba74'], // juice_small
        [34, 16, '#f43f5e'], // energy_bar
        [15, 36, '#4ade80'], // transceiver
        [34, 36, '#60a5fa'], // pencil_case
      ];
      for (const [sx, sy, dotColor] of slots) {
        ctx.fillStyle = 'rgba(250, 245, 255, 0.85)';
        ctx.strokeStyle = '#6b21a8';
        ctx.lineWidth = 1.5 * s;
        ctx.beginPath();
        ctx.roundRect(sx * s, sy * s, 15 * s, 15 * s, 3 * s);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = dotColor;
        ctx.beginPath();
        ctx.roundRect((sx + 4) * s, (sy + 3) * s, 7 * s, 9 * s, 2 * s);
        ctx.fill();
      }
      break;
    }

    case 'juice_medium': {
      // Photorealistic 3D Japanese 500ml Shine Muscat Grape Juice gable-top paper carton (紙パック)
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.26)';
      ctx.beginPath();
      ctx.ellipse(32 * s, 57 * s, 17 * s, 3.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f0fdf4';
      ctx.strokeStyle = '#166534';
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(19 * s, 13 * s);
      ctx.lineTo(25 * s, 9.5 * s);
      ctx.lineTo(44 * s, 9.5 * s);
      ctx.lineTo(38 * s, 13 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const roofGrad = ctx.createLinearGradient(15 * s, 13 * s, 41 * s, 21.5 * s);
      roofGrad.addColorStop(0, '#ecfdf5');
      roofGrad.addColorStop(1, '#bbf7d0');
      ctx.fillStyle = roofGrad;
      ctx.beginPath();
      ctx.moveTo(15 * s, 21.5 * s);
      ctx.lineTo(19 * s, 13 * s);
      ctx.lineTo(38 * s, 13 * s);
      ctx.lineTo(41 * s, 21.5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#16a34a';
      ctx.beginPath();
      ctx.moveTo(41 * s, 21.5 * s);
      ctx.lineTo(38 * s, 13 * s);
      ctx.lineTo(44 * s, 9.5 * s);
      ctx.lineTo(48 * s, 18 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const bodyGrad = ctx.createLinearGradient(15 * s, 21.5 * s, 41 * s, 56 * s);
      bodyGrad.addColorStop(0, '#f0fdf4');
      bodyGrad.addColorStop(0.32, '#dcfce7');
      bodyGrad.addColorStop(0.7, '#4ade80');
      bodyGrad.addColorStop(1, '#15803d');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(15 * s, 21.5 * s);
      ctx.lineTo(41 * s, 21.5 * s);
      ctx.lineTo(41 * s, 56 * s);
      ctx.lineTo(15 * s, 56 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const sideGrad = ctx.createLinearGradient(41 * s, 21.5 * s, 48 * s, 56 * s);
      sideGrad.addColorStop(0, '#16a34a');
      sideGrad.addColorStop(1, '#14532d');
      ctx.fillStyle = sideGrad;
      ctx.beginPath();
      ctx.moveTo(41 * s, 21.5 * s);
      ctx.lineTo(48 * s, 18 * s);
      ctx.lineTo(48 * s, 52.5 * s);
      ctx.lineTo(41 * s, 56 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#15803d';
      ctx.fillRect(15.6 * s, 22.2 * s, 24.8 * s, 5.4 * s);
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${3.9 * s}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('MUSCAT', 28 * s, 25 * s);

      const grapes: Array<[number, number]> = [
        [24.5, 34.5],
        [28, 34.5],
        [31.5, 34.5],
        [26, 38],
        [29.8, 38],
        [28, 41.6],
      ];
      ctx.strokeStyle = '#713f12';
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(28 * s, 32.5 * s);
      ctx.lineTo(28 * s, 29.8 * s);
      ctx.stroke();
      ctx.fillStyle = '#16a34a';
      ctx.beginPath();
      ctx.ellipse(31.2 * s, 31 * s, 3.2 * s, 1.5 * s, -0.35, 0, Math.PI * 2);
      ctx.fill();

      for (const [gx, gy] of grapes) {
        const gGrad = ctx.createRadialGradient(
          (gx - 0.8) * s,
          (gy - 0.8) * s,
          0.5 * s,
          gx * s,
          gy * s,
          3.2 * s,
        );
        gGrad.addColorStop(0, '#ecfccb');
        gGrad.addColorStop(0.45, '#84cc16');
        gGrad.addColorStop(1, '#3f6212');
        ctx.fillStyle = gGrad;
        ctx.beginPath();
        ctx.arc(gx * s, gy * s, 2.7 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.beginPath();
        ctx.arc((gx - 0.8) * s, (gy - 0.9) * s, 0.7 * s, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#f0fdf4';
      ctx.font = `bold ${3.8 * s}px sans-serif`;
      ctx.fillText('500ml', 28 * s, 52 * s);
      ctx.restore();
      break;
    }

    case 'dish_bacteria_pasta':
    case 'dish_hound_grill':
    case 'dish_skin_stealer_steak':
    case 'dish_smiler_curry':
    case 'dish_partygoer_cake':
    case 'dish_deathmoth_chips':
    case 'dish_clump_stew':
    case 'dish_wretch_ramen': {
      ctx.save();
      // 影と白い洋食皿・丼ベース
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(32 * s, 52 * s, 23 * s, 7 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      const isBowl = itemType === 'dish_clump_stew' || itemType === 'dish_wretch_ramen';
      if (isBowl) {
        ctx.fillStyle = itemType === 'dish_wretch_ramen' ? '#991b1b' : '#78350f';
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 2 * s;
        ctx.beginPath();
        ctx.arc(32 * s, 36 * s, 21 * s, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = itemType === 'dish_wretch_ramen' ? '#dc2626' : '#b45309';
        ctx.beginPath();
        ctx.ellipse(32 * s, 36 * s, 21 * s, 9 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2 * s;
        ctx.beginPath();
        ctx.ellipse(32 * s, 40 * s, 24 * s, 14 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.2 * s;
        ctx.beginPath();
        ctx.ellipse(32 * s, 40 * s, 18 * s, 10 * s, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (itemType === 'dish_bacteria_pasta') {
        // 黒ゴマソースの渦巻きパスタ＋パセリ
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 3.2 * s;
        for (let i = 0; i < 6; i++) {
          ctx.beginPath();
          ctx.arc(32 * s, 37 * s, (5 + i * 2.2) * s, 0.2 * i, Math.PI * 1.45 + 0.2 * i);
          ctx.stroke();
        }
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(32 * s, 35 * s, 4.5 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.arc(28 * s, 33 * s, 2.2 * s, 0, Math.PI * 2);
        ctx.arc(36 * s, 34 * s, 2 * s, 0, Math.PI * 2);
        ctx.fill();
      } else if (itemType === 'dish_hound_grill') {
        // 骨付き香草グリル肉＋焼き目＋ローズマリー
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.roundRect(42 * s, 35 * s, 12 * s, 5 * s, 2 * s);
        ctx.fill();
        ctx.fillStyle = '#b45309';
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.8 * s;
        ctx.beginPath();
        ctx.ellipse(30 * s, 38 * s, 15 * s, 10 * s, -0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 2 * s;
        for (const gx of [23, 29, 35]) {
          ctx.beginPath();
          ctx.moveTo(gx * s, 31 * s);
          ctx.lineTo((gx + 3) * s, 44 * s);
          ctx.stroke();
        }
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.ellipse(27 * s, 35 * s, 5 * s, 2 * s, -0.4, 0, Math.PI * 2);
        ctx.fill();
      } else if (itemType === 'dish_skin_stealer_steak') {
        // 熟成ステーキ＋バター＋ニンジン添え
        ctx.fillStyle = '#991b1b';
        ctx.strokeStyle = '#450a0a';
        ctx.lineWidth = 2 * s;
        ctx.beginPath();
        ctx.roundRect(16 * s, 29 * s, 31 * s, 17 * s, 7 * s);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.roundRect(27 * s, 33 * s, 9 * s, 6 * s, 2 * s);
        ctx.fill();
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(44 * s, 42 * s, 3.5 * s, 0, Math.PI * 2);
        ctx.fill();
      } else if (itemType === 'dish_smiler_curry') {
        // 白いライスと漆黒カレー＋スマイル模様
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.ellipse(23 * s, 39 * s, 10 * s, 8 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#18181b';
        ctx.beginPath();
        ctx.ellipse(36 * s, 40 * s, 13 * s, 9 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        // カレーの上に光るスマイルクリーム
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(33 * s, 37 * s, 1.5 * s, 0, Math.PI * 2);
        ctx.arc(39 * s, 37 * s, 1.5 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.6 * s;
        ctx.beginPath();
        ctx.arc(36 * s, 40 * s, 4 * s, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      } else if (itemType === 'dish_partygoer_cake') {
        // 黄色クリーム＋いちご＋赤いスマイルの豪華ホールケーキ
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#a16207';
        ctx.lineWidth = 1.8 * s;
        ctx.beginPath();
        ctx.roundRect(18 * s, 24 * s, 28 * s, 19 * s, 5 * s);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(18 * s, 24 * s, 28 * s, 6 * s);
        // いちご
        ctx.fillStyle = '#ef4444';
        for (const sx of [24, 32, 40]) {
          ctx.beginPath();
          ctx.arc(sx * s, 22 * s, 3.3 * s, 0, Math.PI * 2);
          ctx.fill();
        }
        // 可愛いスマイル
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 1.8 * s;
        ctx.beginPath();
        ctx.arc(32 * s, 35 * s, 4.5 * s, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      } else if (itemType === 'dish_deathmoth_chips') {
        // サクサク黄金色の羽チップス盛り合わせ
        ctx.fillStyle = '#f59e0b';
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 1.6 * s;
        for (const [cx, cy, ang] of [
          [24, 38, -0.4],
          [32, 34, 0.1],
          [40, 38, 0.45],
          [28, 42, -0.15],
          [36, 42, 0.2],
        ]) {
          ctx.save();
          ctx.translate(cx * s, cy * s);
          ctx.rotate(ang);
          ctx.beginPath();
          ctx.ellipse(0, 0, 8 * s, 5 * s, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      } else if (itemType === 'dish_clump_stew') {
        // 濃厚シチューの具材（肉・人参・ブロッコリー）
        ctx.fillStyle = '#7c2d12';
        ctx.beginPath();
        ctx.ellipse(32 * s, 36 * s, 18 * s, 7 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(24 * s, 35 * s, 3.2 * s, 0, Math.PI * 2);
        ctx.arc(38 * s, 37 * s, 3 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(32 * s, 34 * s, 3.4 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.arc(28 * s, 38 * s, 2.8 * s, 0, Math.PI * 2);
        ctx.fill();
      } else if (itemType === 'dish_wretch_ramen') {
        // 激辛赤スープ＋麺＋チャーシュー＋半熟玉子＋ナルト
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#ca8a04';
        ctx.lineWidth = 1.4 * s;
        for (let y = 32; y <= 38; y += 2.5) {
          ctx.beginPath();
          ctx.moveTo(18 * s, y * s);
          ctx.quadraticCurveTo(32 * s, (y + 3) * s, 46 * s, y * s);
          ctx.stroke();
        }
        // 半熟玉子
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(24 * s, 34 * s, 4.5 * s, 3.5 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(24 * s, 34 * s, 2.2 * s, 0, Math.PI * 2);
        ctx.fill();
        // チャーシュー
        ctx.fillStyle = '#92400e';
        ctx.beginPath();
        ctx.ellipse(39 * s, 35 * s, 5.5 * s, 4 * s, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 温かい湯気ライン
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 1.6 * s;
      for (const sx of [23, 32, 41]) {
        ctx.beginPath();
        ctx.moveTo(sx * s, 23 * s);
        ctx.quadraticCurveTo((sx - 3) * s, 17 * s, sx * s, 12 * s);
        ctx.stroke();
      }
      ctx.restore();
      break;
    }
  }

  return canvas;
}

export function getItemIconDataUrl(itemType: ItemTypeId): string {
  if (HIGH_RES_PLUSH_IMAGES.has(itemType)) {
    if (currentPlushTextureMode === 'normal') {
      return `./plushies/${itemType}.png?v=4`;
    }
    if (currentPlushTextureMode === 'realistic') {
      return `./plushies/realistic/${itemType}.png?v=4`;
    }
  }
  const photoFile = HIGH_RES_ITEM_IMAGES[itemType];
  if (photoFile) {
    return `./items/${photoFile}?v=2`;
  }
  const cacheKey = `${itemType}_${currentPlushTextureMode}`;
  let cached = dataUrlCache.get(cacheKey);
  if (!cached) {
    const canvas = drawItemToCanvas(itemType, 384);
    cached = canvas.toDataURL('image/png');
    dataUrlCache.set(cacheKey, cached);
  }
  return cached;
}

export function getItemSpriteTexture(itemType: ItemTypeId): THREE.Texture {
  const cacheKey = `${itemType}_${currentPlushTextureMode}`;
  let cached = textureCache.get(cacheKey);
  if (!cached) {
    if (HIGH_RES_PLUSH_IMAGES.has(itemType) && currentPlushTextureMode !== 'legacy') {
      const path =
        currentPlushTextureMode === 'realistic'
          ? `./plushies/realistic/${itemType}.png?v=4`
          : `./plushies/${itemType}.png?v=4`;
      cached = imageLoader.load(path);
      cached.colorSpace = THREE.SRGBColorSpace;
    } else if (HIGH_RES_ITEM_IMAGES[itemType]) {
      cached = imageLoader.load(`./items/${HIGH_RES_ITEM_IMAGES[itemType]}?v=2`);
      cached.colorSpace = THREE.SRGBColorSpace;
    } else {
      const canvas = drawItemToCanvas(itemType, 384);
      cached = new THREE.CanvasTexture(canvas);
      cached.colorSpace = THREE.SRGBColorSpace;
      cached.needsUpdate = true;
    }
    textureCache.set(cacheKey, cached);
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
