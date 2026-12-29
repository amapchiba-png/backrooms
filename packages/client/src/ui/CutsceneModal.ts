import * as THREE from 'three';
import { getLevelDefinition } from '@backrooms/shared';
import {
  createCeilingTexture,
  createCityBuildingTexture,
  createFloorTexture,
  createWallTexture,
} from '../world/ProceduralTextures';

export type CutsceneKind = 'intro' | 'ending';

/**
 * 来るとき（現実世界からLevel 0へのノークリップ到着）＆ 帰った時（Level 3999から現実世界への帰還）の
 * リアル3Dシネマティックカットシーン再生モーダル
 */
export class CutsceneModal {
  readonly root: HTMLDivElement;
  private readonly stageEl: HTMLDivElement;
  private readonly roughEl: HTMLCanvasElement;
  private readonly roughCtx: CanvasRenderingContext2D;
  private readonly fadeEl: HTMLDivElement;
  private readonly titleEl: HTMLDivElement;
  private readonly subtitleEl: HTMLDivElement;
  private readonly barFillEl: HTMLDivElement;
  private readonly skipBtn: HTMLButtonElement;

  private rafId: number | null = null;
  private active = false;
  private onFinishCb: (() => void) | null = null;
  private audioCtx: AudioContext | null = null;

  private renderer: THREE.WebGLRenderer | null = null;
  private resizeHandler: (() => void) | null = null;
  private disposables: Array<{ dispose: () => void }> = [];
  private noiseFrames: HTMLCanvasElement[] = [];
  private noiseFrameIdx = 0;
  private lastSubtitleText = '';
  private titleRenderedKey = '';
  private lastCameraFov = 62;

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.style.background = '#000000';
    this.root.style.zIndex = '160';
    this.root.style.padding = '0';
    this.root.innerHTML = `
      <div style="position:relative;width:100vw;height:100vh;background:#000;overflow:hidden;">
        <div data-cs-stage style="position:absolute;inset:0;width:100%;height:100%;"></div>
        <canvas data-cs-rough width="160" height="90" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;image-rendering:pixelated;opacity:0;mix-blend-mode:overlay;z-index:2;"></canvas>
        <div data-cs-fade style="position:absolute;inset:0;pointer-events:none;background:#000;opacity:1;z-index:2;"></div>
        <div style="position:absolute;top:0;left:0;right:0;height:6.5vh;background:linear-gradient(to bottom,rgba(0,0,0,0.92),rgba(0,0,0,0.65));pointer-events:none;z-index:3;"></div>
        <div style="position:absolute;bottom:0;left:0;right:0;height:14vh;background:linear-gradient(to top,rgba(0,0,0,0.94) 35%,rgba(0,0,0,0));pointer-events:none;z-index:3;"></div>
        <div data-cs-title style="position:fixed;top:42%;left:50%;transform:translate(-50%,-50%);text-align:center;pointer-events:none;z-index:4;opacity:0;transition:opacity 0.2s linear;width:90vw;"></div>
        <div data-cs-sub style="position:fixed;bottom:34px;left:50%;transform:translateX(-50%);max-width:86vw;color:#f8fafc;font-size:clamp(14px,2.2vw,20px);font-weight:600;text-align:center;letter-spacing:0.06em;text-shadow:0 2px 12px rgba(0,0,0,0.95),0 0 4px rgba(0,0,0,0.9);z-index:5;pointer-events:none;"></div>
        <div style="position:fixed;bottom:12px;left:50%;transform:translateX(-50%);width:min(420px,76vw);height:3px;background:rgba(255,255,255,0.18);border-radius:999px;overflow:hidden;z-index:5;pointer-events:none;">
          <div data-cs-bar style="height:100%;width:0%;background:linear-gradient(90deg,#fde047,#38bdf8);"></div>
        </div>
        <button type="button" class="btn btn-secondary btn-small" data-cs-skip style="position:fixed;top:14px;right:16px;z-index:6;background:rgba(15,23,42,0.72);border:1px solid rgba(255,255,255,0.28);backdrop-filter:blur(4px);">⏭ スキップ</button>
      </div>
    `;

    this.stageEl = this.root.querySelector('[data-cs-stage]')!;
    this.roughEl = this.root.querySelector('[data-cs-rough]')!;
    this.roughCtx = this.roughEl.getContext('2d')!;
    this.fadeEl = this.root.querySelector('[data-cs-fade]')!;
    this.titleEl = this.root.querySelector('[data-cs-title]')!;
    this.subtitleEl = this.root.querySelector('[data-cs-sub]')!;
    this.barFillEl = this.root.querySelector('[data-cs-bar]')!;
    this.skipBtn = this.root.querySelector('[data-cs-skip]')!;

