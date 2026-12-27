import {
  getLevelDefinition,
  type ItemTypeId,
  type LevelDefinition,
  type LevelId,
} from '@backrooms/shared';
import * as THREE from 'three';
import { getCoinSpriteTexture, getItemSpriteTexture } from '../inventory/ItemArt';
import {
  createCeilingTexture,
  createFloorTexture,
  createWallNoteTexture,
  createWallTexture,
} from './ProceduralTextures';

export interface WorldPickup {
  id: string;
  kind: 'item' | 'coin';
  typeId?: ItemTypeId;
  position: THREE.Vector3;
  sprite: THREE.Sprite;
  baseY: number;
  phase: number;
}

export interface WallNoteData {
  id: string;
  levelId: string;
  text: string;
  pos: [number, number, number];
  normal: [number, number, number];
}

interface MountedWallNote {
  data: WallNoteData;
  mesh: THREE.Mesh;
}

export const CELL_SIZE = 4;
export const WALL_HEIGHT = 3.4;

const WALL_NOTES_STORAGE_KEY = 'backrooms_wall_notes_v1';

export class LevelManager {
  readonly root = new THREE.Group();
  readonly wallMeshes: THREE.Mesh[] = [];
  pickups: WorldPickup[] = [];

  private readonly scene: THREE.Scene;
  private currentLevel: LevelId | null = null;
  private currentDef: LevelDefinition | null = null;
  private grid: number[][] = [];
  private gridSize = 11;
  private spawnPos = new THREE.Vector3(CELL_SIZE, 1.6, CELL_SIZE);
  private exitPos = new THREE.Vector3(CELL_SIZE * 9, 1.6, CELL_SIZE * 9);
  private exitPortalMesh: THREE.Mesh | null = null;
  private mountedNotes: MountedWallNote[] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.root.name = 'level-root';
    scene.add(this.root);
  }

  get levelId(): LevelId | null {
    return this.currentLevel;
  }

  get definition(): LevelDefinition | null {
    return this.currentDef;
  }

  getSpawnPosition(): THREE.Vector3 {
    return this.spawnPos.clone();
  }

  getExitPosition(): THREE.Vector3 {
    return this.exitPos.clone();
  }

  getMazeGrid(): number[][] {
    return this.grid;
  }

  getGridSize(): number {
    return this.gridSize;
  }

  load(levelId: LevelId, seedOffset = 0): void {
    this.clear();
    const def = getLevelDefinition(levelId);
    this.currentLevel = levelId;
    this.currentDef = def;

    this.scene.background = new THREE.Color(def.fogColor);
    this.scene.fog = new THREE.FogExp2(def.fogColor, def.fogDensity);

    const hemi = new THREE.HemisphereLight(def.lightColor, def.floorColor, def.ambientIntensity);
    this.root.add(hemi);

    this.gridSize = def.mazeSize % 2 === 0 ? def.mazeSize + 1 : def.mazeSize;
    this.grid = this.generateBraidedMaze(this.gridSize, this.hashString(`${levelId}_${seedOffset}`));

    const totalSize = this.gridSize * CELL_SIZE;

    const wallTex = createWallTexture(def);
    const floorTex = createFloorTexture(def);
    floorTex.repeat.set(this.gridSize, this.gridSize);
    const ceilingTex = createCeilingTexture(def);
    ceilingTex.repeat.set(this.gridSize, this.gridSize);
    this.disposables.push(wallTex, floorTex, ceilingTex);

    const planeGeo = new THREE.PlaneGeometry(totalSize, totalSize);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: def.id === 'level-37' ? 0.3 : 0.9,
      metalness: def.id === 'level-37' ? 0.25 : 0.05,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      map: ceilingTex,
      roughness: 0.85,
      metalness: 0.05,
    });
    this.disposables.push(planeGeo, floorMat, ceilingMat);

    const floor = new THREE.Mesh(planeGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(totalSize / 2 - CELL_SIZE / 2, 0, totalSize / 2 - CELL_SIZE / 2);
    this.root.add(floor);

    const ceiling = new THREE.Mesh(planeGeo, ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(totalSize / 2 - CELL_SIZE / 2, WALL_HEIGHT, totalSize / 2 - CELL_SIZE / 2);
    this.root.add(ceiling);

    const wallGeo = new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT, CELL_SIZE);
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.85,
      metalness: 0.05,
    });
    this.disposables.push(wallGeo, wallMat);

    const openCells: Array<{ gx: number; gz: number }> = [];

    for (let gz = 0; gz < this.gridSize; gz++) {
      for (let gx = 0; gx < this.gridSize; gx++) {
        if (this.grid[gz][gx] === 1) {
          const wall = new THREE.Mesh(wallGeo, wallMat);
          wall.position.set(gx * CELL_SIZE, WALL_HEIGHT / 2, gz * CELL_SIZE);
          this.root.add(wall);
          this.wallMeshes.push(wall);
        } else {
          openCells.push({ gx, gz });
        }
      }
    }

    this.spawnPos.set(1 * CELL_SIZE, 1.6, 1 * CELL_SIZE);

    let bestCell = openCells[openCells.length - 1] ?? { gx: this.gridSize - 2, gz: this.gridSize - 2 };
    let bestDist = -1;
    for (const c of openCells) {
      const d = Math.hypot(c.gx - 1, c.gz - 1);
      if (d > bestDist) {
        bestDist = d;
        bestCell = c;
      }
    }
    this.exitPos.set(bestCell.gx * CELL_SIZE, 1.5, bestCell.gz * CELL_SIZE);

    // Exit portal
    const doorGeo = new THREE.BoxGeometry(1.5, 2.7, 0.25);
    const doorColor = def.isGoal ? 0x67e8f9 : 0x4ade80;
    const doorMat = new THREE.MeshStandardMaterial({
      color: doorColor,
      emissive: doorColor,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    this.disposables.push(doorGeo, doorMat);
    const door = new THREE.Mesh(doorGeo, doorMat);
    door.position.set(this.exitPos.x, 1.35, this.exitPos.z);
    this.root.add(door);
    this.exitPortalMesh = door;

    const exitLight = new THREE.PointLight(doorColor, 2.5, 14);
    exitLight.position.set(this.exitPos.x, 2.2, this.exitPos.z);
    this.root.add(exitLight);

    // Safe level special ambient sanctuary pillars / glowing beacons
    if (def.isSafeLevel) {
      const beaconGeo = new THREE.CylinderGeometry(0.18, 0.26, 1.1, 10);
      const beaconColor = def.id === 'level-37' ? 0x38bdf8 : def.id === 'level-974' ? 0xf472b6 : 0xfef08a;
      const beaconMat = new THREE.MeshStandardMaterial({
        color: beaconColor,
        emissive: beaconColor,
        emissiveIntensity: 0.65,
      });
      this.disposables.push(beaconGeo, beaconMat);

      for (let i = 0; i < Math.min(4, openCells.length); i++) {
        const c = openCells[Math.floor(((i + 1) * openCells.length) / 5)];
        if (!c || (c.gx === 1 && c.gz === 1)) continue;
        const pillar = new THREE.Mesh(beaconGeo, beaconMat);
        pillar.position.set(c.gx * CELL_SIZE, 0.55, c.gz * CELL_SIZE);
        this.root.add(pillar);
      }
    }

    // Sparse ceiling lights
    if (def.pattern !== 'void') {
      const lightStep = def.isSafeLevel ? 3 : 4;
      for (let gz = 1; gz < this.gridSize - 1; gz += lightStep) {
        for (let gx = 1; gx < this.gridSize - 1; gx += lightStep) {
          if (this.grid[gz][gx] === 0) {
            const pt = new THREE.PointLight(def.lightColor, def.isSafeLevel ? 1.15 : 0.9, 13);
            pt.position.set(gx * CELL_SIZE, WALL_HEIGHT - 0.35, gz * CELL_SIZE);
            this.root.add(pt);
          }
        }
      }
    }

    // Spawn 2D item pickups & Crane Game Coins along corridors
    this.spawnWorldPickups(openCells, bestCell, def);

    // Restore persisted wall notes
    this.restoreWallNotes(levelId);
  }

  update(dt: number, elapsed: number): void {
    for (const p of this.pickups) {
      p.sprite.position.y = p.baseY + Math.sin(elapsed * 2.8 + p.phase) * 0.13;
    }
    if (this.exitPortalMesh) {
      this.exitPortalMesh.rotation.y += dt * 0.7;
    }
  }

  checkPickup(playerPos: THREE.Vector3, radius = 1.6): WorldPickup | null {
    for (const p of this.pickups) {
      const dx = playerPos.x - p.position.x;
      const dz = playerPos.z - p.position.z;
      if (dx * dx + dz * dz <= radius * radius) {
        return p;
      }
    }
    return null;
  }

  removePickup(pickupId: string): void {
    const idx = this.pickups.findIndex((p) => p.id === pickupId);
    if (idx === -1) return;
    const [p] = this.pickups.splice(idx, 1);
    this.root.remove(p.sprite);
    p.sprite.material.dispose();
  }

  isNearExit(playerPos: THREE.Vector3, radius = 1.85): boolean {
    const dx = playerPos.x - this.exitPos.x;
    const dz = playerPos.z - this.exitPos.z;
    return dx * dx + dz * dz <= radius * radius;
  }

  resolveCollision(pos: THREE.Vector3, radius = 0.48): void {
    const minGx = Math.max(0, Math.floor((pos.x - radius) / CELL_SIZE + 0.5) - 1);
    const maxGx = Math.min(this.gridSize - 1, Math.floor((pos.x + radius) / CELL_SIZE + 0.5) + 1);
    const minGz = Math.max(0, Math.floor((pos.z - radius) / CELL_SIZE + 0.5) - 1);
    const maxGz = Math.min(this.gridSize - 1, Math.floor((pos.z + radius) / CELL_SIZE + 0.5) + 1);

    const half = CELL_SIZE / 2;

    for (let gz = minGz; gz <= maxGz; gz++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        if (this.grid[gz]?.[gx] !== 1) continue;
        const cx = gx * CELL_SIZE;
        const cz = gz * CELL_SIZE;
        const nearestX = Math.max(cx - half, Math.min(pos.x, cx + half));
        const nearestZ = Math.max(cz - half, Math.min(pos.z, cz + half));
        const dx = pos.x - nearestX;
        const dz = pos.z - nearestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const overlap = radius - dist;
            pos.x += (dx / dist) * overlap;
            pos.z += (dz / dist) * overlap;
          } else {
            pos.x += radius;
          }
        }
      }
    }
  }

  isWalkableGrid(gx: number, gz: number): boolean {
    if (gx < 0 || gz < 0 || gx >= this.gridSize || gz >= this.gridSize) return false;
    return this.grid[gz][gx] === 0;
  }

  worldToGrid(x: number, z: number): { gx: number; gz: number } {
    return {
      gx: Math.round(x / CELL_SIZE),
      gz: Math.round(z / CELL_SIZE),
    };
  }

  gridToWorld(gx: number, gz: number, y = 0): THREE.Vector3 {
    return new THREE.Vector3(gx * CELL_SIZE, y, gz * CELL_SIZE);
  }

  hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3): boolean {
    const dir = new THREE.Vector3().subVectors(to, from);
    const dist = dir.length();
    if (dist < 0.01) return true;
    const steps = Math.ceil(dist / 0.6);
    const stepVec = dir.divideScalar(steps);
    const probe = from.clone();
    for (let i = 1; i < steps; i++) {
      probe.add(stepVec);
      const { gx, gz } = this.worldToGrid(probe.x, probe.z);
      if (!this.isWalkableGrid(gx, gz)) {
        return false;
      }
    }
    return true;
  }

  getRandomWalkableCells(count: number, minDistFromSpawn = 4): Array<{ gx: number; gz: number }> {
    const candidates: Array<{ gx: number; gz: number }> = [];
    for (let gz = 1; gz < this.gridSize - 1; gz++) {
      for (let gx = 1; gx < this.gridSize - 1; gx++) {
        if (this.grid[gz][gx] === 0 && Math.hypot(gx - 1, gz - 1) >= minDistFromSpawn) {
          candidates.push({ gx, gz });
        }
      }
    }
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    return candidates.slice(0, count);
  }

  /**
   * ペンで目の前の壁に文を書き残す
   */
  addWallNoteAtRay(camera: THREE.PerspectiveCamera, text: string): boolean {
    if (!this.currentLevel) return false;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    raycaster.far = 5.5;
    const hits = raycaster.intersectObjects(this.wallMeshes, false);
    if (hits.length === 0) {
      return false;
    }

    const hit = hits[0];
    const normal = hit.face ? hit.face.normal.clone() : new THREE.Vector3(0, 0, 1);
    const pos = hit.point.clone().addScaledVector(normal, 0.04);

    const noteData: WallNoteData = {
      id: `note_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      levelId: this.currentLevel,
      text,
      pos: [pos.x, Math.max(0.8, Math.min(2.5, pos.y)), pos.z],
      normal: [normal.x, normal.y, normal.z],
    };

    this.mountWallNoteMesh(noteData);
    this.saveWallNote(noteData);
    return true;
  }

  /**
   * 消しゴムで目の前の壁に書かれた文字を消す
   */
  eraseWallNoteAtRay(camera: THREE.PerspectiveCamera): string | null {
    if (this.mountedNotes.length === 0) return null;

    // 1. Try direct raycast hit on wall note meshes
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    raycaster.far = 6.5;
    const noteMeshes = this.mountedNotes.map((n) => n.mesh);
    const hits = raycaster.intersectObjects(noteMeshes, false);

    let target: MountedWallNote | null = null;
    if (hits.length > 0) {
      target = this.mountedNotes.find((n) => n.mesh === hits[0].object) ?? null;
    } else {
      // 2. Fallback: nearest wall note within 4.5m roughly in front of camera
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      let bestDist = 4.5;
      for (const n of this.mountedNotes) {
        const toNote = new THREE.Vector3().subVectors(n.mesh.position, camera.position);
        const dist = toNote.length();
        if (dist < bestDist && toNote.normalize().dot(forward) > 0.55) {
          bestDist = dist;
          target = n;
        }
      }
    }

    if (!target) return null;

    this.root.remove(target.mesh);
    this.mountedNotes = this.mountedNotes.filter((n) => n.data.id !== target!.data.id);
    this.deleteWallNoteFromStorage(target.data.id);
    return target.data.text;
  }

  private mountWallNoteMesh(note: WallNoteData): void {
    const tex = createWallNoteTexture(note.text);
    const geo = new THREE.PlaneGeometry(1.7, 0.85);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.disposables.push(tex, geo, mat);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(note.pos[0], note.pos[1], note.pos[2]);
    const lookTarget = new THREE.Vector3(
      note.pos[0] + note.normal[0],
      note.pos[1] + note.normal[1],
      note.pos[2] + note.normal[2],
    );
    mesh.lookAt(lookTarget);
    this.root.add(mesh);
    this.mountedNotes.push({ data: note, mesh });
  }

  private saveWallNote(note: WallNoteData): void {
    try {
      const raw = localStorage.getItem(WALL_NOTES_STORAGE_KEY);
      const list: WallNoteData[] = raw ? (JSON.parse(raw) as WallNoteData[]) : [];
      list.push(note);
      localStorage.setItem(WALL_NOTES_STORAGE_KEY, JSON.stringify(list.slice(-80)));
    } catch {
      // Ignore
    }
  }

  private deleteWallNoteFromStorage(noteId: string): void {
    try {
      const raw = localStorage.getItem(WALL_NOTES_STORAGE_KEY);
      if (!raw) return;
      const list = (JSON.parse(raw) as WallNoteData[]).filter((n) => n.id !== noteId);
      localStorage.setItem(WALL_NOTES_STORAGE_KEY, JSON.stringify(list));
    } catch {
      // Ignore
    }
  }

  private restoreWallNotes(levelId: string): void {
    try {
      const raw = localStorage.getItem(WALL_NOTES_STORAGE_KEY);
      if (!raw) return;
      const list = JSON.parse(raw) as WallNoteData[];
      for (const note of list) {
        if (note.levelId === levelId) {
          this.mountWallNoteMesh(note);
        }
      }
    } catch {
      // Ignore
    }
  }

  private spawnWorldPickups(
    openCells: Array<{ gx: number; gz: number }>,
    exitCell: { gx: number; gz: number },
    def: LevelDefinition,
  ): void {
    const pool: ItemTypeId[] = def.isSafeLevel
      ? ['almond_water', 'almond_water', 'juice', 'energy_bar', 'battery', 'eraser', 'pen', 'small_bag']
      : ['almond_water', 'battery', 'juice', 'energy_bar', 'eraser', 'battery', 'small_bag'];

    const filtered = openCells.filter(
      (c) => !(c.gx === 1 && c.gz === 1) && !(c.gx === exitCell.gx && c.gz === exitCell.gz),
    );
    for (let i = filtered.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [filtered[i], filtered[j]] = [filtered[j], filtered[i]];
    }

    const itemCount = Math.min(6 + (def.bonusPickups ?? 0), filtered.length);
    let cursor = 0;

    for (let i = 0; i < itemCount && cursor < filtered.length; i++, cursor++) {
      const cell = filtered[cursor];
      const typeId = pool[i % pool.length];
      const tex = getItemSpriteTexture(typeId);
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(0.95, 0.95, 1);
      const baseY = 0.85;
      sprite.position.set(cell.gx * CELL_SIZE, baseY, cell.gz * CELL_SIZE);
      this.root.add(sprite);

      this.pickups.push({
        id: `pickup_item_${i}_${Date.now().toString(36)}`,
        kind: 'item',
        typeId,
        position: new THREE.Vector3(cell.gx * CELL_SIZE, baseY, cell.gz * CELL_SIZE),
        sprite,
        baseY,
        phase: i * 1.1,
      });
    }

    // 道中にクレーンゲームのコインを落としておく
    const coinCount = Math.min(3 + (def.bonusCoins ?? 0), filtered.length - cursor);
    const coinTex = getCoinSpriteTexture();
    for (let i = 0; i < coinCount && cursor < filtered.length; i++, cursor++) {
      const cell = filtered[cursor];
      const mat = new THREE.SpriteMaterial({ map: coinTex, transparent: true });
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(0.8, 0.8, 1);
      const baseY = 0.72;
      sprite.position.set(cell.gx * CELL_SIZE, baseY, cell.gz * CELL_SIZE);
      this.root.add(sprite);

      this.pickups.push({
        id: `pickup_coin_${i}_${Date.now().toString(36)}`,
        kind: 'coin',
        position: new THREE.Vector3(cell.gx * CELL_SIZE, baseY, cell.gz * CELL_SIZE),
        sprite,
        baseY,
        phase: i * 1.6,
      });
    }
  }

  private generateBraidedMaze(size: number, seed: number): number[][] {
    let s = seed || 1337;
    const rand = (): number => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 0xffffffff;
    };

    const grid: number[][] = Array.from({ length: size }, () => Array<number>(size).fill(1));
    const stack: Array<[number, number]> = [[1, 1]];
    grid[1][1] = 0;

    const dirs: Array<[number, number]> = [
      [0, -2],
      [2, 0],
      [0, 2],
      [-2, 0],
    ];

    while (stack.length > 0) {
      const [cx, cz] = stack[stack.length - 1];
      const shuffled = [...dirs].sort(() => rand() - 0.5);
      let carved = false;
      for (const [dx, dz] of shuffled) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx > 0 && nz > 0 && nx < size - 1 && nz < size - 1 && grid[nz][nx] === 1) {
          grid[cz + dz / 2][cx + dx / 2] = 0;
          grid[nz][nx] = 0;
          stack.push([nx, nz]);
          carved = true;
          break;
        }
      }
      if (!carved) {
        stack.pop();
      }
    }

    for (let z = 1; z < size - 1; z++) {
      for (let x = 1; x < size - 1; x++) {
        if (grid[z][x] === 1 && rand() < 0.22) {
          const horiz = grid[z][x - 1] === 0 && grid[z][x + 1] === 0;
          const vert = grid[z - 1][x] === 0 && grid[z + 1][x] === 0;
          if (horiz || vert) {
            grid[z][x] = 0;
          }
        }
      }
    }

    return grid;
  }

  private hashString(str: string): number {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  clear(): void {
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    for (const p of this.pickups) {
      p.sprite.material.dispose();
    }
    this.pickups = [];
    this.wallMeshes.length = 0;
    this.mountedNotes = [];
    this.exitPortalMesh = null;

    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
    this.currentLevel = null;
    this.currentDef = null;
  }
}
