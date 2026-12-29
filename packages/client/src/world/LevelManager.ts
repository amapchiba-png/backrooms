import {
  getLevelDefinition,
  ITEM_DEFINITIONS,
  type ItemTypeId,
  type LevelDefinition,
  type LevelId,
} from '@backrooms/shared';
import * as THREE from 'three';
import {
  getBasketSpriteTexture,
  getCoinSpriteTexture,
  getItemSpriteTexture,
  getKeySpriteTexture,
  getMapSpriteTexture,
} from '../inventory/ItemArt';
import {
  createCeilingTexture,
  createCityBuildingTexture,
  createCityRoadTexture,
  createFloorTexture,
  createRoughNoclipWallTexture,
  createWallBumpTexture,
  createWallNoteTexture,
  createWallTexture,
} from './ProceduralTextures';

import type { ColorCodeId } from '../ui/HelperModals';

export interface ColorCluePaper {
  order: number; // 1..4
  color: ColorCodeId;
  position: THREE.Vector3;
  discovered: boolean;
}

export interface ShelterRoom {
  center: THREE.Vector3;
  doorPos: THREE.Vector3;
  doorMesh: THREE.Mesh;
  closed: boolean;
  calmTimer: number;
  /** 0 = 完全に閉じた状態, 1 = 完全に開いた状態 */
  openProgress?: number;
  doorClosedX?: number;
  doorOpenX?: number;
}

export interface RandomGoalDoor {
  id: string;
  position: THREE.Vector3;
  doorMesh: THREE.Mesh;
  isRealExit: boolean;
  tried: boolean;
}

export interface CardboardLootBox {
  id: string;
  position: THREE.Vector3;
  mesh: THREE.Group;
  opened: boolean;
  isRareWarpBox?: boolean;
}

export interface ElectricalBreakerPanel {
  id: string;
  position: THREE.Vector3;
  lampMesh: THREE.Mesh;
  light: THREE.PointLight;
  fixed: boolean;
}

interface SolidWallBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  doorShelter?: ShelterRoom;
  isElevatorDoor?: boolean;
}

export interface WorldPickup {
  id: string;
  kind: 'item' | 'coin' | 'key' | 'map';
  typeId?: ItemTypeId;
  position: THREE.Vector3;
  sprite: THREE.Sprite;
  baseY: number;
  phase: number;
  cooldown: number;
}

export interface WorldBasketEntity {
  position: THREE.Vector3;
  sprite: THREE.Sprite;
  baseY: number;
}

export interface ArrivedBirdMail {
  sender: string;
  recipient: string;
  message: string;
  position: THREE.Vector3;
  sprite: THREE.Sprite;
  baseY: number;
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

export interface Level7State {
  active: boolean;
  boatMesh: THREE.Group;
  boatPos: THREE.Vector3;
  helmetMesh: THREE.Group | null;
  helmetPos: THREE.Vector3;
  diveZonePos: THREE.Vector3;
  dryCavePos: THREE.Vector3;
  fishMesh: THREE.Group;
  fishAttackProgress: number;
  inBoat: boolean;
  wearingHelmet: boolean;
  submerged: boolean;
  inDryCave: boolean;
  fogDangerTimer: number;
}
export const CELL_SIZE = 4;
export const WALL_HEIGHT = 3.4;

const WALL_NOTES_STORAGE_KEY = 'backrooms_wall_notes_v1';
const DARK_PHYSICS_LEVELS = new Set(['level-6', 'level-8', 'level-9', 'level-94', 'level-3000']);

export class LevelManager {
  readonly root = new THREE.Group();
  readonly wallMeshes: THREE.Mesh[] = [];
  private scenePointLights: Array<{
    source: THREE.PointLight;
    wx: number;
    wy: number;
    wz: number;
    maxRangeSq: number;
  }> = [];
  private pooledPointLights: THREE.PointLight[] = [];
  private lightsIndexed = false;
  private lightCullTimer = 0;
  private readonly lightWorldPos = new THREE.Vector3();
  private readonly losDir = new THREE.Vector3();
  private readonly losProbe = new THREE.Vector3();
  pickups: WorldPickup[] = [];
  worldBasket: WorldBasketEntity | null = null;
  arrivedBird: ArrivedBirdMail | null = null;
  level7: Level7State | null = null;
  isLevel2Corridor = false;
  level2DarkPassed = false;
  isLevel1MultiStoryParking = false;
  isLevel1Stage2Parking = false;
  private multiStoryFloorCount: 2 | 3 = 2;
  private stage3ElevatorFloor = 2;
  private twoStoryPillars: Array<{ x: number; z: number; halfW: number; halfD: number }> = [];
  private safeRoomWallBoxes: SolidWallBox[] = [];

  // Escape the Backrooms Level 1 4-stage gimmick
  // Stage 1: 色紙＋番号パスワード → エレベーター
  // Stage 2: 4つの鍵集め＋扉を閉められる避難部屋 → 4鍵穴の扉
  // Stage 3: 暗闇の立体駐車場 → エレベーター
  // Stage 4: 停電する駐車場（明るい物資安全部屋[扉1つ]＋ランダム当たり扉）→ Level 2
  level1Stage: 1 | 2 | 3 | 4 = 1;
  level1Blackout = false;
  level1BlackoutTimer = 0;
  level1Lights: THREE.PointLight[] = [];
  level1HemiLight: THREE.HemisphereLight | null = null;
  safeRefugePositions: THREE.Vector3[] = [];
  colorPassword: ColorCodeId[] = ['red', 'blue', 'yellow', 'green'];
  colorClues: ColorCluePaper[] = [];
  shelterRooms: ShelterRoom[] = [];
  randomDoors: RandomGoalDoor[] = [];
  cardboardBoxes: CardboardLootBox[] = [];
  breakerPanels: ElectricalBreakerPanel[] = [];
  poolBasins: Array<{ minX: number; maxX: number; minZ: number; maxZ: number; waterY: number }> = [];
  downedAllies = new Map<string, { id: string; name: string; pos: THREE.Vector3; mesh: THREE.Group }>();
  level3BreakersFixed = 0;
  extraExitPositions: THREE.Vector3[] = [];
  private extraExitMeshes: THREE.Mesh[] = [];
  private extraExitLights: THREE.PointLight[] = [];
  level1KeysHeld = 0;
  level1KeyholesInserted = 0;
  exitLocked = false;
  elevatorCode = '3999';
  hasLevelKey = false;

  private readonly scene: THREE.Scene;
  private currentLevel: LevelId | null = null;
  private currentDef: LevelDefinition | null = null;
  private grid: number[][] = [];
  private gridSize = 11;
  private spawnPos = new THREE.Vector3(CELL_SIZE, 1.6, CELL_SIZE);
  private exitPos = new THREE.Vector3(CELL_SIZE * 9, 1.6, CELL_SIZE * 9);
  private exitPortalMesh: THREE.Mesh | null = null;
  private exitLight: THREE.PointLight | null = null;
  private elevatorDoorLeft: THREE.Mesh | null = null;
  private elevatorDoorRight: THREE.Mesh | null = null;
  private extraElevatorDoors: Array<{ left: THREE.Mesh; right: THREE.Mesh }> = [];
  private elevatorDoorsTargetOpen = true;
  private elevatorShaftCells: Array<{ gx: number; gz: number }> = [];
  /** エレベーターや扉で移動してきた直後にスポーン地点の背後に表示する「ここから来た」到着エレベーター／入口扉 */
  private arrivalDoorLeft: THREE.Mesh | null = null;
  private arrivalDoorRight: THREE.Mesh | null = null;
  private arrivalDoorsCloseDelay = 0;
  private noclipWallTex: THREE.CanvasTexture | null = null;
  private noclipNoiseAccum = 0;
  private noclipWallCell: {
    gx: number;
    gz: number;
    fromGx: number;
    fromGz: number;
    dx: number;
    dz: number;
    rotY: number;
  } | null = null;
  private noclipWarpWalls: Array<{
    gx: number;
    gz: number;
    fromGx: number;
    fromGz: number;
    dx: number;
    dz: number;
    rotY: number;
  }> = [];
  private noclipGlitchBars: THREE.Mesh[] = [];
  lastErasedNoteId: string | null = null;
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

  /** プレイヤー死亡時（低確率即死）に地面に3D死体を残す */
  spawnPlayerCorpse(pos: THREE.Vector3, playerName: string): void {
    const group = new THREE.Group();
    const suitMat = new THREE.MeshStandardMaterial({ color: 0xd9b51c, roughness: 0.58 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.45 });
    const bloodMat = new THREE.MeshBasicMaterial({
      color: 0x7f1d1d,
      transparent: true,
      opacity: 0.72,
    });
    const torsoGeo = new THREE.BoxGeometry(0.5, 0.24, 0.85);
    const headGeo = new THREE.SphereGeometry(0.18, 10, 10);
    const limbGeo = new THREE.CylinderGeometry(0.07, 0.06, 0.75, 8);
    const poolGeo = new THREE.CircleGeometry(0.85, 16);
    this.disposables.push(suitMat, skinMat, bloodMat, torsoGeo, headGeo, limbGeo, poolGeo);

    const floorY = this.isLevel1MultiStoryParking
      ? Math.max(0, Math.round((pos.y - 1.0) / 4.2)) * 4.2
      : 0;

    const pool = new THREE.Mesh(poolGeo, bloodMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.02;
    const torso = new THREE.Mesh(torsoGeo, suitMat);
    torso.position.set(0, 0.14, 0);
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.set(0, 0.18, 0.56);
    const lLeg = new THREE.Mesh(limbGeo, suitMat);
    lLeg.rotation.x = Math.PI / 2;
    lLeg.position.set(-0.16, 0.1, -0.72);
    const rLeg = new THREE.Mesh(limbGeo, suitMat);
    rLeg.rotation.x = Math.PI / 2;
    rLeg.rotation.z = 0.18;
    rLeg.position.set(0.18, 0.1, -0.72);
    const lArm = new THREE.Mesh(limbGeo, suitMat);
    lArm.rotation.z = Math.PI / 2.2;
    lArm.position.set(-0.48, 0.12, 0.15);
    const rArm = new THREE.Mesh(limbGeo, suitMat);
    rArm.rotation.z = -Math.PI / 2.4;
    rArm.position.set(0.48, 0.12, 0.05);

    // Nameplate sprite above corpse
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = 'rgba(127, 29, 29, 0.85)';
    ctx.roundRect(8, 12, 240, 40, 10);
    ctx.fill();
    ctx.fillStyle = '#fecaca';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`💀 ${playerName.slice(0, 12)}`, 128, 32);
    const tex = new THREE.CanvasTexture(c);
    const tagMat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const tag = new THREE.Sprite(tagMat);
    tag.scale.set(1.6, 0.4, 1);
    tag.position.set(0, 0.9, 0);
    this.disposables.push(tex, tagMat);

    group.add(pool, torso, head, lLeg, rLeg, lArm, rArm, tag);
    group.position.set(pos.x, floorY, pos.z);
    group.rotation.y = Math.random() * Math.PI * 2;
    this.root.add(group);
  }

  /** うずくまってダウン中の味方を3D表示（蘇生対象） */
  setDownedAlly(id: string, name: string, pos: THREE.Vector3): void {
    this.removeDownedAlly(id);
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.7 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.7 });
    const bodyGeo = new THREE.SphereGeometry(0.32, 12, 10);
    const headGeo = new THREE.SphereGeometry(0.18, 10, 10);
    this.disposables.push(mat, headMat, bodyGeo, headGeo);

    const floorY = this.isLevel1MultiStoryParking
      ? Math.max(0, Math.round((pos.y - 1.0) / 4.2)) * 4.2
      : 0;
    const body = new THREE.Mesh(bodyGeo, mat);
    body.scale.set(1.1, 0.85, 1.15);
    body.position.y = 0.34;
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.set(0, 0.52, 0.24);

    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = 'rgba(2, 132, 199, 0.9)';
    ctx.roundRect(8, 12, 240, 40, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 21px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`🩹 ${name.slice(0, 10)} 蘇生待ち`, 128, 32);
    const tex = new THREE.CanvasTexture(c);
    const tagMat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const tag = new THREE.Sprite(tagMat);
    tag.scale.set(1.8, 0.45, 1);
    tag.position.set(0, 1.15, 0);
    this.disposables.push(tex, tagMat);