    this.skipBtn.addEventListener('click', () => this.finish());
  }

  play(kind: CutsceneKind, onComplete: () => void): void {
    this.stop();
    this.active = true;
    this.onFinishCb = onComplete;
    this.root.classList.remove('hidden');
    this.titleEl.innerHTML = '';
    this.titleEl.style.opacity = '0';
    this.subtitleEl.textContent = '';
    this.lastSubtitleText = '';
    this.titleRenderedKey = '';
    this.lastCameraFov = 62;
    this.ensureNoiseFrames();

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    this.stageEl.innerHTML = '';
    this.stageEl.appendChild(renderer.domElement);
    this.renderer = renderer;

    const camera = new THREE.PerspectiveCamera(
      62,
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
      0.1,
      160,
    );

    this.resizeHandler = () => {
      if (!this.renderer) return;
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    window.addEventListener('resize', this.resizeHandler);

    const duration = kind === 'intro' ? 12.0 : 10.5;

    if (kind === 'intro') {
      const hallway = this.buildFrontroomsHallwayScene();
      const level0 = this.buildLevel0ArrivalScene();
      // 再生開始前に両シーンの全シェーダーを事前コンパイルしてシーン切替時のカクつきをゼロにする
      try {
        renderer.compile(hallway.scene, camera);
        renderer.compile(level0.scene, camera);
      } catch {
        // Ignore compile fallback
      }
      const startMs = performance.now();
      this.playCutsceneAudio(kind);

      const loop = (now: number) => {
        if (!this.active || !this.renderer) return;
        const t = (now - startMs) / 1000;
        const prog = Math.min(1, t / duration);
        this.barFillEl.style.width = `${(prog * 100).toFixed(1)}%`;

        this.updateIntroCameraAndScene(t, camera, hallway, level0);

        if (t < 4.35) {
          this.renderer.render(hallway.scene, camera);
        } else {
          this.renderer.render(level0.scene, camera);
        }

        if (t >= duration) {
          this.finish();
          return;
        }
        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    } else {
      this.roughEl.style.opacity = '0';
      const exitAtrium = this.buildLevel3999ExitScene();
      const frontrooms = this.buildFrontroomsCityScene();
      try {
        renderer.compile(exitAtrium.scene, camera);
        renderer.compile(frontrooms.scene, camera);
      } catch {
        // Ignore compile fallback
      }
      const startMs = performance.now();
      this.playCutsceneAudio(kind);

      const loop = (now: number) => {
        if (!this.active || !this.renderer) return;
        const t = (now - startMs) / 1000;
        const prog = Math.min(1, t / duration);
        this.barFillEl.style.width = `${(prog * 100).toFixed(1)}%`;

        this.updateEndingCameraAndScene(t, camera, exitAtrium, frontrooms);

        if (t < 3.2) {
          this.renderer.render(exitAtrium.scene, camera);
        } else {
          this.renderer.render(frontrooms.scene, camera);
        }

        if (t >= duration) {
          this.finish();
          return;
        }
        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    }
  }

  private finish(): void {
    const cb = this.onFinishCb;
    this.stop();
    this.root.classList.add('hidden');
    if (cb) cb();
  }

  stop(): void {
    this.active = false;
    this.onFinishCb = null;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.resizeHandler) {
      window.removeEventListener('resize', this.resizeHandler);
      this.resizeHandler = null;
    }
    for (const d of this.disposables) {
      try {
        d.dispose();
      } catch {
        // ignore disposal errors
      }
    }
    this.disposables.length = 0;
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.stageEl.innerHTML = '';
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }

  private track<T extends { dispose: () => void }>(obj: T): T {
    this.disposables.push(obj);
    return obj;
  }

  // =========================================================================
  // INTRO SCENE 1: 現実世界の夕暮れの建物廊下（リアルな建築ディテール）
  // =========================================================================
  private buildFrontroomsHallwayScene(): {
    scene: THREE.Scene;
    ceilingLights: THREE.PointLight[];
    windowGlow: THREE.MeshBasicMaterial;
  } {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#1d2536');
    scene.fog = new THREE.FogExp2('#242029', 0.032);

    const amb = new THREE.AmbientLight('#ffe8cc', 0.55);
    scene.add(amb);

    // 廊下寸法: 幅 4.2m, 高さ 3.3m, 奥行き 24m (z: +2 → -22)
    const hallW = 4.2;
    const hallH = 3.3;
    const hallLen = 24;

    const wallMat = this.track(new THREE.MeshStandardMaterial({ color: '#e7e2d8', roughness: 0.86 }));
    const lowerWallMat = this.track(new THREE.MeshStandardMaterial({ color: '#c9c1b4', roughness: 0.82 }));
    const baseboardMat = this.track(new THREE.MeshStandardMaterial({ color: '#3b2c22', roughness: 0.55 }));
    const floorMat = this.track(new THREE.MeshStandardMaterial({ color: '#6b4f3a', roughness: 0.36, metalness: 0.06 }));
    const ceilMat = this.track(new THREE.MeshStandardMaterial({ color: '#f1efe9', roughness: 0.9 }));
    const doorWoodMat = this.track(new THREE.MeshStandardMaterial({ color: '#5b3c27', roughness: 0.52 }));
    const frameMat = this.track(new THREE.MeshStandardMaterial({ color: '#2c221c', roughness: 0.5 }));
    const handleMat = this.track(new THREE.MeshStandardMaterial({ color: '#d4d4d8', roughness: 0.25, metalness: 0.85 }));

    // 床・天井
    const floor = new THREE.Mesh(this.track(new THREE.PlaneGeometry(hallW, hallLen)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -10);
    scene.add(floor);

    const ceil = new THREE.Mesh(this.track(new THREE.PlaneGeometry(hallW, hallLen)), ceilMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, hallH, -10);
    scene.add(ceil);

    // 左右の壁（腰壁＋上壁＋巾木＋廻り縁）
    for (const side of [-1, 1]) {
      const wx = side * (hallW / 2);
      const upper = new THREE.Mesh(this.track(new THREE.PlaneGeometry(hallLen, hallH * 0.68)), wallMat);
      upper.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      upper.position.set(wx, hallH * 0.66, -10);
      scene.add(upper);

      const lower = new THREE.Mesh(this.track(new THREE.PlaneGeometry(hallLen, hallH * 0.32)), lowerWallMat);
      lower.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      lower.position.set(wx, hallH * 0.16, -10);
      scene.add(lower);

      const base = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.08, 0.16, hallLen)), baseboardMat);
      base.position.set(wx - side * 0.03, 0.08, -10);
      scene.add(base);

      const trim = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.06, 0.05, hallLen)), baseboardMat);
      trim.position.set(wx - side * 0.02, hallH * 0.32, -10);
      scene.add(trim);
    }

    // 立体的な柱・扉・照明を一定間隔で配置
    const pillarGeo = this.track(new THREE.BoxGeometry(0.26, hallH, 0.32));
    const doorGeo = this.track(new THREE.BoxGeometry(0.08, 2.2, 1.05));
    const frameTopGeo = this.track(new THREE.BoxGeometry(0.14, 0.1, 1.2));
    const frameSideGeo = this.track(new THREE.BoxGeometry(0.14, 2.25, 0.09));
    const handleGeo = this.track(new THREE.BoxGeometry(0.12, 0.04, 0.14));
    const lampMat = this.track(new THREE.MeshBasicMaterial({ color: '#fff4d6' }));
    const lampGeo = this.track(new THREE.BoxGeometry(0.9, 0.06, 0.28));

    const ceilingLights: THREE.PointLight[] = [];
    for (let z = -1; z >= -19; z -= 4.5) {
      for (const side of [-1, 1]) {
        const px = side * (hallW / 2 - 0.1);
        const pillar = new THREE.Mesh(pillarGeo, wallMat);
        pillar.position.set(px, hallH / 2, z);
        scene.add(pillar);

        // 扉（柱と柱の間）
        const dz = z - 2.25;
        if (dz > -20) {
          const dx = side * (hallW / 2 - 0.03);
          const door = new THREE.Mesh(doorGeo, doorWoodMat);
          door.position.set(dx, 1.1, dz);
          scene.add(door);

          const fTop = new THREE.Mesh(frameTopGeo, frameMat);
          fTop.position.set(dx - side * 0.02, 2.24, dz);
          scene.add(fTop);

          const fL = new THREE.Mesh(frameSideGeo, frameMat);
          fL.position.set(dx - side * 0.02, 1.12, dz - 0.56);
          scene.add(fL);

          const fR = new THREE.Mesh(frameSideGeo, frameMat);
          fR.position.set(dx - side * 0.02, 1.12, dz + 0.56);
          scene.add(fR);

          const handle = new THREE.Mesh(handleGeo, handleMat);
          handle.position.set(dx - side * 0.06, 1.02, dz + 0.36);
          scene.add(handle);
        }
      }

      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(0, hallH - 0.04, z - 2.2);
      scene.add(lamp);

      const pl = new THREE.PointLight('#ffdca8', 1.7, 10, 1.8);
      pl.position.set(0, hallH - 0.25, z - 2.2);
      scene.add(pl);
      ceilingLights.push(pl);
    }

    // 奥の突き当たり：夕陽が差し込む大きな窓枠＋外のビルシルエット
    const endWallMat = wallMat;
    const endLeft = new THREE.Mesh(this.track(new THREE.BoxGeometry(1.0, hallH, 0.3)), endWallMat);
    endLeft.position.set(-1.6, hallH / 2, -21.5);
    scene.add(endLeft);
    const endRight = new THREE.Mesh(this.track(new THREE.BoxGeometry(1.0, hallH, 0.3)), endWallMat);
    endRight.position.set(1.6, hallH / 2, -21.5);
    scene.add(endRight);
    const endBottom = new THREE.Mesh(this.track(new THREE.BoxGeometry(2.2, 0.9, 0.3)), lowerWallMat);
    endBottom.position.set(0, 0.45, -21.5);
    scene.add(endBottom);
    const endTop = new THREE.Mesh(this.track(new THREE.BoxGeometry(2.2, 0.55, 0.3)), endWallMat);
    endTop.position.set(0, hallH - 0.275, -21.5);
    scene.add(endTop);

    // 窓の桟（クロスフレーム）
    const mullionV = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.06, 1.9, 0.12)), frameMat);
    mullionV.position.set(0, 1.85, -21.5);
    scene.add(mullionV);
    const mullionH = new THREE.Mesh(this.track(new THREE.BoxGeometry(2.2, 0.06, 0.12)), frameMat);
    mullionH.position.set(0, 1.95, -21.5);
    scene.add(mullionH);

    // 夕焼けの空と外のビル群
    const windowGlow = this.track(new THREE.MeshBasicMaterial({ color: '#f9a86c' }));
    const skyBackdrop = new THREE.Mesh(this.track(new THREE.PlaneGeometry(18, 12)), windowGlow);
    skyBackdrop.position.set(0, 3.0, -34);
    scene.add(skyBackdrop);

    const bldgMat = this.track(new THREE.MeshBasicMaterial({ color: '#3b2b3d' }));
    const bldgs: Array<[number, number, number, number]> = [
      [-5.2, 3.4, 2.2, -28],
      [-2.1, 4.6, 2.0, -30],
      [0.8, 3.8, 2.4, -29],
      [3.9, 5.1, 2.3, -31],
    ];
    for (const [bx, bh, bw, bz] of bldgs) {
      const bm = new THREE.Mesh(this.track(new THREE.BoxGeometry(bw, bh, 1.4)), bldgMat);
      bm.position.set(bx, bh / 2 - 0.8, bz);
      scene.add(bm);
    }

    const sunsetLight = new THREE.DirectionalLight('#ffae6b', 1.4);
    sunsetLight.position.set(0.5, 2.2, -25);
    scene.add(sunsetLight);

    return { scene, ceilingLights, windowGlow };
  }

  // =========================================================================
  // INTRO SCENE 2: ゲーム本編と完全に一致するリアルな3D Level 0（The Lobby）
  // =========================================================================
  private buildLevel0ArrivalScene(): {
    scene: THREE.Scene;
    flickerLights: THREE.PointLight[];
  } {
    const def0 = getLevelDefinition('0');
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#2d2814');
    scene.fog = new THREE.FogExp2('#3a3319', 0.052);

    const wallTex = this.track(createWallTexture(def0));
    wallTex.repeat.set(2, 1);
    const floorTex = this.track(createFloorTexture(def0));
    floorTex.repeat.set(16, 16);
    const ceilTex = this.track(createCeilingTexture(def0));
    ceilTex.repeat.set(16, 16);

    const wallMat = this.track(new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.92 }));
    const floorMat = this.track(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.96 }));
    const ceilMat = this.track(new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.9 }));
    const baseboardMat = this.track(new THREE.MeshStandardMaterial({ color: '#4d4121', roughness: 0.8 }));
    const fluorMat = this.track(new THREE.MeshBasicMaterial({ color: '#fefce8' }));

    const H = 3.5;
    const amb = new THREE.AmbientLight('#f2e39b', 0.52);
    scene.add(amb);

    // 広大な湿った黄色いカーペット床と天井
    const floor = new THREE.Mesh(this.track(new THREE.PlaneGeometry(64, 64)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const ceil = new THREE.Mesh(this.track(new THREE.PlaneGeometry(64, 64)), ceilMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = H;
    scene.add(ceil);

    // 建築的な壁・仕切り・アーチ開口部・太い角柱を配置し、どこまでも続くBackroomsの奥行きを演出
    const addWall = (x: number, z: number, w: number, d: number) => {
      const m = new THREE.Mesh(this.track(new THREE.BoxGeometry(w, H, d)), wallMat);
      m.position.set(x, H / 2, z);
      scene.add(m);
      const base = new THREE.Mesh(this.track(new THREE.BoxGeometry(w + 0.04, 0.14, d + 0.04)), baseboardMat);
      base.position.set(x, 0.07, z);
      scene.add(base);
    };

    // 左右の回廊仕切り壁（開口部あり）
    addWall(-6.5, -4, 0.45, 7);
    addWall(-6.5, -15, 0.45, 8);
    addWall(6.5, -6, 0.45, 9);
    addWall(6.5, -18, 0.45, 8);

    // 正面奥にずらして重なるパーティション壁（Backrooms特有の迷宮的奥行き）
    addWall(-3.2, -9.5, 4.2, 0.45);
    addWall(3.6, -13.5, 4.8, 0.45);
    addWall(-2.6, -21.0, 5.4, 0.45);
    addWall(4.2, -26.5, 5.0, 0.45);
    addWall(0, -32.0, 14.0, 0.5);

    // 頭上の垂れ壁（アーチ風の開口フレーム）
    const lintel1 = new THREE.Mesh(this.track(new THREE.BoxGeometry(13.0, 0.65, 0.45)), wallMat);
    lintel1.position.set(0, H - 0.325, -9.5);
    scene.add(lintel1);
    const lintel2 = new THREE.Mesh(this.track(new THREE.BoxGeometry(13.0, 0.65, 0.45)), wallMat);
    lintel2.position.set(0, H - 0.325, -18.5);
    scene.add(lintel2);

    // 規則的に並ぶ構造柱
    const pillars: Array<[number, number]> = [
      [-2.8, -3.5],
      [2.8, -3.5],
      [-2.8, -14.5],
      [2.8, -19.5],
      [-9.5, -8.0],
      [9.5, -11.0],
    ];
    for (const [px, pz] of pillars) {
      addWall(px, pz, 0.95, 0.95);
    }

    // 天井の蛍光灯パネル＋暖かい点光源
    const panelGeo = this.track(new THREE.PlaneGeometry(1.5, 0.72));
    const flickerLights: THREE.PointLight[] = [];
    for (let z = 1; z >= -27; z -= 5.2) {
      for (const x of [-4.4, 0, 4.4]) {
        const panel = new THREE.Mesh(panelGeo, fluorMat);
        panel.rotation.x = Math.PI / 2;
        panel.position.set(x, H - 0.02, z);
        scene.add(panel);
      }
      const pl = new THREE.PointLight('#fff3c4', 2.0, 14, 1.5);
      pl.position.set(0, H - 0.35, z);
      scene.add(pl);
      flickerLights.push(pl);
    }

    return { scene, flickerLights };
  }

  // =========================================================================
  // ENDING SCENE 1: Level 3999 の洗練されたガラス出口アトリウム
  // =========================================================================
  private buildLevel3999ExitScene(): { scene: THREE.Scene } {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c1020');
    scene.fog = new THREE.FogExp2('#11172b', 0.035);

    scene.add(new THREE.AmbientLight('#c7d2fe', 0.45));

    const floorMat = this.track(new THREE.MeshStandardMaterial({ color: '#1b2236', roughness: 0.22, metalness: 0.25 }));
    const wallMat = this.track(new THREE.MeshStandardMaterial({ color: '#1e263b', roughness: 0.72 }));
    const steelMat = this.track(new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.3, metalness: 0.75 }));
    const trimMat = this.track(new THREE.MeshBasicMaterial({ color: '#67e8f9' }));
    const lightPortalMat = this.track(new THREE.MeshBasicMaterial({ color: '#fffbeb' }));

    const floor = new THREE.Mesh(this.track(new THREE.PlaneGeometry(12, 26)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -9);
    scene.add(floor);

    const ceil = new THREE.Mesh(this.track(new THREE.PlaneGeometry(12, 26)), wallMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, 4.4, -9);
    scene.add(ceil);

    // 整然と並ぶ建築柱と控えめなネオンライン
    const colGeo = this.track(new THREE.BoxGeometry(0.6, 4.4, 0.6));
    const stripGeo = this.track(new THREE.BoxGeometry(0.05, 0.05, 22));
    for (const side of [-1, 1]) {
      for (let z = 0; z >= -16; z -= 4) {
        const col = new THREE.Mesh(colGeo, wallMat);
        col.position.set(side * 3.4, 2.2, z);
        scene.add(col);
      }
      const strip = new THREE.Mesh(stripGeo, trimMat);
      strip.position.set(side * 3.05, 4.1, -9);
      scene.add(strip);
    }

    // 突き当たりの背の高いガラス扉（朝の光が溢れ出している）
    const portal = new THREE.Mesh(this.track(new THREE.PlaneGeometry(3.4, 3.6)), lightPortalMat);
    portal.position.set(0, 1.8, -17.8);
    scene.add(portal);

    const frameTop = new THREE.Mesh(this.track(new THREE.BoxGeometry(3.8, 0.16, 0.25)), steelMat);
    frameTop.position.set(0, 3.62, -17.65);
    scene.add(frameTop);
    for (const sx of [-1.78, 1.78]) {
      const frameSide = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.18, 3.7, 0.25)), steelMat);
      frameSide.position.set(sx, 1.85, -17.65);
      scene.add(frameSide);
    }

    const portalLight = new THREE.PointLight('#fff4d2', 6.5, 24, 1.2);
    portalLight.position.set(0, 2.1, -16.2);
    scene.add(portalLight);

    return { scene };
  }

  // =========================================================================
  // ENDING SCENE 2: 現実世界（Frontrooms）の朝焼けの街並みとテラス
  // =========================================================================
  private buildFrontroomsCityScene(): {
    scene: THREE.Scene;
    clouds: THREE.Group;
  } {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#6ec1f5');
    scene.fog = new THREE.Fog('#b8e2fc', 28, 115);

    const hemi = new THREE.HemisphereLight('#d9f2ff', '#789b6e', 1.15);
    scene.add(hemi);
    const sunDir = new THREE.DirectionalLight('#fff2cc', 1.9);
    sunDir.position.set(28, 36, -55);
    scene.add(sunDir);

    // 太陽と柔らかな光輪
    const sunDisc = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(4.2, 24, 24)),
      this.track(new THREE.MeshBasicMaterial({ color: '#fffbeb' })),
    );
    sunDisc.position.set(24, 28, -90);
    scene.add(sunDisc);

    // 手前の清潔な屋上テラスとガラス手すり
    const terraceMat = this.track(new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.78 }));
    const concreteMat = this.track(new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.85 }));
    const railMat = this.track(new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.3, metalness: 0.6 }));
    const glassMat = this.track(
      new THREE.MeshStandardMaterial({
        color: '#e0f2fe',
        transparent: true,
        opacity: 0.34,
        roughness: 0.1,
        metalness: 0.2,
      }),
    );

    const terraceFloor = new THREE.Mesh(this.track(new THREE.BoxGeometry(16, 0.5, 10)), terraceMat);
    terraceFloor.position.set(0, -0.25, 0);
    scene.add(terraceFloor);

    const curb = new THREE.Mesh(this.track(new THREE.BoxGeometry(16, 0.25, 0.3)), concreteMat);
    curb.position.set(0, 0.125, -4.85);
    scene.add(curb);

    const glassPanel = new THREE.Mesh(this.track(new THREE.BoxGeometry(15.6, 0.95, 0.06)), glassMat);
    glassPanel.position.set(0, 0.72, -4.85);
    scene.add(glassPanel);

    const topRail = new THREE.Mesh(this.track(new THREE.BoxGeometry(15.8, 0.07, 0.1)), railMat);
    topRail.position.set(0, 1.22, -4.85);
    scene.add(topRail);

    for (let x = -7.5; x <= 7.5; x += 2.5) {
      const post = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.07, 1.1, 0.07)), railMat);
      post.position.set(x, 0.68, -4.85);
      scene.add(post);
    }

    // 下に広がる緑の公園と街並み
    const ground = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(240, 200)),
      this.track(new THREE.MeshStandardMaterial({ color: '#5c8d58', roughness: 0.95 })),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -10, -55);
    scene.add(ground);

    // 公園の並木（リアルな樹冠と幹）
    const trunkMat = this.track(new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.9 }));
    const leafMat = this.track(new THREE.MeshStandardMaterial({ color: '#3f7d44', roughness: 0.85 }));
    const trunkGeo = this.track(new THREE.CylinderGeometry(0.22, 0.3, 3.2, 8));
    const leafGeo = this.track(new THREE.DodecahedronGeometry(1.85, 1));
    for (let x = -28; x <= 28; x += 5.5) {
      const tz = -15 - (Math.abs(x * 7) % 6);
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.set(x, -8.4, tz);
      scene.add(trunk);
      const crown = new THREE.Mesh(leafGeo, leafMat);
      crown.position.set(x, -6.2, tz);
      crown.scale.set(1.1, 0.9, 1.1);
      scene.add(crown);
    }

    // リアルな高層・中層ビル群（窓テクスチャ＋屋上構造物付き）
    const bldgTex = this.track(createCityBuildingTexture());
    bldgTex.wrapS = THREE.RepeatWrapping;
    bldgTex.wrapT = THREE.RepeatWrapping;
    bldgTex.repeat.set(2, 4);

    const bldgPalette = ['#d8e2ec', '#cbd5e1', '#e2dfd7', '#b9cadb', '#d1d5db'];
    const roofUnitMat = this.track(new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.7 }));

    const layout: Array<[number, number, number, number, number]> = [
      [-34, -36, 9, 26, 9],
      [-23, -30, 8, 20, 8],
      [-14, -42, 10, 34, 10],
      [-5, -34, 7.5, 22, 7.5],
      [4, -46, 11, 38, 11],
      [14, -33, 8.5, 24, 8.5],
      [25, -40, 10, 31, 10],
      [36, -34, 9, 23, 9],
      [-28, -58, 12, 42, 12],
      [-10, -62, 13, 48, 12],
      [11, -60, 12, 44, 12],
      [29, -56, 11, 39, 11],
    ];
    layout.forEach(([bx, bz, bw, bh, bd], idx) => {
      const mat = this.track(
        new THREE.MeshStandardMaterial({
          map: bldgTex,
          color: bldgPalette[idx % bldgPalette.length],
          roughness: 0.62,
          metalness: 0.14,
        }),
      );
      const mesh = new THREE.Mesh(this.track(new THREE.BoxGeometry(bw, bh, bd)), mat);
      mesh.position.set(bx, -10 + bh / 2, bz);
      scene.add(mesh);

      // 屋上のペントハウス・塔屋でシルエットをリアルに
      const roofUnit = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(bw * 0.45, 2.2, bd * 0.45)),
        roofUnitMat,
      );
      roofUnit.position.set(bx, -10 + bh + 1.1, bz);
      scene.add(roofUnit);
    });

    // ゆっくり流れる白い雲
    const clouds = new THREE.Group();
    const cloudMat = this.track(
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.82 }),
    );
    const puffGeo = this.track(new THREE.SphereGeometry(3.8, 14, 12));
    const cloudSeeds: Array<[number, number, number, number]> = [
      [-28, 22, -72, 1.2],
      [-4, 26, -80, 1.45],
      [26, 20, -68, 1.1],
      [48, 25, -76, 1.3],
    ];
    for (const [cx, cy, cz, sc] of cloudSeeds) {
      const cg = new THREE.Group();
      for (const [ox, oy, oz, os] of [
        [0, 0, 0, 1.0],
        [3.2, -0.4, 0.4, 0.82],
        [-3.0, -0.5, -0.3, 0.78],
        [1.1, 1.1, -0.2, 0.72],
      ]) {
        const p = new THREE.Mesh(puffGeo, cloudMat);
        p.position.set(ox, oy, oz);
        p.scale.set(os * 1.3, os * 0.65, os * 0.9);
        cg.add(p);
      }
      cg.position.set(cx, cy, cz);
      cg.scale.setScalar(sc);
      clouds.add(cg);
    }
    scene.add(clouds);

    return { scene, clouds };
  }

  // =========================================================================
  // カメラ＆演出タイムライン（Intro）
  // 0.0-2.8s: 現実の廊下を歩く
  // 2.8-4.35s: 勢いよく落下＋画面を荒くする（低解像度ピクセル化＋粗ノイズ）
  // 4.35-6.2s: Level 0 の地面に倒れてしばらく動けない
  // 6.2-7.8s: ゆっくり立ち上がる
  // 7.8-10.8s: 見渡して探索へ歩き出す
  // 10.8-12.0s: ゆっくり暗転してゲーム開始
  // =========================================================================
  private ensureNoiseFrames(): void {
    if (this.noiseFrames.length > 0) return;
    const w = this.roughEl.width;
    const h = this.roughEl.height;
    for (let f = 0; f < 4; f++) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d')!;
      const img = ctx.createImageData(w, h);
      const buf = img.data;
      for (let i = 0; i < buf.length; i += 4) {
        const v = Math.random() > 0.5 ? 255 : 0;
        buf[i] = v;
        buf[i + 1] = v;
        buf[i + 2] = v;
        buf[i + 3] = Math.floor(140 + Math.random() * 115);
      }
      ctx.putImageData(img, 0, 0);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      for (let s = 0; s < 5; s++) {
        ctx.fillRect(0, Math.floor(Math.random() * h), w, 2 + Math.floor(Math.random() * 5));
      }
      this.noiseFrames.push(c);
    }
  }

  private setSubtitle(text: string): void {
    if (this.lastSubtitleText === text) return;
    this.lastSubtitleText = text;
    this.subtitleEl.textContent = text;
  }

  private drawRoughFallNoise(intensity: number): void {
    if (intensity <= 0.01) {
      if (this.roughEl.style.opacity !== '0') {
        this.roughEl.style.opacity = '0';
      }
      return;
    }
    this.noiseFrameIdx = (this.noiseFrameIdx + 1) % this.noiseFrames.length;
    this.roughCtx.drawImage(this.noiseFrames[this.noiseFrameIdx], 0, 0);
    this.roughEl.style.opacity = String(Math.min(0.82, intensity).toFixed(3));
  }

  private updateIntroCameraAndScene(
    t: number,
    camera: THREE.PerspectiveCamera,
    hallway: { scene: THREE.Scene; ceilingLights: THREE.PointLight[]; windowGlow: THREE.MeshBasicMaterial },
    level0: { scene: THREE.Scene; flickerLights: THREE.PointLight[] },
  ): void {
    const smoothstep = (a: number, b: number, x: number) => {
      const v = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return v * v * (3 - 2 * v);
    };

    if (t < 4.35) {
      // Act 1 (0.0 - 2.8s): 現実世界の夕暮れの廊下を歩く
      // Act 2 (2.8 - 4.35s): 勢いよく落下（No-Clip）＋ 粗ノイズ演出（setPixelRatio不使用でラグゼロ！）
      if (t < 1.6) {
        this.setSubtitle('いつもの帰り道。夕陽の差し込む、静かな廊下。');
      } else if (t < 2.8) {
        this.setSubtitle('……何かおかしい。足元の床が……');
      } else {
        this.setSubtitle('っ！？ 落ちるッ——！！');
      }

      const fallT = Math.max(0, (t - 2.8) / 1.55); // 0 -> 1
      const fallAccel = fallT * fallT * fallT; // 重力加速で一気に勢いよく落ちる！
      const walkZ = -1.2 - Math.min(t, 3.0) * 2.15;
      const stepBob = t < 2.8 ? Math.sin(t * 10.5) * 0.045 : 0;

      // 落下中はカメラが激しく揺れながら急降下＋広角スピード感（FOV 62 -> 94）
      const shake = fallT > 0 ? 0.06 + fallT * 0.24 : 0;
      const sx = (Math.random() - 0.5) * shake;
      const sy = (Math.random() - 0.5) * shake;

      const nextFov = 62 + fallT * fallT * 32;
      if (Math.abs(nextFov - this.lastCameraFov) > 0.05) {
        this.lastCameraFov = nextFov;
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }

      camera.position.set(
        Math.sin(t * 2.2) * 0.04 + sx,
        1.65 + stepBob - fallAccel * 26.0 + sy,
        walkZ - fallT * 1.4,
      );
      camera.rotation.order = 'YXZ';
      camera.rotation.y = Math.sin(t * 0.9) * 0.03 + fallT * 0.35;
      camera.rotation.x = -fallT * 1.15;
      camera.rotation.z = fallT * 0.42 * Math.sin(fallT * 9.0);

      // 落下中はキャッシュ済み粗ノイズオーバーレイのみ重ねる（WebGLバッファ再確保ゼロで完全60FPS！）
      this.drawRoughFallNoise(fallT > 0.02 ? 0.25 + fallT * 0.65 : 0);

      // 2.55s付近で照明が一度瞬き、落下とともに暗くなる
      const dip = t > 2.55 && t < 2.8 ? 0.25 : 1.0 - fallT * 0.9;
      for (const pl of hallway.ceilingLights) {
        pl.intensity = 1.7 * Math.max(0.05, dip);
      }

      const fadeIn = 1 - smoothstep(0.0, 0.65, t);
      const fadeOut = smoothstep(3.85, 4.32, t);
      this.fadeEl.style.background = '#000000';
      this.fadeEl.style.opacity = String(Math.max(fadeIn, fadeOut).toFixed(3));
      this.titleEl.style.opacity = '0';
    } else {
      // Act 3 (4.35 - 12.0s)
      const lt = t - 4.35; // 0.0 -> 7.65s
      this.drawRoughFallNoise(lt < 0.2 ? (1 - lt / 0.2) * 0.35 : 0);

      if (Math.abs(62 - this.lastCameraFov) > 0.05) {
        this.lastCameraFov = 62;
        camera.fov = 62;
        camera.updateProjectionMatrix();
      }

      if (lt < 1.85) {
        this.setSubtitle('……っ、痛っ……！ 湿ったカーペットの匂い……');
      } else if (lt < 3.55) {
        this.setSubtitle('ゆっくりと立ち上がる。……ここは、どこだ？');
      } else if (lt < 6.2) {
        this.setSubtitle('どこまでも続く黄色い壁と蛍光灯……「Backrooms」に入ってしまった。');
      } else {
        this.setSubtitle('出口を探して、進もう。');
      }

      // 着地衝撃の微振動 (lt: 0 -> 0.35s)
      const impact = Math.max(0, 1 - lt / 0.35);
      const impX = (Math.random() - 0.5) * 0.16 * impact;
      const impY = (Math.random() - 0.5) * 0.12 * impact;

      // 地面に倒れている (0 - 1.85s) -> ゆっくり立ち上がる (1.85 - 3.45s) -> 探索して歩く (3.45 - 7.65s)
      const standP = smoothstep(1.85, 3.45, lt);
      const exploreP = smoothstep(3.6, 7.65, lt);
      const breathBob = lt < 1.85 ? Math.sin(lt * 3.8) * 0.015 : 0;
      const walkBob = exploreP > 0 ? Math.sin((lt - 3.6) * 8.2) * 0.045 * Math.min(1, exploreP * 4) : 0;

      // 立ち上がり途中のわずかなふらつき
      const standWobble = Math.sin(standP * Math.PI) * 0.08;

      const camY = 0.22 + standP * (1.65 - 0.22) + breathBob + walkBob + impY;
      const camX = Math.sin(exploreP * Math.PI * 0.85) * 0.65 + standWobble + impX;
      const camZ = 1.6 - exploreP * 6.8;

      // 倒れている時は頭が横に傾き (roll = 0.66)、立ち上がると水平へ戻る
      const roll = (1 - standP) * 0.66 - standWobble * 0.6;

      // 探索時の見渡し（左→右→正面奥の通路へ視線を向ける）
      const lookAround =
        lt < 1.85
          ? 0.22
          : lt < 3.45
            ? 0.22 * (1 - standP) + 0.35 * standP
            : Math.sin(((lt - 3.45) / 4.2) * Math.PI * 1.35) * 0.36 * (1 - smoothstep(5.5, 7.2, lt));
      const pitch = (1 - standP) * 0.14 - 0.02 + Math.sin(standP * Math.PI) * -0.18;

      camera.position.set(camX, camY, camZ);
      camera.rotation.order = 'YXZ';
      camera.rotation.y = lookAround;
      camera.rotation.x = pitch;
      camera.rotation.z = roll;

      // 蛍光灯のリアルな微細ゆらぎ
      level0.flickerLights.forEach((pl, i) => {
        pl.intensity = 1.95 + Math.sin(t * 28 + i * 2.1) * 0.06;
      });

      // タイトル演出（立ち上がって探索を始めるタイミング：innerHTMLは1回だけ設定）
      if (lt >= 3.7 && lt <= 6.2) {
        const alpha = Math.min(smoothstep(3.7, 4.3, lt), 1 - smoothstep(5.5, 6.2, lt));
        if (this.titleRenderedKey !== 'intro') {
          this.titleRenderedKey = 'intro';
          this.titleEl.innerHTML = `
            <div style="font-size:clamp(12px,1.5vw,15px);letter-spacing:0.35em;color:#fde047;margin-bottom:6px;text-shadow:0 2px 10px rgba(0,0,0,0.9);">ENTERED</div>
            <div style="font-size:clamp(26px,4.5vw,44px);font-weight:800;letter-spacing:0.18em;color:#fef9c3;text-shadow:0 4px 24px rgba(0,0,0,0.95);">LEVEL 0 — THE LOBBY</div>
          `;
        }
        this.titleEl.style.opacity = alpha.toFixed(3);
      } else {
        this.titleEl.style.opacity = '0';
      }

      // 着地直後の目を開けるフェードイン ＆ 探索しながらゆっくり暗転してゲーム本編へ
      const openEyes = 1 - smoothstep(0.05, 0.95, lt);
      const toGame = smoothstep(6.45, 7.6, lt);
      this.fadeEl.style.background = '#000000';
      this.fadeEl.style.opacity = String(Math.max(openEyes, toGame).toFixed(3));
    }
  }

  // =========================================================================
  // カメラ＆演出タイムライン（Ending）
  // =========================================================================
  private updateEndingCameraAndScene(
    t: number,
    camera: THREE.PerspectiveCamera,
    _exitAtrium: { scene: THREE.Scene },
    frontrooms: { scene: THREE.Scene; clouds: THREE.Group },
  ): void {
    const smoothstep = (a: number, b: number, x: number) => {
      const v = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return v * v * (3 - 2 * v);
    };

    if (t < 3.2) {
      this.subtitleEl.textContent =
        t < 1.7
          ? 'Level 3999 の出口。ガラス扉の向こうから、朝の光が溢れている。'
          : '一歩、踏み出す……！';

      const p = smoothstep(0, 3.2, t);
      camera.position.set(0, 1.65 + Math.sin(t * 9.0) * 0.035, -3.5 - p * 12.8);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(0.02, 0, 0);

      const fadeIn = 1 - smoothstep(0, 0.5, t);
      const whiteOut = smoothstep(2.15, 3.15, t);
      if (whiteOut > 0.01) {
        this.fadeEl.style.background = '#ffffff';
        this.fadeEl.style.opacity = whiteOut.toFixed(3);
      } else {
        this.fadeEl.style.background = '#000000';
        this.fadeEl.style.opacity = fadeIn.toFixed(3);
      }
      this.titleEl.style.opacity = '0';
    } else {
      const et = t - 3.2; // 0.0 -> 7.3s
      if (et < 2.8) {
        this.subtitleEl.textContent = '澄んだ青い空、暖かい朝の風……本当に、帰ってきたんだ。';
      } else {
        this.subtitleEl.textContent = 'おかえりなさい。長い脱出の旅は、ここで終わり。';
      }

      const walkP = smoothstep(0, 3.4, et);
      const lookUpP = smoothstep(1.2, 6.2, et);
      camera.position.set(0, 1.72, 1.8 - walkP * 4.4);
      camera.rotation.order = 'YXZ';
      camera.rotation.x = -0.06 + lookUpP * 0.24;
      camera.rotation.y = Math.sin(et * 0.35) * 0.08;
      camera.rotation.z = 0;

      frontrooms.clouds.position.x = et * 0.65;

      // 白い光からゆっくり現実世界が現れる
      const fromWhite = 1 - smoothstep(0, 1.35, et);
      const endFade = smoothstep(6.4, 7.3, et);
      if (endFade > 0.01) {
        this.fadeEl.style.background = '#000000';
        this.fadeEl.style.opacity = endFade.toFixed(3);
      } else {
        this.fadeEl.style.background = '#ffffff';
        this.fadeEl.style.opacity = fromWhite.toFixed(3);
      }

      if (et >= 3.0) {
        const titleAlpha = Math.min(smoothstep(3.0, 4.0, et), 1 - smoothstep(6.2, 7.1, et));
        this.titleEl.innerHTML = `
          <div style="font-size:clamp(28px,4.8vw,48px);font-weight:800;letter-spacing:0.2em;color:#ffffff;text-shadow:0 4px 28px rgba(15,23,42,0.75);">WELCOME BACK</div>
          <div style="font-size:clamp(13px,1.8vw,18px);letter-spacing:0.22em;color:#fef08a;margin-top:8px;text-shadow:0 2px 12px rgba(15,23,42,0.85);">— 現実世界へ帰還 —</div>
        `;
        this.titleEl.style.opacity = titleAlpha.toFixed(3);
      } else {
        this.titleEl.style.opacity = '0';
      }
    }
  }

  // =========================================================================
  // 立体感と没入感のあるシネマティック音響（Web Audio）
  // =========================================================================
  private playCutsceneAudio(kind: CutsceneKind): void {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.audioCtx = ctx;
      const now = ctx.currentTime;

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.85, now);
      master.connect(ctx.destination);

      // ノイズバッファ生成（足音・風・着地音用）
      const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const playStep = (time: number, gainPeak: number, freq: number) => {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        const filt = ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(freq, time);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(gainPeak, time + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
        src.connect(filt).connect(g).connect(master);
        src.start(time);
        src.stop(time + 0.16);
      };

      if (kind === 'intro') {
        // 1. 廊下を歩く穏やかな足音 (0.3s - 2.6s)
        for (let s = 0.35; s <= 2.6; s += 0.56) {
          playStep(now + s, 0.12, 260);
        }

        // 2. 勢いよく落下：急降下サブベース＋激しい風切り音＋荒いノイズ (2.8s - 4.35s)
        const dropOsc = ctx.createOscillator();
        const dropGain = ctx.createGain();
        dropOsc.type = 'sine';
        dropOsc.frequency.setValueAtTime(160, now + 2.8);
        dropOsc.frequency.exponentialRampToValueAtTime(32, now + 4.32);
        dropGain.gain.setValueAtTime(0.0001, now + 2.8);
        dropGain.gain.linearRampToValueAtTime(0.28, now + 3.15);
        dropGain.gain.exponentialRampToValueAtTime(0.001, now + 4.38);
        dropOsc.connect(dropGain).connect(master);
        dropOsc.start(now + 2.8);
        dropOsc.stop(now + 4.4);

        const wind = ctx.createBufferSource();
        wind.buffer = noiseBuf;
        wind.loop = true;
        const windFilt = ctx.createBiquadFilter();
        windFilt.type = 'bandpass';
        windFilt.Q.setValueAtTime(1.1, now + 2.8);
        windFilt.frequency.setValueAtTime(320, now + 2.8);
        windFilt.frequency.exponentialRampToValueAtTime(1700, now + 4.0);
        windFilt.frequency.exponentialRampToValueAtTime(220, now + 4.35);
        const windGain = ctx.createGain();
        windGain.gain.setValueAtTime(0.0001, now + 2.8);
        windGain.gain.linearRampToValueAtTime(0.24, now + 3.6);
        windGain.gain.exponentialRampToValueAtTime(0.0001, now + 4.38);
        wind.connect(windFilt).connect(windGain).connect(master);
        wind.start(now + 2.8);
        wind.stop(now + 4.4);

        // 3. 地面にドスン！と倒れる重たい着地衝撃音 (4.35s)
        playStep(now + 4.35, 0.55, 130);
        const thudOsc = ctx.createOscillator();
        const thudGain = ctx.createGain();
        thudOsc.type = 'sine';
        thudOsc.frequency.setValueAtTime(88, now + 4.35);
        thudOsc.frequency.exponentialRampToValueAtTime(28, now + 4.72);
        thudGain.gain.setValueAtTime(0.38, now + 4.35);
        thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 4.75);
        thudOsc.connect(thudGain).connect(master);
        thudOsc.start(now + 4.35);
        thudOsc.stop(now + 4.78);

        // 4. 起き上がる時の衣擦れ・手をつく音 (6.2s - 7.3s)
        playStep(now + 6.25, 0.14, 420);
        playStep(now + 7.1, 0.12, 300);

        // 5. 立ち上がって探索へ歩き出す足音 (8.1s - 11.2s)
        for (let s = 8.1; s <= 11.2; s += 0.62) {
          playStep(now + s, 0.13, 210);
        }

        // 6. リアルで繊細な蛍光灯ハム (60Hz + 120Hz, 4.5s - 12.0s)
        for (const [hz, vol] of [
          [60, 0.032],
          [120, 0.018],
        ]) {
          const hum = ctx.createOscillator();
          const hg = ctx.createGain();
          hum.type = 'sine';
          hum.frequency.setValueAtTime(hz, now + 4.5);
          hg.gain.setValueAtTime(0.0001, now + 4.5);
          hg.gain.linearRampToValueAtTime(vol, now + 5.8);
          hg.gain.linearRampToValueAtTime(vol * 0.85, now + 10.9);
          hg.gain.linearRampToValueAtTime(0.0001, now + 11.95);
          hum.connect(hg).connect(master);
          hum.start(now + 4.5);
          hum.stop(now + 12.0);
        }

        // 7. 立ち上がって世界を見渡す瞬間に広がる「入ってきた！」シネマティック和音 (Dm9, 6.4s - 12.0s)
        const padNotes = [146.83, 220.0, 261.63, 329.63, 440.0];
        padNotes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const lp = ctx.createBiquadFilter();
          const g = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + 6.4 + idx * 0.25);
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(920, now + 6.4);
          g.gain.setValueAtTime(0.0001, now + 6.4 + idx * 0.25);
          g.gain.linearRampToValueAtTime(0.045, now + 8.4 + idx * 0.2);
          g.gain.linearRampToValueAtTime(0.0001, now + 11.95);
          osc.connect(lp).connect(g).connect(master);
          osc.start(now + 6.4 + idx * 0.25);
          osc.stop(now + 12.0);
        });
      } else {
        // ENDING AUDIO
        // 1. ガラス出口へ歩み寄る静かな足音 (0.3s - 2.4s)
        for (let s = 0.35; s <= 2.4; s += 0.62) {
          playStep(now + s, 0.1, 320);
        }

        // 2. 光が満ちるシマー＆感動的なコード進行 (Fmaj7 -> Cmaj9)
        const chord1 = [174.61, 220.0, 261.63, 329.63]; // Fmaj7
        chord1.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + 2.0 + idx * 0.18);
          g.gain.setValueAtTime(0.0001, now + 2.0 + idx * 0.18);
          g.gain.linearRampToValueAtTime(0.045, now + 3.2 + idx * 0.15);
          g.gain.linearRampToValueAtTime(0.0001, now + 6.4);
          osc.connect(g).connect(master);
          osc.start(now + 2.0 + idx * 0.18);
          osc.stop(now + 6.5);
        });

        const chord2 = [130.81, 196.0, 246.94, 293.66, 392.0, 523.25]; // Cmaj9
        chord2.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = idx < 2 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(freq, now + 4.8 + idx * 0.16);
          g.gain.setValueAtTime(0.0001, now + 4.8 + idx * 0.16);
          g.gain.linearRampToValueAtTime(idx < 2 ? 0.036 : 0.042, now + 6.3 + idx * 0.14);
          g.gain.linearRampToValueAtTime(0.0001, now + 10.4);
          osc.connect(g).connect(master);
          osc.start(now + 4.8 + idx * 0.16);
          osc.stop(now + 10.5);
        });

        // 3. 現実世界の爽やかな朝の風 (3.2s - 10.4s)
        const breeze = ctx.createBufferSource();
        breeze.buffer = noiseBuf;
        breeze.loop = true;
        const bFilt = ctx.createBiquadFilter();
        bFilt.type = 'bandpass';
        bFilt.frequency.setValueAtTime(620, now + 3.2);
        bFilt.Q.setValueAtTime(0.9, now + 3.2);
        const bGain = ctx.createGain();
        bGain.gain.setValueAtTime(0.0001, now + 3.2);
        bGain.gain.linearRampToValueAtTime(0.032, now + 4.6);
        bGain.gain.linearRampToValueAtTime(0.0001, now + 10.4);
        breeze.connect(bFilt).connect(bGain).connect(master);
        breeze.start(now + 3.2);
        breeze.stop(now + 10.5);

        // 4. 遠くの小鳥のさえずり (5.2s, 7.1s)
        for (const tBird of [5.2, 7.1]) {
          const bird = ctx.createOscillator();
          const bg = ctx.createGain();
          bird.type = 'sine';
          bird.frequency.setValueAtTime(2400, now + tBird);
          bird.frequency.exponentialRampToValueAtTime(3400, now + tBird + 0.09);
          bird.frequency.exponentialRampToValueAtTime(2650, now + tBird + 0.19);
          bg.gain.setValueAtTime(0.0001, now + tBird);
          bg.gain.linearRampToValueAtTime(0.022, now + tBird + 0.04);
          bg.gain.exponentialRampToValueAtTime(0.0001, now + tBird + 0.22);
          bird.connect(bg).connect(master);
          bird.start(now + tBird);
          bird.stop(now + tBird + 0.24);
        }
      }
    } catch {
      // Audio autoplay blocked or unavailable
    }
  }
}