    group.add(body, head, tag);
    group.position.set(pos.x, floorY, pos.z);
    this.root.add(group);
    this.downedAllies.set(id, { id, name, pos: new THREE.Vector3(pos.x, floorY + 1.0, pos.z), mesh: group });
  }

  removeDownedAlly(id: string): void {
    const existing = this.downedAllies.get(id);
    if (existing) {
      this.root.remove(existing.mesh);
      this.downedAllies.delete(id);
    }
  }

  getNearestDownedAlly(
    playerPos: THREE.Vector3,
    radius = 3.2,
  ): { id: string; name: string; pos: THREE.Vector3 } | null {
    for (const a of this.downedAllies.values()) {
      if (this.isLevel1MultiStoryParking && Math.abs(playerPos.y - a.pos.y) > 2.6) continue;
      if (Math.hypot(playerPos.x - a.pos.x, playerPos.z - a.pos.z) <= radius) {
        return a;
      }
    }
    return null;
  }

  isPositionInPool(pos: THREE.Vector3): boolean {
    for (const b of this.poolBasins) {
      if (pos.x >= b.minX && pos.x <= b.maxX && pos.z >= b.minZ && pos.z <= b.maxZ) {
        return true;
      }
    }
    return false;
  }

  isDarkPhysicsLevel(): boolean {
    if (this.currentLevel === 'level-1' && (this.level1Stage === 3 || this.level1Blackout)) {
      return true;
    }
    return this.currentLevel ? DARK_PHYSICS_LEVELS.has(this.currentLevel) : false;
  }

  getNearestShelter(playerPos: THREE.Vector3, radius = 4.4): ShelterRoom | null {
    for (const s of this.shelterRooms) {
      const dCenter = Math.hypot(playerPos.x - s.center.x, playerPos.z - s.center.z);
      const dDoor = Math.hypot(playerPos.x - s.doorPos.x, playerPos.z - s.doorPos.z);
      if (dCenter <= radius || dDoor <= 3.0) return s;
    }
    return null;
  }

  isPlayerProtectedInClosedShelter(playerPos: THREE.Vector3): boolean {
    for (const s of this.shelterRooms) {
      if (!s.closed) continue;
      const d = Math.hypot(playerPos.x - s.center.x, playerPos.z - s.center.z);
      if (d <= 3.5) return true;
    }
    return false;
  }

  getNearestUntriedRandomDoor(playerPos: THREE.Vector3, radius = 2.6): RandomGoalDoor | null {
    for (const d of this.randomDoors) {
      // ハズレ扉のみ1回調べたら無効化。当たりの出口扉は誰かが先に入っても全員何度でも入れる！
      if (d.tried && !d.isRealExit) continue;
      if (this.isLevel1MultiStoryParking && Math.abs(playerPos.y - d.position.y) > 2.4) continue;
      if (Math.hypot(playerPos.x - d.position.x, playerPos.z - d.position.z) <= radius) {
        return d;
      }
    }
    return null;
  }

  getNearestUnopenedCardboardBox(playerPos: THREE.Vector3, radius = 2.6): CardboardLootBox | null {
    for (const box of this.cardboardBoxes) {
      if (box.opened) continue;
      if (this.isLevel1MultiStoryParking && Math.abs(playerPos.y - box.position.y) > 2.4) continue;
      if (Math.hypot(playerPos.x - box.position.x, playerPos.z - box.position.z) <= radius) {
        return box;
      }
    }
    return null;
  }

  openCardboardBox(box: CardboardLootBox): { itemId?: ItemTypeId; isRareWarp: boolean } {
    box.opened = true;
    box.mesh.scale.set(1, 0.55, 1);
    if (box.isRareWarpBox) {
      return { isRareWarp: true };
    }
    const pool: ItemTypeId[] = [
      'almond_water',
      'medkit',
      'medkit',
      'battery',
      'battery',
      'energy_bar',
      'juice_small',
      'juice_small',
      'juice_small',
      'juice_small',
      'juice_small',
      'juice_medium',
      'juice_medium',
      'juice',
      'plush_light',
      'eraser',
      'pen',
      'cloth',
      'needle',
      'small_bag',
      'pencil_case',
    ];
    return { itemId: pool[Math.floor(Math.random() * pool.length)], isRareWarp: false };
  }

  getNearestBrokenBreaker(playerPos: THREE.Vector3, radius = 2.8): ElectricalBreakerPanel | null {
    for (const b of this.breakerPanels) {
      if (b.fixed) continue;
      if (Math.hypot(playerPos.x - b.position.x, playerPos.z - b.position.z) <= radius) {
        return b;
      }
    }
    return null;
  }

  fixBreakerPanel(panel: ElectricalBreakerPanel): boolean {
    if (panel.fixed) return false;
    panel.fixed = true;
    const mat = panel.lampMesh.material as THREE.MeshStandardMaterial;
    mat.color.setHex(0x4ade80);
    mat.emissive.setHex(0x22c55e);
    panel.light.color.setHex(0x4ade80);
    this.level3BreakersFixed = this.breakerPanels.filter((b) => b.fixed).length;
    if (this.level3BreakersFixed >= 9) {
      this.unlockExit();
      return true;
    }
    return false;
  }

  private addLocalWallBox(
    originX: number,
    originY: number,
    originZ: number,
    rotY: number,
    localX: number,
    localZ: number,
    w: number,
    d: number,
    height = 3.6,
    doorShelter?: ShelterRoom,
    isElevatorDoor = false,
  ): void {
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    const wx = originX + localX * c + localZ * s;
    const wz = originZ - localX * s + localZ * c;
    const swapped = Math.abs(s) > 0.5;
    const halfX = (swapped ? d : w) / 2;
    const halfZ = (swapped ? w : d) / 2;
    this.safeRoomWallBoxes.push({
      minX: wx - halfX,
      maxX: wx + halfX,
      minZ: wz - halfZ,
      maxZ: wz + halfZ,
      minY: originY - 0.4,
      maxY: originY + height,
      doorShelter,
      isElevatorDoor,
    });
  }

  private resolveSafeRoomWallBoxes(pos: THREE.Vector3, radius: number): void {
    for (const box of this.safeRoomWallBoxes) {
      if (box.doorShelter && !box.doorShelter.closed) continue;
      if (box.isElevatorDoor && this.elevatorDoorsTargetOpen) continue;
      if (pos.y < box.minY || pos.y > box.maxY) continue;
      const nearestX = Math.max(box.minX, Math.min(pos.x, box.maxX));
      const nearestZ = Math.max(box.minZ, Math.min(pos.z, box.maxZ));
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
          pos.z += radius;
        }
      }
    }
  }

  getFoundColorCluesText(): string {
    const found = this.colorClues
      .filter((c) => c.discovered)
      .sort((a, b) => a.order - b.order);
    if (found.length === 0) return '';
    const map: Record<ColorCodeId, string> = { red: '🟥赤', blue: '🟦青', yellow: '🟨黄', green: '🟩緑' };
    return found.map((c) => `${c.order}:${map[c.color]}`).join(' / ');
  }

  isPlayerInSafeRefuge(playerPos: THREE.Vector3, radius = 3.5): boolean {
    for (const spot of this.safeRefugePositions) {
      if (this.isLevel1MultiStoryParking && Math.abs(playerPos.y - spot.y) > 2.4) continue;
      const dx = playerPos.x - spot.x;
      const dz = playerPos.z - spot.z;
      if (dx * dx + dz * dz <= radius * radius) {
        return true;
      }
    }
    return false;
  }

  /**
   * 敵が侵入できないエリア判定：
   * ・扉が閉じた避難部屋（Stage 2）
   * ・ステージ4の安全地帯（トの字へこみ安全部屋：扉が開いていても敵は絶対に入れない！）
   */
  isPositionBlockedForEnemy(x: number, z: number, margin = 3.75): boolean {
    for (const s of this.shelterRooms) {
      if (!s.closed) continue;
      const dx = x - s.center.x;
      const dz = z - s.center.z;
      if (dx * dx + dz * dz <= margin * margin) return true;
    }
    if (this.currentLevel === 'level-1' && this.level1Stage === 4) {
      const s4Margin = Math.max(margin, 5.2);
      for (const spot of this.safeRefugePositions) {
        const dx = x - spot.x;
        const dz = z - spot.z;
        if (dx * dx + dz * dz <= s4Margin * s4Margin) return true;
      }
    }
    return false;
  }

  /**
   * 扉が閉じた避難部屋＆ステージ4の安全地帯に敵が入ろうとした時に押し戻す
   */
  pushEnemyOutOfSafeZones(pos: THREE.Vector3, margin = 3.85): boolean {
    let pushed = false;
    const zones: Array<{ spot: THREE.Vector3; radius: number }> = [];
    for (const s of this.shelterRooms) {
      if (s.closed) zones.push({ spot: s.center, radius: margin });
    }
    if (this.currentLevel === 'level-1' && this.level1Stage === 4) {
      for (const spot of this.safeRefugePositions) {
        if (Math.abs(pos.y - (spot.y - 1.6)) <= 2.4) {
          zones.push({ spot, radius: 5.2 });
        }
      }
    }

    for (const { spot, radius } of zones) {
      const dx = pos.x - spot.x;
      const dz = pos.z - spot.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.001) {
          pos.x = spot.x + (dx / dist) * radius;
          pos.z = spot.z + (dz / dist) * radius;
        } else {
          pos.x = spot.x + radius;
        }
        this.resolveCollision(pos, 0.42);
        pushed = true;
      }
    }
    return pushed;
  }

  private getStageMapMeta(levelId: LevelId, stage: 1 | 2 | 3 | 4): {
    mapKey: string;
    levelNumber: string;
    name: string;
    hint: string;
  } {
    const def = getLevelDefinition(levelId);
    if (levelId === 'level-1') {
      const stageInfo: Record<1 | 2 | 3 | 4, { num: string; name: string; hint: string }> = {
        1: {
          num: 'Level 1 [1/4]',
          name: '色パスワード駐車場',
          hint: '4つの色紙と番号の紙を探して色パスワードを入力 → エレベーターへ',
        },
        2: {
          num: 'Level 1 [2/4]',
          name: '鍵集め 20×20駐車場',
          hint: '四隅の安全地帯で4つの鍵を集め、中央安全地帯の4鍵穴扉へ',
        },
        3: {
          num: 'Level 1 [3/4]',
          name: '暗闇の地下3階立体駐車場',
          hint: 'B3F→東スロープ→B2F→西スロープ→B1Fのエレベーターへ',
        },
        4: {
          num: 'Level 1 [4/4]',
          name: '停電する2階建て駐車場',
          hint: '停電時はトの字安全地帯へ避難！各安全地帯の当たり扉から Level 2 へ',
        },
      };
      const info = stageInfo[stage];
      return {
        mapKey: `level-1:${stage}`,
        levelNumber: info.num,
        name: info.name,
        hint: info.hint,
      };
    }
    return {
      mapKey: levelId,
      levelNumber: def.levelNumber,
      name: def.name,
      hint: def.fandomRouteHint,
    };
  }

  private buildParkingSchematicGrid(stage: 2 | 3 | 4): {
    grid: number[][];
    spawnGx: number;
    spawnGz: number;
    exitGx: number;
    exitGz: number;
    floors?: Array<{
      label: string;
      grid: number[][];
      spawnGx?: number;
      spawnGz?: number;
      exitGx?: number;
      exitGz?: number;
    }>;
  } {
    const size = 15;
    const makeBase = (): number[][] => {
      const g: number[][] = Array.from({ length: size }, (_, z) =>
        Array.from({ length: size }, (__, x) =>
          x === 0 || z === 0 || x === size - 1 || z === size - 1 ? 1 : 0,
        ),
      );
      for (let z = 3; z < size - 2; z += 3) {
        for (let x = 3; x < size - 2; x += 3) {
          if (stage === 2 && Math.abs(x - 7) <= 2 && Math.abs(z - 7) <= 2) continue;
          g[z][x] = 1;
        }
      }
      return g;
    };

    if (stage === 2) {
      const g = makeBase();
      // 中央安全地帯(3)
      for (let z = 6; z <= 8; z++) {
        for (let x = 6; x <= 8; x++) g[z][x] = 3;
      }
      return { grid: g, spawnGx: 7, spawnGz: 11, exitGx: 7, exitGz: 7 };
    }

    if (stage === 3) {
      // ステージ3（地下3階建て暗闇駐車場）：B3F(0) / B2F(1) / B1F(2) の3階層別マップ！
      const buildFloor = (fl: 0 | 1 | 2) => {
        const g = makeBase();
        // 東側スロープ（B3F⇔B2F）：x=11..12, z=5..10 を水色(2)
        if (fl === 0 || fl === 1) {
          for (let z = 5; z <= 10; z++) {
            g[z][11] = 2;
            g[z][12] = 2;
          }
        }
        // 西側スロープ（B2F⇔B1F）：x=2..3, z=5..10 を水色(2)
        if (fl === 1 || fl === 2) {
          for (let z = 5; z <= 10; z++) {
            g[z][2] = 2;
            g[z][3] = 2;
          }
        }
        return {
          label: fl === 0 ? 'B3F (1階)' : fl === 1 ? 'B2F (2階)' : 'B1F (3階)',
          grid: g,
          spawnGx: fl === 0 ? 7 : undefined,
          spawnGz: fl === 0 ? 1 : undefined,
          exitGx: fl === this.stage3ElevatorFloor ? 7 : undefined,
          exitGz: fl === this.stage3ElevatorFloor ? 13 : undefined,
        };
      };
      const floors = [buildFloor(0), buildFloor(1), buildFloor(2)];
      return {
        grid: floors[0].grid,
        spawnGx: 7,
        spawnGz: 1,
        exitGx: 7,
        exitGz: 13,
        floors,
      };
    }

    // ステージ4（2階建て停電駐車場）：1F(0) / 2F(1) の2階層別マップ！
    const realDoor =
      this.currentLevel === 'level-1' && this.level1Stage === 4
        ? this.randomDoors.find((d) => d.isRealExit)
        : undefined;
    const realDoorFloor = realDoor ? (realDoor.position.y >= 3.0 ? 1 : 0) : -1;
    const realDoorGz = realDoor
      ? Math.max(1, Math.min(13, Math.round(((realDoor.position.z + 30) / 60) * 14)))
      : 7;

    const buildS4Floor = (fl: 0 | 1) => {
      const g = makeBase();
      // 東側スロープ（1F⇔2F）：x=11..12, z=5..10
      for (let z = 5; z <= 10; z++) {
        g[z][11] = 2;
        g[z][12] = 2;
      }
      // 西壁沿いの「ト」の字型安全地帯3箇所（オレンジ=3）
      for (const sz of [3, 7, 11]) {
        g[sz][1] = 3;
        g[sz][2] = 3;
      }
      return {
        label: fl === 0 ? '1F' : '2F',
        grid: g,
        spawnGx: fl === 0 ? 7 : undefined,
        spawnGz: fl === 0 ? 1 : undefined,
        exitGx: fl === realDoorFloor ? 2 : undefined,
        exitGz: fl === realDoorFloor ? realDoorGz : undefined,
      };
    };
    const floors = [buildS4Floor(0), buildS4Floor(1)];
    return {
      grid: floors[0].grid,
      spawnGx: 7,
      spawnGz: 1,
      exitGx: 2,
      exitGz: realDoorGz,
      floors,
    };
  }

  exportCurrentMapSnapshot(): {
    levelId: string;
    levelNumber: string;
    name: string;
    hint: string;
    grid: number[][];
    spawnGx: number;
    spawnGz: number;
    exitGx: number;
    exitGz: number;
    extraExits?: Array<{ gx: number; gz: number }>;
    breakers?: Array<{ gx: number; gz: number; fixed: boolean }>;
    floors?: Array<{
      label: string;
      grid: number[][];
      spawnGx?: number;
      spawnGz?: number;
      exitGx?: number;
      exitGz?: number;
    }>;
  } | null {
    if (!this.currentLevel || !this.currentDef) return null;
    const meta = this.getStageMapMeta(this.currentLevel, this.level1Stage);
    if (this.currentLevel === 'level-1' && this.level1Stage >= 2) {
      const sch = this.buildParkingSchematicGrid(this.level1Stage as 2 | 3 | 4);
      return {
        levelId: meta.mapKey,
        levelNumber: meta.levelNumber,
        name: meta.name,
        hint: meta.hint,
        ...sch,
      };
    }
    if (this.currentLevel === 'level-2' || this.currentLevel === 'level-7') {
      return this.buildLiveMapSnapshot(this.currentLevel, 1, 'default');
    }
    const spawnG = this.worldToGrid(this.spawnPos.x, this.spawnPos.z);
    const exitG = this.worldToGrid(this.exitPos.x, this.exitPos.z);
    const gridCopy = this.grid.map((row) => [...row]);
    if (this.currentLevel === 'level-37' && this.poolBasins.length > 0) {
      for (const b of this.poolBasins) {
        const minG = this.worldToGrid(b.minX, b.minZ);
        const maxG = this.worldToGrid(b.maxX, b.maxZ);
        for (let gz = Math.max(1, minG.gz); gz <= Math.min(gridCopy.length - 2, maxG.gz); gz++) {
          for (let gx = Math.max(1, minG.gx); gx <= Math.min(gridCopy[0].length - 2, maxG.gx); gx++) {
            if (gridCopy[gz][gx] === 0) gridCopy[gz][gx] = 2;
          }
        }
      }
    }
    const extraExits = this.extraExitPositions.map((p) => this.worldToGrid(p.x, p.z));
    const breakers =
      this.breakerPanels.length > 0
        ? this.breakerPanels.map((b) => {
            const g = this.worldToGrid(b.position.x, b.position.z);
            return { gx: g.gx, gz: g.gz, fixed: b.fixed };
          })
        : undefined;
    return {
      levelId: meta.mapKey,
      levelNumber: meta.levelNumber,
      name: meta.name,
      hint: meta.hint,
      grid: gridCopy,
      spawnGx: spawnG.gx,
      spawnGz: spawnG.gz,
      exitGx: exitG.gx,
      exitGz: exitG.gz,
      extraExits,
      breakers,
    };
  }

  /** 地図上に現在地ピンを表示するための現在座標（グリッド座標＋階層インデックス）を返す */
  getPlayerMapGridPos(
    playerPos: THREE.Vector3,
  ): { levelKey: string; gx: number; gz: number; floorIndex?: number } | null {
    if (!this.currentLevel) return null;
    const meta = this.getStageMapMeta(this.currentLevel, this.level1Stage);
    if (this.currentLevel === 'level-1' && this.level1Stage === 2) {
      const gx = Math.max(1, Math.min(13, Math.round(((playerPos.x + 40) / 80) * 14)));
      const gz = Math.max(1, Math.min(13, Math.round(((playerPos.z + 40) / 80) * 14)));
      return { levelKey: meta.mapKey, gx, gz };
    }
    if (this.currentLevel === 'level-1' && this.level1Stage >= 3) {
      const gx = Math.max(1, Math.min(13, Math.round(((playerPos.x + 30) / 60) * 14)));
      const gz = Math.max(1, Math.min(13, Math.round(((playerPos.z + 30) / 60) * 14)));
      const maxFl = this.level1Stage === 3 ? 2 : 1;
      const floorIndex = Math.max(0, Math.min(maxFl, Math.round((playerPos.y - 1.4) / 4.2)));
      return { levelKey: meta.mapKey, gx, gz, floorIndex };
    }
    if (this.currentLevel === 'level-2') {
      const gx = Math.max(4, Math.min(6, Math.round(5 + playerPos.x * 0.5)));
      const gz = Math.max(1, Math.min(20, Math.round(1 + (playerPos.z / 88) * 19)));
      return { levelKey: meta.mapKey, gx, gz };
    }
    if (this.currentLevel === 'level-7') {
      const gx = Math.max(1, Math.min(11, Math.round(((playerPos.x + 24) / 48) * 11)));
      const gz = Math.max(1, Math.min(20, Math.round(((playerPos.z + 5) / 87) * 20)));
      return { levelKey: meta.mapKey, gx, gz };
    }
    const g = this.worldToGrid(playerPos.x, playerPos.z);
    return { levelKey: meta.mapKey, gx: g.gx, gz: g.gz };
  }

  /**
   * ワールド仕様（サイズ・地形生成）が更新された際に、解放済み地図を最新マップへ同期する
   */
  buildLiveMapSnapshot(
    levelId: LevelId,
    level1Stage: 1 | 2 | 3 | 4 = 1,
    roomSeedKey = 'default',
  ): {
    levelId: string;
    levelNumber: string;
    name: string;
    hint: string;
    grid: number[][];
    spawnGx: number;
    spawnGz: number;
    exitGx: number;
    exitGz: number;
    extraExits?: Array<{ gx: number; gz: number }>;
  } {
    const meta = this.getStageMapMeta(levelId, level1Stage);
    if (levelId === 'level-1' && level1Stage >= 2) {
      const sch = this.buildParkingSchematicGrid(level1Stage as 2 | 3 | 4);
      return {
        levelId: meta.mapKey,
        levelNumber: meta.levelNumber,
        name: meta.name,
        hint: meta.hint,
        ...sch,
      };
    }
    if (levelId === 'level-2') {
      // Level 2（Pipe Dreams）：配管通路＋途中の真っ暗追跡ゾーン(4)＋出口
      const W = 11;
      const H = 22;
      const g = Array.from({ length: H }, (_, z) =>
        Array.from({ length: W }, (__, x) => {
          if (x === 0 || x === W - 1 || z === 0 || z === H - 1) return 1;
          if (x >= 4 && x <= 6) {
            if (z >= 8 && z <= 13) return 4; // 真っ暗ゾーン（抜けると背後からスマイラー追跡！）
            return 0;
          }
          if ((z === 5 || z === 16) && (x === 3 || x === 7)) return 3; // 退避アルコーブ
          return 1;
        }),
      );
      return {
        levelId: meta.mapKey,
        levelNumber: meta.levelNumber,
        name: meta.name,
        hint: meta.hint,
        grid: g,
        spawnGx: 5,
        spawnGz: 1,
        exitGx: 5,
        exitGz: H - 2,
      };
    }
    if (levelId === 'level-7') {
      // Level 7（Thalassophobia）：スタート家(3)→海(2)→途中の家(3・潜水ヘルメット)→濃霧海域(4)→水中洞窟→乾いた出口
      const W = 13;
      const H = 22;
      const g = Array.from({ length: H }, (_, z) =>
        Array.from({ length: W }, (__, x) => {
          if (x === 0 || x === W - 1 || z === 0 || z === H - 1) return 1;
          if (z <= 3 && x >= 4 && x <= 8) return 3; // スタートの家＆桟橋
          if (z >= 8 && z <= 10 && x >= 4 && x <= 8) return 3; // 途中の家（物資・潜水用ヘルメット）
          if (z >= 13 && z <= 17) return 4; // 濃霧の危険海域（ボート必須！）
          if (z >= 18 && x >= 5 && x <= 7) return 0; // 水中洞窟〜乾いた脱出空間
          if (z >= 18) return 1;
          return 2; // 海域
        }),
      );
      return {
        levelId: meta.mapKey,
        levelNumber: meta.levelNumber,
        name: meta.name,
        hint: meta.hint,
        grid: g,
        spawnGx: 6,
        spawnGz: 2,
        exitGx: 6,
        exitGz: H - 2,
      };
    }

    const size =
      levelId === 'test-room' ? 7 : levelId === 'level-1' && level1Stage === 1 ? 10 : 30;
    const seed = this.hashString(`${roomSeedKey || 'default'}_${levelId}_${level1Stage}`);
    const grid = this.generateThemedGrid(levelId, size, seed, level1Stage);

    // Level 37（プールルーム）の中央大型プールを地図上に水色(2)で表示
    if (levelId === 'level-37') {
      const mid = Math.floor(size / 2);
      for (let gz = mid - 2; gz <= mid + 2; gz++) {
        for (let gx = mid - 2; gx <= mid + 2; gx++) {
          if (grid[gz]?.[gx] === 0) grid[gz][gx] = 2;
        }
      }
    }

    const openCells: Array<{ gx: number; gz: number }> = [];
    for (let gz = 0; gz < size; gz++) {
      for (let gx = 0; gx < size; gx++) {
        if (grid[gz][gx] === 0 || grid[gz][gx] === 2) openCells.push({ gx, gz });
      }
    }
    const sorted = [...openCells].sort(
      (a, b) => Math.hypot(b.gx - 1, b.gz - 1) - Math.hypot(a.gx - 1, a.gz - 1),
    );
    const hasWall = (gx: number, gz: number) =>
      grid[gz - 1]?.[gx] === 1 ||
      grid[gz + 1]?.[gx] === 1 ||
      grid[gz]?.[gx - 1] === 1 ||
      grid[gz]?.[gx + 1] === 1;
    const best = sorted.find((c) => hasWall(c.gx, c.gz)) ?? sorted[0] ?? { gx: size - 2, gz: size - 2 };

    // 30×30階層の複数出口（全5箇所）もロード時と同じシード計算で正確に地図へ反映する！
    const targetExits = levelId === 'test-room' || size <= 10 ? 1 : size <= 20 ? 3 : 5;
    const extraExits: Array<{ gx: number; gz: number }> = [];
    if (targetExits > 1) {
      let s = this.hashString(`${roomSeedKey || 'default'}_${levelId}_${level1Stage}_extra_exits`) || 1337;
      const randEx = () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0xffffffff;
      };
      const used: Array<{ wx: number; wz: number }> = [
        { wx: CELL_SIZE, wz: CELL_SIZE },
        { wx: best.gx * CELL_SIZE, wz: best.gz * CELL_SIZE },
      ];
      const cands = openCells.filter((c) => Math.hypot(c.gx - 1, c.gz - 1) >= 6 && hasWall(c.gx, c.gz));
      for (let i = cands.length - 1; i > 0; i--) {
        const j = Math.floor(randEx() * (i + 1));
        [cands[i], cands[j]] = [cands[j], cands[i]];
      }
      for (const c of cands) {
        if (extraExits.length >= targetExits - 1) break;
        const wx = c.gx * CELL_SIZE;
        const wz = c.gz * CELL_SIZE;
        if (used.some((p) => Math.hypot(p.wx - wx, p.wz - wz) < 16)) continue;
        used.push({ wx, wz });
        extraExits.push({ gx: c.gx, gz: c.gz });
      }
    }

    return {
      levelId: meta.mapKey,
      levelNumber: meta.levelNumber,
      name: meta.name,
      hint: meta.hint,
      grid,
      spawnGx: 1,
      spawnGz: 1,
      exitGx: best.gx,
      exitGz: best.gz,
      extraExits,
    };
  }

  getSpawnPosition(): THREE.Vector3 {
    return this.spawnPos.clone();
  }

  private track<T extends { dispose(): void }>(res: T): T {
    this.disposables.push(res);
    return res;
  }

  /**
   * エレベーターや扉を通って次のフロアへ来た時、プレイヤーのすぐ背後に
   * 「乗ってきた到着エレベーター」または「通ってきた入口扉」を配置する。
   */
  spawnArrivalPortal(kind: 'elevator' | 'door', fromLabel: string): void {
    if (!this.currentDef || this.currentLevel === 'level-7') return;

    const floorY = Math.max(0, this.spawnPos.y - 1.6);
    const group = new THREE.Group();
    // プレイヤーは yaw=0（-Z向き）でスポーンするため、背後(+Z側)に正面(-Z向き)で配置
    group.position.set(this.spawnPos.x, floorY, this.spawnPos.z + 1.65);

    if (kind === 'elevator') {
      const frameMat = this.track(
        new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.32, metalness: 0.78 }),
      );
      const doorMat = this.track(
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.82 }),
      );
      const cabMat = this.track(
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.35 }),
      );
      const ceilLedMat = this.track(
        new THREE.MeshStandardMaterial({
          color: 0xfef9c3,
          emissive: 0xfef08a,
          emissiveIntensity: 1.35,
          roughness: 0.2,
        }),
      );

      // エレベーターかご外箱（背面・左右・天井）— 開けた駐車場でもしっかり箱として見える
      const backWall = new THREE.Mesh(this.track(new THREE.BoxGeometry(2.3, 2.8, 0.14)), cabMat);
      backWall.position.set(0, 1.4, 1.05);
      group.add(backWall);

      const leftCab = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.14, 2.8, 1.1)), cabMat);
      leftCab.position.set(-1.12, 1.4, 0.52);
      group.add(leftCab);

      const rightCab = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.14, 2.8, 1.1)), cabMat);
      rightCab.position.set(1.12, 1.4, 0.52);
      group.add(rightCab);

      const cabTop = new THREE.Mesh(this.track(new THREE.BoxGeometry(2.3, 0.16, 1.15)), frameMat);
      cabTop.position.set(0, 2.74, 0.52);
      group.add(cabTop);

      const cabFloor = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(2.15, 0.05, 1.08)),
        this.track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.2 })),
      );
      cabFloor.position.set(0, 0.025, 0.52);
      group.add(cabFloor);

      // かご内LED照明パネル
      const ledPanel = new THREE.Mesh(this.track(new THREE.BoxGeometry(1.4, 0.04, 0.55)), ceilLedMat);
      ledPanel.position.set(0, 2.64, 0.52);
      group.add(ledPanel);

      // 正面ステンレス枠（左右柱＋上部まぐさ）
      const leftJamb = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.24, 2.8, 0.22)), frameMat);
      leftJamb.position.set(-1.02, 1.4, 0);
      group.add(leftJamb);

      const rightJamb = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.24, 2.8, 0.22)), frameMat);
      rightJamb.position.set(1.02, 1.4, 0);
      group.add(rightJamb);

      const header = new THREE.Mesh(this.track(new THREE.BoxGeometry(2.28, 0.44, 0.24)), frameMat);
      header.position.set(0, 2.58, 0);
      group.add(header);

      // 両開きスライド扉（到着直後は開いた状態 → 2.6秒後にゆっくり閉じる）
      const doorGeo = this.track(new THREE.BoxGeometry(0.88, 2.34, 0.07));
      const leftDoor = new THREE.Mesh(doorGeo, doorMat);
      leftDoor.position.set(-1.14, 1.18, 0.04);
      group.add(leftDoor);

      const rightDoor = new THREE.Mesh(doorGeo, doorMat);
      rightDoor.position.set(1.14, 1.18, 0.04);
      group.add(rightDoor);

      this.arrivalDoorLeft = leftDoor;
      this.arrivalDoorRight = rightDoor;
      this.arrivalDoorsCloseDelay = 2.6;

      // 三菱製エレベーター風の到着表示サイン（扉上部、プレイヤー側 -Z に向ける）
      const signTex = this.track(createWallNoteTexture(`🛗 ${fromLabel} から到着`));
      const signMat = this.track(
        new THREE.MeshBasicMaterial({ map: signTex }),
      );
      const signMesh = new THREE.Mesh(this.track(new THREE.PlaneGeometry(1.75, 0.34)), signMat);
      signMesh.position.set(0, 2.58, -0.13);
      signMesh.rotation.y = Math.PI;
      group.add(signMesh);

      // 右側面の操作盤＆到着ランプ（三菱風の澄んだ青緑LED）
      const panelMesh = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(0.16, 0.42, 0.04)),
        this.track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.7 })),
      );
      panelMesh.position.set(1.02, 1.24, -0.12);
      group.add(panelMesh);

      const ledDot = new THREE.Mesh(
        this.track(new THREE.SphereGeometry(0.032, 10, 10)),
        this.track(
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x38bdf8,
            emissiveIntensity: 2.0,
          }),
        ),
      );
      ledDot.position.set(1.02, 1.32, -0.145);
      group.add(ledDot);
    } else {
      // 扉・ゲート経由で来た時の「ここから来た入口扉」
      const frameMat = this.track(
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.65 }),
      );
      const leafMat = this.track(
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.4 }),
      );
      const frame = new THREE.Mesh(this.track(new THREE.BoxGeometry(1.56, 2.48, 0.18)), frameMat);
      frame.position.set(0, 1.24, 0);
      group.add(frame);

      const leaf = new THREE.Mesh(this.track(new THREE.BoxGeometry(1.26, 2.24, 0.22)), leafMat);
      leaf.position.set(0, 1.13, 0);
      group.add(leaf);

      const handle = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(0.18, 0.05, 0.08)),
        this.track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.25 })),
      );
      handle.position.set(0.45, 1.08, -0.13);
      group.add(handle);

      const signTex = this.track(createWallNoteTexture(`🚪 ${fromLabel} から来た入口`));
      const signMesh = new THREE.Mesh(
        this.track(new THREE.PlaneGeometry(1.55, 0.32)),
        this.track(new THREE.MeshBasicMaterial({ map: signTex })),
      );
      signMesh.position.set(0, 2.66, -0.1);
      signMesh.rotation.y = Math.PI;
      group.add(signMesh);
    }

    this.root.add(group);
  }

  getExitPosition(): THREE.Vector3 {
    return this.exitPos.clone();
  }

  /** プレイヤーに最も近い出口（メイン＋追加エレベーター含む）の座標を返す */
  getNearestExitPosition(playerPos: THREE.Vector3): THREE.Vector3 {
    let best = this.exitPos;
    let bestDist = Math.hypot(playerPos.x - best.x, playerPos.z - best.z);
    for (const ex of this.extraExitPositions) {
      const d = Math.hypot(playerPos.x - ex.x, playerPos.z - ex.z);
      if (d < bestDist) {
        bestDist = d;
        best = ex;
      }
    }
    return best.clone();
  }

  getNoclipPocketEntry(): { pos: THREE.Vector3; yaw: number } | null {
    if (!this.noclipWallCell) return null;
    const { fromGx, fromGz, dx, dz } = this.noclipWallCell;
    // Place player just past the fake wall facing the hidden goal inside the pocket
    const entryX = fromGx * CELL_SIZE + dx * (CELL_SIZE * 0.56);
    const entryZ = fromGz * CELL_SIZE + dz * (CELL_SIZE * 0.56);
    const yaw = Math.atan2(-dx, -dz);
    return { pos: new THREE.Vector3(entryX, 1.6, entryZ), yaw };
  }

  getDistanceToNoclipWall(pos: THREE.Vector3): number {
    let best = Infinity;
    const check = (nc: { fromGx: number; fromGz: number; dx: number; dz: number }) => {
      const faceX = nc.fromGx * CELL_SIZE + nc.dx * (CELL_SIZE / 2);
      const faceZ = nc.fromGz * CELL_SIZE + nc.dz * (CELL_SIZE / 2);
      const d = Math.hypot(pos.x - faceX, pos.z - faceZ);
      if (d < best) best = d;
    };
    if (this.noclipWallCell) check(this.noclipWallCell);
    for (const w of this.noclipWarpWalls) check(w);
    return best;
  }

  /**
   * 固定ワープ用のノークリップ壁（北・西のバグ壁）の中に入ったか判定する
   */
  isInsideWarpNoclipPocket(pos: THREE.Vector3): boolean {
    const half = CELL_SIZE / 2;
    for (const ww of this.noclipWarpWalls) {
      const cx = ww.gx * CELL_SIZE;
      const cz = ww.gz * CELL_SIZE;
      if (Math.abs(pos.x - cx) < half - 0.15 && Math.abs(pos.z - cz) < half - 0.15) {
        return true;
      }
    }
    return false;
  }

  /** Level 0 でゴール（ノークリップ壁）と同じ扱いとして目指せるワープ壁の中心座標一覧 */
  getLevel0WarpWallPositions(): THREE.Vector3[] {
    return this.noclipWarpWalls.map((ww) => new THREE.Vector3(ww.gx * CELL_SIZE, 0, ww.gz * CELL_SIZE));
  }

  /**
   * 固定されたノークリップ用の「荒くバグった壁」のすぐ前にいるか判定する
   */
  isNearNoclipWall(pos: THREE.Vector3, maxDist = 2.75): boolean {
    return this.getDistanceToNoclipWall(pos) <= maxDist;
  }

  private findAdjacentWallDir(
    gx: number,
    gz: number,
  ): { dx: number; dz: number; rotY: number } | null {
    const dirs: Array<{ dx: number; dz: number; rotY: number }> = [
      { dx: 0, dz: -1, rotY: 0 }, // North wall -> faces South (+Z)
      { dx: 0, dz: 1, rotY: Math.PI }, // South wall -> faces North (-Z)
      { dx: -1, dz: 0, rotY: Math.PI / 2 }, // West wall -> faces East (+X)
      { dx: 1, dz: 0, rotY: -Math.PI / 2 }, // East wall -> faces West (-X)
    ];
    for (const d of dirs) {
      if (this.grid[gz + d.dz]?.[gx + d.dx] === 1) {
        return d;
      }
    }
    return null;
  }

  getMazeGrid(): number[][] {
    return this.grid;
  }

  getGridSize(): number {
    return this.gridSize;
  }

  getMultiStoryFloorCount(): number {
    return this.isLevel1MultiStoryParking ? this.multiStoryFloorCount : 1;
  }

  unlockExit(): void {
    this.exitLocked = false;
    this.elevatorDoorsTargetOpen = true;
    if (this.exitPortalMesh) {
      const mat = this.exitPortalMesh.material as THREE.MeshStandardMaterial;
      mat.color.setHex(0x4ade80);
      mat.emissive.setHex(0x4ade80);
    }
    if (this.exitLight) {
      this.exitLight.color.setHex(0x4ade80);
    }
    for (const m of this.extraExitMeshes) {
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.color.setHex(0x4ade80);
      mat.emissive.setHex(0x4ade80);
    }
    for (const l of this.extraExitLights) {
      l.color.setHex(0x4ade80);
    }
  }

  closeElevatorDoors(): void {
    this.elevatorDoorsTargetOpen = false;
  }

  hasWalkInElevator(): boolean {
    return this.elevatorDoorLeft !== null && this.elevatorDoorRight !== null;
  }

  private roomSeedKey = 'default';

  private createSeededRand(tag: string): () => number {
    let s = this.hashString(`${this.roomSeedKey}_${this.currentLevel}_${this.level1Stage}_${tag}`) || 1337;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 0xffffffff;
    };
  }

  load(
    levelId: LevelId,
    seedOffset = 0,
    level1Stage: 1 | 2 | 3 | 4 = 1,
    roomSeedKey = 'default',
  ): void {
    this.clear();
    const def = getLevelDefinition(levelId);
    this.currentLevel = levelId;
    this.currentDef = def;
    this.level1Stage = level1Stage;
    this.roomSeedKey = roomSeedKey || 'default';
    this.level1Blackout = false;
    this.level1BlackoutTimer = 0;
    this.level1KeysHeld = 0;
    this.level1KeyholesInserted = 0;

    const isDark = DARK_PHYSICS_LEVELS.has(levelId) || (levelId === 'level-1' && level1Stage === 3);
    const isOutdoorCity = levelId === 'level-11';
    const isOutdoorOpen =
      isOutdoorCity ||
      levelId === 'level-9' ||
      levelId === 'level-10' ||
      levelId === 'level-66' ||
      levelId === 'level-94' ||
      levelId === 'level-188' ||
      levelId === 'level-998';

    if (levelId === 'level-7') {
      this.buildLevel7Thalassophobia(def);
      return;
    }

    if (levelId === 'level-2') {
      this.buildLevel2PipeDreams(def);
      return;
    }

    if (levelId === 'level-1' && level1Stage === 2) {
      this.buildLevel1Stage2ParkingKeyHub(def);
      return;
    }

    if (levelId === 'level-1' && level1Stage === 3) {
      this.buildLevel1MultiStoryParking(def, 3, false);
      return;
    }

    if (levelId === 'level-1' && level1Stage === 4) {
      this.buildLevel1MultiStoryParking(def, 2, true);
      return;
    }

    // 屋外階層はそれぞれの空の色（曇天・真夜中・夕暮れ・霧の空）で天井なし！
    const outdoorSkyMap: Record<string, string> = {
      'level-9': '#0b1020',
      'level-10': '#9aa8b0',
      'level-11': '#8fb2d4',
      'level-66': '#1c2b1e',
      'level-94': '#4a3d6e',
      'level-188': '#9fb0c2',
      'level-998': '#4d2316',
    };
    const skyColor = isOutdoorOpen
      ? (outdoorSkyMap[levelId] ?? def.fogColor)
      : isDark
        ? '#020204'
        : def.fogColor;
    this.scene.background = new THREE.Color(skyColor);
    this.scene.fog = new THREE.FogExp2(
      skyColor,
      isOutdoorCity
        ? 0.022
        : isOutdoorOpen
          ? Math.min(def.fogDensity, 0.042)
          : isDark
            ? Math.max(def.fogDensity, 0.115)
            : def.fogDensity,
    );

    const ambientStrength = isOutdoorCity
      ? 0.95
      : isOutdoorOpen
        ? Math.max(0.45, def.ambientIntensity)
        : isDark
          ? levelId === 'level-6'
            ? 0.025
            : 0.055
          : def.ambientIntensity;
    const hemi = new THREE.HemisphereLight(
      isOutdoorCity ? '#e6f2ff' : def.lightColor,
      isOutdoorCity ? '#4b5563' : def.floorColor,
      ambientStrength,
    );
    this.root.add(hemi);
    this.level1HemiLight = hemi;

    if (isOutdoorOpen) {
      const sun = new THREE.DirectionalLight(
        levelId === 'level-9' ? 0x93c5fd : levelId === 'level-94' ? 0xfbbf24 : 0xfff8eb,
        levelId === 'level-9' ? 0.35 : 0.78,
      );
      sun.position.set(30, 50, 20);
      this.root.add(sun);
    }

    this.gridSize =
      levelId === 'test-room' ? 7 : levelId === 'level-1' && level1Stage === 1 ? 10 : 30;
    const mapSeed = this.hashString(`${this.roomSeedKey}_${levelId}_${seedOffset}`);
    this.grid = this.generateThemedGrid(levelId, this.gridSize, mapSeed, level1Stage);

    const totalSize = this.gridSize * CELL_SIZE;

    const wallTex = isOutdoorCity ? createCityBuildingTexture() : createWallTexture(def);
    const floorTex = isOutdoorCity ? createCityRoadTexture() : createFloorTexture(def);
    floorTex.repeat.set(this.gridSize, this.gridSize);
    const ceilingTex = createCeilingTexture(def);
    ceilingTex.repeat.set(this.gridSize, this.gridSize);
    this.disposables.push(wallTex, floorTex, ceilingTex);

    const planeGeo = new THREE.PlaneGeometry(totalSize, totalSize);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: def.id === 'level-37' ? 0.25 : 0.92,
      metalness: def.id === 'level-37' ? 0.25 : 0.04,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      map: ceilingTex,
      roughness: 0.88,
      metalness: 0.04,
    });
    this.disposables.push(planeGeo, floorMat, ceilingMat);

    const floor = new THREE.Mesh(planeGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(totalSize / 2 - CELL_SIZE / 2, 0, totalSize / 2 - CELL_SIZE / 2);
    this.root.add(floor);

    // 屋外階層（Level 9/10/11/66/94/188/998）は天井を作らず空が見えるようにする！
    if (!isOutdoorOpen) {
      const ceiling = new THREE.Mesh(planeGeo, ceilingMat);
      ceiling.name = 'level-ceiling';
      ceiling.rotation.x = Math.PI / 2;
      ceiling.position.set(totalSize / 2 - CELL_SIZE / 2, WALL_HEIGHT, totalSize / 2 - CELL_SIZE / 2);
      this.root.add(ceiling);
    }

    const wallGeo = new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT, CELL_SIZE);
    const wallBumpTex = createWallBumpTexture(def);
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      bumpMap: wallBumpTex,
      bumpScale: def.pattern === 'tiles' ? 0.035 : 0.055,
      roughness: def.pattern === 'tiles' ? 0.42 : isDark ? 0.94 : 0.84,
      metalness: def.pattern === 'pipes' ? 0.14 : 0.04,
    });
    this.disposables.push(wallGeo, wallBumpTex, wallMat);

    const openCells: Array<{ gx: number; gz: number }> = [];
    for (let gz = 0; gz < this.gridSize; gz++) {
      for (let gx = 0; gx < this.gridSize; gx++) {
        if (this.grid[gz][gx] === 0) {
          openCells.push({ gx, gz });
        }
      }
    }

    this.spawnPos.set(1 * CELL_SIZE, 1.6, 1 * CELL_SIZE);

    // Level 0: ノークリップしてゴールに行ける壁の位置を毎回「南東端の固定位置 (gridSize-2, gridSize-2) の東壁」に固定する！
    let bestCell: { gx: number; gz: number };
    let exitWallDir: { dx: number; dz: number; rotY: number } | null;
    if (levelId === 'level-0') {
      const fixedGx = this.gridSize - 2;
      const fixedGz = this.gridSize - 2;
      // 固定位置が必ず通路になり迷路と接続されるように保証する
      this.grid[fixedGz][fixedGx] = 0;
      if (
        this.grid[fixedGz][fixedGx - 1] !== 0 &&
        this.grid[fixedGz - 1][fixedGx] !== 0
      ) {
        this.grid[fixedGz][fixedGx - 1] = 0;
        this.grid[fixedGz - 1][fixedGx - 1] = 0;
        this.grid[fixedGz - 1][fixedGx] = 0;
      }
      if (!openCells.some((c) => c.gx === fixedGx && c.gz === fixedGz)) {
        openCells.push({ gx: fixedGx, gz: fixedGz });
      }
      bestCell = { gx: fixedGx, gz: fixedGz };
      exitWallDir = { dx: 1, dz: 0, rotY: -Math.PI / 2 }; // 東側の外周壁 (gridSize-1, gridSize-2) に固定！
      this.noclipWallCell = {
        gx: fixedGx + 1,
        gz: fixedGz,
        fromGx: fixedGx,
        fromGz: fixedGz,
        dx: 1,
        dz: 0,
        rotY: -Math.PI / 2,
      };

      // ゴールの前へワープできるノークリップ壁も固定位置（北壁中央・西壁中央の2ヶ所）に固定配置し、必ず迷路から到達できるように接続する！
      const mid = Math.max(3, Math.floor(this.gridSize / 2));
      const fixedWarps: Array<{ fromGx: number; fromGz: number; dx: number; dz: number; rotY: number }> = [
        { fromGx: mid, fromGz: 1, dx: 0, dz: -1, rotY: 0 }, // 北の固定バグ壁
        { fromGx: 1, fromGz: mid, dx: -1, dz: 0, rotY: Math.PI / 2 }, // 西の固定バグ壁
      ];
      for (const fw of fixedWarps) {
        this.grid[fw.fromGz][fw.fromGx] = 0;
        // 迷路内部側へ1〜2マス接続して必ず辿り着けるようにする
        const inGx = fw.fromGx - fw.dx;
        const inGz = fw.fromGz - fw.dz;
        if (inGx > 0 && inGx < this.gridSize - 1 && inGz > 0 && inGz < this.gridSize - 1) {
          this.grid[inGz][inGx] = 0;
          const inGx2 = inGx - fw.dx;
          const inGz2 = inGz - fw.dz;
          if (inGx2 > 0 && inGx2 < this.gridSize - 1 && inGz2 > 0 && inGz2 < this.gridSize - 1) {
            this.grid[inGz2][inGx2] = 0;
          }
        }
        if (!openCells.some((c) => c.gx === fw.fromGx && c.gz === fw.fromGz)) {
          openCells.push({ gx: fw.fromGx, gz: fw.fromGz });
        }
        this.noclipWarpWalls.push({
          gx: fw.fromGx + fw.dx,
          gz: fw.fromGz + fw.dz,
          fromGx: fw.fromGx,
          fromGz: fw.fromGz,
          dx: fw.dx,
          dz: fw.dz,
          rotY: fw.rotY,
        });
      }
    } else {
      // 遠い通路セルのうち、隣接する壁があるセルを優先して出口に選ぶ（壁一体型エレベーター等）
      const sortedByDist = [...openCells].sort(
        (a, b) => Math.hypot(b.gx - 1, b.gz - 1) - Math.hypot(a.gx - 1, a.gz - 1),
      );
      bestCell =
        sortedByDist.find((c) => this.findAdjacentWallDir(c.gx, c.gz) !== null) ??
        sortedByDist[0] ?? { gx: this.gridSize - 2, gz: this.gridSize - 2 };
      exitWallDir = this.findAdjacentWallDir(bestCell.gx, bestCell.gz);
    }

    // エレベーター階層（Level 1 Stage 1 / Level 3 / Level 4）は壁の中にエレベーターのかご空間を予約して中に入れるようにする！
    const willBuildElevator =
      (levelId === 'level-1' && level1Stage === 1) ||
      levelId === 'level-3' ||
      levelId === 'level-4';
    if (willBuildElevator && exitWallDir) {
      this.elevatorShaftCells.push({
        gx: bestCell.gx + exitWallDir.dx,
        gz: bestCell.gz + exitWallDir.dz,
      });
    }

    // 複数出口を壁の生成前に選定し、必ず実在する壁にぴったり接する自然な位置へ配置する（Level 0は固定ノークリップ壁のみに統一！）
    const targetExits =
      levelId === 'level-0' || levelId === 'test-room' || this.gridSize <= 10
        ? 1
        : this.gridSize <= 20
          ? 3
          : 5;
    const plannedExtraExits: Array<{
      gx: number;
      gz: number;
      wallDir: { dx: number; dz: number; rotY: number };
    }> = [];
    if (targetExits > 1) {
      const usedPositions: THREE.Vector3[] = [
        new THREE.Vector3(CELL_SIZE, 1.5, CELL_SIZE),
        new THREE.Vector3(bestCell.gx * CELL_SIZE, 1.5, bestCell.gz * CELL_SIZE),
      ];
      const extraCandidates = openCells.filter(
        (c) =>
          Math.hypot(c.gx - 1, c.gz - 1) >= 6 &&
          this.findAdjacentWallDir(c.gx, c.gz) !== null,
      );
      const randEx = this.createSeededRand('extra_exits');
      for (let i = extraCandidates.length - 1; i > 0; i--) {
        const j = Math.floor(randEx() * (i + 1));
        [extraCandidates[i], extraCandidates[j]] = [extraCandidates[j], extraCandidates[i]];
      }
      for (const cand of extraCandidates) {
        if (plannedExtraExits.length >= targetExits - 1) break;
        const wx = cand.gx * CELL_SIZE;
        const wz = cand.gz * CELL_SIZE;
        if (usedPositions.some((p) => Math.hypot(p.x - wx, p.z - wz) < 16)) continue;
        const exWallDir = this.findAdjacentWallDir(cand.gx, cand.gz);
        if (!exWallDir) continue;
        const shaftGx = cand.gx + exWallDir.dx;
        const shaftGz = cand.gz + exWallDir.dz;
        if (
          this.elevatorShaftCells.some((s) => s.gx === shaftGx && s.gz === shaftGz) ||
          (this.noclipWallCell &&
            this.noclipWallCell.gx === shaftGx &&
            this.noclipWallCell.gz === shaftGz)
        ) {
          continue;
        }
        usedPositions.push(new THREE.Vector3(wx, 1.5, wz));
        plannedExtraExits.push({ gx: cand.gx, gz: cand.gz, wallDir: exWallDir });
        if (willBuildElevator) {
          this.elevatorShaftCells.push({ gx: shaftGx, gz: shaftGz });
        }
      }
    }

    const wallTransforms: Array<{ x: number; y: number; z: number; sy: number }> = [];
    for (let gz = 0; gz < this.gridSize; gz++) {
      for (let gx = 0; gx < this.gridSize; gx++) {
        if (this.grid[gz][gx] === 1) {
          if (
            (this.noclipWallCell &&
              gx === this.noclipWallCell.gx &&
              gz === this.noclipWallCell.gz) ||
            this.noclipWarpWalls.some((w) => w.gx === gx && w.gz === gz) ||
            this.elevatorShaftCells.some((s) => s.gx === gx && s.gz === gz)
          ) {
            // ノークリップ先の隠し空間／ワープ壁の奥／中に入れるエレベーターかごにするため、通常壁は生成しない
            continue;
          }
          if (isOutdoorCity) {
            const isBorder = gx === 0 || gz === 0 || gx === this.gridSize - 1 || gz === this.gridSize - 1;
            const bHeight = isBorder
              ? 18 + ((gx * 7 + gz * 13) % 10)
              : 10 + ((gx * 11 + gz * 17) % 14);
            wallTransforms.push({ x: gx * CELL_SIZE, y: bHeight / 2, z: gz * CELL_SIZE, sy: bHeight });
          } else {
            wallTransforms.push({ x: gx * CELL_SIZE, y: WALL_HEIGHT / 2, z: gz * CELL_SIZE, sy: 1 });
          }
        }
      }
    }

    // 400+枚の通常壁・ビルを1回のドローコール（InstancedMesh）に統合して見た目を保ったまま大幅軽量化
    if (wallTransforms.length > 0) {
      const instGeo = isOutdoorCity ? new THREE.BoxGeometry(CELL_SIZE, 1, CELL_SIZE) : wallGeo;
      if (isOutdoorCity) {
        this.disposables.push(instGeo);
      }
      const instMesh = new THREE.InstancedMesh(instGeo, wallMat, wallTransforms.length);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < wallTransforms.length; i++) {
        const t = wallTransforms[i];
        dummy.position.set(t.x, t.y, t.z);
        dummy.scale.set(1, t.sy, 1);
        dummy.updateMatrix();
        instMesh.setMatrixAt(i, dummy.matrix);
      }
      instMesh.instanceMatrix.needsUpdate = true;
      instMesh.computeBoundingSphere();
      this.root.add(instMesh);
      this.wallMeshes.push(instMesh);
      this.disposables.push(instMesh);
    }

    this.exitPos.set(bestCell.gx * CELL_SIZE, 1.5, bestCell.gz * CELL_SIZE);

    // Level 1 Stage 1 (Color Password -> Elevator) & Stage 2 (4 Keys -> 4 Keyholes Door)
    if (levelId === 'level-1' && (level1Stage === 1 || level1Stage === 2)) {
      this.exitLocked = true;
      this.hasLevelKey = false;
      const colors: ColorCodeId[] = ['red', 'blue', 'yellow', 'green'];
      const randPw = this.createSeededRand('color_pw');
      for (let i = colors.length - 1; i > 0; i--) {
        const j = Math.floor(randPw() * (i + 1));
        [colors[i], colors[j]] = [colors[j], colors[i]];
      }
      this.colorPassword = colors;
    } else if (levelId === 'level-3') {
      // Level 3: 9つの配電盤をすべて修理するとエレベーターが直る！
      this.exitLocked = true;
      this.hasLevelKey = false;
    } else {
      this.exitLocked = false;
      this.hasLevelKey = false;
    }

    // レベルごとの出口の仕方に合わせた3D構造（ノークリップ壁 / エレベーター / 階段 / 紫のガラス扉 / 通常の扉）
    const isElevatorExit =
      (levelId === 'level-1' && (level1Stage === 1 || level1Stage === 3)) ||
      levelId === 'level-3' ||
      levelId === 'level-4';
    const isNoclipWallExit = levelId === 'level-0';
    const isStairExit = levelId === 'level-5' || levelId === 'level-6' || levelId === 'level-8';
    const isGlassPortalExit =
      levelId === 'level-11' ||
      levelId === 'level-399' ||
      levelId === 'level-3998' ||
      levelId === 'level-3999';

    const doorColor = this.exitLocked
      ? 0xf59e0b
      : def.isGoal
        ? 0x67e8f9
        : isGlassPortalExit
          ? 0xc084fc
          : 0x4ade80;

    const exitGroup = new THREE.Group();
    let exitCoreMesh: THREE.Mesh;
    let lightPos = new THREE.Vector3(this.exitPos.x, 2.2, this.exitPos.z);

    if (isNoclipWallExit && this.noclipWallCell) {
      // Level 0: 通路にはゴールを置かず、当たり判定のない「偽の壁紙の壁」を配置し、
      // 壁を抜けた先の隠し部屋の中に実際のゴールを置く！
      const nc = this.noclipWallCell;
      const pocketCx = nc.gx * CELL_SIZE;
      const pocketCz = nc.gz * CELL_SIZE;
      const faceX = nc.fromGx * CELL_SIZE + nc.dx * (CELL_SIZE / 2);
      const faceZ = nc.fromGz * CELL_SIZE + nc.dz * (CELL_SIZE / 2);

      // 1. 当たり判定のない「偽の壁」（他の512pxリアル壁より圧倒的に粗い10×10モザイク＆凸凹バンプ＆バグったノイズ壁！）
      const roughNoclipTex = createRoughNoclipWallTexture(def);
      this.noclipWallTex = roughNoclipTex;
      const fakeWallMat = new THREE.MeshStandardMaterial({
        map: roughNoclipTex,
        bumpMap: roughNoclipTex,
        bumpScale: 0.28,
        color: 0xffffff,
        emissive: 0x2a240c,
        emissiveIntensity: 0.5,
        roughness: 1.0,
        metalness: 0.0,
        side: THREE.DoubleSide,
      });
      const fakeWallGeo = new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT, 0.08);
      const glitchBorderMat = new THREE.MeshBasicMaterial({
        color: 0xa3e635,
        transparent: true,
        opacity: 0.58,
      });
      const glitchCyanMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.65,
      });
      const glitchMagentaMat = new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.55,
      });
      const glitchDarkMat = new THREE.MeshBasicMaterial({
        color: 0x09090b,
      });
      const edgeGeo = new THREE.BoxGeometry(0.09, WALL_HEIGHT, 0.14);
      const tearGeo = new THREE.BoxGeometry(1.45, 0.16, 0.14);
      const chunkGeo = new THREE.BoxGeometry(0.68, 0.52, 0.22);
      const crackGeo = new THREE.PlaneGeometry(3.4, 0.28);
      this.disposables.push(
        roughNoclipTex,
        fakeWallMat,
        fakeWallGeo,
        glitchBorderMat,
        glitchCyanMat,
        glitchMagentaMat,
        glitchDarkMat,
        edgeGeo,
        tearGeo,
        chunkGeo,
        crackGeo,
      );

      // ゴール直結壁＆固定ワープ壁すべてを「荒くバグった壁」として統一生成！
      const buildCorruptedNoclipFace = (
        fx: number,
        fz: number,
        rotY: number,
        zOffset: number,
      ) => {
        const g = new THREE.Group();
        g.position.set(fx, 0, fz);
        g.rotation.y = rotY;

        const wall = new THREE.Mesh(fakeWallGeo, fakeWallMat);
        wall.position.set(0, WALL_HEIGHT / 2, zOffset);
        const edgeL = new THREE.Mesh(edgeGeo, glitchBorderMat);
        edgeL.position.set(-1.95, WALL_HEIGHT / 2, zOffset + 0.04);
        const edgeR = new THREE.Mesh(edgeGeo, glitchBorderMat);
        edgeR.position.set(1.95, WALL_HEIGHT / 2, zOffset + 0.04);
        const floorCrack = new THREE.Mesh(crackGeo, glitchBorderMat);
        floorCrack.rotation.x = -Math.PI / 2;
        floorCrack.position.set(0, 0.04, zOffset + 0.38);

        // バグってズレた壁片・RGBノイズ帯を配置（updateで微妙にブレる！）
        const tear1 = new THREE.Mesh(tearGeo, glitchCyanMat);
        tear1.position.set(-0.65, 2.35, zOffset + 0.06);
        const tear2 = new THREE.Mesh(tearGeo, glitchMagentaMat);
        tear2.position.set(0.72, 1.25, zOffset + 0.06);
        const voidChunk = new THREE.Mesh(chunkGeo, glitchDarkMat);
        voidChunk.position.set(-0.25, 1.75, zOffset + 0.05);
        const roughChunk = new THREE.Mesh(chunkGeo, fakeWallMat);
        roughChunk.position.set(0.95, 2.6, zOffset + 0.09);

        this.noclipGlitchBars.push(tear1, tear2, voidChunk);

        const beacon = new THREE.PointLight(0xd9f99d, 1.8, 12);
        beacon.position.set(0, 2.1, zOffset + 1.0);
        g.add(wall, edgeL, edgeR, floorCrack, tear1, tear2, voidChunk, roughChunk, beacon);
        this.root.add(g);
      };

      buildCorruptedNoclipFace(faceX, faceZ, nc.rotY, 0);

      // 固定ワープ用ノークリップ壁（北・西の2ヶ所）にも同じ「荒くバグった壁」＋奥の暗い空間を貼って中に入れるようにする！
      const warpPocketMat = new THREE.MeshStandardMaterial({
        color: 0x0b0a08,
        roughness: 0.96,
        side: THREE.DoubleSide,
      });
      const warpPocketGeo = new THREE.PlaneGeometry(CELL_SIZE, WALL_HEIGHT);
      this.disposables.push(warpPocketMat, warpPocketGeo);

      for (const ww of this.noclipWarpWalls) {
        const wfx = ww.fromGx * CELL_SIZE + ww.dx * (CELL_SIZE / 2);
        const wfz = ww.fromGz * CELL_SIZE + ww.dz * (CELL_SIZE / 2);
        buildCorruptedNoclipFace(wfx, wfz, ww.rotY, 0);

        const wp = new THREE.Group();
        wp.position.set(ww.gx * CELL_SIZE, 0, ww.gz * CELL_SIZE);
        wp.rotation.y = ww.rotY;
        const wb = new THREE.Mesh(warpPocketGeo, warpPocketMat);
        wb.position.set(0, WALL_HEIGHT / 2, -CELL_SIZE / 2 + 0.04);
        const wl = new THREE.Mesh(warpPocketGeo, warpPocketMat);
        wl.rotation.y = Math.PI / 2;
        wl.position.set(-CELL_SIZE / 2 + 0.04, WALL_HEIGHT / 2, 0);
        const wr = new THREE.Mesh(warpPocketGeo, warpPocketMat);
        wr.rotation.y = -Math.PI / 2;
        wr.position.set(CELL_SIZE / 2 - 0.04, WALL_HEIGHT / 2, 0);
        wp.add(wb, wl, wr);
        this.root.add(wp);
      }

      // 2. 壁の奥（隠し部屋）の3方向を囲う暗い壁（マップ外へ落ちないようにする）
      const pocketWallMat = new THREE.MeshStandardMaterial({
        color: 0x1a1810,
        roughness: 0.95,
        side: THREE.DoubleSide,
      });
      const pocketSideGeo = new THREE.PlaneGeometry(CELL_SIZE, WALL_HEIGHT);
      this.disposables.push(pocketWallMat, pocketSideGeo);

      const pocketGroup = new THREE.Group();
      pocketGroup.position.set(pocketCx, 0, pocketCz);
      pocketGroup.rotation.y = nc.rotY;

      // Back wall of pocket (local -Z)
      const backW = new THREE.Mesh(pocketSideGeo, pocketWallMat);
      backW.position.set(0, WALL_HEIGHT / 2, -CELL_SIZE / 2 + 0.04);
      // Left wall (local -X)
      const leftW = new THREE.Mesh(pocketSideGeo, pocketWallMat);
      leftW.rotation.y = Math.PI / 2;
      leftW.position.set(-CELL_SIZE / 2 + 0.04, WALL_HEIGHT / 2, 0);
      // Right wall (local +X)
      const rightW = new THREE.Mesh(pocketSideGeo, pocketWallMat);
      rightW.rotation.y = -Math.PI / 2;
      rightW.position.set(CELL_SIZE / 2 - 0.04, WALL_HEIGHT / 2, 0);
      pocketGroup.add(backW, leftW, rightW);
      this.root.add(pocketGroup);

      // 3. 壁を抜けた先の隠し部屋の中に実際のゴール（光る空間の裂け目）を配置！
      const goalX = pocketCx + nc.dx * 0.45;
      const goalZ = pocketCz + nc.dz * 0.45;
      this.exitPos.set(goalX, 1.5, goalZ);

      const riftMat = new THREE.MeshStandardMaterial({
        color: 0x4ade80,
        emissive: 0x22c55e,
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0.85,
        roughness: 0.2,
      });
      const riftGeo = new THREE.BoxGeometry(1.75, 2.75, 0.26);
      this.disposables.push(riftMat, riftGeo);
      exitCoreMesh = new THREE.Mesh(riftGeo, riftMat);
      exitCoreMesh.position.y = 1.45;
      exitGroup.add(exitCoreMesh);
      exitGroup.position.set(goalX, 0, goalZ);
      exitGroup.rotation.y = nc.rotY;
      lightPos.set(pocketCx, 2.3, pocketCz);
    } else if (isElevatorExit) {
      // 壁に一体化＆中に入って動かせる3D金属製エレベーターかご！
      const steelMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        metalness: 0.78,
        roughness: 0.28,
      });
      const cabWallMat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        metalness: 0.55,
        roughness: 0.38,
        side: THREE.DoubleSide,
      });
      const darkSteelMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.65,
        roughness: 0.4,
      });
      const frameMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        metalness: 0.6,
        roughness: 0.38,
      });
      const lampMat = new THREE.MeshStandardMaterial({
        color: doorColor,
        emissive: doorColor,
        emissiveIntensity: 0.95,
      });
      this.disposables.push(steelMat, cabWallMat, darkSteelMat, frameMat, lampMat);

      // 壁と一体化する外枠（間口 1.92m）
      const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(1.04, WALL_HEIGHT, 0.28), frameMat);
      leftJamb.position.set(-1.48, WALL_HEIGHT / 2, 0.02);
      const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(1.04, WALL_HEIGHT, 0.28), frameMat);
      rightJamb.position.set(1.48, WALL_HEIGHT / 2, 0.02);
      const topTransom = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.72, 0.28), frameMat);
      topTransom.position.set(0, WALL_HEIGHT - 0.36, 0.02);

      // 中に入れるエレベーターかご内部（奥行き 2.8m・左右＆背面ステンレス壁＋室内照明）
      const cabDepth = 2.8;
      const cabBack = new THREE.Mesh(new THREE.BoxGeometry(2.8, WALL_HEIGHT, 0.16), cabWallMat);
      cabBack.position.set(0, WALL_HEIGHT / 2, -cabDepth);
      const cabLeft = new THREE.Mesh(new THREE.BoxGeometry(0.16, WALL_HEIGHT, cabDepth), cabWallMat);
      cabLeft.position.set(-1.38, WALL_HEIGHT / 2, -cabDepth / 2);
      const cabRight = new THREE.Mesh(new THREE.BoxGeometry(0.16, WALL_HEIGHT, cabDepth), cabWallMat);
      cabRight.position.set(1.38, WALL_HEIGHT / 2, -cabDepth / 2);
      const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.08, cabDepth), darkSteelMat);
      cabFloor.position.set(0, 0.04, -cabDepth / 2);
      const cabCeil = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, cabDepth), cabWallMat);
      cabCeil.position.set(0, WALL_HEIGHT - 0.08, -cabDepth / 2);
      const cabLight = new THREE.PointLight(0xe0f2fe, 2.8, 8);
      cabLight.position.set(0, WALL_HEIGHT - 0.35, -cabDepth / 2);

      // エレベーター内部の操作パネル
      const insidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.34), darkSteelMat);
      insidePanel.position.set(1.24, 1.35, -0.75);
      const insideBtn = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.14), lampMat);
      insideBtn.position.set(1.22, 1.42, -0.75);

      // 開閉アニメーション対応の両開きステンレス扉（解錠時は開いており中に入れる！）
      const startOpen = !this.exitLocked;
      this.elevatorDoorsTargetOpen = startOpen;
      const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.66, 0.1), steelMat);
      leftDoor.position.set(startOpen ? -1.28 : -0.48, 1.33, 0.04);
      const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.66, 0.1), steelMat);
      rightDoor.position.set(startOpen ? 1.28 : 0.48, 1.33, 0.04);
      this.elevatorDoorLeft = leftDoor;
      this.elevatorDoorRight = rightDoor;

      const indicator = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 0.14), lampMat);
      indicator.position.set(0, WALL_HEIGHT - 0.38, 0.14);
      const btnBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.1), darkSteelMat);
      btnBox.position.set(1.18, 1.36, 0.16);
      const btnLamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), lampMat);
      btnLamp.position.set(1.18, 1.4, 0.18);

      exitGroup.add(
        leftJamb,
        rightJamb,
        topTransom,
        cabBack,
        cabLeft,
        cabRight,
        cabFloor,
        cabCeil,
        cabLight,
        insidePanel,
        insideBtn,
        leftDoor,
        rightDoor,
        indicator,
        btnBox,
        btnLamp,
      );
      exitCoreMesh = indicator;

      if (exitWallDir) {
        const faceX = bestCell.gx * CELL_SIZE + exitWallDir.dx * (CELL_SIZE / 2);
        const faceZ = bestCell.gz * CELL_SIZE + exitWallDir.dz * (CELL_SIZE / 2);
        exitGroup.position.set(faceX, 0, faceZ);
        exitGroup.rotation.y = exitWallDir.rotY;
        // エレベーター壁・扉の当たり判定を登録（貫通バグを完全に防止！）
        this.addLocalWallBox(faceX, 0, faceZ, exitWallDir.rotY, -1.48, 0.02, 1.04, 0.32);
        this.addLocalWallBox(faceX, 0, faceZ, exitWallDir.rotY, 1.48, 0.02, 1.04, 0.32);
        this.addLocalWallBox(faceX, 0, faceZ, exitWallDir.rotY, 0, -cabDepth, 2.8, 0.24);
        this.addLocalWallBox(faceX, 0, faceZ, exitWallDir.rotY, -1.38, -cabDepth / 2, 0.24, cabDepth);
        this.addLocalWallBox(faceX, 0, faceZ, exitWallDir.rotY, 1.38, -cabDepth / 2, 0.24, cabDepth);
        this.addLocalWallBox(faceX, 0, faceZ, exitWallDir.rotY, 0, 0.04, 1.92, 0.22, 3.6, undefined, true);
        // エレベーターかごの中（解錠時）／扉の前（施錠時）で判定できるようにかご入口付近へ配置
        this.exitPos.set(
          faceX + exitWallDir.dx * 0.65,
          1.5,
          faceZ + exitWallDir.dz * 0.65,
        );
        lightPos.set(faceX - exitWallDir.dx * 0.9, 2.5, faceZ - exitWallDir.dz * 0.9);
      } else {
        exitGroup.position.set(this.exitPos.x, 0, this.exitPos.z);
      }
    } else if (isStairExit) {
      // 3D 下り階段（次の暗層へ降りるステップ）
      const stepMat = new THREE.MeshStandardMaterial({
        color: 0x475569,
        emissive: doorColor,
        emissiveIntensity: 0.25,
        roughness: 0.85,
      });
      this.disposables.push(stepMat);
      let firstStep: THREE.Mesh | null = null;
      for (let s = 0; s < 5; s++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.26, 0.55), stepMat);
        step.position.set(0, 0.14 + s * 0.22, -0.9 + s * 0.45);
        exitGroup.add(step);
        if (!firstStep) firstStep = step;
      }
      exitCoreMesh = firstStep!;
      exitGroup.position.set(this.exitPos.x, 0, this.exitPos.z);
    } else if (isGlassPortalExit) {
      // 紫／シアンの透過ガラス扉（Level 11 / 399 / 3999 用）
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e1b4b, metalness: 0.5, roughness: 0.3 });
      const glassMat = new THREE.MeshStandardMaterial({
        color: doorColor,
        emissive: doorColor,
        emissiveIntensity: 0.8,
        transparent: true,
        opacity: 0.65,
        roughness: 0.1,
      });
      this.disposables.push(frameMat, glassMat);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.0, 0.32), frameMat);
      frame.position.y = 1.5;
      exitCoreMesh = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.72, 0.36), glassMat);
      exitCoreMesh.position.y = 1.42;
      exitGroup.add(frame, exitCoreMesh);
      exitGroup.position.set(this.exitPos.x, 0, this.exitPos.z);
    } else {
      // 通常の立体ドア（壁がある場合は壁面に沿わせて自然に配置）
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
      const doorMat = new THREE.MeshStandardMaterial({
        color: doorColor,
        emissive: doorColor,
        emissiveIntensity: 0.72,
        roughness: 0.25,
      });
      const handleMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, metalness: 0.8, roughness: 0.2 });
      this.disposables.push(frameMat, doorMat, handleMat);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.95, 0.24), frameMat);
      frame.position.y = 1.48;
      exitCoreMesh = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.65, 0.28), doorMat);
      exitCoreMesh.position.y = 1.48;
      const handle = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), handleMat);
      handle.position.set(0.55, 1.43, 0.18);
      exitGroup.add(frame, exitCoreMesh, handle);

      if (exitWallDir) {
        const faceX = bestCell.gx * CELL_SIZE + exitWallDir.dx * (CELL_SIZE / 2);
        const faceZ = bestCell.gz * CELL_SIZE + exitWallDir.dz * (CELL_SIZE / 2);
        exitGroup.position.set(faceX, 0, faceZ);
        exitGroup.rotation.y = exitWallDir.rotY;
        this.exitPos.set(
          faceX - exitWallDir.dx * 1.05,
          1.5,
          faceZ - exitWallDir.dz * 1.05,
        );
        lightPos.set(faceX - exitWallDir.dx * 0.85, 2.2, faceZ - exitWallDir.dz * 0.85);
      } else {
        exitGroup.position.set(this.exitPos.x, 0, this.exitPos.z);
      }
    }

    this.root.add(exitGroup);
    this.exitPortalMesh = exitCoreMesh;

    const exitLight = new THREE.PointLight(doorColor, isDark ? 1.8 : 2.6, 14, 1.8);
    exitLight.position.copy(lightPos);
    this.root.add(exitLight);
    this.exitLight = exitLight;

    // ステージサイズに応じた複数出口を壁に違和感なく配置（エレベーター階層はすべての追加エレベーターも中に入れる実物かご！）
    for (const plan of plannedExtraExits) {
      const wx = plan.gx * CELL_SIZE;
      const wz = plan.gz * CELL_SIZE;
      const exWallDir = plan.wallDir;

      if (willBuildElevator) {
        const faceX = wx + exWallDir.dx * (CELL_SIZE / 2 - 0.14);
        const faceZ = wz + exWallDir.dz * (CELL_SIZE / 2 - 0.14);
        const startOpen = !this.exitLocked;
        const steelMat = new THREE.MeshStandardMaterial({
          color: 0x94a3b8,
          metalness: 0.78,
          roughness: 0.28,
        });
        const cabWallMat = new THREE.MeshStandardMaterial({
          color: 0x64748b,
          metalness: 0.55,
          roughness: 0.38,
          side: THREE.DoubleSide,
        });
        const darkSteelMat = new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          metalness: 0.65,
          roughness: 0.4,
        });
        const frameMat = new THREE.MeshStandardMaterial({
          color: 0x334155,
          metalness: 0.6,
          roughness: 0.38,
        });
        const lampMat = new THREE.MeshStandardMaterial({
          color: doorColor,
          emissive: doorColor,
          emissiveIntensity: 0.95,
        });
        this.disposables.push(steelMat, cabWallMat, darkSteelMat, frameMat, lampMat);

        const exGroup = new THREE.Group();
        const cabDepth = 2.8;
        const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(1.04, WALL_HEIGHT, 0.28), frameMat);
        leftJamb.position.set(-1.48, WALL_HEIGHT / 2, 0.02);
        const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(1.04, WALL_HEIGHT, 0.28), frameMat);
        rightJamb.position.set(1.48, WALL_HEIGHT / 2, 0.02);
        const topTransom = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.72, 0.28), frameMat);
        topTransom.position.set(0, WALL_HEIGHT - 0.36, 0.02);

        const cabBack = new THREE.Mesh(new THREE.BoxGeometry(2.8, WALL_HEIGHT, 0.16), cabWallMat);
        cabBack.position.set(0, WALL_HEIGHT / 2, -cabDepth);
        const cabLeft = new THREE.Mesh(new THREE.BoxGeometry(0.16, WALL_HEIGHT, cabDepth), cabWallMat);
        cabLeft.position.set(-1.38, WALL_HEIGHT / 2, -cabDepth / 2);
        const cabRight = new THREE.Mesh(new THREE.BoxGeometry(0.16, WALL_HEIGHT, cabDepth), cabWallMat);
        cabRight.position.set(1.38, WALL_HEIGHT / 2, -cabDepth / 2);
        const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.08, cabDepth), darkSteelMat);
        cabFloor.position.set(0, 0.04, -cabDepth / 2);
        const cabCeil = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, cabDepth), cabWallMat);
        cabCeil.position.set(0, WALL_HEIGHT - 0.08, -cabDepth / 2);

        const insidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.34), darkSteelMat);
        insidePanel.position.set(1.24, 1.35, -0.75);
        const insideBtn = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.14), lampMat);
        insideBtn.position.set(1.22, 1.42, -0.75);

        const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.66, 0.1), steelMat);
        leftDoor.position.set(startOpen ? -1.28 : -0.48, 1.33, 0.04);
        const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.66, 0.1), steelMat);
        rightDoor.position.set(startOpen ? 1.28 : 0.48, 1.33, 0.04);
        this.extraElevatorDoors.push({ left: leftDoor, right: rightDoor });

        const indicator = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.24, 0.14), lampMat);
        indicator.position.set(0, 2.86, 0.16);
        exGroup.add(
          leftJamb,
          rightJamb,
          topTransom,
          cabBack,
          cabLeft,
          cabRight,
          cabFloor,
          cabCeil,
          insidePanel,
          insideBtn,
          leftDoor,
          rightDoor,
          indicator,
        );
        exGroup.position.set(faceX, 0, faceZ);
        exGroup.rotation.y = exWallDir.rotY;

        // 追加エレベーターのかご壁＆開閉扉の当たり判定を登録（中に入れて貫通しない！）
        this.addLocalWallBox(faceX, 0, faceZ, exWallDir.rotY, 0, -cabDepth, 2.8, 0.24, WALL_HEIGHT);
        this.addLocalWallBox(faceX, 0, faceZ, exWallDir.rotY, -1.38, -cabDepth / 2, 0.24, cabDepth, WALL_HEIGHT);
        this.addLocalWallBox(faceX, 0, faceZ, exWallDir.rotY, 1.38, -cabDepth / 2, 0.24, cabDepth, WALL_HEIGHT);
        this.addLocalWallBox(faceX, 0, faceZ, exWallDir.rotY, 0, 0.04, 1.9, 0.22, WALL_HEIGHT, undefined, true);

        const exPos = new THREE.Vector3(
          faceX + exWallDir.dx * 1.15,
          1.5,
          faceZ + exWallDir.dz * 1.15,
        );
        this.extraExitPositions.push(exPos);

        const exLight = new THREE.PointLight(doorColor, isDark ? 1.5 : 2.1, 12, 1.8);
        exLight.position.set(exPos.x, 2.5, exPos.z);
        this.root.add(exGroup, exLight);
        this.extraExitMeshes.push(indicator);
        this.extraExitLights.push(exLight);
      } else {
        const exPos = new THREE.Vector3(wx, 1.5, wz);
        this.extraExitPositions.push(exPos);

        // 各レベルの Fandom Wiki 出口仕様に完全に合わせた自然な3D出口構造を壁に密着配置！
        const { group: exGroup, coreMesh: exDoor } = this.buildWikiThemedExitMesh(
          levelId,
          doorColor,
          def,
        );
        exGroup.position.set(
          wx + exWallDir.dx * (CELL_SIZE / 2 - 0.16),
          0,
          wz + exWallDir.dz * (CELL_SIZE / 2 - 0.16),
        );
        exGroup.rotation.y = exWallDir.rotY;
        const exLight = new THREE.PointLight(doorColor, isDark ? 1.5 : 2.1, 12, 1.8);
        exLight.position.set(wx, 2.3, wz);
        this.root.add(exGroup, exLight);
        this.extraExitMeshes.push(exDoor);
        this.extraExitLights.push(exLight);
      }
    }

    // Level-specific 3D architectural props & decor!
    this.buildLevelDecorations(levelId, openCells, bestCell, def);

    // Ceiling lights (disabled on dark physics levels and outdoor city; capped for 30x30 mobile WebGL performance)
    if (!isDark && !isOutdoorCity) {
      const isLargeWorld = this.gridSize >= 20;
      const lightStep = isLargeWorld ? 7 : def.isSafeLevel ? 3 : 4;
      const lightRadius = isLargeWorld ? 26 : 14;
      const lightDecay = isLargeWorld ? 1.35 : 1.6;
      const maxLights = 16;
      for (let gz = 2; gz < this.gridSize - 1 && this.level1Lights.length < maxLights; gz += lightStep) {
        for (let gx = 2; gx < this.gridSize - 1 && this.level1Lights.length < maxLights; gx += lightStep) {
          if (this.grid[gz][gx] === 0) {
            const pt = new THREE.PointLight(
              def.lightColor,
              def.isSafeLevel ? 1.35 : 1.05,
              lightRadius,
              lightDecay,
            );
            pt.position.set(gx * CELL_SIZE, WALL_HEIGHT - 0.35, gz * CELL_SIZE);
            this.root.add(pt);
            this.level1Lights.push(pt);
          }
        }
      }
    }

    this.spawnWorldPickups(openCells, bestCell, def);
    this.restoreWallNotes(levelId);
  }

  /**
   * 各レベルの Fandom Wiki の脱出方法に沿った自然な3D出口構造を生成する
   */
  private buildWikiThemedExitMesh(
    levelId: string,
    doorColor: number,
    def: LevelDefinition,
  ): { group: THREE.Group; coreMesh: THREE.Mesh } {
    const group = new THREE.Group();
    const glowMat = new THREE.MeshStandardMaterial({
      color: doorColor,
      emissive: doorColor,
      emissiveIntensity: 0.8,
      roughness: 0.22,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.6,
      roughness: 0.38,
    });
    this.disposables.push(glowMat, frameMat);

    // 1. Level 0: 荒いノークリップの裂け目（偽の壁紙＋光の裂け目）
    if (levelId === 'level-0') {
      const roughTex = createRoughNoclipWallTexture(def);
      const roughMat = new THREE.MeshStandardMaterial({
        map: roughTex,
        emissive: 0x3b3510,
        emissiveIntensity: 0.35,
        roughness: 1.0,
      });
      this.disposables.push(roughTex, roughMat);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(2.4, WALL_HEIGHT, 0.14), roughMat);
      panel.position.y = WALL_HEIGHT / 2;
      const crack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.5, 0.22), glowMat);
      crack.position.y = 1.35;
      group.add(panel, crack);
      return { group, coreMesh: crack };
    }

    // 2. 階段・エスカレーター系（Level 5 / 6 / 8 / 52 / 2500）
    if (
      levelId === 'level-5' ||
      levelId === 'level-6' ||
      levelId === 'level-8' ||
      levelId === 'level-52' ||
      levelId === 'level-2500'
    ) {
      const stepMat = new THREE.MeshStandardMaterial({
        color: 0x475569,
        emissive: doorColor,
        emissiveIntensity: 0.28,
        roughness: 0.85,
      });
      this.disposables.push(stepMat);
      let core: THREE.Mesh | null = null;
      for (let s = 0; s < 5; s++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.24, 0.5), stepMat);
        step.position.set(0, 0.12 + s * 0.22, -0.85 + s * 0.42);
        group.add(step);
        if (!core) core = step;
      }
      return { group, coreMesh: core! };
    }

    // 3. エレベーター系（Level 1 / 3 / 4）
    if (levelId === 'level-1' || levelId === 'level-3' || levelId === 'level-4') {
      const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.78, roughness: 0.28 });
      this.disposables.push(steelMat);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.1, 0.26), frameMat);
      frame.position.y = 1.55;
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.6, 0.3), steelMat);
      door.position.y = 1.32;
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 0.34), glowMat);
      lamp.position.y = 2.86;
      group.add(frame, door, lamp);
      return { group, coreMesh: lamp };
    }

    // 4. 円形エアロック・潜水ハッチ系（Level 797 / 2000）
    if (levelId === 'level-797' || levelId === 'level-2000') {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.28, 16), frameMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 1.45;
      const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.34, 16), glowMat);
      hatch.rotation.x = Math.PI / 2;
      hatch.position.y = 1.45;
      group.add(ring, hatch);
      return { group, coreMesh: hatch };
    }

    // 5. アーチ・ゲート・裂け目系（Level 9 / 10 / 14 / 23 / 37 / 66 / 94 / 150 / 998 / 1000 / 1500 / 3000）
    if (
      levelId === 'level-9' ||
      levelId === 'level-10' ||
      levelId === 'level-14' ||
      levelId === 'level-23' ||
      levelId === 'level-37' ||
      levelId === 'level-66' ||
      levelId === 'level-94' ||
      levelId === 'level-150' ||
      levelId === 'level-998' ||
      levelId === 'level-1000' ||
      levelId === 'level-1500' ||
      levelId === 'level-3000'
    ) {
      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.0, 0.32), frameMat);
      pL.position.set(-1.0, 1.5, 0);
      const pR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.0, 0.32), frameMat);
      pR.position.set(1.0, 1.5, 0);
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.34, 0.36), frameMat);
      top.position.set(0, 3.0, 0);
      const portal = new THREE.Mesh(
        new THREE.BoxGeometry(1.65, 2.7, 0.14),
        new THREE.MeshStandardMaterial({
          color: doorColor,
          emissive: doorColor,
          emissiveIntensity: 0.72,
          transparent: true,
          opacity: 0.65,
        }),
      );
      portal.position.y = 1.38;
      group.add(pL, pR, top, portal);
      return { group, coreMesh: portal };
    }

    // 6. ガラス扉・標準のテーマ扉（Level 11 / 399 / 3998 / 3999 / ホテル・家・図書館等）
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.95, 0.26), frameMat);
    frame.position.y = 1.48;
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.56, 2.65, 0.3), glowMat);
    door.position.y = 1.48;
    group.add(frame, door);
    return { group, coreMesh: door };
  }

  private buildLevelDecorations(
    levelId: string,
    openCells: Array<{ gx: number; gz: number }>,
    exitCell: { gx: number; gz: number },
    def: LevelDefinition,
  ): void {
    const usable = openCells.filter(
      (c) =>
        Math.hypot(c.gx - 1, c.gz - 1) > 1.5 &&
        Math.hypot(c.gx - exitCell.gx, c.gz - exitCell.gz) > 1.5,
    );

    if (levelId === 'level-3') {
      // Level 3: Electrical Station — 高圧変圧器キャビネット・配電盤LED・天井＆壁の金属電線管・黄色警戒ライン・発電機ユニット！
      const steelMat = new THREE.MeshStandardMaterial({ color: 0x3f4752, metalness: 0.7, roughness: 0.35 });
      const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x1e242b, metalness: 0.65, roughness: 0.45 });
      const copperMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.78, roughness: 0.28 });
      const warnYellowMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0x854d0e,
        emissiveIntensity: 0.28,
        roughness: 0.6,
      });
      const ledRedMat = new THREE.MeshStandardMaterial({
        color: 0xff3b3b,
        emissive: 0xef4444,
        emissiveIntensity: 1.0,
      });
      const ledGreenMat = new THREE.MeshStandardMaterial({
        color: 0x4ade80,
        emissive: 0x22c55e,
        emissiveIntensity: 0.95,
      });
      const ledAmberMat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.9,
      });
      const cabinetGeo = new THREE.BoxGeometry(1.15, 2.35, 0.72);
      const pipeGeo = new THREE.CylinderGeometry(0.08, 0.08, 3.8, 8);
      const coilGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.95, 10);
      const warnStripGeo = new THREE.PlaneGeometry(2.6, 0.26);
      const ledGeo = new THREE.BoxGeometry(0.11, 0.11, 0.06);
      this.disposables.push(
        steelMat,
        darkSteelMat,
        copperMat,
        warnYellowMat,
        ledRedMat,
        ledGreenMat,
        ledAmberMat,
        cabinetGeo,
        pipeGeo,
        coilGeo,
        warnStripGeo,
        ledGeo,
      );

      const propCount = Math.min(26, usable.length);
      for (let i = 0; i < propCount; i++) {
        const cell = usable[Math.floor((i * usable.length) / propCount)];
        const cx = cell.gx * CELL_SIZE;
        const cz = cell.gz * CELL_SIZE;

        // 天井の金属電線管＆銅パイプ（2本並列）
        const pipe1 = new THREE.Mesh(pipeGeo, steelMat);
        pipe1.rotation.z = Math.PI / 2;
        pipe1.position.set(cx, WALL_HEIGHT - 0.22, cz - 0.45);
        const pipe2 = new THREE.Mesh(pipeGeo, copperMat);
        pipe2.rotation.z = Math.PI / 2;
        pipe2.position.set(cx, WALL_HEIGHT - 0.22, cz + 0.45);
        this.root.add(pipe1, pipe2);

        // 高圧変圧器・配電盤キャビネット（点滅風の赤・緑・アンバーLED付き）
        if (i % 2 === 0) {
          const g = new THREE.Group();
          const cab = new THREE.Mesh(cabinetGeo, darkSteelMat);
          cab.position.y = 1.18;
          const coil = new THREE.Mesh(coilGeo, copperMat);
          coil.position.set(0, 2.48, 0);
          const led1 = new THREE.Mesh(ledGeo, i % 4 === 0 ? ledRedMat : ledGreenMat);
          led1.position.set(-0.28, 1.85, 0.37);
          const led2 = new THREE.Mesh(ledGeo, ledAmberMat);
          led2.position.set(0.0, 1.85, 0.37);
          const led3 = new THREE.Mesh(ledGeo, ledGreenMat);
          led3.position.set(0.28, 1.85, 0.37);
          const warnStrip = new THREE.Mesh(warnStripGeo, warnYellowMat);
          warnStrip.rotation.x = -Math.PI / 2;
          warnStrip.position.set(0, 0.025, 0.55);
          g.add(cab, coil, led1, led2, led3, warnStrip);
          g.position.set(cx + 1.18, 0, cz - 1.18);
          g.rotation.y = (i % 4) * (Math.PI / 2);
          this.root.add(g);
        }
      }

      // Level 3: 修理可能な「9つの配電盤」をマップ各地に配置（9つすべて直すとエレベーターが直る！）
      const breakerCount = Math.min(9, usable.length);
      for (let b = 0; b < breakerCount; b++) {
        const cell = usable[Math.floor(((b + 0.5) * usable.length) / breakerCount)];
        const bx = cell.gx * CELL_SIZE;
        const bz = cell.gz * CELL_SIZE;

        const panelGroup = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.65, 0.52), darkSteelMat);
        body.position.y = 0.95;
        const lampMat = new THREE.MeshStandardMaterial({
          color: 0xff3b3b,
          emissive: 0xef4444,
          emissiveIntensity: 1.0,
        });
        this.disposables.push(lampMat);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.12), lampMat);
        lamp.position.set(0, 1.52, 0.28);
        const lever = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.18), warnYellowMat);
        lever.position.set(0, 1.05, 0.28);
        const pt = new THREE.PointLight(0xef4444, 2.2, 8);
        pt.position.set(0, 1.6, 0.5);
        panelGroup.add(body, lamp, lever, pt);
        panelGroup.position.set(bx, 0, bz);
        this.root.add(panelGroup);

        this.breakerPanels.push({
          id: `l3_breaker_${b}`,
          position: new THREE.Vector3(bx, 1.2, bz),
          lampMesh: lamp,
          light: pt,
          fixed: false,
        });
      }
      return;
    }

    if (levelId === 'level-8') {
      // Level 8: Cave System — 天井の鍾乳石・床の石筍・岩塊クラスター
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x3c3732, roughness: 0.96 });
      const mossRockMat = new THREE.MeshStandardMaterial({ color: 0x3a4235, roughness: 0.94 });
      const stalactiteGeo = new THREE.ConeGeometry(0.32, 1.35, 7);
      const stalagmiteGeo = new THREE.ConeGeometry(0.38, 1.05, 7);
      const boulderGeo = new THREE.DodecahedronGeometry(0.55, 0);
      this.disposables.push(rockMat, mossRockMat, stalactiteGeo, stalagmiteGeo, boulderGeo);

      const caveCount = Math.min(24, usable.length);
      for (let i = 0; i < caveCount; i++) {
        const cell = usable[Math.floor((i * usable.length) / caveCount)];
        const cx = cell.gx * CELL_SIZE;
        const cz = cell.gz * CELL_SIZE;
        const topCone = new THREE.Mesh(stalactiteGeo, rockMat);
        topCone.rotation.x = Math.PI;
        topCone.position.set(cx + (i % 2 === 0 ? 1.1 : -1.1), WALL_HEIGHT - 0.62, cz + 0.9);
        this.root.add(topCone);

        if (i % 2 === 0) {
          const botCone = new THREE.Mesh(stalagmiteGeo, rockMat);
          botCone.position.set(cx - 1.25, 0.52, cz - 1.15);
          this.root.add(botCone);
        } else {
          const boulder = new THREE.Mesh(boulderGeo, mossRockMat);
          boulder.position.set(cx + 1.2, 0.35, cz - 1.2);
          boulder.rotation.set(i * 0.4, i * 0.7, 0);
          this.root.add(boulder);
        }
      }
      return;
    }

    if (levelId === 'level-37') {
      // Level 37: The Poolrooms — 中に入って泳げるエメラルド水盤・巨大中央プール・ステンレスはしご
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.42,
        transparent: true,
        opacity: 0.62,
        roughness: 0.08,
        side: THREE.DoubleSide,
      });
      const deepFloorMat = new THREE.MeshStandardMaterial({
        color: 0x0e7490,
        emissive: 0x0891b2,
        emissiveIntensity: 0.25,
        roughness: 0.35,
      });
      const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.18 });
      const tileRimMat = new THREE.MeshStandardMaterial({ color: 0xe0f7fa, roughness: 0.28 });
      const railGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.5, 8);
      const rungGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.56, 8);
      this.disposables.push(waterMat, deepFloorMat, chromeMat, tileRimMat, railGeo, rungGeo);

      const addEnterablePool = (cx: number, cz: number, width: number, depth: number, withLadder: boolean) => {
        const waterY = 0.78;
        const surfaceGeo = new THREE.PlaneGeometry(width, depth);
        const surface = new THREE.Mesh(surfaceGeo, waterMat);
        surface.rotation.x = -Math.PI / 2;
        surface.position.set(cx, waterY, cz);
        this.root.add(surface);

        const bottomGeo = new THREE.PlaneGeometry(width, depth);
        const bottom = new THREE.Mesh(bottomGeo, deepFloorMat);
        bottom.rotation.x = -Math.PI / 2;
        bottom.position.set(cx, 0.02, cz);
        this.root.add(bottom);

        // Low decorative tile rim (no collision — player walks straight into the pool!)
        const rimH = 0.12;
        const rimT = 0.22;
        const rimNGeo = new THREE.BoxGeometry(width + rimT * 2, rimH, rimT);
        const rimEGeo = new THREE.BoxGeometry(rimT, rimH, depth);
        const rimN = new THREE.Mesh(rimNGeo, tileRimMat);
        rimN.position.set(cx, rimH / 2, cz - depth / 2 - rimT / 2);
        const rimS = new THREE.Mesh(rimNGeo, tileRimMat);
        rimS.position.set(cx, rimH / 2, cz + depth / 2 + rimT / 2);
        const rimW = new THREE.Mesh(rimEGeo, tileRimMat);
        rimW.position.set(cx - width / 2 - rimT / 2, rimH / 2, cz);
        const rimE = new THREE.Mesh(rimEGeo, tileRimMat);
        rimE.position.set(cx + width / 2 + rimT / 2, rimH / 2, cz);
        this.root.add(rimN, rimS, rimW, rimE);
        this.disposables.push(surfaceGeo, bottomGeo, rimNGeo, rimEGeo);

        this.poolBasins.push({
          minX: cx - width / 2,
          maxX: cx + width / 2,
          minZ: cz - depth / 2,
          maxZ: cz + depth / 2,
          waterY,
        });

        if (withLadder) {
          const ladder = new THREE.Group();
          const rL = new THREE.Mesh(railGeo, chromeMat);
          rL.position.set(-0.28, 0.75, 0);
          const rR = new THREE.Mesh(railGeo, chromeMat);
          rR.position.set(0.28, 0.75, 0);
          const rung1 = new THREE.Mesh(rungGeo, chromeMat);
          rung1.rotation.z = Math.PI / 2;
          rung1.position.set(0, 0.45, 0);
          const rung2 = new THREE.Mesh(rungGeo, chromeMat);
          rung2.rotation.z = Math.PI / 2;
          rung2.position.set(0, 0.95, 0);
          ladder.add(rL, rR, rung1, rung2);
          ladder.position.set(cx + width / 2 - 0.12, 0, cz);
          this.root.add(ladder);
        }
      };

      // 大中央プール（吹き抜けの中央に大きな遊泳プール！）
      const midWorld = ((this.gridSize - 1) / 2) * CELL_SIZE;
      addEnterablePool(midWorld, midWorld, CELL_SIZE * 4.2, CELL_SIZE * 4.2, true);

      // さらに通路沿いにも入れるプールを複数配置
      const poolCount = Math.min(14, usable.length);
      for (let i = 0; i < poolCount; i++) {
        const cell = usable[Math.floor((i * usable.length) / poolCount)];
        const cx = cell.gx * CELL_SIZE;
        const cz = cell.gz * CELL_SIZE;
        if (Math.abs(cx - midWorld) < CELL_SIZE * 3 && Math.abs(cz - midWorld) < CELL_SIZE * 3) {
          continue;
        }
        addEnterablePool(cx, cz, 3.3, 3.3, i % 2 === 0);
      }
      return;
    }

    if (levelId === 'level-40' || levelId === 'level-399' || levelId === 'level-3999') {
      // Neon Arcade / Level 3999 — 輝くネオンアーケード筐体＆天井ネオンバー！
      const cabMat = new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.4, metalness: 0.35 });
      const neonColors = [0xf472b6, 0x38bdf8, 0xa855f7, 0x4ade80, 0xfacc15];
      const cabGeo = new THREE.BoxGeometry(0.86, 1.85, 0.78);
      const scrGeo = new THREE.PlaneGeometry(0.64, 0.48);
      const barGeo = new THREE.BoxGeometry(2.6, 0.08, 0.12);
      this.disposables.push(cabMat, cabGeo, scrGeo, barGeo);

      const arcCount = Math.min(20, usable.length);
      for (let i = 0; i < arcCount; i++) {
        const cell = usable[Math.floor((i * usable.length) / arcCount)];
        const cx = cell.gx * CELL_SIZE;
        const cz = cell.gz * CELL_SIZE;
        const col = neonColors[i % neonColors.length];
        const neonMat = new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.95,
        });
        this.disposables.push(neonMat);

        const cab = new THREE.Group();
        const body = new THREE.Mesh(cabGeo, cabMat);
        body.position.y = 0.92;
        const scr = new THREE.Mesh(scrGeo, neonMat);
        scr.position.set(0, 1.32, 0.4);
        const marquee = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.16, 0.12), neonMat);
        marquee.position.set(0, 1.75, 0.36);
        cab.add(body, scr, marquee);
        cab.position.set(cx + 1.25, 0, cz - 1.25);
        cab.rotation.y = (i % 4) * (Math.PI / 2);
        this.root.add(cab);

        if (i % 2 === 0) {
          const bar = new THREE.Mesh(barGeo, neonMat);
          bar.position.set(cx, WALL_HEIGHT - 0.16, cz);
          this.root.add(bar);
        }
      }
      return;
    }

    if (levelId === 'level-11') {
      // Level 11: Outdoor Endless City — Streetlamps & urban street props along wide avenues
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.5 });
      const lampMat = new THREE.MeshStandardMaterial({
        color: 0xfef9c3,
        emissive: 0xfde047,
        emissiveIntensity: 0.9,
      });
      const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, 5.2, 8);
      const headGeo = new THREE.BoxGeometry(0.45, 0.22, 0.45);
      const benchMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
      const benchGeo = new THREE.BoxGeometry(1.4, 0.48, 0.52);
      this.disposables.push(poleMat, lampMat, poleGeo, headGeo, benchMat, benchGeo);

      for (let i = 0; i < Math.min(12, usable.length); i++) {
        const cell = usable[Math.floor((i * usable.length) / 12)];
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.set(cell.gx * CELL_SIZE + 1.45, 2.6, cell.gz * CELL_SIZE + 1.45);
        const head = new THREE.Mesh(headGeo, lampMat);
        head.position.set(cell.gx * CELL_SIZE + 1.45, 5.25, cell.gz * CELL_SIZE + 1.45);
        this.root.add(pole, head);

        if (i % 3 === 0) {
          const bench = new THREE.Mesh(benchGeo, benchMat);
          bench.position.set(cell.gx * CELL_SIZE - 1.2, 0.24, cell.gz * CELL_SIZE + 1.2);
          this.root.add(bench);
        }
      }
      return;
    }

    if (levelId === 'level-4') {
      // Level 4: Office Desks + PCs (Monitors + Keyboards!)
      const deskMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.7 });
      const pcCaseMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.5 });
      const screenMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.7,
      });
      const deskGeo = new THREE.BoxGeometry(1.5, 0.78, 0.75);
      const monGeo = new THREE.BoxGeometry(0.62, 0.45, 0.38);
      const scrGeo = new THREE.PlaneGeometry(0.5, 0.34);
      const kbGeo = new THREE.BoxGeometry(0.55, 0.05, 0.2);
      this.disposables.push(deskMat, pcCaseMat, screenMat, deskGeo, monGeo, scrGeo, kbGeo);

      for (let i = 0; i < Math.min(8, usable.length); i++) {
        const cell = usable[Math.floor((i * usable.length) / 8)];
        const group = new THREE.Group();
        const desk = new THREE.Mesh(deskGeo, deskMat);
        desk.position.y = 0.39;
        const monitor = new THREE.Mesh(monGeo, pcCaseMat);
        monitor.position.set(0, 1.0, -0.12);
        const screen = new THREE.Mesh(scrGeo, screenMat);
        screen.position.set(0, 1.0, 0.08);
        const keyboard = new THREE.Mesh(kbGeo, pcCaseMat);
        keyboard.position.set(0, 0.81, 0.2);
        group.add(desk, monitor, screen, keyboard);
        group.position.set(cell.gx * CELL_SIZE + 0.9, 0, cell.gz * CELL_SIZE - 0.9);
        group.rotation.y = (i % 4) * (Math.PI / 2);
        this.root.add(group);
      }
      return;
    }

    if (levelId === 'level-5') {
      // Level 5: Terror Hotel — Crimson carpets, gold-trimmed columns & warm hotel sconces
      const carpetMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.9 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35, metalness: 0.6 });
      const lampMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.9,
      });
      const carpetGeo = new THREE.PlaneGeometry(1.9, 3.6);
      const colGeo = new THREE.CylinderGeometry(0.18, 0.22, WALL_HEIGHT, 10);
      const lampGeo = new THREE.SphereGeometry(0.16, 10, 10);
      this.disposables.push(carpetMat, goldMat, lampMat, carpetGeo, colGeo, lampGeo);

      for (let i = 0; i < Math.min(10, usable.length); i++) {
        const cell = usable[Math.floor((i * usable.length) / 10)];
        const carpet = new THREE.Mesh(carpetGeo, carpetMat);
        carpet.rotation.x = -Math.PI / 2;
        carpet.position.set(cell.gx * CELL_SIZE, 0.02, cell.gz * CELL_SIZE);
        this.root.add(carpet);

        if (i % 2 === 0) {
          const col = new THREE.Mesh(colGeo, goldMat);
          col.position.set(cell.gx * CELL_SIZE + 1.35, WALL_HEIGHT / 2, cell.gz * CELL_SIZE + 1.35);
          const lamp = new THREE.Mesh(lampGeo, lampMat);
          lamp.position.set(cell.gx * CELL_SIZE + 1.35, 2.35, cell.gz * CELL_SIZE + 1.1);
          this.root.add(col, lamp);
        }
      }
      return;
    }

    if (levelId === 'level-1') {
      // 全ステージ共通の駐車場ディテール（白線駐車枠・車止め・天井蛍光灯・三角コーン）
      this.buildParkingGarageProps(usable, this.level1Stage >= 3);

      if (this.level1Stage === 1) {
        // Stage 1: 色紙と番号の紙を4か所に配置（パスワードの順番に色を入力 → エレベーター）
        const colorHex: Record<ColorCodeId, string> = {
          red: '#ef4444',
          blue: '#3b82f6',
          yellow: '#eab308',
          green: '#22c55e',
        };
        const colorName: Record<ColorCodeId, string> = {
          red: '赤',
          blue: '青',
          yellow: '黄',
          green: '緑',
        };

        for (let i = 0; i < 4 && i < usable.length; i++) {
          const cell = usable[Math.floor(((i + 1) * usable.length) / 5)];
          const cx = cell.gx * CELL_SIZE;
          const cz = cell.gz * CELL_SIZE;
          const col = this.colorPassword[i];

          // 色紙 (Color paper on floor)
          const colorPaper = new THREE.Mesh(
            new THREE.PlaneGeometry(0.95, 0.95),
            new THREE.MeshBasicMaterial({ color: colorHex[col], side: THREE.DoubleSide }),
          );
          colorPaper.rotation.x = -Math.PI / 2;
          colorPaper.position.set(cx - 0.45, 0.04, cz);
          this.root.add(colorPaper);

          // 番号の紙 (Number paper right beside it!)
          const numTex = createWallNoteTexture(`番号 ①②③④ → 【 ${i + 1}番: ${colorName[col]} 】`);
          const numMat = new THREE.MeshBasicMaterial({ map: numTex, transparent: true, side: THREE.DoubleSide });
          const numMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.72), numMat);
          numMesh.position.set(cx + 0.35, 0.9, cz);
          this.root.add(numMesh);
          this.disposables.push(numTex, numMat);

          this.colorClues.push({
            order: i + 1,
            color: col,
            position: new THREE.Vector3(cx, 1.0, cz),
            discovered: false,
          });
        }
      } else if (this.level1Stage === 2) {
        // Stage 2: Escape the Backrooms風の安全地帯・避難部屋を4か所設置（各部屋の中に鍵が1つずつ配置される！）
        const wallAwareCells = usable.filter((c) => this.findAdjacentWallDir(c.gx, c.gz) !== null);
        const pool = wallAwareCells.length >= 4 ? wallAwareCells : usable;

        for (let i = 0; i < Math.min(4, pool.length); i++) {
          const cell = pool[Math.floor(((i + 1) * pool.length) / 5)];
          const wallDir = this.findAdjacentWallDir(cell.gx, cell.gz) ?? { dx: 0, dz: -1, rotY: 0 };
          const room = this.buildEscapeSafeRoom(cell, wallDir, {
            signText: `SAFE ZONE ${i + 1} — 安全地帯`,
            closableDoor: true,
            includeSupplies: false,
          });
          if (room.shelter) {
            this.shelterRooms.push(room.shelter);
          }
        }
      } else {
        // Stage 3 (暗闇の立体駐車場) & Stage 4 (停電する駐車場)
        // Stage 4: Escape the Backrooms風のずっと明るい安全地帯（物資・木箱・蛍光灯・スチール扉枠）＋ ランダム当たり扉4つ！
        if (this.level1Stage === 4 && usable.length >= 5) {
          const wallAwareSafe = usable.filter((c) => this.findAdjacentWallDir(c.gx, c.gz) !== null);
          const safeCell =
            wallAwareSafe[Math.floor(wallAwareSafe.length * 0.25)] ??
            usable[Math.floor(usable.length * 0.25)];
          const safeWallDir =
            this.findAdjacentWallDir(safeCell.gx, safeCell.gz) ?? { dx: 0, dz: -1, rotY: 0 };

          const { center } = this.buildEscapeSafeRoom(safeCell, safeWallDir, {
            signText: 'SAFE ZONE — 安全地帯 (物資あり)',
            closableDoor: false,
            includeSupplies: true,
          });
          this.safeRefugePositions.push(center);

          // ランダムゴール扉を 4 つ配置（うち1つが Level 2 への当たり扉！）
          const realIdx = Math.floor(Math.random() * 4);
          const dMatBase = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 0.65,
          });
          this.disposables.push(dMatBase);

          const doorCandidates = usable.filter(
            (c) => Math.hypot(c.gx - safeCell.gx, c.gz - safeCell.gz) > 1.5,
          );
          for (let i = 0; i < 4 && doorCandidates.length > 0; i++) {
            const c = doorCandidates[Math.floor(((i + 1) * doorCandidates.length) / 5)];
            const dWallDir = this.findAdjacentWallDir(c.gx, c.gz);
            const dMat = dMatBase.clone();
            this.disposables.push(dMat);
            const dMesh = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.6, 0.26), dMat);
            let dx = c.gx * CELL_SIZE;
            let dz = c.gz * CELL_SIZE;
            if (dWallDir) {
              dx = c.gx * CELL_SIZE + dWallDir.dx * (CELL_SIZE / 2 - 0.14);
              dz = c.gz * CELL_SIZE + dWallDir.dz * (CELL_SIZE / 2 - 0.14);
              dMesh.rotation.y = dWallDir.rotY;
            }
            dMesh.position.set(dx, 1.3, dz);
            const dLight = new THREE.PointLight(0x38bdf8, 1.8, 9);
            dLight.position.set(
              dWallDir ? dx - dWallDir.dx * 0.7 : dx,
              2.2,
              dWallDir ? dz - dWallDir.dz * 0.7 : dz,
            );
            this.root.add(dMesh, dLight);
            this.randomDoors.push({
              id: `rdoor_${i}`,
              position: new THREE.Vector3(
                dWallDir ? dx - dWallDir.dx * 0.75 : dx,
                1.3,
                dWallDir ? dz - dWallDir.dz * 0.75 : dz,
              ),
              doorMesh: dMesh,
              isRealExit: i === realIdx,
              tried: false,
            });
          }
          // Stage 4 uses the random doors instead of the single standard exit portal
          if (this.exitPortalMesh) {
            this.exitPortalMesh.visible = false;
          }
        }
      }
      return;
    }

    if (def.isSafeLevel) {
      const beaconGeo = new THREE.CylinderGeometry(0.18, 0.26, 1.1, 10);
      const beaconColor = def.id === 'level-37' ? 0x38bdf8 : def.id === 'level-974' ? 0xf472b6 : 0xfef08a;
      const beaconMat = new THREE.MeshStandardMaterial({
        color: beaconColor,
        emissive: beaconColor,
        emissiveIntensity: 0.65,
      });
      this.disposables.push(beaconGeo, beaconMat);

      for (let i = 0; i < Math.min(4, usable.length); i++) {
        const c = usable[Math.floor(((i + 1) * usable.length) / 5)];
        if (!c) continue;
        const pillar = new THREE.Mesh(beaconGeo, beaconMat);
        pillar.position.set(c.gx * CELL_SIZE, 0.55, c.gz * CELL_SIZE);
        this.root.add(pillar);
      }
      return;
    }

    // その他の全レベルにもテーマ固有の3Dランドマーク＆装飾を配置！
    this.buildExtendedThemeProps(levelId, usable, def);
  }

  /**
   * Level 9 / 10 / 14 / 18 / 19 / 23 / 52 / 66 / 94 / 150 / 188 / 200 / 500 / 666 /
   * 797 / 906 / 974 / 998 / 1000 / 1500 / 2000 / 2500 / 3000 / 3500 / 3998 の専用3D建築・装飾
   */
  private buildExtendedThemeProps(
    levelId: string,
    usable: Array<{ gx: number; gz: number }>,
    def: LevelDefinition,
  ): void {
    const pickCells = (count: number) => {
      const res: Array<{ gx: number; gz: number }> = [];
      const n = Math.min(count, usable.length);
      for (let i = 0; i < n; i++) {
        res.push(usable[Math.floor((i * usable.length) / n)]);
      }
      return res;
    };

    if (levelId === 'level-9') {
      // 真夜中の郊外住宅街：街灯＋青い光＋家屋の窓明かり＋矢印標識
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.4 });
      const lampMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, emissive: 0x60a5fa, emissiveIntensity: 0.95 });
      const signMat = new THREE.MeshStandardMaterial({ color: 0x15803d, emissive: 0x166534, emissiveIntensity: 0.4 });
      const poleGeo = new THREE.CylinderGeometry(0.07, 0.1, 4.6, 8);
      const lampGeo = new THREE.SphereGeometry(0.22, 8, 8);
      const signGeo = new THREE.BoxGeometry(0.9, 0.35, 0.08);
      this.disposables.push(poleMat, lampMat, signMat, poleGeo, lampGeo, signGeo);
      for (const [i, c] of pickCells(16).entries()) {
        const cx = c.gx * CELL_SIZE;
        const cz = c.gz * CELL_SIZE;
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.set(cx + 1.3, 2.3, cz + 1.3);
        const lamp = new THREE.Mesh(lampGeo, lampMat);
        lamp.position.set(cx + 1.3, 4.65, cz + 1.3);
        this.root.add(pole, lamp);
        if (i % 4 === 0) {
          const sign = new THREE.Mesh(signGeo, signMat);
          sign.position.set(cx + 1.3, 2.4, cz + 1.15);
          this.root.add(sign);
        }
      }
      return;
    }

    if (levelId === 'level-10') {
      // 麦畑（The Bumper Crop）：黄金色の麦の穂パッチ＆木製フェンス
      const wheatMat = new THREE.MeshStandardMaterial({ color: 0xd4a93a, roughness: 0.92 });
      const fenceMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
      const wheatGeo = new THREE.BoxGeometry(2.6, 0.85, 2.6);
      const postGeo = new THREE.BoxGeometry(0.14, 1.1, 0.14);
      const railGeo = new THREE.BoxGeometry(2.8, 0.12, 0.08);
      this.disposables.push(wheatMat, fenceMat, wheatGeo, postGeo, railGeo);
      for (const [i, c] of pickCells(28).entries()) {
        const cx = c.gx * CELL_SIZE;
        const cz = c.gz * CELL_SIZE;
        if (i % 3 !== 0) {
          const patch = new THREE.Mesh(wheatGeo, wheatMat);
          patch.position.set(cx, 0.42, cz);
          this.root.add(patch);
        } else {
          const p1 = new THREE.Mesh(postGeo, fenceMat);
          p1.position.set(cx - 1.3, 0.55, cz + 1.3);
          const p2 = new THREE.Mesh(postGeo, fenceMat);
          p2.position.set(cx + 1.3, 0.55, cz + 1.3);
          const r = new THREE.Mesh(railGeo, fenceMat);
          r.position.set(cx, 0.82, cz + 1.3);
          this.root.add(p1, p2, r);
        }
      }
      return;
    }

    if (levelId === 'level-52') {
      // 学校の廊下（School Halls）：青い金属ロッカー列＋教室の机＋緑の黒板
      const lockerMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, metalness: 0.45, roughness: 0.45 });
      const deskMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.8 });
      const boardMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.7 });
      const lockerGeo = new THREE.BoxGeometry(0.55, 1.95, 2.2);
      const deskGeo = new THREE.BoxGeometry(0.95, 0.72, 0.62);
      const boardGeo = new THREE.BoxGeometry(2.2, 1.05, 0.08);
      this.disposables.push(lockerMat, deskMat, boardMat, lockerGeo, deskGeo, boardGeo);
      for (const [i, c] of pickCells(22).entries()) {
        const cx = c.gx * CELL_SIZE;
        const cz = c.gz * CELL_SIZE;
        if (i % 2 === 0) {
          const locker = new THREE.Mesh(lockerGeo, lockerMat);
          locker.position.set(cx + 1.5, 0.98, cz);
          this.root.add(locker);
        } else {
          const desk = new THREE.Mesh(deskGeo, deskMat);
          desk.position.set(cx - 0.9, 0.36, cz);
          this.root.add(desk);
          if (i % 5 === 1) {
            const board = new THREE.Mesh(boardGeo, boardMat);
            board.position.set(cx, 1.55, cz - 1.65);
            this.root.add(board);
          }
        }
      }
      return;
    }

    if (levelId === 'level-66') {
      // 霧の沼地（The Swamp）：木道ボードウォーク＋枯れ木＋淡い沼ランタン
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92 });
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x2d241e, roughness: 0.96 });
      const glowMat = new THREE.MeshStandardMaterial({ color: 0xbef264, emissive: 0x84cc16, emissiveIntensity: 0.85 });
      const plankGeo = new THREE.BoxGeometry(2.4, 0.14, 3.6);
      const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 4.8, 7);
      const lanternGeo = new THREE.SphereGeometry(0.16, 8, 8);
      this.disposables.push(woodMat, trunkMat, glowMat, plankGeo, trunkGeo, lanternGeo);
      for (const [i, c] of pickCells(24).entries()) {
        const cx = c.gx * CELL_SIZE;
        const cz = c.gz * CELL_SIZE;
        const plank = new THREE.Mesh(plankGeo, woodMat);
        plank.position.set(cx, 0.08, cz);
        this.root.add(plank);
        if (i % 2 === 0) {
          const tree = new THREE.Mesh(trunkGeo, trunkMat);
          tree.position.set(cx + 1.45, 2.4, cz - 1.3);
          this.root.add(tree);
        }
        if (i % 4 === 0) {
          const l = new THREE.Mesh(lanternGeo, glowMat);
          l.position.set(cx - 1.2, 1.2, cz);
          this.root.add(l);
        }
      }
      return;
    }

    if (levelId === 'level-94') {
      // Motion（夕暮れのアニメーション住宅と城）：パステル絵本風の小家＆遠くの城シルエット
      const houseColors = [0xfef3c7, 0xfce7f3, 0xe0f2fe, 0xdcfce7];
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x4c1d95, roughness: 0.8 });
      const winMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: 0.85 });
      const bodyGeo = new THREE.BoxGeometry(2.4, 2.2, 2.4);
      const roofGeo = new THREE.ConeGeometry(1.9, 1.3, 4);
      const winGeo = new THREE.PlaneGeometry(0.55, 0.55);
      this.disposables.push(roofMat, winMat, bodyGeo, roofGeo, winGeo);
      for (const [i, c] of pickCells(14).entries()) {
        const hMat = new THREE.MeshStandardMaterial({ color: houseColors[i % houseColors.length], roughness: 0.85 });
        this.disposables.push(hMat);
        const g = new THREE.Group();
        const b = new THREE.Mesh(bodyGeo, hMat);
        b.position.y = 1.1;
        const r = new THREE.Mesh(roofGeo, roofMat);
        r.rotation.y = Math.PI / 4;
        r.position.y = 2.85;
        const w = new THREE.Mesh(winGeo, winMat);
        w.position.set(0, 1.25, 1.22);
        g.add(b, r, w);
        g.position.set(c.gx * CELL_SIZE, 0, c.gz * CELL_SIZE);
        this.root.add(g);
      }
      return;
    }

    if (levelId === 'level-188') {
      // The Courtyard（ホテル中庭）：中庭の噴水・ベンチ＋見下ろす無数のホテル窓！
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.8 });
      const waterMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.35 });
      const winLitMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde047, emissiveIntensity: 0.7 });
      const winDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3 });
      this.disposables.push(stoneMat, waterMat, winLitMat, winDarkMat);
      const mid = (this.gridSize / 2) * CELL_SIZE;
      const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 0.8, 16), stoneMat);
      basin.position.set(mid, 0.4, mid);
      const pool = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 0.12, 16), waterMat);
      pool.position.set(mid, 0.82, mid);
      this.root.add(basin, pool);
      // 周囲を取り囲むホテル壁の高層窓列
      const winGeo = new THREE.BoxGeometry(1.1, 1.6, 0.14);
      this.disposables.push(winGeo);
      for (let k = 2; k < this.gridSize - 2; k += 2) {
        for (const floorY of [4.8, 7.6, 10.4]) {
          const mat = (k + Math.round(floorY)) % 3 === 0 ? winLitMat : winDarkMat;
          const wN = new THREE.Mesh(winGeo, mat);
          wN.position.set(k * CELL_SIZE, floorY, CELL_SIZE * 0.52);
          const wS = new THREE.Mesh(winGeo, mat);
          wS.position.set(k * CELL_SIZE, floorY, (this.gridSize - 1.52) * CELL_SIZE);
          this.root.add(wN, wS);
        }
      }
      return;
    }

    if (levelId === 'level-906') {
      // Cygnus Archive（大図書館）：天井まで届く木製本棚＆カラフルな蔵書＋閲覧テーブル
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
      const bookColors = [0xb91c1c, 0x1d4ed8, 0x15803d, 0xa16207, 0x6d28d9];
      const shelfGeo = new THREE.BoxGeometry(0.65, 3.2, 2.6);
      const bookRowGeo = new THREE.BoxGeometry(0.7, 0.32, 2.3);
      this.disposables.push(woodMat, shelfGeo, bookRowGeo);
      for (const [i, c] of pickCells(24).entries()) {
        const cx = c.gx * CELL_SIZE;
        const cz = c.gz * CELL_SIZE;
        const shelf = new THREE.Mesh(shelfGeo, woodMat);
        shelf.position.set(cx + 1.45, 1.6, cz);
        this.root.add(shelf);
        const bMat = new THREE.MeshStandardMaterial({ color: bookColors[i % bookColors.length], roughness: 0.7 });
        this.disposables.push(bMat);
        const row = new THREE.Mesh(bookRowGeo, bMat);
        row.position.set(cx + 1.45, 1.5, cz);
        this.root.add(row);
      }
      return;
    }

    if (levelId === 'level-974') {
      // Kitty's House（ピンクの可愛い屋敷）：パステルピンクのラグ・クッション・星ランプ
      const rugMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.9 });
      const cushionMat = new THREE.MeshStandardMaterial({ color: 0xfce7f3, roughness: 0.85 });
      const starMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.9 });
      const rugGeo = new THREE.CircleGeometry(1.5, 16);
      const cushGeo = new THREE.CylinderGeometry(0.45, 0.5, 0.24, 12);
      const starGeo = new THREE.OctahedronGeometry(0.22, 0);
      this.disposables.push(rugMat, cushionMat, starMat, rugGeo, cushGeo, starGeo);
      for (const c of pickCells(18)) {
        const cx = c.gx * CELL_SIZE;
        const cz = c.gz * CELL_SIZE;
        const rug = new THREE.Mesh(rugGeo, rugMat);
        rug.rotation.x = -Math.PI / 2;
        rug.position.set(cx, 0.03, cz);
        const cush = new THREE.Mesh(cushGeo, cushionMat);
        cush.position.set(cx + 1.1, 0.12, cz - 1.1);
        const star = new THREE.Mesh(starGeo, starMat);
        star.position.set(cx, WALL_HEIGHT - 0.55, cz);
        this.root.add(rug, cush, star);
      }
      return;
    }

    if (levelId === 'level-1500') {
      // Crystal Corridors：発光するシアン結晶クラスター
      const crysMat = new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0x0284c7,
        emissiveIntensity: 0.85,
        roughness: 0.15,
      });
      const crysGeo = new THREE.OctahedronGeometry(0.55, 0);
      this.disposables.push(crysMat, crysGeo);
      for (const [i, c] of pickCells(22).entries()) {
        const m = new THREE.Mesh(crysGeo, crysMat);
        m.scale.set(0.7, 1.9, 0.7);
        m.position.set(c.gx * CELL_SIZE + 1.3, 0.85, c.gz * CELL_SIZE - 1.2);
        m.rotation.set(0.2, i * 0.6, 0.15);
        this.root.add(m);
      }
      return;
    }

    if (levelId === 'level-2000') {
      // The Millennial Vault：巨大な丸型金庫扉＆金属保管ボックス
      const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.8, roughness: 0.25 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.75, roughness: 0.3 });
      const wheelGeo = new THREE.CylinderGeometry(1.15, 1.15, 0.22, 16);
      const spokeGeo = new THREE.BoxGeometry(1.7, 0.12, 0.28);
      this.disposables.push(steelMat, goldMat, wheelGeo, spokeGeo);
      for (const c of pickCells(12)) {
        const g = new THREE.Group();
        const w = new THREE.Mesh(wheelGeo, steelMat);
        w.rotation.x = Math.PI / 2;
        const s1 = new THREE.Mesh(spokeGeo, goldMat);
        const s2 = new THREE.Mesh(spokeGeo, goldMat);
        s2.rotation.z = Math.PI / 2;
        g.add(w, s1, s2);
        g.position.set(c.gx * CELL_SIZE + 1.4, 1.45, c.gz * CELL_SIZE);
        this.root.add(g);
      }
      return;
    }

    // その他（Level 14 / 18 / 19 / 23 / 150 / 200 / 500 / 666 / 797 / 998 / 1000 / 2500 / 3000 / 3500 / 3998）：
    // 各レベルのアクセントカラーで発光するテーマ象徴アーチ＆オブジェを配置！
    const accentColor = new THREE.Color(def.wallAccent);
    const propMat = new THREE.MeshStandardMaterial({
      color: def.wallColor,
      emissive: accentColor,
      emissiveIntensity: 0.45,
      roughness: 0.55,
      metalness: 0.35,
    });
    const pillarGeo = new THREE.BoxGeometry(0.45, WALL_HEIGHT - 0.1, 0.45);
    const beamGeo = new THREE.BoxGeometry(3.2, 0.22, 0.35);
    this.disposables.push(propMat, pillarGeo, beamGeo);
    for (const c of pickCells(18)) {
      const cx = c.gx * CELL_SIZE;
      const cz = c.gz * CELL_SIZE;
      const pL = new THREE.Mesh(pillarGeo, propMat);
      pL.position.set(cx - 1.45, WALL_HEIGHT / 2, cz);
      const pR = new THREE.Mesh(pillarGeo, propMat);
      pR.position.set(cx + 1.45, WALL_HEIGHT / 2, cz);
      const top = new THREE.Mesh(beamGeo, propMat);
      top.position.set(cx, WALL_HEIGHT - 0.2, cz);
      this.root.add(pL, pR, top);
    }
  }

  /**
   * Level 1 立体駐車場・地下駐車場用の3D建築装飾：
   * ・白線の駐車枠（ペア）＋ コンクリート車止めブロック
   * ・通路の黄色センターライン＆オレンジ三角コーン
   * ・天井の露出コンクリート梁＆蛍光灯バー
   * ・ステージ3/4（駐車場フロア）では放置された駐車車両も配置！
   */
  private buildParkingGarageProps(
    usable: Array<{ gx: number; gz: number }>,
    includeParkedCars: boolean,
  ): void {
    const whiteLineMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const curbMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.92 });
    const coneMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0x9a3412,
      emissiveIntensity: 0.25,
      roughness: 0.5,
    });
    const coneStripeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x52525b, roughness: 0.9 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe0f2fe,
      emissiveIntensity: this.level1Stage === 3 ? 0.12 : 0.75,
    });

    const stallLineGeo = new THREE.PlaneGeometry(0.14, 3.2);
    const dashLineGeo = new THREE.PlaneGeometry(0.16, 1.5);
    const curbGeo = new THREE.BoxGeometry(1.85, 0.16, 0.24);
    const coneGeo = new THREE.ConeGeometry(0.22, 0.62, 10);
    const coneBandGeo = new THREE.CylinderGeometry(0.11, 0.15, 0.12, 10);
    const beamGeo = new THREE.BoxGeometry(3.8, 0.24, 0.34);
    const tubeGeo = new THREE.BoxGeometry(1.5, 0.08, 0.16);
    this.disposables.push(
      whiteLineMat,
      yellowLineMat,
      curbMat,
      coneMat,
      coneStripeMat,
      beamMat,
      lampMat,
      stallLineGeo,
      dashLineGeo,
      curbGeo,
      coneGeo,
      coneBandGeo,
      beamGeo,
      tubeGeo,
    );

    const bayCount = Math.min(includeParkedCars ? 42 : 20, usable.length);
    for (let i = 0; i < bayCount; i++) {
      const cell = usable[Math.floor((i * usable.length) / bayCount)];
      const cx = cell.gx * CELL_SIZE;
      const cz = cell.gz * CELL_SIZE;

      // 白線の駐車枠（左右ペア）
      const leftLine = new THREE.Mesh(stallLineGeo, whiteLineMat);
      leftLine.rotation.x = -Math.PI / 2;
      leftLine.position.set(cx - 1.35, 0.025, cz);
      const rightLine = new THREE.Mesh(stallLineGeo, whiteLineMat);
      rightLine.rotation.x = -Math.PI / 2;
      rightLine.position.set(cx + 1.35, 0.025, cz);
      this.root.add(leftLine, rightLine);

      // 車止めブロック（コンクリート輪止め）
      if (i % 2 === 0) {
        const curb = new THREE.Mesh(curbGeo, curbMat);
        curb.position.set(cx, 0.08, cz - 1.35);
        this.root.add(curb);
      }

      // 黄色センターライン＆天井梁＋蛍光灯
      if (i % 3 === 0) {
        const dash = new THREE.Mesh(dashLineGeo, yellowLineMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(cx, 0.028, cz + 1.1);
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.position.set(cx, WALL_HEIGHT - 0.12, cz);
        const tube = new THREE.Mesh(tubeGeo, lampMat);
        tube.position.set(cx, WALL_HEIGHT - 0.28, cz);
        this.root.add(dash, beam, tube);
      }

      // オレンジの三角コーン
      if (i % 5 === 1) {
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.set(cx + 1.25, 0.31, cz + 1.2);
        const band = new THREE.Mesh(coneBandGeo, coneStripeMat);
        band.position.set(cx + 1.25, 0.36, cz + 1.2);
        this.root.add(cone, band);
      }
    }

    // 立体駐車場フロア（Stage 3 & 4）：駐車枠に放置された乗用車を数台配置
    if (includeParkedCars && usable.length >= 16) {
      const carColors = [0x334155, 0x7f1d1d, 0x1e3a8a, 0x3f3f46, 0xd4d4d8];
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.7,
        roughness: 0.2,
      });
      const tailMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0x991b1b,
        emissiveIntensity: 0.5,
      });
      const bodyGeo = new THREE.BoxGeometry(1.75, 0.62, 3.2);
      const cabinGeo = new THREE.BoxGeometry(1.52, 0.52, 1.75);
      const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.22, 10);
      const tailGeo = new THREE.BoxGeometry(0.32, 0.14, 0.06);
      this.disposables.push(wheelMat, glassMat, tailMat, bodyGeo, cabinGeo, wheelGeo, tailGeo);

      const carSlots = Math.min(8, Math.floor(usable.length / 24));
      for (let i = 0; i < carSlots; i++) {
        const cell = usable[Math.floor(((i + 0.5) * usable.length) / carSlots)];
        if (!cell) continue;
        // 安全地帯やスタート周辺を避ける
        if (Math.hypot(cell.gx - 1, cell.gz - 1) < 3.5) continue;

        const paintMat = new THREE.MeshStandardMaterial({
          color: carColors[i % carColors.length],
          metalness: 0.45,
          roughness: 0.4,
        });
        this.disposables.push(paintMat);

        const car = new THREE.Group();
        const body = new THREE.Mesh(bodyGeo, paintMat);
        body.position.y = 0.55;
        const cabin = new THREE.Mesh(cabinGeo, glassMat);
        cabin.position.set(0, 1.08, -0.1);
        car.add(body, cabin);

        for (const [wx, wz] of [
          [-0.86, 1.0],
          [0.86, 1.0],
          [-0.86, -1.0],
          [0.86, -1.0],
        ]) {
          const w = new THREE.Mesh(wheelGeo, wheelMat);
          w.rotation.z = Math.PI / 2;
          w.position.set(wx, 0.28, wz);
          car.add(w);
        }

        const tl = new THREE.Mesh(tailGeo, tailMat);
        tl.position.set(-0.56, 0.62, 1.61);
        const tr = new THREE.Mesh(tailGeo, tailMat);
        tr.position.set(0.56, 0.62, 1.61);
        car.add(tl, tr);

        car.position.set(cell.gx * CELL_SIZE, 0, cell.gz * CELL_SIZE);
        car.rotation.y = (i % 2) * Math.PI;
        this.root.add(car);
      }
    }
  }

  /**
   * Escape the Backrooms の安全地帯（Safe Room / Shelter）を3D建築として生成：
   * ・壁に沿った3面コンクリート囲い＋タイル床＋天井スラブ
   * ・停電時でも消えない白色蛍光灯バー2本＋明るい室内照明
   * ・正面スチール製ドア枠＋緑色の発光「SAFE ZONE」サイン
   * ・木製物資クレート＆棚（物資ありモード時はその上にアイテムを配置）
   */
  private buildEscapeSafeRoom(
    cell: { gx: number; gz: number },
    wallDir: { dx: number; dz: number; rotY: number },
    options: {
      signText: string;
      closableDoor: boolean;
      includeSupplies: boolean;
      worldOrigin?: { x: number; y: number; z: number };
      roomW?: number;
      roomD?: number;
    },
  ): { center: THREE.Vector3; doorMesh: THREE.Mesh; shelter?: ShelterRoom } {
    const cx = options.worldOrigin ? options.worldOrigin.x : cell.gx * CELL_SIZE;
    const cy = options.worldOrigin ? options.worldOrigin.y : 0;
    const cz = options.worldOrigin ? options.worldOrigin.z : cell.gz * CELL_SIZE;

    const concreteMat = new THREE.MeshStandardMaterial({
      color: 0xd6d3d1,
      roughness: 0.85,
      metalness: 0.05,
    });
    const floorTileMat = new THREE.MeshStandardMaterial({
      color: 0xe7e5e4,
      roughness: 0.72,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.55,
      roughness: 0.42,
    });
    const steelDoorMat = new THREE.MeshStandardMaterial({
      color: options.closableDoor ? 0x64748b : 0x475569,
      metalness: 0.65,
      roughness: 0.35,
    });
    const tubeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfefce8,
      emissiveIntensity: 1.0,
    });
    const greenSignMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.9,
    });
    const crateMat = new THREE.MeshStandardMaterial({
      color: 0x92400e,
      roughness: 0.88,
    });
    this.disposables.push(
      concreteMat,
      floorTileMat,
      trimMat,
      steelDoorMat,
      tubeMat,
      greenSignMat,
      crateMat,
    );

    const group = new THREE.Group();
    group.position.set(cx, cy, cz);
    group.rotation.y = wallDir.rotY;

    // Escape the Backrooms 風の広い安全地帯 ＋ 正面両サイドにクリアな透明ガラス窓！
    const roomW = options.roomW ?? 6.8;
    const roomD = options.roomD ?? 6.2;
    const roomH = WALL_HEIGHT - 0.06;

    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.1,
      transparent: true,
      opacity: 0.14,
      roughness: 0.08,
      metalness: 0.2,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.disposables.push(glassMat);

    // 明るいタイル床＆天井
    const pad = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.06, roomD), floorTileMat);
    pad.position.set(0, 0.03, 0);
    const ceil = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.14, roomD), concreteMat);
    ceil.position.set(0, roomH, 0);

    // 背面壁（隣接壁側 local -Z）＋左右の側面壁
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, 0.22), concreteMat);
    backWall.position.set(0, roomH / 2, -roomD / 2 + 0.11);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, roomH, roomD), concreteMat);
    leftWall.position.set(-roomW / 2 + 0.11, roomH / 2, 0);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, roomH, roomD), concreteMat);
    rightWall.position.set(roomW / 2 - 0.11, roomH / 2, 0);

    // 正面（local +Z）：中央スチール扉枠（幅1.64m）＋ 左右に透明度の高いガラス窓
    const frontZ = roomD / 2 - 0.11;
    const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.72, 0.22), concreteMat);
    frontHeader.position.set(0, roomH - 0.36, frontZ);

    const doorHalf = 0.84;
    const winW = Math.max(1.2, roomW / 2 - doorHalf);
    const winLeftX = -(doorHalf + winW / 2);
    const winRightX = doorHalf + winW / 2;

    const sillL = new THREE.Mesh(new THREE.BoxGeometry(winW, 1.05, 0.22), concreteMat);
    sillL.position.set(winLeftX, 0.525, frontZ);
    const glassL = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.14, 1.5, 0.04), glassMat);
    glassL.position.set(winLeftX, 1.82, frontZ);
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.09, 0.24), trimMat);
    frameL.position.set(winLeftX, 1.08, frontZ);
    const mullionL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.54, 0.2), trimMat);
    mullionL.position.set(winLeftX, 1.82, frontZ);

    const sillR = new THREE.Mesh(new THREE.BoxGeometry(winW, 1.05, 0.22), concreteMat);
    sillR.position.set(winRightX, 0.525, frontZ);
    const glassR = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.14, 1.5, 0.04), glassMat);
    glassR.position.set(winRightX, 1.82, frontZ);
    const frameR = new THREE.Mesh(new THREE.BoxGeometry(winW, 0.09, 0.24), trimMat);
    frameR.position.set(winRightX, 1.08, frontZ);
    const mullionR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.54, 0.2), trimMat);
    mullionR.position.set(winRightX, 1.82, frontZ);

    const doorFrameL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.62, 0.26), trimMat);
    doorFrameL.position.set(-doorHalf, 1.31, frontZ);
    const doorFrameR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.62, 0.26), trimMat);
    doorFrameR.position.set(doorHalf, 1.31, frontZ);
    const doorFrameTop = new THREE.Mesh(new THREE.BoxGeometry(doorHalf * 2 + 0.12, 0.12, 0.26), trimMat);
    doorFrameTop.position.set(0, 2.62, frontZ);

    // 扉のみ出入り可能にするため、4面の壁＋左右窓壁に当たり判定を登録！
    this.addLocalWallBox(cx, cy, cz, wallDir.rotY, 0, -roomD / 2 + 0.11, roomW, 0.26);
    this.addLocalWallBox(cx, cy, cz, wallDir.rotY, -roomW / 2 + 0.11, 0, 0.26, roomD);
    this.addLocalWallBox(cx, cy, cz, wallDir.rotY, roomW / 2 - 0.11, 0, 0.26, roomD);
    this.addLocalWallBox(cx, cy, cz, wallDir.rotY, winLeftX, frontZ, winW, 0.26);
    this.addLocalWallBox(cx, cy, cz, wallDir.rotY, winRightX, frontZ, winW, 0.26);

    // 上部の緑色に光る SAFE ROOM / EXIT 誘導灯
    const exitSignBox = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.26, 0.12), greenSignMat);
    exitSignBox.position.set(0, 2.94, frontZ + 0.12);

    // 停電中でも光り続ける天井の蛍光灯バー 4 本
    const tubeGeo = new THREE.BoxGeometry(2.1, 0.08, 0.15);
    this.disposables.push(tubeGeo);
    const tube1 = new THREE.Mesh(tubeGeo, tubeMat);
    tube1.position.set(-1.55, roomH - 0.12, -1.2);
    const tube2 = new THREE.Mesh(tubeGeo, tubeMat);
    tube2.position.set(1.55, roomH - 0.12, -1.2);
    const tube3 = new THREE.Mesh(tubeGeo, tubeMat);
    tube3.position.set(-1.55, roomH - 0.12, 1.2);
    const tube4 = new THREE.Mesh(tubeGeo, tubeMat);
    tube4.position.set(1.55, roomH - 0.12, 1.2);

    // 室内の木製物資クレート＆作業テーブル＆棚（広い安全地帯に余裕を持って配置）
    const crate1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.75, 0.95), crateMat);
    crate1.position.set(-2.4, 0.4, -2.2);
    const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.62, 0.85), crateMat);
    crate2.position.set(2.4, 0.34, -2.2);
    const crate3 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.7), crateMat);
    crate3.position.set(-2.45, 1.05, -2.25);
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.72), trimMat);
    shelf.position.set(0, 0.92, -2.45);
    const shelfTop = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.72), trimMat);
    shelfTop.position.set(0, 1.72, -2.45);
    const shelfBot = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.72), trimMat);
    shelfBot.position.set(0, 0.22, -2.45);
    const shelfPostGeo = new THREE.BoxGeometry(0.07, 1.9, 0.07);
    this.disposables.push(shelfPostGeo);
    for (const [px, pz] of [
      [-1.16, -2.76],
      [1.16, -2.76],
      [-1.16, -2.14],
      [1.16, -2.14],
    ]) {
      const post = new THREE.Mesh(shelfPostGeo, trimMat);
      post.position.set(px, 0.95, pz);
      group.add(post);
    }
    group.add(shelfTop, shelfBot);

    // スチール扉本体（Stage 2鍵ステージは現実的な速度でスライド開閉、Stage 4安全地帯は開いた常設）
    const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(1.54, 2.56, 0.1), steelDoorMat);
    if (options.closableDoor) {
      doorMesh.position.set(1.56, 1.28, frontZ - 0.08);
      doorMesh.visible = true;
    } else {
      doorMesh.position.set(1.02, 1.28, frontZ + 0.52);
      doorMesh.rotation.y = Math.PI * 0.38;
    }

    // 室内・入口の案内サイン
    const signTex = createWallNoteTexture(options.signText);
    const signMat = new THREE.MeshBasicMaterial({
      map: signTex,
      transparent: true,
      side: THREE.DoubleSide,
    });
    const signPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.68), signMat);
    signPlane.position.set(0, 2.25, -roomD / 2 + 0.22);
    this.disposables.push(signTex, signMat);

    // 停電中でも落ちない独立した明るい蛍光灯ライト
    const safeLight = new THREE.PointLight(0xfffbeb, 5.4, 18, 1.35);
    safeLight.position.set(0, roomH - 0.35, 0);

    group.add(
      pad,
      ceil,
      backWall,
      leftWall,
      rightWall,
      frontHeader,
      sillL,
      glassL,
      frameL,
      mullionL,
      sillR,
      glassR,
      frameR,
      mullionR,
      doorFrameL,
      doorFrameR,
      doorFrameTop,
      exitSignBox,
      tube1,
      tube2,
      tube3,
      tube4,
      crate1,
      crate2,
      crate3,
      shelf,
      doorMesh,
      signPlane,
      safeLight,
    );
    this.root.add(group);
    // 安全地帯の壁にもペンで文字・画像を書けるようにする！
    this.wallMeshes.push(backWall, leftWall, rightWall, sillL, sillR);

    if (options.includeSupplies) {
      const supplyItems: ItemTypeId[] = ['almond_water', 'battery', 'energy_bar'];
      const localOffsets: Array<[number, number]> = [
        [-0.55, -0.85],
        [0, -0.85],
        [0.55, -0.85],
      ];
      supplyItems.forEach((t, idx) => {
        const [lx, lz] = localOffsets[idx];
        const worldPos = new THREE.Vector3(lx, cy + 1.05, lz);
        worldPos.applyAxisAngle(new THREE.Vector3(0, 1, 0), wallDir.rotY);
        worldPos.x += cx;
        worldPos.z += cz;

        const tex = getItemSpriteTexture(t);
        const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
        const sp = new THREE.Sprite(mat);
        const { sx, sy } = this.getRealisticWorldScale(t);
        sp.scale.set(sx, sy, 1);
        sp.position.copy(worldPos);
        this.root.add(sp);
        this.pickups.push({
          id: `l1s4_safe_${Math.round(cy)}_${idx}`,
          kind: 'item',
          typeId: t,
          position: worldPos.clone(),
          sprite: sp,
          baseY: cy + 1.05,
          phase: idx,
          cooldown: 0,
        });
      });
    }

    const center = new THREE.Vector3(cx, cy + 1.6, cz);
    const doorWorldX = cx + Math.sin(wallDir.rotY) * frontZ;
    const doorWorldZ = cz + Math.cos(wallDir.rotY) * frontZ;
    const doorPos = new THREE.Vector3(doorWorldX, cy + 1.6, doorWorldZ);
    let shelter: ShelterRoom | undefined;
    if (options.closableDoor) {
      shelter = {
        center,
        doorPos,
        doorMesh,
        closed: false,
        calmTimer: 0,
        openProgress: 1,
        doorClosedX: 0,
        doorOpenX: 1.56,
      };
      this.addLocalWallBox(cx, cy, cz, wallDir.rotY, 0, frontZ, doorHalf * 2, 0.24, 3.6, shelter);
    }

    return {
      center,
      doorMesh,
      shelter,
    };
  }

  /**
   * ステージ4専用：壁に「ト」の字型のへこみ（安全地帯）を作り、2つの扉＋ランダムアイテム入り段ボールを配置！
   * ・壁はすべて当たり判定あり（2つの扉からのみ出入り可能）
   */
  private buildStage4ToShapedSafeAlcove(
    originX: number,
    originY: number,
    originZ: number,
    rotY: number,
    signText: string,
    idPrefix: string,
  ): THREE.Vector3 {
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.85 });
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.72 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.55, roughness: 0.4 });
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.35 });
    const tubeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfefce8,
      emissiveIntensity: 1.0,
    });
    const greenSignMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.9,
    });
    const boxMat = new THREE.MeshStandardMaterial({ color: 0xb47b44, roughness: 0.9 });
    const tapeMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.6 });
    this.disposables.push(
      concreteMat,
      floorMat,
      trimMat,
      doorMat,
      tubeMat,
      greenSignMat,
      boxMat,
      tapeMat,
    );

    const group = new THREE.Group();
    group.position.set(originX, originY, originZ);
    group.rotation.y = rotY;

    const H = 3.5;
    // 「ト」の字の主廊下（X: -4.4..+4.4, Z: -1.6..+1.6）＋ 脇のへこみ部屋（X: -1.6..+1.6, Z: -4.2..-1.6）
    const mainFloor = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.06, 3.2), floorMat);
    mainFloor.position.set(0, 0.03, 0);
    const branchFloor = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.06, 2.8), floorMat);
    branchFloor.position.set(0, 0.03, -2.9);

    const mainCeil = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.12, 3.2), concreteMat);
    mainCeil.position.set(0, H, 0);
    const branchCeil = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 2.8), concreteMat);
    branchCeil.position.set(0, H, -2.9);

    // 背面壁（左翼・右翼・へこみ奥壁＋へこみ左右壁）
    const backL = new THREE.Mesh(new THREE.BoxGeometry(2.8, H, 0.22), concreteMat);
    backL.position.set(-3.0, H / 2, -1.6);
    const backR = new THREE.Mesh(new THREE.BoxGeometry(2.8, H, 0.22), concreteMat);
    backR.position.set(3.0, H / 2, -1.6);
    const branchBack = new THREE.Mesh(new THREE.BoxGeometry(3.4, H, 0.22), concreteMat);
    branchBack.position.set(0, H / 2, -4.2);
    const branchL = new THREE.Mesh(new THREE.BoxGeometry(0.22, H, 2.8), concreteMat);
    branchL.position.set(-1.6, H / 2, -2.9);
    const branchR = new THREE.Mesh(new THREE.BoxGeometry(0.22, H, 2.8), concreteMat);
    branchR.position.set(1.6, H / 2, -2.9);

    // 左右端の壁
    const endL = new THREE.Mesh(new THREE.BoxGeometry(0.22, H, 3.2), concreteMat);
    endL.position.set(-4.4, H / 2, 0);
    const endR = new THREE.Mesh(new THREE.BoxGeometry(0.22, H, 3.2), concreteMat);
    endR.position.set(4.4, H / 2, 0);

    // 正面壁（Z = +1.6）：2つの扉（X = -2.6 と X = +2.6、各幅1.6m）だけ開け、他は完全に壁！
    const frontMid = new THREE.Mesh(new THREE.BoxGeometry(3.6, H, 0.22), concreteMat);
    frontMid.position.set(0, H / 2, 1.6);
    const frontFarL = new THREE.Mesh(new THREE.BoxGeometry(1.0, H, 0.22), concreteMat);
    frontFarL.position.set(-3.9, H / 2, 1.6);
    const frontFarR = new THREE.Mesh(new THREE.BoxGeometry(1.0, H, 0.22), concreteMat);
    frontFarR.position.set(3.9, H / 2, 1.6);
    const frontTop = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.85, 0.22), concreteMat);
    frontTop.position.set(0, H - 0.42, 1.6);

    // 2つの扉の枠＋開いたスチール扉＋緑のSAFE誘導灯
    for (const dx of [-2.6, 2.6]) {
      const dfL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.6, 0.26), trimMat);
      dfL.position.set(dx - 0.82, 1.3, 1.6);
      const dfR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.6, 0.26), trimMat);
      dfR.position.set(dx + 0.82, 1.3, 1.6);
      const dfT = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.1, 0.26), trimMat);
      dfT.position.set(dx, 2.6, 1.6);
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.48, 2.52, 0.08), doorMat);
      leaf.position.set(dx + 0.95, 1.26, 2.08);
      leaf.rotation.y = Math.PI * 0.38;
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.1), greenSignMat);
      sign.position.set(dx, 2.9, 1.72);
      group.add(dfL, dfR, dfT, leaf, sign);
    }

    // 蛍光灯バー（停電時でも消えない）
    const tubeGeo = new THREE.BoxGeometry(2.2, 0.08, 0.14);
    this.disposables.push(tubeGeo);
    const t1 = new THREE.Mesh(tubeGeo, tubeMat);
    t1.position.set(-2.2, H - 0.12, 0);
    const t2 = new THREE.Mesh(tubeGeo, tubeMat);
    t2.position.set(2.2, H - 0.12, 0);
    const t3 = new THREE.Mesh(tubeGeo, tubeMat);
    t3.position.set(0, H - 0.12, -2.8);

    const signTex = createWallNoteTexture(signText);
    const signMat = new THREE.MeshBasicMaterial({ map: signTex, transparent: true, side: THREE.DoubleSide });
    const signPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.65), signMat);
    signPlane.position.set(0, 2.2, -4.02);
    this.disposables.push(signTex, signMat);

    const light = new THREE.PointLight(0xfffbeb, 5.2, 16, 1.35);
    light.position.set(0, H - 0.4, -0.8);

    group.add(
      mainFloor,
      branchFloor,
      mainCeil,
      branchCeil,
      backL,
      backR,
      branchBack,
      branchL,
      branchR,
      endL,
      endR,
      frontMid,
      frontFarL,
      frontFarR,
      frontTop,
      t1,
      t2,
      t3,
      signPlane,
      light,
    );
    this.root.add(group);
    // 「ト」の字安全地帯の壁にもペンで書けるようにする！
    this.wallMeshes.push(backL, backR, branchBack, branchL, branchR, endL, endR, frontMid);

    // 2つの扉からのみ出入りできるよう、全壁面に当たり判定を登録！
    this.addLocalWallBox(originX, originY, originZ, rotY, -3.0, -1.6, 2.8, 0.26);
    this.addLocalWallBox(originX, originY, originZ, rotY, 3.0, -1.6, 2.8, 0.26);
    this.addLocalWallBox(originX, originY, originZ, rotY, 0, -4.2, 3.4, 0.26);
    this.addLocalWallBox(originX, originY, originZ, rotY, -1.6, -2.9, 0.26, 2.8);
    this.addLocalWallBox(originX, originY, originZ, rotY, 1.6, -2.9, 0.26, 2.8);
    this.addLocalWallBox(originX, originY, originZ, rotY, -4.4, 0, 0.26, 3.2);
    this.addLocalWallBox(originX, originY, originZ, rotY, 4.4, 0, 0.26, 3.2);
    this.addLocalWallBox(originX, originY, originZ, rotY, 0, 1.6, 3.6, 0.26);
    this.addLocalWallBox(originX, originY, originZ, rotY, -3.9, 1.6, 1.0, 0.26);
    this.addLocalWallBox(originX, originY, originZ, rotY, 3.9, 1.6, 1.0, 0.26);

    // 「ト」のへこみの中に、アイテムがランダムで手に入る段ボール箱を2つ設置！
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    const boxCoords: Array<[number, number]> = [
      [-0.75, -3.1],
      [0.75, -3.1],
    ];
    boxCoords.forEach(([lx, lz], idx) => {
      const boxGroup = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.68, 0.82), boxMat);
      body.position.y = 0.34;
      const tape = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.16), tapeMat);
      tape.position.y = 0.68;
      boxGroup.add(body, tape);

      const wx = originX + lx * c + lz * s;
      const wz = originZ - lx * s + lz * c;
      boxGroup.position.set(wx, originY, wz);
      boxGroup.rotation.y = rotY + idx * 0.22;
      this.root.add(boxGroup);

      this.cardboardBoxes.push({
        id: `${idPrefix}_box_${idx}`,
        position: new THREE.Vector3(wx, originY + 1.0, wz),
        mesh: boxGroup,
        opened: false,
      });
    });

    // めったに出ないレアな黄金段ボール（低確率15%で追加出現・ルーム共有シード：使うと5ステージ先へワープ！）
    const randRare = this.createSeededRand(`rare_${idPrefix}`);
    if (randRare() < 0.15) {
      const rareMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xd97706,
        emissiveIntensity: 0.72,
        metalness: 0.55,
        roughness: 0.28,
      });
      this.disposables.push(rareMat);
      const rareGroup = new THREE.Group();
      const rBody = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.74, 0.88), rareMat);
      rBody.position.y = 0.37;
      const rTape = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.2), tapeMat);
      rTape.position.y = 0.75;
      const rLight = new THREE.PointLight(0xfacc15, 2.2, 6);
      rLight.position.y = 1.1;
      rareGroup.add(rBody, rTape, rLight);

      const wx = originX + 0 * c + -2.2 * s;
      const wz = originZ - 0 * s + -2.2 * c;
      rareGroup.position.set(wx, originY, wz);
      rareGroup.rotation.y = rotY;
      this.root.add(rareGroup);

      this.cardboardBoxes.push({
        id: `${idPrefix}_rare_warp`,
        position: new THREE.Vector3(wx, originY + 1.0, wz),
        mesh: rareGroup,
        opened: false,
        isRareWarpBox: true,
      });
    }

    return new THREE.Vector3(originX, originY + 1.6, originZ);
  }

  /**
   * アイテムの実際のグリッド大きさに沿ったリアルな3Dワールド上の2Dスプライトサイズを返す
   */
  private getRealisticWorldScale(typeId: ItemTypeId): { sx: number; sy: number } {
    const def = ITEM_DEFINITIONS[typeId];
    const area = def.width * def.height;
    if (area <= 4) return { sx: 0.48, sy: 0.48 }; // 電池・ペン・消しゴム
    if (area <= 15) return { sx: 0.78, sy: 0.78 }; // 飲料・無線機・紙
    return { sx: 1.15, sy: 1.15 }; // ウーパールーパー・小さいカバン
  }

  /**
   * プレイヤーから地面へアイテムを落とす（2Dスプライトとして3D空間に出現）
   */
  dropItemInWorld(typeId: ItemTypeId, dropPos: THREE.Vector3, explicitId?: string): string {
    const pos = dropPos.clone();
    this.resolveCollision(pos, 0.45);
    const tex = getItemSpriteTexture(typeId);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sprite = new THREE.Sprite(mat);
    const { sx, sy } = this.getRealisticWorldScale(typeId);
    sprite.scale.set(sx, sy, 1);
    const baseY = Math.max(0.55 + sy * 0.25, pos.y - 0.85);
    sprite.position.set(pos.x, baseY, pos.z);
    this.root.add(sprite);

    const id =
      explicitId ?? `dropped_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    this.pickups.push({
      id,
      kind: 'item',
      typeId,
      position: new THREE.Vector3(pos.x, baseY, pos.z),
      sprite,
      baseY,
      phase: Math.random() * 6,
      cooldown: explicitId ? 0.2 : 1.6,
    });
    return id;
  }

  /**
   * アイテムのかごを3D空間に設置（落とす）する
   */
  placeWorldBasket(dropPos: THREE.Vector3): void {
    this.removeWorldBasket();
    const pos = dropPos.clone();
    this.resolveCollision(pos, 0.5);
    const tex = getBasketSpriteTexture();
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.15, 1.15, 1);
    const baseY = 0.78;
    sprite.position.set(pos.x, baseY, pos.z);
    this.root.add(sprite);

    this.worldBasket = {
      position: new THREE.Vector3(pos.x, baseY, pos.z),
      sprite,
      baseY,
    };
  }

  removeWorldBasket(): void {
    if (!this.worldBasket) return;
    this.root.remove(this.worldBasket.sprite);
    this.worldBasket.sprite.material.dispose();
    this.worldBasket = null;
  }

  isNearWorldBasket(playerPos: THREE.Vector3, radius = 2.6): boolean {
    if (!this.worldBasket) return false;
    const dx = playerPos.x - this.worldBasket.position.x;
    const dz = playerPos.z - this.worldBasket.position.z;
    return dx * dx + dz * dz <= radius * radius;
  }

  /**
   * 手紙を運んできた鳥のぬいぐるみをプレイヤーの近くに出現させる
   */
  spawnArrivedBird(
    nearPos: THREE.Vector3,
    sender: string,
    recipient: string,
    message: string,
  ): void {
    this.clearArrivedBird();
    const pos = nearPos.clone();
    this.resolveCollision(pos, 0.5);
    const tex = getItemSpriteTexture('bird_plush');
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.1, 1.1, 1);
    const baseY = 1.25;
    sprite.position.set(pos.x, baseY, pos.z);
    this.root.add(sprite);

    this.arrivedBird = {
      sender,
      recipient,
      message,
      position: new THREE.Vector3(pos.x, baseY, pos.z),
      sprite,
      baseY,
    };
  }

  clearArrivedBird(): void {
    if (!this.arrivedBird) return;
    this.root.remove(this.arrivedBird.sprite);
    this.arrivedBird.sprite.material.dispose();
    this.arrivedBird = null;
  }

  isNearArrivedBird(playerPos: THREE.Vector3, radius = 3.2): boolean {
    if (!this.arrivedBird) return false;
    const dx = playerPos.x - this.arrivedBird.position.x;
    const dz = playerPos.z - this.arrivedBird.position.z;
    return dx * dx + dz * dz <= radius * radius;
  }

  update(dt: number, elapsed: number): void {
    for (const p of this.pickups) {
      if (p.cooldown > 0) p.cooldown = Math.max(0, p.cooldown - dt);
      p.sprite.position.y = p.baseY + Math.sin(elapsed * 2.8 + p.phase) * 0.12;
    }
    if (this.worldBasket) {
      this.worldBasket.sprite.position.y = this.worldBasket.baseY + Math.sin(elapsed * 2.2) * 0.08;
    }
    if (this.arrivedBird) {
      this.arrivedBird.sprite.position.y =
        this.arrivedBird.baseY + Math.sin(elapsed * 4.0) * 0.18;
    }
    if (this.level7) {
      // Gentle ocean bob for boat & helmet
      this.level7.boatMesh.position.y = 0.12 + Math.sin(elapsed * 2.2) * 0.08;
      if (this.level7.helmetMesh) {
        this.level7.helmetMesh.rotation.y += dt * 1.1;
      }
    }
    // Level 1 Stage 4: 停電サイクル（10秒点灯 → 7秒停電）
    if (this.currentLevel === 'level-1' && this.level1Stage === 4) {
      this.level1BlackoutTimer += dt;
      const cycle = this.level1BlackoutTimer % 17;
      const nextBlackout = cycle >= 10;
      if (nextBlackout !== this.level1Blackout) {
        this.level1Blackout = nextBlackout;
        for (const pt of this.level1Lights) {
          pt.intensity = nextBlackout ? 0 : 0.95;
        }
        if (this.level1HemiLight) {
          this.level1HemiLight.intensity = nextBlackout ? 0.03 : 0.45;
        }
        if (this.scene.fog instanceof THREE.FogExp2) {
          this.scene.fog.color.set(nextBlackout ? '#020205' : '#25282c');
          this.scene.fog.density = nextBlackout ? 0.12 : 0.055;
        }
        this.scene.background = new THREE.Color(nextBlackout ? '#020205' : '#25282c');
      }
    }
    if (this.exitPortalMesh) {
      const mat = this.exitPortalMesh.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 0.65 + Math.sin(elapsed * 2.6) * 0.22;
    }
    // 複数出口ポータル・配電盤・段ボール・蛍光灯のリアルタイムアニメーション！
    for (let i = 0; i < this.extraExitMeshes.length; i++) {
      const mat = this.extraExitMeshes[i].material as THREE.MeshStandardMaterial;
      if (mat && 'emissiveIntensity' in mat) {
        mat.emissiveIntensity = 0.6 + Math.sin(elapsed * 2.8 + i) * 0.24;
      }
    }
    for (let i = 0; i < this.breakerPanels.length; i++) {
      const b = this.breakerPanels[i];
      if (!b.fixed) {
        // 故障中の配電盤は赤く点滅＆スパーク感！
        const blink = Math.sin(elapsed * 7.5 + i * 1.7) > 0 ? 1.1 : 0.2;
        (b.lampMesh.material as THREE.MeshStandardMaterial).emissiveIntensity = blink;
        b.light.intensity = blink * 2.0;
      } else {
        (b.lampMesh.material as THREE.MeshStandardMaterial).emissiveIntensity =
          0.75 + Math.sin(elapsed * 2.5 + i) * 0.15;
      }
    }
    for (const box of this.cardboardBoxes) {
      if (box.opened && box.mesh.scale.y > 0.56) {
        box.mesh.scale.y = Math.max(0.55, box.mesh.scale.y - dt * 2.2);
      } else if (!box.opened && box.isRareWarpBox) {
        // レア黄金段ボールはゆっくり回転＆浮遊アニメーション！
        box.mesh.rotation.y += dt * 0.9;
        box.mesh.position.y = box.position.y - 1.0 + Math.sin(elapsed * 3.0) * 0.12;
      }
    }
    // 蛍光灯のかすかなチラつき（Backrooms らしい環境アニメーション）
    if (!this.level1Blackout && this.level1Lights.length > 0 && Math.random() < 0.08) {
      const idx = Math.floor(Math.random() * this.level1Lights.length);
      this.level1Lights[idx].intensity = 0.72 + Math.random() * 0.45;
    }
    // Level 0 ノークリップ壁の極粗12×12モザイクノイズをリアルタイムでザラザラ動かす！
    if (this.noclipWallTex) {
      this.noclipNoiseAccum += dt;
      if (this.noclipNoiseAccum >= 0.12) {
        this.noclipNoiseAccum = 0;
        // バグ壁のRGBノイズ帯を細かくジッターさせる
        for (let bi = 0; bi < this.noclipGlitchBars.length; bi++) {
          const bar = this.noclipGlitchBars[bi];
          bar.position.x = (Math.random() - 0.5) * 2.2;
          bar.visible = Math.random() > 0.18;
        }
        const img = this.noclipWallTex.image as HTMLCanvasElement;
        const ctx = img.getContext('2d');
        if (ctx) {
          const s = img.width;
          // 粗いモザイクブロックを毎フレーム書き換えて強烈な壁ノイズを表現
          for (let i = 0; i < 26; i++) {
            const rx = Math.floor(Math.random() * s);
            const ry = Math.floor(Math.random() * (s - 1));
            const r = Math.random();
            ctx.fillStyle =
              r < 0.26
                ? '#181408'
                : r < 0.5
                  ? '#5c5220'
                  : r < 0.74
                    ? '#b8aa58'
                    : r < 0.88
                      ? '#fef9c3'
                      : '#71717a';
            ctx.fillRect(rx, ry, 1, 1);
          }
          if (Math.random() < 0.5) {
            const gy = Math.floor(Math.random() * (s - 1));
            ctx.fillStyle = Math.random() < 0.5 ? '#e4e4e7' : '#09090b';
            ctx.fillRect(0, gy, s, 1);
          }
          this.noclipWallTex.needsUpdate = true;
        }
      }
    }
    // エレベーター両開き扉（メイン＋全追加エレベーター）の現実的な速度での開閉アニメーション（約1.9秒）
    const targetLeftX = this.elevatorDoorsTargetOpen ? -1.28 : -0.48;
    const targetRightX = this.elevatorDoorsTargetOpen ? 1.28 : 0.48;
    const moveElevatorDoor = (cur: number, target: number): number => {
      const diff = target - cur;
      const absDiff = Math.abs(diff);
      if (absDiff < 0.002) return target;
      // 基本は一定速度 0.44m/s、閉まり際・開き際 0.12m 以内でスッと減速して現実的にピタッと止まる
      const speed = absDiff < 0.12 ? 0.18 + (absDiff / 0.12) * 0.26 : 0.44;
      const step = Math.min(absDiff, speed * dt);
      return cur + Math.sign(diff) * step;
    };
    if (this.elevatorDoorLeft && this.elevatorDoorRight) {
      this.elevatorDoorLeft.position.x = moveElevatorDoor(this.elevatorDoorLeft.position.x, targetLeftX);
      this.elevatorDoorRight.position.x = moveElevatorDoor(this.elevatorDoorRight.position.x, targetRightX);
    }
    for (const pair of this.extraElevatorDoors) {
      pair.left.position.x = moveElevatorDoor(pair.left.position.x, targetLeftX);
      pair.right.position.x = moveElevatorDoor(pair.right.position.x, targetRightX);
    }
    // 乗ってきた到着エレベーターの扉：到着直後は開いており、約2.6秒後にゆっくり自動で閉まる
    if (this.arrivalDoorLeft && this.arrivalDoorRight) {
      if (this.arrivalDoorsCloseDelay > 0) {
        this.arrivalDoorsCloseDelay = Math.max(0, this.arrivalDoorsCloseDelay - dt);
      } else {
        this.arrivalDoorLeft.position.x = moveElevatorDoor(this.arrivalDoorLeft.position.x, -0.44);
        this.arrivalDoorRight.position.x = moveElevatorDoor(this.arrivalDoorRight.position.x, 0.44);
      }
    }

    // 避難部屋（シェルター）金属スライド扉の現実的な速度での開閉アニメーション（約1.25秒）
    for (const s of this.shelterRooms) {
      if (s.doorClosedX === undefined || s.doorOpenX === undefined) continue;
      const targetProg = s.closed ? 0 : 1;
      const curProg = s.openProgress ?? (s.closed ? 0 : 1);
      const diff = targetProg - curProg;
      if (Math.abs(diff) > 0.001) {
        const step = Math.min(Math.abs(diff), dt * 0.8);
        const nextProg = curProg + Math.sign(diff) * step;
        s.openProgress = nextProg;
        // スムーズステップで端を滑らかに減速
        const smooth = nextProg * nextProg * (3 - 2 * nextProg);
        s.doorMesh.position.x = s.doorClosedX + (s.doorOpenX - s.doorClosedX) * smooth;
        s.doorMesh.visible = true;
      }
    }
  }

  checkPickup(playerPos: THREE.Vector3, radius = 1.6): WorldPickup | null {
    for (const p of this.pickups) {
      if (p.cooldown > 0) continue;
      if (this.isLevel1MultiStoryParking && Math.abs(playerPos.y - p.position.y) > 2.2) continue;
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

  /**
   * ぬいぐるみのテクスチャ設定（普通／リアル／旧）切替時に、3D空間の全ぬいぐるみスプライトを即時更新する
   */
  refreshPlushSprites(): void {
    for (const p of this.pickups) {
      if (p.kind === 'item' && p.typeId && ITEM_DEFINITIONS[p.typeId]?.category === 'plush') {
        p.sprite.material.map = getItemSpriteTexture(p.typeId);
        p.sprite.material.needsUpdate = true;
      }
    }
    if (this.arrivedBird) {
      this.arrivedBird.sprite.material.map = getItemSpriteTexture('bird_plush');
      this.arrivedBird.sprite.material.needsUpdate = true;
    }
  }

  isNearExit(playerPos: THREE.Vector3, radius = 1.95): boolean {
    const r = this.noclipWallCell
      ? Math.min(radius, 1.45)
      : this.hasWalkInElevator()
        ? Math.max(radius, 2.65)
        : radius;
    const checkOne = (target: THREE.Vector3): boolean => {
      if (this.isLevel1MultiStoryParking && Math.abs(playerPos.y - target.y) > 2.2) {
        return false;
      }
      const dx = playerPos.x - target.x;
      const dz = playerPos.z - target.z;
      return dx * dx + dz * dz <= r * r;
    };
    if (checkOne(this.exitPos)) return true;
    for (const ex of this.extraExitPositions) {
      if (checkOne(ex)) return true;
    }
    return false;
  }

  resolveCollision(pos: THREE.Vector3, radius = 0.48): void {
    if (this.isLevel1Stage2Parking) {
      this.resolveStage2ParkingCollision(pos, radius);
      return;
    }
    if (this.isLevel1MultiStoryParking) {
      this.resolveMultiStoryParkingCollision(pos, radius);
      return;
    }
    if (this.isLevel2Corridor) {
      pos.x = Math.max(-2.1, Math.min(2.1, pos.x));
      pos.z = Math.max(-1.2, Math.min(89.2, pos.z));
      return;
    }
    if (this.level7) {
      // Open ocean bounds: X in [-24, 24], Z in [-6, 84]
      pos.x = Math.max(-23, Math.min(23, pos.x));
      pos.z = Math.max(-5, Math.min(82, pos.z));
      return;
    }
    const minGx = Math.max(0, Math.floor((pos.x - radius) / CELL_SIZE + 0.5) - 1);
    const maxGx = Math.min(this.gridSize - 1, Math.floor((pos.x + radius) / CELL_SIZE + 0.5) + 1);
    const minGz = Math.max(0, Math.floor((pos.z - radius) / CELL_SIZE + 0.5) - 1);
    const maxGz = Math.min(this.gridSize - 1, Math.floor((pos.z + radius) / CELL_SIZE + 0.5) + 1);

    const half = CELL_SIZE / 2;

    for (let gz = minGz; gz <= maxGz; gz++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        if (this.grid[gz]?.[gx] !== 1) continue;
        // Level 0 ノークリップ壁セル（ゴール壁＆ワープ壁すべて）＆解錠済みエレベーターかごセルは中に入れる！
        if (
          (this.noclipWallCell &&
            gx === this.noclipWallCell.gx &&
            gz === this.noclipWallCell.gz) ||
          this.noclipWarpWalls.some((w) => w.gx === gx && w.gz === gz) ||
          (!this.exitLocked &&
            this.elevatorShaftCells.some((s) => s.gx === gx && s.gz === gz))
        ) {
          continue;
        }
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

    // ノークリップ先の隠し部屋／エレベーターかごからマップ外へ落ちないようにクランプ
    if (this.noclipWallCell || this.elevatorShaftCells.length > 0) {
      const minBound = -half + radius;
      const maxBound = (this.gridSize - 1) * CELL_SIZE + half - radius;
      pos.x = Math.max(minBound, Math.min(maxBound, pos.x));
      pos.z = Math.max(minBound, Math.min(maxBound, pos.z));
    }

    this.resolveSafeRoomWallBoxes(pos, radius);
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
    if (
      this.isLevel2Corridor ||
      this.level7 ||
      this.isLevel1MultiStoryParking ||
      this.isLevel1Stage2Parking
    ) {
      return true;
    }
    this.losDir.subVectors(to, from);
    const dist = this.losDir.length();
    if (dist < 0.01) return true;
    const steps = Math.ceil(dist / 0.6);
    this.losDir.divideScalar(steps);
    this.losProbe.copy(from);
    for (let i = 1; i < steps; i++) {
      this.losProbe.add(this.losDir);
      const { gx, gz } = this.worldToGrid(this.losProbe.x, this.losProbe.z);
      if (!this.isWalkableGrid(gx, gz)) {
        return false;
      }
    }
    return true;
  }

  getRandomWalkableCells(count: number, minDistFromSpawn = 4): Array<{ gx: number; gz: number }> {
    if (this.isLevel1Stage2Parking) {
      const spots: Array<{ gx: number; gz: number }> = [
        { gx: -5, gz: -3 },
        { gx: 5, gz: -3 },
        { gx: -5, gz: 4 },
        { gx: 5, gz: 4 },
      ];
      return spots.slice(0, count);
    }
    if (this.isLevel1MultiStoryParking) {
      // Spread patrolling enemies (including Stage 4 Smiler swarm) across 1F & 2F / B3F..B1F parking lanes
      const spots: Array<{ gx: number; gz: number }> = [
        { gx: -3, gz: 2 },
        { gx: 2, gz: 4 },
        { gx: -3, gz: -3 },
        { gx: 2, gz: -4 },
        { gx: 0, gz: 5 },
        { gx: -2, gz: 0 },
        { gx: 3, gz: 1 },
        { gx: -1, gz: -5 },
        { gx: 1, gz: 3 },
        { gx: -4, gz: 4 },
      ];
      return spots.slice(0, count);
    }
    if (this.isLevel2Corridor) {
      return Array.from({ length: count }, (_, i) => ({ gx: 0, gz: 7 + i * 5 }));
    }
    const candidates: Array<{ gx: number; gz: number }> = [];
    for (let gz = 1; gz < this.gridSize - 1; gz++) {
      for (let gx = 1; gx < this.gridSize - 1; gx++) {
        if (
          this.grid[gz][gx] === 0 &&
          Math.hypot(gx - 1, gz - 1) >= minDistFromSpawn &&
          !this.isPositionBlockedForEnemy(gx * CELL_SIZE, gz * CELL_SIZE, 3.2)
        ) {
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
   * 紙＋ペンで選択した画像ファイルを目の前の3D壁に貼る！
   */
  addWallImageAtRay(camera: THREE.PerspectiveCamera, imageUrl: string): boolean {
    if (!this.currentLevel) return false;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    raycaster.far = 6.0;
    const hits = raycaster.intersectObjects(this.wallMeshes, false);
    if (hits.length === 0) return false;

    const hit = hits[0];
    const normal = hit.face ? hit.face.normal.clone() : new THREE.Vector3(0, 0, 1);
    const pos = hit.point.clone().addScaledVector(normal, 0.045);

    const loader = new THREE.TextureLoader();
    const tex = loader.load(imageUrl);
    tex.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(1.75, 1.35);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      side: THREE.DoubleSide,
    });
    this.disposables.push(tex, geo, mat);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, Math.max(0.9, Math.min(2.4, pos.y)), pos.z);
    mesh.lookAt(pos.x + normal.x, mesh.position.y + normal.y, pos.z + normal.z);
    this.root.add(mesh);

    this.mountedNotes.push({
      data: {
        id: `img_${Date.now().toString(36)}`,
        levelId: this.currentLevel,
        text: '画像ポスター',
        pos: [mesh.position.x, mesh.position.y, mesh.position.z],
        normal: [normal.x, normal.y, normal.z],
      },
      mesh,
    });
    return true;
  }

  addWallNoteAtRay(camera: THREE.PerspectiveCamera, text: string): boolean {
    if (!this.currentLevel) return false;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    raycaster.far = 5.5;
    const hits = raycaster.intersectObjects(this.wallMeshes, false);
    if (hits.length === 0) return false;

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

  eraseWallNoteAtRay(camera: THREE.PerspectiveCamera): string | null {
    if (this.mountedNotes.length === 0) return null;

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    raycaster.far = 6.5;
    const noteMeshes = this.mountedNotes.map((n) => n.mesh);
    const hits = raycaster.intersectObjects(noteMeshes, false);

    let target: MountedWallNote | null = null;
    if (hits.length > 0) {
      target = this.mountedNotes.find((n) => n.mesh === hits[0].object) ?? null;
    } else {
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
    this.lastErasedNoteId = target.data.id;
    return target.data.text;
  }

  getLastMountedWallNote(): WallNoteData | null {
    return this.mountedNotes.length > 0
      ? this.mountedNotes[this.mountedNotes.length - 1].data
      : null;
  }

  applyRemoteWallNote(
    noteId: string,
    text: string,
    pos: [number, number, number],
    normal: [number, number, number],
  ): void {
    if (!this.currentLevel) return;
    if (this.mountedNotes.some((n) => n.data.id === noteId)) return;
    this.mountWallNoteMesh({ id: noteId, levelId: this.currentLevel, text, pos, normal });
  }

  applyRemoteWallImage(
    noteId: string,
    imageUrl: string,
    pos: [number, number, number],
    normal: [number, number, number],
  ): void {
    if (!this.currentLevel) return;
    if (this.mountedNotes.some((n) => n.data.id === noteId)) return;
    const loader = new THREE.TextureLoader();
    const tex = loader.load(imageUrl);
    tex.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(1.75, 1.35);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      side: THREE.DoubleSide,
    });
    this.disposables.push(tex, geo, mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(pos[0] + normal[0], pos[1] + normal[1], pos[2] + normal[2]);
    this.root.add(mesh);
    this.mountedNotes.push({
      data: { id: noteId, levelId: this.currentLevel, text: '画像ポスター', pos, normal },
      mesh,
    });
  }

  applyRemoteWallErase(noteId: string): void {
    const target = this.mountedNotes.find((n) => n.data.id === noteId);
    if (!target) return;
    this.root.remove(target.mesh);
    this.mountedNotes = this.mountedNotes.filter((n) => n.data.id !== noteId);
  }

  setBlackoutState(active: boolean): void {
    if (this.level1Blackout === active) return;
    this.level1Blackout = active;
    for (const pt of this.level1Lights) {
      pt.intensity = active ? 0 : 0.95;
    }
    if (this.level1HemiLight) {
      this.level1HemiLight.intensity = active ? 0.03 : 0.45;
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.set(active ? '#020205' : '#25282c');
      this.scene.fog.density = active ? 0.12 : 0.055;
    }
    this.scene.background = new THREE.Color(active ? '#020205' : '#25282c');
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
      ? [
          'almond_water',
          'almond_water',
          'medkit',
          'medkit',
          'juice_small',
          'juice_small',
          'juice_small',
          'juice_small',
          'juice_medium',
          'juice_medium',
          'juice',
          'energy_bar',
          'battery',
          'eraser',
          'pen',
          'small_bag',
        ]
      : [
          'almond_water',
          'medkit',
          'medkit',
          'battery',
          'juice_small',
          'juice_small',
          'juice_small',
          'juice_small',
          'juice_medium',
          'juice_medium',
          'juice',
          'energy_bar',
          'eraser',
          'battery',
          'small_bag',
        ];

    const filtered = openCells.filter(
      (c) => !(c.gx === 1 && c.gz === 1) && !(c.gx === exitCell.gx && c.gz === exitCell.gz),
    );
    const randPick = this.createSeededRand('world_pickups');
    for (let i = filtered.length - 1; i > 0; i--) {
      const j = Math.floor(randPick() * (i + 1));
      [filtered[i], filtered[j]] = [filtered[j], filtered[i]];
    }

    let cursor = 0;

    // Level 1 Stage 2: 4つの鍵をすべて安全地帯（避難部屋）の中に配置！
    if (def.id === 'level-1' && this.level1Stage === 2) {
      const keyTex = getKeySpriteTexture();
      for (let k = 0; k < 4; k++) {
        let kx: number;
        let kz: number;
        if (this.shelterRooms.length > 0) {
          const room = this.shelterRooms[k % this.shelterRooms.length];
          const offset = this.shelterRooms.length < 4 ? (k - 1.5) * 0.45 : 0;
          kx = room.center.x + offset;
          kz = room.center.z;
        } else if (cursor < filtered.length) {
          const keyCell = filtered[cursor++];
          kx = keyCell.gx * CELL_SIZE;
          kz = keyCell.gz * CELL_SIZE;
        } else {
          break;
        }
        const mat = new THREE.SpriteMaterial({ map: keyTex, transparent: true });
        const sprite = new THREE.Sprite(mat);
        sprite.scale.set(0.95, 0.95, 1);
        const baseY = 0.95;
        sprite.position.set(kx, baseY, kz);
        this.root.add(sprite);
        this.pickups.push({
          id: `level1_key_${k}_${Date.now().toString(36)}`,
          kind: 'key',
          position: new THREE.Vector3(kx, baseY, kz),
          sprite,
          baseY,
          phase: k * 0.8,
          cooldown: 0,
        });
      }
    }

    // 道中のアイテムは「段ボール箱」から手に入るように配置！
    const extraItems = this.gridSize >= 20 ? 12 : 0;
    const itemCount = Math.min(6 + extraItems + (def.bonusPickups ?? 0), filtered.length - cursor);
    const boxMat = new THREE.MeshStandardMaterial({ color: 0xb47b44, roughness: 0.9 });
    const tapeMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.6 });
    const boxGeo = new THREE.BoxGeometry(0.84, 0.68, 0.84);
    const tapeGeo = new THREE.BoxGeometry(0.86, 0.08, 0.18);
    this.disposables.push(boxMat, tapeMat, boxGeo, tapeGeo);

    for (let i = 0; i < itemCount && cursor < filtered.length; i++, cursor++) {
      const cell = filtered[cursor];
      const bx = cell.gx * CELL_SIZE;
      const bz = cell.gz * CELL_SIZE;
      const boxGroup = new THREE.Group();
      const body = new THREE.Mesh(boxGeo, boxMat);
      body.position.y = 0.34;
      const tape = new THREE.Mesh(tapeGeo, tapeMat);
      tape.position.y = 0.69;
      boxGroup.add(body, tape);
      boxGroup.position.set(bx, 0, bz);
      boxGroup.rotation.y = (i % 4) * 0.4;
      this.root.add(boxGroup);

      this.cardboardBoxes.push({
        id: `road_box_${def.id}_${this.level1Stage}_${i}`,
        position: new THREE.Vector3(bx, 0.8, bz),
        mesh: boxGroup,
        opened: false,
      });
    }
    void pool;

    const extraCoins = this.gridSize >= 20 ? 4 : 0;
    const coinCount = Math.min(3 + extraCoins + (def.bonusCoins ?? 0), filtered.length - cursor);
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
        id: `pickup_coin_${i}`,
        kind: 'coin',
        position: new THREE.Vector3(cell.gx * CELL_SIZE, baseY, cell.gz * CELL_SIZE),
        sprite,
        baseY,
        phase: i * 1.6,
        cooldown: 0,
      });
    }

    // ステージの大きさに応じて地図を配置（小さい=1つ / 中くらい=3つ / 大きい=5つ）
    if (def.id !== 'test-room') {
      const mapCount = this.gridSize <= 10 ? 1 : this.gridSize <= 20 ? 3 : 5;
      const mapTex = getMapSpriteTexture();
      for (let m = 0; m < mapCount && cursor < filtered.length; m++, cursor++) {
        const mapCell = filtered[cursor];
        const mat = new THREE.SpriteMaterial({ map: mapTex, transparent: true });
        const sprite = new THREE.Sprite(mat);
        sprite.scale.set(0.85, 0.85, 1);
        const baseY = 0.82;
        sprite.position.set(mapCell.gx * CELL_SIZE, baseY, mapCell.gz * CELL_SIZE);
        this.root.add(sprite);
        this.pickups.push({
          id: `pickup_map_${def.id}_${this.level1Stage}_${m}`,
          kind: 'map',
          position: new THREE.Vector3(mapCell.gx * CELL_SIZE, baseY, mapCell.gz * CELL_SIZE),
          sprite,
          baseY,
          phase: 2.2 + m * 0.9,
          cooldown: 0,
        });
      }
    }
  }

  /**
   * Level 1 ステージ2：20×20（80m×80m）の広い一般駐車スペース型駐車場！
   * ・迷路ではなく整然とした白線駐車枠＆車止め＆コンクリート柱
   * ・中央の大型窓付き安全地帯の中に「4つの鍵穴のゴール扉」がある！
   * ・四隅の4つの大型窓付き安全地帯の中に鍵が1つずつ配置（扉からのみ出入り可・扉を閉めて敵を締出せる）
   */
  private buildLevel1Stage2ParkingKeyHub(def: LevelDefinition): void {
    this.isLevel1Stage2Parking = true;
    this.twoStoryPillars = [];
    this.exitLocked = true;
    this.level1KeysHeld = 0;
    this.level1KeyholesInserted = 0;

    const SIZE = 80; // 20×20 cells × 4m = 80m × 80m (X,Z ∈ [-40, 40])
    const HALF = SIZE / 2;

    this.scene.background = new THREE.Color('#25282c');
    this.scene.fog = new THREE.FogExp2('#25282c', 0.042);

    const hemi = new THREE.HemisphereLight('#d9e6f2', '#44484e', 0.52);
    this.root.add(hemi);
    this.level1HemiLight = hemi;

    const wallTex = createWallTexture(def);
    wallTex.repeat.set(20, 1);
    const floorTex = createFloorTexture(def);
    floorTex.repeat.set(20, 20);
    const ceilTex = createCeilingTexture(def);
    ceilTex.repeat.set(20, 20);
    this.disposables.push(wallTex, floorTex, ceilTex);

    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 });
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9 });
    const ceilMat = new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.9 });
    const whiteLineMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const curbMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9 });
    this.disposables.push(wallMat, floorMat, ceilMat, whiteLineMat, yellowLineMat, curbMat);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), floorMat);
    floor.rotation.x = -Math.PI / 2;
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), ceilMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = WALL_HEIGHT;
    this.root.add(floor, ceil);

    // 外周4面のコンクリート壁
    const wN = new THREE.Mesh(new THREE.BoxGeometry(SIZE, WALL_HEIGHT, 0.4), wallMat);
    wN.position.set(0, WALL_HEIGHT / 2, HALF);
    const wS = new THREE.Mesh(new THREE.BoxGeometry(SIZE, WALL_HEIGHT, 0.4), wallMat);
    wS.position.set(0, WALL_HEIGHT / 2, -HALF);
    const wW = new THREE.Mesh(new THREE.BoxGeometry(0.4, WALL_HEIGHT, SIZE), wallMat);
    wW.position.set(-HALF, WALL_HEIGHT / 2, 0);
    const wE = new THREE.Mesh(new THREE.BoxGeometry(0.4, WALL_HEIGHT, SIZE), wallMat);
    wE.position.set(HALF, WALL_HEIGHT / 2, 0);
    this.root.add(wN, wS, wW, wE);
    this.wallMeshes.push(wN, wS, wW, wE);

    // 駐車場の一般的な白線駐車スペース＆車止め＆黄色センターライン
    const stallGeo = new THREE.PlaneGeometry(0.14, 5.2);
    const curbGeo = new THREE.BoxGeometry(2.1, 0.16, 0.24);
    const dashGeo = new THREE.PlaneGeometry(0.18, 2.4);
    this.disposables.push(stallGeo, curbGeo, dashGeo);

    for (const rowZ of [-30, -16, 16, 30]) {
      for (let bx = -32; bx <= 32; bx += 3.2) {
        if (Math.abs(bx) < 8 && Math.abs(rowZ) < 10) continue;
        const line = new THREE.Mesh(stallGeo, whiteLineMat);
        line.rotation.x = -Math.PI / 2;
        line.position.set(bx, 0.03, rowZ);
        this.root.add(line);
        if (bx < 32) {
          const curb = new THREE.Mesh(curbGeo, curbMat);
          curb.position.set(bx + 1.6, 0.08, rowZ - 2.1);
          this.root.add(curb);
        }
      }
    }
    for (let d = -34; d <= 34; d += 6) {
      if (Math.abs(d) < 7) continue;
      const dashZ = new THREE.Mesh(dashGeo, yellowLineMat);
      dashZ.rotation.x = -Math.PI / 2;
      dashZ.position.set(0, 0.035, d);
      const dashX = new THREE.Mesh(dashGeo, yellowLineMat);
      dashX.rotation.x = -Math.PI / 2;
      dashX.rotation.z = Math.PI / 2;
      dashX.position.set(d, 0.035, 0);
      this.root.add(dashZ, dashX);
    }

    // 整然と並ぶ駐車場のコンクリート柱（安全地帯と重ならない位置に配置）
    const pillarGeo = new THREE.BoxGeometry(1.1, WALL_HEIGHT, 1.1);
    this.disposables.push(pillarGeo);
    for (const px of [-32, -14, 14, 32]) {
      for (const pz of [-32, -12, 12, 32]) {
        const p = new THREE.Mesh(pillarGeo, wallMat);
        p.position.set(px, WALL_HEIGHT / 2, pz);
        this.root.add(p);
        this.wallMeshes.push(p);
        this.twoStoryPillars.push({ x: px, z: pz, halfW: 0.6, halfD: 0.6 });
      }
    }

    // 天井ライト（軽量に12灯配置）
    for (const lx of [-24, 0, 24]) {
      for (const lz of [-24, -8, 8, 24]) {
        const pt = new THREE.PointLight('#d9e6f2', 1.0, 26, 1.4);
        pt.position.set(lx, WALL_HEIGHT - 0.3, lz);
        this.root.add(pt);
        this.level1Lights.push(pt);
      }
    }

    // 1. 中央の大型窓付き安全地帯（X=0, Z=0、9.2m × 8.6m）— この中に「4つの鍵穴のゴール扉」がある！
    const centralRoom = this.buildEscapeSafeRoom(
      { gx: 0, gz: 0 },
      { dx: 0, dz: -1, rotY: 0 },
      {
        signText: 'CENTRAL SAFE ZONE — ゴール扉（4つの鍵穴）',
        closableDoor: true,
        includeSupplies: false,
        worldOrigin: { x: 0, y: 0, z: 0 },
        roomW: 9.2,
        roomD: 8.6,
      },
    );
    if (centralRoom.shelter) this.shelterRooms.push(centralRoom.shelter);
    this.safeRefugePositions.push(centralRoom.center);

    // 中央安全地帯の奥壁（Z = -4.05）に「4つの鍵穴のゴール扉」を設置！
    const doorFrameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
    const goalDoorMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.72,
      roughness: 0.25,
    });
    const keyholeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8 });
    this.disposables.push(doorFrameMat, goalDoorMat, keyholeMat);

    const goalGroup = new THREE.Group();
    const gFrame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.95, 0.26), doorFrameMat);
    gFrame.position.y = 1.48;
    const gDoor = new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.68, 0.3), goalDoorMat);
    gDoor.position.y = 1.48;
    goalGroup.add(gFrame, gDoor);
    // 4つの鍵穴ディテール
    for (let k = 0; k < 4; k++) {
      const kh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.34, 8), keyholeMat);
      kh.rotation.x = Math.PI / 2;
      kh.position.set(-0.48 + k * 0.32, 1.38, 0.02);
      goalGroup.add(kh);
    }
    goalGroup.position.set(0, 0, -4.0);
    this.root.add(goalGroup);
    this.exitPortalMesh = gDoor;
    this.exitPos.set(0, 1.5, -2.9);

    const exitLight = new THREE.PointLight(0xf59e0b, 2.4, 12);
    exitLight.position.set(0, 2.5, -2.8);
    this.root.add(exitLight);
    this.exitLight = exitLight;

    // 2. 四隅エリアに4つの大型窓付き安全地帯を配置（各部屋の中に鍵が1つずつ＋開閉できる扉！）
    const keyTex = getKeySpriteTexture();
    const keyRoomSpecs: Array<{ x: number; z: number; rotY: number; label: string }> = [
      { x: -24, z: -24, rotY: 0, label: 'SAFE ZONE 1 — 鍵エリア' },
      { x: 24, z: -24, rotY: 0, label: 'SAFE ZONE 2 — 鍵エリア' },
      { x: -24, z: 24, rotY: Math.PI, label: 'SAFE ZONE 3 — 鍵エリア' },
      { x: 24, z: 24, rotY: Math.PI, label: 'SAFE ZONE 4 — 鍵エリア' },
    ];

    keyRoomSpecs.forEach((spec, k) => {
      const room = this.buildEscapeSafeRoom(
        { gx: 0, gz: 0 },
        { dx: 0, dz: spec.rotY === 0 ? -1 : 1, rotY: spec.rotY },
        {
          signText: spec.label,
          closableDoor: true,
          includeSupplies: false,
          worldOrigin: { x: spec.x, y: 0, z: spec.z },
          roomW: 7.0,
          roomD: 6.4,
        },
      );
      if (room.shelter) this.shelterRooms.push(room.shelter);

      const mat = new THREE.SpriteMaterial({ map: keyTex, transparent: true });
      const sp = new THREE.Sprite(mat);
      sp.scale.set(0.9, 0.9, 1);
      // 各安全地帯の奥にある3段スチール棚の中段（ローカル z = -2.45, y = 1.22）に鍵を配置！
      const shelfLocal = new THREE.Vector3(0, 1.22, -2.45);
      shelfLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), spec.rotY);
      const keyX = spec.x + shelfLocal.x;
      const keyZ = spec.z + shelfLocal.z;
      sp.position.set(keyX, 1.22, keyZ);
      this.root.add(sp);
      this.pickups.push({
        id: `level1_key_${k}`,
        kind: 'key',
        position: new THREE.Vector3(keyX, 1.22, keyZ),
        sprite: sp,
        baseY: 1.22,
        phase: k * 0.8,
        cooldown: 0,
      });
    });

    // スタート地点（中央安全地帯のすぐ南側の車路）
    this.spawnPos.set(0, 1.6, 8.5);

    // 駐車場内に物資＆コインを配置
    const drops: Array<[number, number, ItemTypeId]> = [
      [-12, -4, 'almond_water'],
      [12, -4, 'battery'],
      [-12, 8, 'energy_bar'],
      [12, 8, 'juice'],
      [0, -24, 'almond_water'],
      [0, 24, 'battery'],
    ];
    drops.forEach(([x, z, typeId], idx) => {
      const tex = getItemSpriteTexture(typeId);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
      const { sx, sy } = this.getRealisticWorldScale(typeId);
      sp.scale.set(sx, sy, 1);
      const baseY = 0.65 + sy * 0.25;
      sp.position.set(x, baseY, z);
      this.root.add(sp);
      this.pickups.push({
        id: `l1s2_item_${idx}`,
        kind: 'item',
        typeId,
        position: new THREE.Vector3(x, baseY, z),
        sprite: sp,
        baseY,
        phase: idx,
        cooldown: 0,
      });
    });

    // 20%の確率でステージ2の地図を4つ配置！
    // 中くらいステージ（Stage 2: 20×20）には地図を 3 つ配置！
    const mapTex = getMapSpriteTexture();
    const spots: Array<[number, number]> = [
      [-16, -12],
      [16, -12],
      [0, 14],
    ];
    spots.forEach(([mx, mz], m) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: mapTex, transparent: true }));
      sp.scale.set(0.85, 0.85, 1);
      sp.position.set(mx, 0.82, mz);
      this.root.add(sp);
      this.pickups.push({
        id: `pickup_map_level-1_2_${m}`,
        kind: 'map',
        position: new THREE.Vector3(mx, 0.82, mz),
        sprite: sp,
        baseY: 0.82,
        phase: m * 0.9,
        cooldown: 0,
      });
    });
  }

  private resolveStage2ParkingCollision(pos: THREE.Vector3, radius: number): void {
    const limit = 39.3 - radius;
    pos.x = Math.max(-limit, Math.min(limit, pos.x));
    pos.z = Math.max(-limit, Math.min(limit, pos.z));

    for (const p of this.twoStoryPillars) {
      const nearestX = Math.max(p.x - p.halfW, Math.min(pos.x, p.x + p.halfW));
      const nearestZ = Math.max(p.z - p.halfD, Math.min(pos.z, p.z + p.halfD));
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

    this.resolveSafeRoomWallBoxes(pos, radius);
  }

  /**
   * Level 1 多層立体駐車場：
   * ・ステージ3：暗闇の地下3階建て立体駐車場（B3F → 東スロープ → B2F → 西スロープ → B1F 壁一体型エレベーター）
   * ・ステージ4：停電する2階建て立体駐車場（1F ⇄ 東スロープ ⇄ 2F、各階に窓付き大型安全地帯＆ランダム当たり扉4つ）
   */
  private buildLevel1MultiStoryParking(
    def: LevelDefinition,
    floorCount: 2 | 3,
    isBlackoutStage: boolean,
  ): void {
    this.isLevel1MultiStoryParking = true;
    this.multiStoryFloorCount = floorCount;
    this.twoStoryPillars = [];
    this.exitLocked = false;

    const FLOOR_STEP = 4.2;
    const DECK_W = 60; // X: -30..30
    const DECK_D = 60; // Z: -30..30
    const FLOOR_H = 3.8;
    const TOP_Y = (floorCount - 1) * FLOOR_STEP;
    const TOTAL_H = TOP_Y + FLOOR_H;

    const bgHex = isBlackoutStage ? '#25282c' : '#020306';
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.FogExp2(bgHex, isBlackoutStage ? 0.055 : 0.085);

    const hemi = new THREE.HemisphereLight(
      isBlackoutStage ? '#d9e6f2' : '#7c90a8',
      isBlackoutStage ? '#3a3f46' : '#14171c',
      isBlackoutStage ? 0.45 : 0.08,
    );
    this.root.add(hemi);
    this.level1HemiLight = hemi;

    const wallTex = createWallTexture(def);
    wallTex.repeat.set(14, 1);
    const floorTex = createFloorTexture(def);
    floorTex.repeat.set(14, 14);
    const ceilTex = createCeilingTexture(def);
    ceilTex.repeat.set(14, 14);
    this.disposables.push(wallTex, floorTex, ceilTex);

    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.94 });
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9 });
    const ceilMat = new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.92 });
    const pillarMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 });
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0x713f12,
      emissiveIntensity: 0.35,
      roughness: 0.5,
    });
    const whiteLineMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const curbMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9 });
    this.disposables.push(
      wallMat,
      floorMat,
      ceilMat,
      pillarMat,
      railMat,
      whiteLineMat,
      yellowLineMat,
      curbMat,
    );

    // 最下層床（全面 60×60）
    const floor0 = new THREE.Mesh(new THREE.PlaneGeometry(DECK_W, DECK_D), floorMat);
    floor0.rotation.x = -Math.PI / 2;
    this.root.add(floor0);

    const slabThickness = 0.36;
    const addCutoutDeck = (y: number, cutX1: number, cutX2: number, cutZ1: number, cutZ2: number) => {
      const addSlab = (x1: number, x2: number, z1: number, z2: number) => {
        if (x2 <= x1 || z2 <= z1) return;
        const m = new THREE.Mesh(new THREE.BoxGeometry(x2 - x1, slabThickness, z2 - z1), floorMat);
        m.position.set((x1 + x2) / 2, y - slabThickness / 2, (z1 + z2) / 2);
        this.root.add(m);
      };
      addSlab(-30, cutX1, -30, 30);
      addSlab(cutX2, 30, -30, 30);
      addSlab(cutX1, cutX2, -30, cutZ1);
      addSlab(cutX1, cutX2, cutZ2, 30);
    };

    // Floor 1 スラブ（東側スロープ X∈[16,26], Z∈[-10,14] をくり抜き）
    addCutoutDeck(FLOOR_STEP, 16, 26, -10, 14);

    // Floor 2 スラブ（ステージ3 地下3階建てのみ：西側スロープ X∈[-26,-16], Z∈[-10,14] をくり抜き）
    if (floorCount === 3) {
      addCutoutDeck(FLOOR_STEP * 2, -26, -16, -10, 14);
    }

    // 最上階天井（全面 y = TOTAL_H）
    const topCeil = new THREE.Mesh(new THREE.PlaneGeometry(DECK_W, DECK_D), ceilMat);
    topCeil.rotation.x = Math.PI / 2;
    topCeil.position.y = TOTAL_H;
    this.root.add(topCeil);

    // ステージ3は毎回ランダムな階層（B3F=0 / B2F=1 / B1F=2）にエレベーターを配置！
    this.stage3ElevatorFloor = !isBlackoutStage ? Math.floor(Math.random() * floorCount) : floorCount - 1;
    const ELEV_Y = this.stage3ElevatorFloor * FLOOR_STEP;

    // 外周4面のコンクリート壁（ステージ3の北壁はエレベーター階層のみ中央2.56mを完全開口！）
    if (!isBlackoutStage) {
      const sideW = 30 - 1.28;
      for (let fl = 0; fl < floorCount; fl++) {
        const flBaseY = fl * FLOOR_STEP;
        const flH = fl === floorCount - 1 ? FLOOR_H : FLOOR_STEP;
        if (fl === this.stage3ElevatorFloor) {
          const wallNorthL = new THREE.Mesh(new THREE.BoxGeometry(sideW, flH, 0.4), wallMat);
          wallNorthL.position.set(-(1.28 + sideW / 2), flBaseY + flH / 2, 30);
          const wallNorthR = new THREE.Mesh(new THREE.BoxGeometry(sideW, flH, 0.4), wallMat);
          wallNorthR.position.set(1.28 + sideW / 2, flBaseY + flH / 2, 30);
          this.root.add(wallNorthL, wallNorthR);
          this.wallMeshes.push(wallNorthL, wallNorthR);
        } else {
          const wallNorthFl = new THREE.Mesh(new THREE.BoxGeometry(DECK_W, flH, 0.4), wallMat);
          wallNorthFl.position.set(0, flBaseY + flH / 2, 30);
          this.root.add(wallNorthFl);
          this.wallMeshes.push(wallNorthFl);
        }
      }
    } else {
      const wallNorth = new THREE.Mesh(new THREE.BoxGeometry(DECK_W, TOTAL_H, 0.4), wallMat);
      wallNorth.position.set(0, TOTAL_H / 2, 30);
      this.root.add(wallNorth);
      this.wallMeshes.push(wallNorth);
    }
    const wallSouth = new THREE.Mesh(new THREE.BoxGeometry(DECK_W, TOTAL_H, 0.4), wallMat);
    wallSouth.position.set(0, TOTAL_H / 2, -30);
    const wallWest = new THREE.Mesh(new THREE.BoxGeometry(0.4, TOTAL_H, DECK_D), wallMat);
    wallWest.position.set(-30, TOTAL_H / 2, 0);
    const wallEast = new THREE.Mesh(new THREE.BoxGeometry(0.4, TOTAL_H, DECK_D), wallMat);
    wallEast.position.set(30, TOTAL_H / 2, 0);
    this.root.add(wallSouth, wallWest, wallEast);
    this.wallMeshes.push(wallSouth, wallWest, wallEast);

    const rampLen = Math.hypot(24, FLOOR_STEP);
    const rampAngle = Math.atan2(FLOOR_STEP, 24);
    const railGeo = new THREE.BoxGeometry(0.24, 1.05, 24.4);
    this.disposables.push(railGeo);

    // 1. 東側連絡スロープ（Floor 0 → Floor 1：Z=-10(y=0) → Z=+14(y=4.2)）
    const eastRamp = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.28, rampLen), floorMat);
    eastRamp.position.set(21, FLOOR_STEP / 2 - 0.14, 2);
    eastRamp.rotation.x = -rampAngle;
    const eRailL = new THREE.Mesh(railGeo, railMat);
    eRailL.position.set(16.05, FLOOR_STEP + 0.52, 2);
    const eRailR = new THREE.Mesh(railGeo, railMat);
    eRailR.position.set(25.95, FLOOR_STEP + 0.52, 2);
    const eRailS = new THREE.Mesh(new THREE.BoxGeometry(10.2, 1.05, 0.24), railMat);
    eRailS.position.set(21, FLOOR_STEP + 0.52, -10.1);
    this.root.add(eastRamp, eRailL, eRailR, eRailS);

    const eSignTex = createWallNoteTexture(
      floorCount === 3 ? '⬆ B2F 上りスロープ（B3F → B2F）' : '⬆ 2F 上りスロープ（1F → 2F）',
    );
    const eSignMat = new THREE.MeshBasicMaterial({ map: eSignTex, transparent: true, side: THREE.DoubleSide });
    const eSign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.85), eSignMat);
    eSign.position.set(21, 2.75, -10.2);
    const eLight = new THREE.PointLight(0x4ade80, 1.8, 14);
    eLight.position.set(21, 2.6, -10.5);
    this.root.add(eSign, eLight);
    this.disposables.push(eSignTex, eSignMat);

    // 2. 西側連絡スロープ（ステージ3 地下3階建てのみ：B2F(y=4.2) → B1F(y=8.4)、Z=+14 → Z=-10）
    if (floorCount === 3) {
      const westRamp = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.28, rampLen), floorMat);
      westRamp.position.set(-21, FLOOR_STEP * 1.5 - 0.14, 2);
      westRamp.rotation.x = rampAngle; // rises toward -Z
      const wRailL = new THREE.Mesh(railGeo, railMat);
      wRailL.position.set(-25.95, FLOOR_STEP * 2 + 0.52, 2);
      const wRailR = new THREE.Mesh(railGeo, railMat);
      wRailR.position.set(-16.05, FLOOR_STEP * 2 + 0.52, 2);
      const wRailN = new THREE.Mesh(new THREE.BoxGeometry(10.2, 1.05, 0.24), railMat);
      wRailN.position.set(-21, FLOOR_STEP * 2 + 0.52, 14.1);
      this.root.add(westRamp, wRailL, wRailR, wRailN);

      const wSignTex = createWallNoteTexture('⬆ B1F 上りスロープ（エレベーターは B1F）');
      const wSignMat = new THREE.MeshBasicMaterial({ map: wSignTex, transparent: true, side: THREE.DoubleSide });
      const wSign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.85), wSignMat);
      wSign.position.set(-21, FLOOR_STEP + 2.75, 14.2);
      wSign.rotation.y = Math.PI;
      const wLight = new THREE.PointLight(0xfacc15, 1.8, 14);
      wLight.position.set(-21, FLOOR_STEP + 2.6, 14.5);
      this.root.add(wSign, wLight);
      this.disposables.push(wSignTex, wSignMat);
    }

    // 全フロア貫通の構造柱（東西スロープ領域を避けた整然とした柱列）
    const pillarGeo = new THREE.BoxGeometry(1.1, TOTAL_H, 1.1);
    this.disposables.push(pillarGeo);
    for (const px of [-12, -2, 8, 13]) {
      for (const pz of [-20, -8, 4, 16]) {
        const p = new THREE.Mesh(pillarGeo, pillarMat);
        p.position.set(px, TOTAL_H / 2, pz);
        this.root.add(p);
        this.wallMeshes.push(p);
        this.twoStoryPillars.push({ x: px, z: pz, halfW: 0.6, halfD: 0.6 });
      }
    }

    // 全フロアに一般的な駐車スペース（白線枠＋車止めブロック＋中央車線）を配置！
    const stallLineGeo = new THREE.PlaneGeometry(0.14, 5.2);
    const curbGeo = new THREE.BoxGeometry(2.1, 0.16, 0.24);
    const laneDashGeo = new THREE.PlaneGeometry(0.18, 2.4);
    this.disposables.push(stallLineGeo, curbGeo, laneDashGeo);

    for (let fl = 0; fl < floorCount; fl++) {
      const baseY = fl * FLOOR_STEP;
      for (const rowZ of [-18, -6, 6, 18]) {
        for (let bx = -14; bx <= 12; bx += 3.2) {
          const line = new THREE.Mesh(stallLineGeo, whiteLineMat);
          line.rotation.x = -Math.PI / 2;
          line.position.set(bx, baseY + 0.03, rowZ);
          this.root.add(line);

          if (bx < 12) {
            const curb = new THREE.Mesh(curbGeo, curbMat);
            curb.position.set(bx + 1.6, baseY + 0.08, rowZ - 2.1);
            this.root.add(curb);
          }
        }
      }
      for (let dz = -24; dz <= 24; dz += 6) {
        const dash = new THREE.Mesh(laneDashGeo, yellowLineMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(0, baseY + 0.035, dz);
        this.root.add(dash);
      }

      // 停電ステージ（Stage 4）では各階に停電連動の天井照明を配置
      if (isBlackoutStage) {
        for (const [lx, lz] of [
          [-8, -14],
          [8, -14],
          [-8, 12],
          [8, 12],
        ]) {
          const pt = new THREE.PointLight('#d9e6f2', 1.15, 26, 1.4);
          pt.position.set(lx, baseY + FLOOR_H - 0.3, lz);
          this.root.add(pt);
          this.level1Lights.push(pt);
        }
      }
    }

    // スタート地点（最下階・南側中央）
    this.spawnPos.set(0, 1.6, -24);

    if (!isBlackoutStage) {
      // ステージ3（地下3階建て暗闇駐車場）：最上階 B1F の北壁に中に入れる壁一体型エレベーターを配置！
      const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.26 });
      const cabWallMat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        metalness: 0.55,
        roughness: 0.38,
        side: THREE.DoubleSide,
      });
      const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.4 });
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.38 });
      const lampMat = new THREE.MeshStandardMaterial({
        color: 0x4ade80,
        emissive: 0x4ade80,
        emissiveIntensity: 0.95,
      });
      this.disposables.push(steelMat, cabWallMat, darkSteelMat, frameMat, lampMat);

      const elevGroup = new THREE.Group();
      const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(0.45, FLOOR_H, 0.28), frameMat);
      leftJamb.position.set(-1.18, FLOOR_H / 2, 0.02);
      const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(0.45, FLOOR_H, 0.28), frameMat);
      rightJamb.position.set(1.18, FLOOR_H / 2, 0.02);
      const topTransom = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.9, 0.28), frameMat);
      topTransom.position.set(0, FLOOR_H - 0.45, 0.02);

      // 中に入れるかご内部（壁の奥方向 -Z に 2.6m 広がる）
      const cabD = 2.6;
      const cabBack = new THREE.Mesh(new THREE.BoxGeometry(2.6, FLOOR_H, 0.16), cabWallMat);
      cabBack.position.set(0, FLOOR_H / 2, -cabD);
      const cabLeft = new THREE.Mesh(new THREE.BoxGeometry(0.16, FLOOR_H, cabD), cabWallMat);
      cabLeft.position.set(-1.28, FLOOR_H / 2, -cabD / 2);
      const cabRight = new THREE.Mesh(new THREE.BoxGeometry(0.16, FLOOR_H, cabD), cabWallMat);
      cabRight.position.set(1.28, FLOOR_H / 2, -cabD / 2);
      const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, cabD), darkSteelMat);
      cabFloor.position.set(0, 0.05, -cabD / 2);
      const cabCeil = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, cabD), cabWallMat);
      cabCeil.position.set(0, FLOOR_H - 0.08, -cabD / 2);
      const cabLight = new THREE.PointLight(0xe0f2fe, 2.8, 8);
      cabLight.position.set(0, FLOOR_H - 0.35, -cabD / 2);

      this.elevatorDoorsTargetOpen = true;
      const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(0.93, 2.75, 0.1), steelMat);
      leftDoor.position.set(-1.28, 1.38, 0.04);
      const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(0.93, 2.75, 0.1), steelMat);
      rightDoor.position.set(1.28, 1.38, 0.04);
      this.elevatorDoorLeft = leftDoor;
      this.elevatorDoorRight = rightDoor;

      const indicator = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 0.14), lampMat);
      indicator.position.set(0, FLOOR_H - 0.45, 0.14);
      const btnBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.1), darkSteelMat);
      btnBox.position.set(1.18, 1.36, 0.16);
      const btnLamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), lampMat);
      btnLamp.position.set(1.18, 1.4, 0.18);
      elevGroup.add(
        leftJamb,
        rightJamb,
        topTransom,
        cabBack,
        cabLeft,
        cabRight,
        cabFloor,
        cabCeil,
        cabLight,
        leftDoor,
        rightDoor,
        indicator,
        btnBox,
        btnLamp,
      );
      elevGroup.position.set(0, ELEV_Y, 29.85);
      elevGroup.rotation.y = Math.PI;
      this.root.add(elevGroup);
      this.exitPortalMesh = indicator;

      // ステージ3エレベーターの壁・扉の当たり判定を登録（貫通バグ防止！）
      this.addLocalWallBox(0, ELEV_Y, 29.85, Math.PI, 0, -cabD, 2.6, 0.24, FLOOR_H);
      this.addLocalWallBox(0, ELEV_Y, 29.85, Math.PI, -1.28, -cabD / 2, 0.24, cabD, FLOOR_H);
      this.addLocalWallBox(0, ELEV_Y, 29.85, Math.PI, 1.28, -cabD / 2, 0.24, cabD, FLOOR_H);
      this.addLocalWallBox(0, ELEV_Y, 29.85, Math.PI, 0, 0.04, 1.9, 0.22, FLOOR_H, undefined, true);

      const exitLight = new THREE.PointLight(0x4ade80, 2.4, 16);
      exitLight.position.set(0, ELEV_Y + 2.6, 28.4);
      this.root.add(exitLight);
      this.exitLight = exitLight;
      // エレベーターかごの中（Z=30.8）に出口操作ポイントを配置
      this.exitPos.set(0, ELEV_Y + 1.6, 30.8);
    } else {
      // ステージ4（停電する2階建て駐車場）：
      // 各フロア6個ずつ（1Fに6個・2Fに6個＝合計12個！）の「ト」の字型安全地帯を配置！
      // 東側スロープ（1F Z=-10 / 2F Z=+14）からギリギリにならず余裕を持って駆け込める位置にも安全地帯を設置！
      const alcoveSpecs: Array<{
        x: number;
        y: number;
        z: number;
        rotY: number;
        label: string;
      }> = [
        // 1F (6か所)
        { x: -25.4, y: 0, z: -18, rotY: Math.PI / 2, label: 'SAFE ZONE 1F-1 (段ボール物資)' },
        { x: -25.4, y: 0, z: 0, rotY: Math.PI / 2, label: 'SAFE ZONE 1F-2 (段ボール物資)' },
        { x: -25.4, y: 0, z: 18, rotY: Math.PI / 2, label: 'SAFE ZONE 1F-3 (段ボール物資)' },
        { x: 18, y: 0, z: -25.4, rotY: 0, label: 'SAFE ZONE 1F-4 (スロープ近く)' },
        { x: -4, y: 0, z: -25.4, rotY: 0, label: 'SAFE ZONE 1F-5 (南中央)' },
        { x: 8, y: 0, z: 25.4, rotY: Math.PI, label: 'SAFE ZONE 1F-6 (北側)' },
        // 2F (6か所)
        { x: -25.4, y: FLOOR_STEP, z: -18, rotY: Math.PI / 2, label: 'SAFE ZONE 2F-1 (段ボール物資)' },
        { x: -25.4, y: FLOOR_STEP, z: 0, rotY: Math.PI / 2, label: 'SAFE ZONE 2F-2 (段ボール物資)' },
        { x: -25.4, y: FLOOR_STEP, z: 18, rotY: Math.PI / 2, label: 'SAFE ZONE 2F-3 (段ボール物資)' },
        { x: 18, y: FLOOR_STEP, z: 25.4, rotY: Math.PI, label: 'SAFE ZONE 2F-4 (スロープ近く)' },
        { x: -4, y: FLOOR_STEP, z: 25.4, rotY: Math.PI, label: 'SAFE ZONE 2F-5 (北中央)' },
        { x: 8, y: FLOOR_STEP, z: -25.4, rotY: 0, label: 'SAFE ZONE 2F-6 (南側)' },
      ];
      alcoveSpecs.forEach((a, idx) => {
        const center = this.buildStage4ToShapedSafeAlcove(
          a.x,
          a.y,
          a.z,
          a.rotY,
          a.label,
          `l1s4_to_${idx}`,
        );
        this.safeRefugePositions.push(center);
      });

      // Level 2 の入口（本物の当たり扉）は全12か所の安全地帯の中から毎回完全ランダムで決定！
      const realIdx = Math.floor(Math.random() * alcoveSpecs.length);
      const dMatBase = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.72,
      });
      this.disposables.push(dMatBase);

      const yAxis = new THREE.Vector3(0, 1, 0);
      alcoveSpecs.forEach((a, i) => {
        const dMat = dMatBase.clone();
        this.disposables.push(dMat);
        // 「ト」のへこみ安全地帯の奥壁（local x=0, z=-3.98）に各安全地帯の向き(rotY)に合わせて扉を設置！
        const doorOffset = new THREE.Vector3(0, 0, -3.98).applyAxisAngle(yAxis, a.rotY);
        const lightOffset = new THREE.Vector3(0, 0, -3.13).applyAxisAngle(yAxis, a.rotY);
        const interactOffset = new THREE.Vector3(0, 0, -2.83).applyAxisAngle(yAxis, a.rotY);

        const dx = a.x + doorOffset.x;
        const dz = a.z + doorOffset.z;
        const dMesh = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.65, 0.26), dMat);
        dMesh.position.set(dx, a.y + 1.33, dz);
        dMesh.rotation.y = a.rotY;
        const dLight = new THREE.PointLight(0x38bdf8, 1.8, 9);
        dLight.position.set(a.x + lightOffset.x, a.y + 2.3, a.z + lightOffset.z);
        this.root.add(dMesh, dLight);

        const interactPos = new THREE.Vector3(
          a.x + interactOffset.x,
          a.y + 1.5,
          a.z + interactOffset.z,
        );
        this.randomDoors.push({
          id: `rdoor_${i}`,
          position: interactPos,
          doorMesh: dMesh,
          isRealExit: i === realIdx,
          tried: false,
        });
        if (i === realIdx) {
          this.exitPos.copy(interactPos);
        }
      });
    }

    // 20%の確率でステージ3/4の地図を4つ配置！
    // 大きいステージ（Stage 3 / 4）には地図を 5 つ配置！
    const mapTex = getMapSpriteTexture();
    const spots: Array<[number, number, number]> = [
      [-10, 0.82, -12],
      [10, 0.82, 12],
      [-10, FLOOR_STEP + 0.82, 10],
      [10, FLOOR_STEP + 0.82, -10],
      [0, (floorCount === 3 ? FLOOR_STEP * 2 : 0) + 0.82, 0],
    ];
    spots.forEach(([mx, my, mz], m) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: mapTex, transparent: true }));
      sp.scale.set(0.85, 0.85, 1);
      sp.position.set(mx, my, mz);
      this.root.add(sp);
      this.pickups.push({
        id: `pickup_map_level-1_${this.level1Stage}_${m}`,
        kind: 'map',
        position: new THREE.Vector3(mx, my, mz),
        sprite: sp,
        baseY: my,
        phase: m * 0.9,
        cooldown: 0,
      });
    });

    // 各フロアに物資＆コインを配置
    const drops: Array<[number, number, number, ItemTypeId]> = [
      [-10, 0.85, -12, 'battery'],
      [6, 0.85, -4, 'almond_water'],
      [-8, 0.85, 14, 'energy_bar'],
      [6, FLOOR_STEP + 0.85, 18, 'battery'],
      [-10, FLOOR_STEP + 0.85, 8, 'juice'],
    ];
    if (floorCount === 3) {
      drops.push(
        [-10, FLOOR_STEP * 2 + 0.85, 18, 'almond_water'],
        [8, FLOOR_STEP * 2 + 0.85, 6, 'battery'],
      );
    }
    drops.forEach(([x, y, z, typeId], idx) => {
      const tex = getItemSpriteTexture(typeId);
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
      const sp = new THREE.Sprite(mat);
      const { sx, sy } = this.getRealisticWorldScale(typeId);
      sp.scale.set(sx, sy, 1);
      sp.position.set(x, y, z);
      this.root.add(sp);
      this.pickups.push({
        id: `l1ms_item_${idx}`,
        kind: 'item',
        typeId,
        position: new THREE.Vector3(x, y, z),
        sprite: sp,
        baseY: y,
        phase: idx,
        cooldown: 0,
      });
    });

    const coinTex = getCoinSpriteTexture();
    const coins: Array<[number, number, number]> = [
      [0, 0.72, 2],
      [21, FLOOR_STEP / 2 + 0.8, 2],
      [0, FLOOR_STEP + 0.72, 16],
    ];
    if (floorCount === 3) {
      coins.push([-21, FLOOR_STEP * 1.5 + 0.8, 2]);
    }
    for (const [cx, cy, cz] of coins) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: coinTex, transparent: true }));
      sp.scale.set(0.8, 0.8, 1);
      sp.position.set(cx, cy, cz);
      this.root.add(sp);
      this.pickups.push({
        id: `l1ms_coin_${cx}_${Math.round(cy)}_${cz}`,
        kind: 'coin',
        position: new THREE.Vector3(cx, cy, cz),
        sprite: sp,
        baseY: cy,
        phase: cx,
        cooldown: 0,
      });
    }
  }

  private resolveMultiStoryParkingCollision(pos: THREE.Vector3, radius: number): void {
    const FLOOR_STEP = 4.2;
    const isPlayer = pos.y >= 1.0;
    const eyeOffset = isPlayer ? 1.6 : 0;

    // 外周壁クランプ（エレベーター配置階のかご X∈[-1.05,1.05], Z∈[28.8,32.0] は扉が開いている時のみ中に入れる！）
    const elevFloorY = this.stage3ElevatorFloor * FLOOR_STEP;
    const inTopElevCab =
      this.multiStoryFloorCount === 3 &&
      this.elevatorDoorsTargetOpen &&
      Math.abs(pos.y - eyeOffset - elevFloorY) < 1.8 &&
      Math.abs(pos.x) <= 1.05 &&
      pos.z >= 28.8;
    pos.x = Math.max(-29.3 + radius, Math.min(29.3 - radius, pos.x));
    pos.z = Math.max(
      -29.3 + radius,
      Math.min(inTopElevCab ? 32.0 - radius : 29.3 - radius, pos.z),
    );

    const floorY = pos.y - eyeOffset;
    const curFloor = Math.max(
      0,
      Math.min(this.multiStoryFloorCount - 1, Math.round(floorY / FLOOR_STEP)),
    );

    const inEastRamp = pos.x >= 16.1 && pos.x <= 25.9 && pos.z >= -10 && pos.z <= 14;
    const inWestRamp =
      this.multiStoryFloorCount === 3 &&
      pos.x >= -25.9 &&
      pos.x <= -16.1 &&
      pos.z >= -10 &&
      pos.z <= 14;

    if (inEastRamp && floorY <= FLOOR_STEP + 0.8) {
      // 東スロープ（Floor 0 ↔ Floor 1：Z=-10 → Z=+14）
      const t = Math.max(0, Math.min(1, (pos.z - -10) / 24));
      pos.y = t * FLOOR_STEP + eyeOffset;
      pos.x = Math.max(16.35 + radius, Math.min(25.65 - radius, pos.x));
    } else if (inWestRamp && floorY >= FLOOR_STEP - 0.8) {
      // 西スロープ（Floor 1 ↔ Floor 2：Z=+14 → Z=-10）
      const t = Math.max(0, Math.min(1, (14 - pos.z) / 24));
      pos.y = FLOOR_STEP + t * FLOOR_STEP + eyeOffset;
      pos.x = Math.max(-25.65 + radius, Math.min(-16.35 - radius, pos.x));
    } else {
      // 各階の開口部ガードレールで落下防止
      if (curFloor === 1 && pos.x >= 15.8 && pos.x <= 26.2 && pos.z < -9.8 && pos.z > -11.0) {
        pos.z = -11.0;
      }
      if (curFloor === 2 && pos.x >= -26.2 && pos.x <= -15.8 && pos.z > 13.8 && pos.z < 15.0) {
        pos.z = 15.0;
      }
      pos.y = curFloor * FLOOR_STEP + eyeOffset;
    }

    // 構造柱との衝突判定
    for (const p of this.twoStoryPillars) {
      const nearestX = Math.max(p.x - p.halfW, Math.min(pos.x, p.x + p.halfW));
      const nearestZ = Math.max(p.z - p.halfD, Math.min(pos.z, p.z + p.halfD));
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

    this.resolveSafeRoomWallBoxes(pos, radius);
  }

  /**
   * Level 2（Pipe Dreams — Escape the Backrooms 再現）：
   * 両壁と天井に太い配管がズラリと並ぶ、蒸し暑く細長い一直線の保守通路！
   */
  private buildLevel2PipeDreams(def: LevelDefinition): void {
    this.isLevel2Corridor = true;
    const length = 92;
    const width = 5.4;
    const height = 3.5;

    this.scene.background = new THREE.Color('#1a120e');
    this.scene.fog = new THREE.FogExp2('#1a120e', 0.055);

    const hemi = new THREE.HemisphereLight('#ffb885', '#291c15', 0.36);
    this.root.add(hemi);

    const wallTex = createWallTexture(def);
    wallTex.repeat.set(22, 1);
    const floorTex = createFloorTexture(def);
    floorTex.repeat.set(2, 24);
    const ceilTex = createCeilingTexture(def);
    ceilTex.repeat.set(2, 24);
    this.disposables.push(wallTex, floorTex, ceilTex);

    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 });
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.88 });
    const ceilMat = new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.9 });
    const pipeMat = new THREE.MeshStandardMaterial({
      color: 0x52525b,
      metalness: 0.65,
      roughness: 0.38,
    });
    const rustPipeMat = new THREE.MeshStandardMaterial({
      color: 0x7c4a32,
      metalness: 0.45,
      roughness: 0.65,
    });
    this.disposables.push(wallMat, floorMat, ceilMat, pipeMat, rustPipeMat);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, length), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, length / 2 - 2);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(width, length), ceilMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, height, length / 2 - 2);
    this.root.add(floor, ceil);

    const sideGeo = new THREE.PlaneGeometry(length, height);
    const leftWall = new THREE.Mesh(sideGeo, wallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-width / 2, height / 2, length / 2 - 2);
    const rightWall = new THREE.Mesh(sideGeo, wallMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(width / 2, height / 2, length / 2 - 2);
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(width, height), wallMat);
    backWall.position.set(0, height / 2, -2);
    const endWall = new THREE.Mesh(new THREE.PlaneGeometry(width, height), wallMat);
    endWall.rotation.y = Math.PI;
    endWall.position.set(0, height / 2, length - 2);
    this.root.add(leftWall, rightWall, backWall, endWall);
    this.wallMeshes.push(leftWall, rightWall, backWall, endWall);

    const pipeGeo = new THREE.CylinderGeometry(0.16, 0.16, length, 10);
    const bigPipeGeo = new THREE.CylinderGeometry(0.24, 0.24, length, 10);
    this.disposables.push(pipeGeo, bigPipeGeo);

    const pipeSpecs: Array<[number, number, boolean]> = [
      [-width / 2 + 0.22, 0.75, false],
      [-width / 2 + 0.22, 1.55, true],
      [-width / 2 + 0.22, 2.45, false],
      [width / 2 - 0.22, 0.85, true],
      [width / 2 - 0.22, 1.85, false],
      [width / 2 - 0.22, 2.75, false],
      [-1.1, height - 0.22, true],
      [1.1, height - 0.22, false],
    ];
    for (const [px, py, isBig] of pipeSpecs) {
      const pipe = new THREE.Mesh(isBig ? bigPipeGeo : pipeGeo, isBig ? rustPipeMat : pipeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(px, py, length / 2 - 2);
      this.root.add(pipe);
    }

    // Level 2 途中の真っ暗ゾーン（Z=30〜48）は照明を完全消灯！抜けると後ろから敵が迫ってくる
    for (let z = 6; z < length - 4; z += 12) {
      if (z >= 28 && z <= 48) continue;
      const isRed = z % 24 === 18;
      const pt = new THREE.PointLight(isRed ? 0xff4d4d : 0xffcc99, isRed ? 2.0 : 1.4, 15, 1.6);
      pt.position.set(0, height - 0.4, z);
      this.root.add(pt);
    }

    // 真っ暗ゾーンの暗幕フレーム（Z=30〜48）
    const darkZoneMat = new THREE.MeshBasicMaterial({ color: 0x010103, side: THREE.BackSide });
    const darkZoneBox = new THREE.Mesh(new THREE.BoxGeometry(width - 0.15, height - 0.1, 18), darkZoneMat);
    darkZoneBox.position.set(0, height / 2, 39);
    this.root.add(darkZoneBox);
    this.disposables.push(darkZoneMat);

    this.spawnPos.set(0, 1.6, 1.5);
    this.exitPos.set(0, 1.5, 88.5);
    this.exitLocked = false;

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 });
    const doorMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x22c55e,
      emissiveIntensity: 0.85,
    });
    this.disposables.push(frameMat, doorMat);
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.9, 0.35), frameMat);
    doorFrame.position.set(0, 1.45, 89.2);
    const exitDoor = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.6, 0.4), doorMat);
    exitDoor.position.set(0, 1.45, 89.1);
    const exitLight = new THREE.PointLight(0x4ade80, 3.0, 16);
    exitLight.position.set(0, 2.4, 87.5);
    this.root.add(doorFrame, exitDoor, exitLight);
    this.exitPortalMesh = exitDoor;

    const hallwayDrops: Array<[number, number, ItemTypeId]> = [
      [-1.1, 14, 'energy_bar'],
      [1.2, 28, 'almond_water'],
      [-1.0, 44, 'juice'],
      [1.1, 60, 'battery'],
      [-0.8, 74, 'almond_water'],
    ];
    hallwayDrops.forEach(([x, z, typeId], idx) => {
      const tex = getItemSpriteTexture(typeId);
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
      const sprite = new THREE.Sprite(mat);
      const { sx, sy } = this.getRealisticWorldScale(typeId);
      sprite.scale.set(sx, sy, 1);
      const baseY = 0.65 + sy * 0.25;
      sprite.position.set(x, baseY, z);
      this.root.add(sprite);
      this.pickups.push({
        id: `l2_item_${idx}`,
        kind: 'item',
        typeId,
        position: new THREE.Vector3(x, baseY, z),
        sprite,
        baseY,
        phase: idx,
        cooldown: 0,
      });
    });

    const coinTex = getCoinSpriteTexture();
    for (const z of [20, 40, 68]) {
      const mat = new THREE.SpriteMaterial({ map: coinTex, transparent: true });
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(0.8, 0.8, 1);
      sprite.position.set(0, 0.72, z);
      this.root.add(sprite);
      this.pickups.push({
        id: `l2_coin_${z}`,
        kind: 'coin',
        position: new THREE.Vector3(0, 0.72, z),
        sprite,
        baseY: 0.72,
        phase: z * 0.1,
        cooldown: 0,
      });
    }
  }

  /**
   * Level 7（Thalassophobia）専用：
   * ・スタート地点の物資のある家 ＋ 途中の物資のある家（潜水用ヘルメットあり）
   * ・ボート（乗って高速＆安全移動）／泳ぎ移動
   * ・ゴール付近は濃霧（泳ぐと巨大深海魚に丸呑みされる！）
   * ・海に潜ると水中洞窟 → 水に満たされていない乾いた空間から Level 8 へ！
   */
  private buildLevel7Thalassophobia(def: LevelDefinition): void {
    this.scene.background = new THREE.Color('#13293d');
    this.scene.fog = new THREE.FogExp2('#13293d', 0.024);

    const hemi = new THREE.HemisphereLight('#99c7e6', '#0c2233', 0.72);
    this.root.add(hemi);

    const moon = new THREE.DirectionalLight('#bfe0ff', 0.55);
    moon.position.set(12, 30, 10);
    this.root.add(moon);

    // Vast ocean surface plane
    const oceanGeo = new THREE.PlaneGeometry(120, 140);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x0e3a59,
      roughness: 0.25,
      metalness: 0.3,
      transparent: true,
      opacity: 0.9,
    });
    this.disposables.push(oceanGeo, oceanMat);
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.set(0, 0, 40);
    this.root.add(ocean);

    // Deep seabed floor (for when diving underwater)
    const bedGeo = new THREE.PlaneGeometry(120, 140);
    const bedMat = new THREE.MeshStandardMaterial({ color: 0x091a26, roughness: 0.95 });
    this.disposables.push(bedGeo, bedMat);
    const bed = new THREE.Mesh(bedGeo, bedMat);
    bed.rotation.x = -Math.PI / 2;
    bed.position.set(0, -6.2, 40);
    this.root.add(bed);

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4f35, roughness: 0.88 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.9 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.95 });
    this.disposables.push(woodMat, roofMat, stoneMat);

    // Helper to build a cozy flooded supply house on stilts
    const buildSupplyHouse = (cx: number, cz: number, lightColor: number) => {
      const floorGeo = new THREE.BoxGeometry(8, 0.5, 8);
      const floor = new THREE.Mesh(floorGeo, woodMat);
      floor.position.set(cx, 0.2, cz);
      this.root.add(floor);

      const wallBack = new THREE.Mesh(new THREE.BoxGeometry(8, 3.4, 0.35), woodMat);
      wallBack.position.set(cx, 2.0, cz - 3.8);
      const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.4, 8), woodMat);
      wallLeft.position.set(cx - 3.8, 2.0, cz);
      const wallRight = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.4, 8), woodMat);
      wallRight.position.set(cx + 3.8, 2.0, cz);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.4, 8.6), roofMat);
      roof.position.set(cx, 3.8, cz);
      this.root.add(wallBack, wallLeft, wallRight, roof);
      this.wallMeshes.push(wallBack, wallLeft, wallRight);

      const pt = new THREE.PointLight(lightColor, 2.2, 18);
      pt.position.set(cx, 3.1, cz);
      this.root.add(pt);
    };

    // 1. スタート地点の物資のある家 (0, 0)
    buildSupplyHouse(0, 0, 0xffe4b5);
    this.spawnPos.set(0, 1.6, 0);

    // 2. 途中の物資のある家 (4, 34) — 潜水用ヘルメットあり！
    buildSupplyHouse(4, 34, 0x7dd3fc);

    // Spawn supplies in Start House & Mid House
    const supplyPoints: Array<[number, number, ItemTypeId]> = [
      [-2.2, -1.5, 'almond_water'],
      [2.2, -1.5, 'battery'],
      [-2.0, 1.2, 'energy_bar'],
      [2.2, 32.5, 'almond_water'],
      [5.8, 32.5, 'juice'],
      [2.0, 35.5, 'battery'],
      [6.0, 35.5, 'battery'],
    ];
    supplyPoints.forEach(([x, z, typeId], idx) => {
      const tex = getItemSpriteTexture(typeId);
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
      const sprite = new THREE.Sprite(mat);
      const { sx, sy } = this.getRealisticWorldScale(typeId);
      sprite.scale.set(sx, sy, 1);
      const baseY = 1.05;
      sprite.position.set(x, baseY, z);
      this.root.add(sprite);
      this.pickups.push({
        id: `l7_supply_${idx}`,
        kind: 'item',
        typeId,
        position: new THREE.Vector3(x, baseY, z),
        sprite,
        baseY,
        phase: idx,
        cooldown: 0,
      });
    });

    // 3. ボート（スタート家の桟橋に停泊）
    const boatGroup = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 3.4), woodMat);
    hull.position.y = 0.25;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.15, 0.6), roofMat);
    seat.position.set(0, 0.52, 0);
    boatGroup.add(hull, seat);
    const boatPos = new THREE.Vector3(0, 0.12, 6.2);
    boatGroup.position.copy(boatPos);
    this.root.add(boatGroup);

    // 4. 潜水用ヘルメット（途中の物資のある家の中に配置）
    const helmetGroup = new THREE.Group();
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      metalness: 0.7,
      roughness: 0.3,
      emissive: 0x78350f,
      emissiveIntensity: 0.35,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.6,
      roughness: 0.15,
    });
    this.disposables.push(brassMat, glassMat);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 14), brassMat);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 12), glassMat);
    visor.rotation.x = Math.PI / 2;
    visor.position.z = 0.36;
    helmetGroup.add(dome, visor);
    const helmetPos = new THREE.Vector3(4, 1.05, 34);
    helmetGroup.position.copy(helmetPos);
    this.root.add(helmetGroup);

    // 5. 海に潜るポイント＆水中洞窟 → 水に満たされていない乾いた空間（ゴール）
    const diveZonePos = new THREE.Vector3(0, 0.5, 62);
    const buoyLight = new THREE.PointLight(0x38bdf8, 3.2, 22);
    buoyLight.position.set(0, 2.2, 62);
    this.root.add(buoyLight);

    // Underwater cave tunnel walls from Z=62 to Z=76
    const caveTunnelGeo = new THREE.CylinderGeometry(3.8, 3.8, 16, 12, 1, true);
    const caveTunnelMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.95,
      side: THREE.BackSide,
    });
    this.disposables.push(caveTunnelGeo, caveTunnelMat);
    const tunnel = new THREE.Mesh(caveTunnelGeo, caveTunnelMat);
    tunnel.rotation.x = Math.PI / 2;
    tunnel.position.set(0, -3.5, 69);
    this.root.add(tunnel);

    // 水に満たされていない乾いた洞窟空間（Z=78, Y=-3.2）
    const dryCavePos = new THREE.Vector3(0, -3.2, 78);
    const dryFloor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.6, 10), stoneMat);
    dryFloor.position.set(0, -4.9, 78);
    const dryLight = new THREE.PointLight(0x4ade80, 3.0, 18);
    dryLight.position.set(0, -1.5, 78);
    this.root.add(dryFloor, dryLight);

    // Exit Portal inside the dry cavern -> Level 8!
    this.exitPos.set(0, -3.2, 79.5);
    const doorGeo = new THREE.BoxGeometry(1.7, 2.8, 0.3);
    const doorMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x4ade80,
      emissiveIntensity: 0.95,
    });
    this.disposables.push(doorGeo, doorMat);
    const door = new THREE.Mesh(doorGeo, doorMat);
    door.position.set(0, -3.2, 79.5);
    this.root.add(door);
    this.exitPortalMesh = door;

    // 6. 濃霧の海から現れる巨大深海魚（敵：Thing on Level 7）
    const fishGroup = new THREE.Group();
    const fishMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
    this.disposables.push(fishMat, eyeMat);
    const fishBody = new THREE.Mesh(new THREE.SphereGeometry(1.4, 14, 14), fishMat);
    fishBody.scale.set(1.0, 0.9, 2.2);
    const jaw = new THREE.Mesh(new THREE.ConeGeometry(1.2, 1.5, 10), fishMat);
    jaw.rotation.x = Math.PI / 2;
    jaw.position.z = 2.6;
    const fEyeL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), eyeMat);
    fEyeL.position.set(-0.6, 0.5, 1.8);
    const fEyeR = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), eyeMat);
    fEyeR.position.set(0.6, 0.5, 1.8);
    fishGroup.add(fishBody, jaw, fEyeL, fEyeR);
    fishGroup.position.set(0, -12, 54);
    fishGroup.visible = false;
    this.root.add(fishGroup);

    this.level7 = {
      active: true,
      boatMesh: boatGroup,
      boatPos,
      helmetMesh: helmetGroup,
      helmetPos,
      diveZonePos,
      dryCavePos,
      fishMesh: fishGroup,
      fishAttackProgress: 0,
      inBoat: false,
      wearingHelmet: false,
      submerged: false,
      inDryCave: false,
      fogDangerTimer: 0,
    };

    // Keep def referenced
    void def;
  }

  /**
   * 全レベルのテーマに沿った建築レイアウト生成（迷路一辺倒を避け、屋外・中庭・大廊下・アトリウム・ロビーを使い分け！）
   */
  private generateThemedGrid(
    levelId: LevelId,
    size: number,
    seed: number,
    level1Stage: 1 | 2 | 3 | 4 = 1,
  ): number[][] {
    if (levelId === 'test-room') return this.generateTestRoomGrid(size);
    if (levelId === 'level-11') return this.generateOutdoorCityGrid(size, seed);
    if (levelId === 'level-1' && (level1Stage === 3 || level1Stage === 4)) {
      return this.generateParkingGarageGrid(size, seed);
    }
    if (levelId === 'level-188') {
      return this.generateCourtyardGrid(size);
    }
    if (
      levelId === 'level-9' ||
      levelId === 'level-10' ||
      levelId === 'level-23' ||
      levelId === 'level-66' ||
      levelId === 'level-94' ||
      levelId === 'level-998'
    ) {
      return this.generateOpenThemeFieldGrid(size, seed);
    }
    if (
      levelId === 'level-4' ||
      levelId === 'level-5' ||
      levelId === 'level-52' ||
      levelId === 'level-200' ||
      levelId === 'level-500' ||
      levelId === 'level-797' ||
      levelId === 'level-906' ||
      levelId === 'level-974' ||
      levelId === 'level-1000' ||
      levelId === 'level-2000'
    ) {
      return this.generateGrandHallwayGrid(size, seed);
    }
    if (
      levelId === 'level-18' ||
      levelId === 'level-37' ||
      levelId === 'level-40' ||
      levelId === 'level-150' ||
      levelId === 'level-399' ||
      levelId === 'level-1500' ||
      levelId === 'level-2500' ||
      levelId === 'level-3998' ||
      levelId === 'level-3999'
    ) {
      return this.generateOpenAtriumGrid(size, seed);
    }
    return this.generateRoomyBackroomsMap(size, seed, levelId);
  }

  /** Level 188（The Courtyard）：巨大な吹き抜け中庭を取り囲むホテル構造 */
  private generateCourtyardGrid(size: number): number[][] {
    const grid = Array.from({ length: size }, (_, z) =>
      Array.from({ length: size }, (__, x) =>
        x === 0 || z === 0 || x === size - 1 || z === size - 1 ? 1 : 0,
      ),
    );
    // 四隅にホテルの柱アーケードを少しだけ配置
    for (const [x, z] of [
      [5, 5],
      [size - 6, 5],
      [5, size - 6],
      [size - 6, size - 6],
    ]) {
      grid[z][x] = 1;
    }
    return grid;
  }

  /** 屋外・広場テーマ（Level 9 / 10 / 23 / 66 / 94 / 998）：開けた地形＋点在する建物・納屋・岩塊 */
  private generateOpenThemeFieldGrid(size: number, seed: number): number[][] {
    let s = seed || 909;
    const rand = (): number => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 0xffffffff;
    };
    const grid = Array.from({ length: size }, (_, z) =>
      Array.from({ length: size }, (__, x) =>
        x === 0 || z === 0 || x === size - 1 || z === size - 1 ? 1 : 0,
      ),
    );
    for (let z = 4; z < size - 4; z += 5) {
      for (let x = 4; x < size - 4; x += 5) {
        if (rand() < 0.58) {
          grid[z][x] = 1;
          if (rand() < 0.5) grid[z][x + 1] = 1;
          if (rand() < 0.4) grid[z + 1][x] = 1;
        }
      }
    }
    grid[1][1] = 0;
    grid[1][2] = 0;
    grid[2][1] = 0;
    return grid;
  }

  /** 建物・大廊下テーマ（Level 4/5/52/200/500/797/906/974/1000/2000）：真っ直ぐ広い大廊下＋左右の部屋群 */
  private generateGrandHallwayGrid(size: number, seed: number): number[][] {
    let s = seed || 505;
    const rand = (): number => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 0xffffffff;
    };
    const grid = Array.from({ length: size }, (_, z) =>
      Array.from({ length: size }, (__, x) =>
        x === 0 || z === 0 || x === size - 1 || z === size - 1 ? 1 : 0,
      ),
    );
    // 縦横の広い大廊下（中央＆外周回廊）を残して、部屋仕切り壁を等間隔に配置
    const mid = Math.floor(size / 2);
    for (let z = 5; z < size - 4; z += 6) {
      for (let x = 2; x < size - 2; x++) {
        if (Math.abs(x - mid) <= 2 || x % 6 === 3 || rand() < 0.25) continue;
        grid[z][x] = 1;
      }
    }
    for (let x = 6; x < size - 5; x += 6) {
      for (let z = 2; z < size - 2; z++) {
        if (Math.abs(z - mid) <= 2 || z % 6 === 2 || rand() < 0.3) continue;
        grid[z][x] = 1;
      }
    }
    grid[1][1] = 0;
    grid[1][2] = 0;
    grid[2][1] = 0;
    return grid;
  }

  /** 広いアトリウム・プール・アーケードテーマ（Level 18/37/40/150/399/1500/2500/3998/3999）：広々したホール＋列柱 */
  private generateOpenAtriumGrid(size: number, seed: number): number[][] {
    let s = seed || 3737;
    const rand = (): number => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 0xffffffff;
    };
    const grid = Array.from({ length: size }, (_, z) =>
      Array.from({ length: size }, (__, x) =>
        x === 0 || z === 0 || x === size - 1 || z === size - 1 ? 1 : 0,
      ),
    );
    for (let z = 4; z < size - 3; z += 4) {
      for (let x = 4; x < size - 3; x += 4) {
        if (rand() < 0.72) {
          grid[z][x] = 1;
        }
      }
    }
    grid[1][1] = 0;
    grid[1][2] = 0;
    grid[2][1] = 0;
    return grid;
  }

  /**
   * メインメニューのお試し小部屋（外周だけ壁で中が完全に広い 7×7 スタジオ）
   */
  private generateTestRoomGrid(size: number): number[][] {
    return Array.from({ length: size }, (_, z) =>
      Array.from({ length: size }, (__, x) =>
        x === 0 || z === 0 || x === size - 1 || z === size - 1 ? 1 : 0,
      ),
    );
  }

  /**
   * Level 11（The Endless City）専用：広い大通り・交差点・高層ビル群からなる屋外シティマップ
   */
  private generateOutdoorCityGrid(size: number, seed: number): number[][] {
    let s = seed || 1111;
    const rand = (): number => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 0xffffffff;
    };

    // Start fully open outdoors, with tall outer skyline border
    const grid: number[][] = Array.from({ length: size }, (_, z) =>
      Array.from({ length: size }, (__, x) =>
        x === 0 || z === 0 || x === size - 1 || z === size - 1 ? 1 : 0,
      ),
    );

    // Place spaced-out skyscraper blocks separated by wide 2-cell avenues
    for (let z = 3; z < size - 2; z += 4) {
      for (let x = 3; x < size - 2; x += 4) {
        if (rand() < 0.85) {
          grid[z][x] = 1;
          if (x + 1 < size - 2 && rand() < 0.65) grid[z][x + 1] = 1;
          if (z + 1 < size - 2 && rand() < 0.65) grid[z + 1][x] = 1;
        }
      }
    }

    // Ensure spawn (1,1) and exit corner area stay wide open
    grid[1][1] = 0;
    grid[1][2] = 0;
    grid[2][1] = 0;
    grid[size - 2][size - 2] = 0;
    return grid;
  }

  /**
   * Level 1 立体駐車場専用：見通しの良い広い車路と等間隔のコンクリート柱・仕切り壁が並ぶ駐車場レイアウト
   */
  private generateParkingGarageGrid(size: number, seed: number): number[][] {
    let s = seed || 1010;
    const rand = (): number => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 0xffffffff;
    };

    // 外周のみコンクリート壁、内部は広い駐車場デッキ
    const grid: number[][] = Array.from({ length: size }, (_, z) =>
      Array.from({ length: size }, (__, x) =>
        x === 0 || z === 0 || x === size - 1 || z === size - 1 ? 1 : 0,
      ),
    );

    // 等間隔に並ぶ立体駐車場の構造柱（3マス間隔の柱グリッド）
    for (let z = 3; z < size - 2; z += 3) {
      for (let x = 3; x < size - 2; x += 3) {
        grid[z][x] = 1;
        // ところどころ仕切り壁（コア壁）を作って駐車場区画を演出
        if (rand() < 0.28 && x + 1 < size - 2) {
          grid[z][x + 1] = 1;
        } else if (rand() < 0.22 && z + 1 < size - 2) {
          grid[z + 1][x] = 1;
        }
      }
    }

    // スタート周辺と出口周辺は必ず広く確保
    grid[1][1] = 0;
    grid[1][2] = 0;
    grid[2][1] = 0;
    grid[size - 2][size - 2] = 0;
    return grid;
  }

  /**
   * 完全な迷路ではなく、レベルに応じた部屋・ホール・広場を混ぜた Backrooms 空間を生成
   */
  private generateRoomyBackroomsMap(size: number, seed: number, levelId: string): number[][] {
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

    // Carve open rooms/halls so it's not a pure 1-tile maze!
    const isSpacious =
      levelId === 'level-4' || levelId === 'level-5' || levelId === 'level-37' || levelId === 'level-1';
    const roomCount = size >= 20 ? (isSpacious ? 22 : 16) : isSpacious ? 5 : 3;
    for (let r = 0; r < roomCount; r++) {
      const rx = 2 + Math.floor(rand() * (size - 5));
      const rz = 2 + Math.floor(rand() * (size - 5));
      const rw = 2 + Math.floor(rand() * 3);
      const rh = 2 + Math.floor(rand() * 3);
      for (let z = rz; z < Math.min(size - 1, rz + rh); z++) {
        for (let x = rx; x < Math.min(size - 1, rx + rw); x++) {
          grid[z][x] = 0;
        }
      }
    }

    // Additional open braiding
    for (let z = 1; z < size - 1; z++) {
      for (let x = 1; x < size - 1; x++) {
        if (grid[z][x] === 1 && rand() < 0.24) {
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

  setCeilingVisible(visible: boolean): void {
    for (const child of this.root.children) {
      if (child.name === 'level-ceiling') {
        child.visible = visible;
      }
    }
  }

  clear(): void {
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    for (const p of this.pickups) {
      p.sprite.material.dispose();
    }
    this.removeWorldBasket();
    this.clearArrivedBird();
    this.level7 = null;
    this.isLevel2Corridor = false;
    this.level2DarkPassed = false;
    this.isLevel1MultiStoryParking = false;
    this.isLevel1Stage2Parking = false;
    this.multiStoryFloorCount = 2;
    this.twoStoryPillars = [];
    this.safeRoomWallBoxes = [];
    this.level1Lights = [];
    this.level1HemiLight = null;
    this.safeRefugePositions = [];
    this.colorClues = [];
    this.shelterRooms = [];
    this.randomDoors = [];
    this.cardboardBoxes = [];
    this.breakerPanels = [];
    this.poolBasins = [];
    this.downedAllies.clear();
    this.level3BreakersFixed = 0;
    this.extraExitPositions = [];
    this.extraExitMeshes = [];
    this.extraExitLights = [];
    this.scenePointLights = [];
    this.pooledPointLights = [];
    this.lightsIndexed = false;
    this.lightCullTimer = 0;
    this.pickups = [];
    this.wallMeshes.length = 0;
    this.mountedNotes = [];
    this.exitPortalMesh = null;
    this.exitLight = null;
    this.elevatorDoorLeft = null;
    this.elevatorDoorRight = null;
    this.extraElevatorDoors = [];
    this.elevatorDoorsTargetOpen = true;
    this.elevatorShaftCells = [];
    this.arrivalDoorLeft = null;
    this.arrivalDoorRight = null;
    this.arrivalDoorsCloseDelay = 0;
    this.noclipWallTex = null;
    this.noclipWallCell = null;
    this.noclipWarpWalls = [];
    this.noclipGlitchBars = [];

    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
    this.currentLevel = null;
    this.currentDef = null;
  }

  /**
   * 固定8本の再利用 PointLight プールにプレイヤー近傍の最大8光源を流し込むことで、
   * 見た目を一切落とさずに「light.visible切替によるWebGLシェーダー再コンパイルラグ」を完全ゼロにする。
   */
  updateLightCulling(playerPos: THREE.Vector3, dt: number): void {
    if (!this.lightsIndexed) {
      const rawLights: THREE.PointLight[] = [];
      this.root.updateMatrixWorld(true);
      this.root.traverse((obj) => {
        if (obj instanceof THREE.PointLight) {
          rawLights.push(obj);
        }
      });

      this.scenePointLights = [];
      this.pooledPointLights = [];

      if (rawLights.length > 8) {
        // 元の多数のPointLightを仮想光源データとして登録し、シーンからは外して固定8本プールへ統合
        for (const l of rawLights) {
          l.getWorldPosition(this.lightWorldPos);
          const reach = (l.distance > 0 ? l.distance : 22) + 14;
          this.scenePointLights.push({
            source: l,
            wx: this.lightWorldPos.x,
            wy: this.lightWorldPos.y,
            wz: this.lightWorldPos.z,
            maxRangeSq: reach * reach,
          });
          l.removeFromParent();
        }
        for (let i = 0; i < 8; i++) {
          const slot = new THREE.PointLight(0xffffff, 0, 22, 1.5);
          slot.visible = true;
          this.root.add(slot);
          this.pooledPointLights.push(slot);
        }
      }
      this.lightsIndexed = true;
      this.lightCullTimer = 1.0;
    }

    if (this.pooledPointLights.length === 0) return;

    this.lightCullTimer += dt;
    if (this.lightCullTimer < 0.12) return;
    this.lightCullTimer = 0;

    // プレイヤーに最も近い最大8個の有効光源をO(N)で選出（ソートや配列アロケーションを最小化）
    const topIdx: number[] = [];
    const topDist: number[] = [];
    for (let i = 0; i < this.scenePointLights.length; i++) {
      const item = this.scenePointLights[i];
      if (item.source.intensity <= 0.001) continue;
      const dx = item.wx - playerPos.x;
      const dy = (item.wy - playerPos.y) * 2.0;
      const dz = item.wz - playerPos.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq > item.maxRangeSq) continue;

      let insertPos = topDist.length;
      for (let k = 0; k < topDist.length; k++) {
        if (distSq < topDist[k]) {
          insertPos = k;
          break;
        }
      }
      if (insertPos < 8) {
        topIdx.splice(insertPos, 0, i);
        topDist.splice(insertPos, 0, distSq);
        if (topIdx.length > 8) {
          topIdx.pop();
          topDist.pop();
        }
      }
    }

    // 固定8本のプールへ位置・色・強度をコピー（visibleは常にtrueのままなのでシェーダー再コンパイル0回！）
    for (let s = 0; s < 8; s++) {
      const slot = this.pooledPointLights[s];
      if (s < topIdx.length) {
        const src = this.scenePointLights[topIdx[s]];
        slot.position.set(src.wx, src.wy, src.wz);
        slot.color.copy(src.source.color);
        slot.intensity = src.source.intensity;
        slot.distance = src.source.distance;
        slot.decay = src.source.decay;
      } else {
        slot.intensity = 0;
      }
    }
  }
}
