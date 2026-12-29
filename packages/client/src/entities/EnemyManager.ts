import type { EnemyArchetype, SyncedEnemyState } from '@backrooms/shared';
import * as THREE from 'three';
import { CELL_SIZE, type LevelManager } from '../world/LevelManager';
import {
  createEnemyPBRMaterial,
  getDeathmothWingTextures,
  getEnemyPBRMaps,
  getPartygoerFaceTexture,
  type EnemyMaterialPreset,
} from './EnemyTextures';

export interface EnemyAnimParts {
  head?: THREE.Object3D;
  jaw?: THREE.Object3D;
  torso?: THREE.Object3D;
  pelvis?: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  leftForearm?: THREE.Object3D;
  rightForearm?: THREE.Object3D;
  leftLeg?: THREE.Object3D;
  rightLeg?: THREE.Object3D;
  leftLowerLeg?: THREE.Object3D;
  rightLowerLeg?: THREE.Object3D;
  extraLimbs?: THREE.Object3D[];
  extraLowerLimbs?: THREE.Object3D[];
  wingPivots?: [THREE.Object3D, THREE.Object3D];
  secondaryWingPivots?: [THREE.Object3D, THREE.Object3D];
  antennae?: THREE.Object3D[];
  aura?: THREE.Object3D;
  outerAura?: THREE.Object3D;
  isQuadruped?: boolean;
  isWindowArms?: boolean;
  baseTorsoX?: number;
  baseHeadY?: number;
}

export interface WanderingEnemy {
  id: string;
  archetype: EnemyArchetype;
  mesh: THREE.Group;
  position: THREE.Vector3;
  targetWorld: THREE.Vector3;
  lastGrid: { gx: number; gz: number };
  speed: number;
  state: 'wander' | 'chase' | 'flee';
  phase: number;
  /** 移動速度に連動して滑らかに進むアニメーション用累積時間 */
  animTime: number;
  /** 現在の移動強度 (0 = 静止, 1 = 通常歩行, 1.5+ = 疾走) */
  moveIntensity: number;
  slowTimer: number;
  /** ハウンド専用：光を当てた回数（3回で怯えて逃げる！） */
  lightHitCount: number;
  lightHitCooldown: number;
  fleeTimer: number;
  eyeMaterial: THREE.MeshBasicMaterial;
  wings?: [THREE.Mesh, THREE.Mesh];
  animParts?: EnemyAnimParts;
  /** 友好的なエンティティ（襲わない・近くにいると正気度回復） */
  friendly?: boolean;
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * Math.min(1, alpha);
}

const ALL_ARCHETYPES: EnemyArchetype[] = [
  'bacteria',
  'hound',
  'smiler',
  'partygoer',
  'shadow',
  'skin_stealer',
  'faceling',
  'deathmoth',
  'clump',
  'wretch',
  'duller',
  'window_entity',
];

export class EnemyManager {
  readonly root = new THREE.Group();
  enemies: WanderingEnemy[] = [];
  private appearanceMode: 'escape' | 'classic' = 'escape';
  private readonly losFrom = new THREE.Vector3();
  private readonly losTo = new THREE.Vector3();

  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(scene: THREE.Scene) {
    this.root.name = 'enemy-root';
    scene.add(this.root);
  }

  setAppearanceMode(mode: 'escape' | 'classic'): void {
    if (this.appearanceMode === mode) return;
    this.appearanceMode = mode;
    // 現在出現中の敵モデルも即座に切り替える！
    for (const enemy of this.enemies) {
      const oldPos = enemy.mesh.position.clone();
      const oldRot = enemy.mesh.rotation.y;
      this.root.remove(enemy.mesh);
      const { group, eyeMaterial, wings, animParts } = this.buildEnemyMesh(enemy.archetype);
      group.position.copy(oldPos);
      group.rotation.y = oldRot;
      if (enemy.state === 'chase') eyeMaterial.color.setHex(0xff2a2a);
      this.root.add(group);
      enemy.mesh = group;
      enemy.eyeMaterial = eyeMaterial;
      enemy.wings = wings;
      enemy.animParts = animParts;
    }
  }

  spawnForLevel(
    levels: LevelManager,
    count: number,
    baseSpeed: number,
    primaryStyle: EnemyArchetype,
    strictSingleArchetype = false,
  ): void {
    this.clear();
    if (count <= 0) return;

    const cells = levels.getRandomWalkableCells(count, 4);
    cells.forEach((cell, idx) => {
      // strictSingleArchetype が true（ステージ4スマイラー専用など）の場合はすべて同じ種類の敵にする！
      const style: EnemyArchetype =
        strictSingleArchetype || idx === 0
          ? primaryStyle
          : ALL_ARCHETYPES[(ALL_ARCHETYPES.indexOf(primaryStyle) + idx * 3) % ALL_ARCHETYPES.length];

      const { group, eyeMaterial, wings, animParts } = this.buildEnemyMesh(style);
      const floorIdx = levels.isLevel1MultiStoryParking
        ? idx % levels.getMultiStoryFloorCount()
        : 0;
      const pos = levels.gridToWorld(cell.gx, cell.gz, floorIdx * 4.2);
      group.position.copy(pos);
      this.root.add(group);

      const styleSpeedFactor =
        style === 'wretch' || style === 'hound'
          ? 1.12
          : style === 'deathmoth'
            ? 1.08
            : style === 'clump'
              ? 0.88
              : 1.0;

      const enemy: WanderingEnemy = {
        id: `enemy_${idx}`,
        archetype: style,
        mesh: group,
        position: pos,
        targetWorld: pos.clone(),
        lastGrid: { gx: cell.gx, gz: cell.gz },
        speed: baseSpeed * styleSpeedFactor * (0.94 + Math.random() * 0.14),
        state: 'wander',
        phase: idx * 1.7,
        animTime: idx * 1.7,
        moveIntensity: 1,
        slowTimer: 0,
        lightHitCount: 0,
        lightHitCooldown: 0,
        fleeTimer: 0,
        eyeMaterial,
        wings,
        animParts,
      };
      this.pickNextWanderTarget(enemy, levels);
      this.enemies.push(enemy);
    });
  }

  /** 安全階層に友好的なエンティティ（キティ・ブランチ・ジェリー・友好フェイスリング等）を配置する */
  spawnFriendlyEntities(
    levels: LevelManager,
    list: Array<{ style: EnemyArchetype; count: number; speed?: number }>,
  ): void {
    const total = list.reduce((sum, item) => sum + item.count, 0);
    if (total <= 0) return;
    const cells = levels.getRandomWalkableCells(total, 2);
    let cursor = 0;
    for (const item of list) {
      for (let i = 0; i < item.count; i++) {
        const cell = cells[cursor % Math.max(1, cells.length)];
        cursor += 1;
        if (!cell) continue;
        const { group, eyeMaterial, wings, animParts } = this.buildEnemyMesh(item.style);
        const pos = levels.gridToWorld(cell.gx, cell.gz, 0);
        group.position.copy(pos);
        this.root.add(group);
        const friendlyEntity: WanderingEnemy = {
          id: `friendly_${item.style}_${cursor}`,
          archetype: item.style,
          mesh: group,
          position: pos,
          targetWorld: pos.clone(),
          lastGrid: { gx: cell.gx, gz: cell.gz },
          speed: item.speed ?? (item.style === 'jerry' ? 2.4 : 1.55),
          state: 'wander',
          phase: cursor * 1.9,
          animTime: cursor * 1.9,
          moveIntensity: 1,
          slowTimer: 0,
          lightHitCount: 0,
          lightHitCooldown: 0,
          fleeTimer: 0,
          eyeMaterial,
          wings,
          animParts,
          friendly: true,
        };
        this.pickNextWanderTarget(friendlyEntity, levels);
        this.enemies.push(friendlyEntity);
      }
    }
  }

  update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    levels: LevelManager,
    opts?: {
      blackoutOnlySmiler?: boolean;
      blackoutActive?: boolean;
      playerInSafeRefuge?: boolean;
      flashlightOn?: boolean;
      playerYaw?: number;
      /** 小さいぬいぐるみ所持による気配軽減（敵の視認距離を大幅に縮める） */
      stealthMultiplier?: number;
    },
  ): {
    caughtBy: WanderingEnemy | null;
    nearestDist: number;
    isChasing: boolean;
    houndLightEvent?: { hits: number; fled: boolean };
    nearFriendlyArchetype?: EnemyArchetype;
  } {
    let caughtBy: WanderingEnemy | null = null;
    let nearestDist = Infinity;
    let isChasing = false;
    let houndLightEvent: { hits: number; fled: boolean } | undefined;
    let nearFriendlyArchetype: EnemyArchetype | undefined;

    const lookX = opts?.playerYaw !== undefined ? -Math.sin(opts.playerYaw) : 0;
    const lookZ = opts?.playerYaw !== undefined ? -Math.cos(opts.playerYaw) : -1;

    for (const enemy of this.enemies) {
      // Level 1 停電駐車場のスマイラー：停電していない時は見えなくなり攻撃もできない！
      if (opts?.blackoutOnlySmiler && enemy.archetype === 'smiler') {
        const activeInBlackout = Boolean(opts.blackoutActive);
        enemy.mesh.visible = activeInBlackout;
        if (!activeInBlackout) {
          enemy.state = 'wander';
          continue;
        }
      }

      const dx = playerPos.x - enemy.position.x;
      const dz = playerPos.z - enemy.position.z;
      const dy = Math.abs(playerPos.y - (enemy.position.y + 1.6));
      const dist = Math.hypot(dx, dz);
      if (enemy.friendly) {
        if (dy < 2.5 && dist < 4.8) {
          nearFriendlyArchetype = enemy.archetype;
        }
      } else if (dy < 2.2 && dist < nearestDist) {
        nearestDist = dist;
      }

      // ハウンドの習性：苦手な光（懐中電灯）を3回当てると怯えて逃げていく！
      if (enemy.archetype === 'hound') {
        if (enemy.lightHitCooldown > 0) {
          enemy.lightHitCooldown = Math.max(0, enemy.lightHitCooldown - dt);
        }
        if (enemy.fleeTimer > 0) {
          enemy.fleeTimer = Math.max(0, enemy.fleeTimer - dt);
          enemy.state = 'flee';
          enemy.eyeMaterial.color.setHex(0x7dd3fc);
          // プレイヤーから反対方向へ全力で逃げる
          const awayX = enemy.position.x - playerPos.x;
          const awayZ = enemy.position.z - playerPos.z;
          const awayLen = Math.hypot(awayX, awayZ) || 1;
          enemy.targetWorld.set(
            enemy.position.x + (awayX / awayLen) * 8,
            enemy.position.y,
            enemy.position.z + (awayZ / awayLen) * 8,
          );
          if (enemy.fleeTimer <= 0) {
            enemy.state = 'wander';
            enemy.eyeMaterial.color.setHex(0xffe066);
            this.pickNextWanderTarget(enemy, levels);
          }
        } else if (
          opts?.flashlightOn &&
          enemy.lightHitCooldown <= 0 &&
          dist < 12.0 &&
          dy < 2.2 &&
          levels.hasLineOfSight(
            this.losFrom.set(playerPos.x, playerPos.y, playerPos.z),
            this.losTo.set(enemy.position.x, enemy.position.y + 1.2, enemy.position.z),
          )
        ) {
          // 懐中電灯がハウンドの方を向いているか（前方コーン内）判定
          const toEnemyX = (enemy.position.x - playerPos.x) / (dist || 1);
          const toEnemyZ = (enemy.position.z - playerPos.z) / (dist || 1);
          const dot = lookX * toEnemyX + lookZ * toEnemyZ;
          if (dot > 0.72) {
            enemy.lightHitCount += 1;
            enemy.lightHitCooldown = 0.85;
            if (enemy.lightHitCount >= 3) {
              enemy.lightHitCount = 0;
              enemy.fleeTimer = 14;
              enemy.state = 'flee';
              enemy.eyeMaterial.color.setHex(0x7dd3fc);
              houndLightEvent = { hits: 3, fled: true };
            } else {
              // 光を浴びて少し怯む（一時減速）
              enemy.slowTimer = Math.max(enemy.slowTimer, 1.2);
              houndLightEvent = { hits: enemy.lightHitCount, fled: false };
            }
          }
        }
      }

      const detectRange = 12.5 * (opts?.stealthMultiplier ?? 1.0);
      const canSee =
        !enemy.friendly &&
        enemy.state !== 'flee' &&
        !opts?.playerInSafeRefuge &&
        dy < 2.2 &&
        dist < detectRange &&
        levels.hasLineOfSight(
          this.losFrom.set(enemy.position.x, enemy.position.y + 1.4, enemy.position.z),
          this.losTo.set(playerPos.x, playerPos.y, playerPos.z),
        );

      if (enemy.state === 'flee') {
        // 逃走中は追跡しない
      } else if (levels.isLevel2Corridor) {
        // Level 2 の追跡者は暗い場所を抜けた後、ずっと後ろから前（+Z）へ進み続ける！
        enemy.state = 'chase';
        enemy.targetWorld.set(playerPos.x, 0, Math.max(enemy.position.z + 6, playerPos.z));
        enemy.eyeMaterial.color.setHex(0xff2a2a);
      } else if (canSee) {
        enemy.state = 'chase';
        enemy.targetWorld.set(playerPos.x, enemy.position.y, playerPos.z);
        enemy.eyeMaterial.color.setHex(0xff2a2a);
      } else if (
        enemy.state === 'chase' &&
        (opts?.playerInSafeRefuge ||
          dist > 15.5 ||
          levels.isPositionBlockedForEnemy(enemy.targetWorld.x, enemy.targetWorld.z))
      ) {
        enemy.state = 'wander';
        enemy.eyeMaterial.color.setHex(enemy.archetype === 'smiler' ? 0xffffff : 0xffe066);
        this.pickNextWanderTarget(enemy, levels);
      }

      if (enemy.state === 'chase') {
        isChasing = true;
      }

      if (enemy.slowTimer > 0) {
        enemy.slowTimer = Math.max(0, enemy.slowTimer - dt);
      }

      const slowFactor = enemy.slowTimer > 0 ? 0.35 : 1.0;
      const moveSpeed =
        enemy.state === 'flee'
          ? enemy.speed * 1.45
          : (enemy.state === 'chase' ? enemy.speed * 1.18 : enemy.speed * 0.72) * slowFactor;
      const toTargetX = enemy.targetWorld.x - enemy.position.x;
      const toTargetZ = enemy.targetWorld.z - enemy.position.z;
      const distToTarget = Math.hypot(toTargetX, toTargetZ);

      let movedDist = 0;
      if (distToTarget < 0.28) {
        if (enemy.state === 'wander') {
          this.pickNextWanderTarget(enemy, levels);
        }
      } else {
        const prevX = enemy.position.x;
        const prevZ = enemy.position.z;
        const step = Math.min(distToTarget, moveSpeed * dt);
        enemy.position.x += (toTargetX / distToTarget) * step;
        enemy.position.z += (toTargetZ / distToTarget) * step;
        levels.resolveCollision(enemy.position, 0.42);
        movedDist = Math.hypot(enemy.position.x - prevX, enemy.position.z - prevZ);
        if (levels.pushEnemyOutOfSafeZones(enemy.position)) {
          enemy.state = 'wander';
          enemy.eyeMaterial.color.setHex(enemy.archetype === 'smiler' ? 0xffffff : 0xffe066);
          this.pickNextWanderTarget(enemy, levels);
        }
        const desiredYaw = Math.atan2(toTargetX, toTargetZ);
        enemy.mesh.rotation.y = lerpAngle(enemy.mesh.rotation.y, desiredYaw, dt * 8.5);
      }

      // 移動速度に連動した滑らかな位相進行（静止・徘徊・疾走の切り替わりで位相が飛ばない）
      const actualSpeed = dt > 0.0001 ? movedDist / dt : 0;
      const targetIntensity = Math.min(1.8, actualSpeed / Math.max(1.2, enemy.speed * 0.75));
      enemy.moveIntensity += (targetIntensity - enemy.moveIntensity) * Math.min(1, dt * 8);
      const strideRate =
        enemy.state === 'chase' || enemy.state === 'flee'
          ? 7.8 + enemy.moveIntensity * 2.4
          : 3.6 + enemy.moveIntensity * 2.2;
      enemy.animTime += dt * strideRate;

      const yOffset = applyEnemyPoseAnimation({
        archetype: enemy.archetype,
        animParts: enemy.animParts,
        wings: enemy.wings,
        animTime: enemy.animTime,
        elapsed,
        phase: enemy.phase,
        state: enemy.state,
        moveIntensity: enemy.moveIntensity,
        friendly: Boolean(enemy.friendly),
      });
      enemy.mesh.position.set(enemy.position.x, enemy.position.y + yOffset, enemy.position.z);

      if (
        !enemy.friendly &&
        dist < 1.15 &&
        dy < 2.0 &&
        !opts?.playerInSafeRefuge &&
        enemy.state !== 'flee'
      ) {
        caughtBy = enemy;
      }
    }

    return { caughtBy, nearestDist, isChasing, houndLightEvent, nearFriendlyArchetype };
  }

  fleeHoundsNear(): void {
    for (const enemy of this.enemies) {
      if (enemy.archetype === 'hound') {
        enemy.fleeTimer = 14;
        enemy.lightHitCount = 0;
        enemy.state = 'flee';
        enemy.eyeMaterial.color.setHex(0x7dd3fc);
      }
    }
  }

  /**
   * Level 2：真っ暗ゾーン（Z=30〜48）を抜けた後、後ろからずっと前に迫ってくる敵を出現させる！
   */
  spawnLevel2Pursuer(spawnZ: number, speed = 4.4): void {
    const { group, eyeMaterial, wings, animParts } = this.buildEnemyMesh('smiler');
    const pos = new THREE.Vector3(0, 0, spawnZ);
    group.position.copy(pos);
    this.root.add(group);
    eyeMaterial.color.setHex(0xff2a2a);

    this.enemies.push({
      id: `l2_pursuer_${this.enemies.length}`,
      archetype: 'smiler',
      mesh: group,
      position: pos,
      targetWorld: new THREE.Vector3(0, 0, 89),
      lastGrid: { gx: 0, gz: Math.round(spawnZ / CELL_SIZE) },
      speed,
      state: 'chase',
      phase: 0,
      animTime: 0,
      moveIntensity: 1.4,
      slowTimer: 0,
      lightHitCount: 0,
      lightHitCooldown: 0,
      fleeTimer: 0,
      eyeMaterial,
      wings,
      animParts,
    });
  }

  exportSyncStates(): SyncedEnemyState[] {
    return this.enemies.map((e) => ({
      id: e.id,
      x: e.position.x,
      y: e.position.y,
      z: e.position.z,
      rotY: e.mesh.rotation.y,
      state: e.state === 'chase' ? 'chase' : 'wander',
    }));
  }

  applySyncStates(states: SyncedEnemyState[]): void {
    const aliveIds = new Set(states.map((s) => s.id));
    // ホスト側で捕食・消去された敵をクライアント側からも確実に消去する
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (!aliveIds.has(this.enemies[i].id)) {
        this.root.remove(this.enemies[i].mesh);
        this.enemies.splice(i, 1);
      }
    }
    for (const s of states) {
      const target = this.enemies.find((e) => e.id === s.id);
      if (!target) continue;
      target.position.lerp(new THREE.Vector3(s.x, s.y, s.z), 0.55);
      target.targetWorld.set(s.x, s.y, s.z);
      target.mesh.rotation.y = s.rotY;
      target.state = s.state;
      target.eyeMaterial.color.setHex(
        s.state === 'chase' ? 0xff2a2a : target.archetype === 'smiler' ? 0xffffff : 0xffe066,
      );
    }
  }

  removeEnemyById(enemyId: string): boolean {
    const idx = this.enemies.findIndex((e) => e.id === enemyId);
    if (idx === -1) return false;
    const [removed] = this.enemies.splice(idx, 1);
    this.root.remove(removed.mesh);
    return true;
  }

  slowEnemyById(enemyId: string, duration = 15): boolean {
    const target = this.enemies.find((e) => e.id === enemyId);
    if (!target) return false;
    target.slowTimer = duration;
    target.eyeMaterial.color.setHex(0x38bdf8);
    return true;
  }

  repelEnemy(enemy: WanderingEnemy, levels: LevelManager): void {
    const farCells = levels.getRandomWalkableCells(1, 5);
    if (farCells.length > 0) {
      const dest = levels.gridToWorld(farCells[0].gx, farCells[0].gz, 0);
      enemy.position.copy(dest);
      enemy.targetWorld.copy(dest);
      enemy.state = 'wander';
      enemy.eyeMaterial.color.setHex(0xffe066);
      this.pickNextWanderTarget(enemy, levels);
    }
  }

  /**
   * 避難部屋に扉を閉めて一定時間待機したとき、すべての敵の襲い（追跡）を解除する
   */
  disengageAllEnemies(levels: LevelManager): void {
    for (const enemy of this.enemies) {
      if (enemy.state === 'chase') {
        enemy.state = 'wander';
        enemy.eyeMaterial.color.setHex(enemy.archetype === 'smiler' ? 0xffffff : 0xffe066);
        this.pickNextWanderTarget(enemy, levels);
      }
    }
  }

  /**
   * ライオンのぬいぐるみ：近くの敵を攻撃して速度を下げる（ヒットした敵IDを返す）
   */
  slowNearestEnemy(playerPos: THREE.Vector3, maxRange = 11, duration = 15): string | null {
    let target: WanderingEnemy | null = null;
    let bestDist = maxRange;
    for (const enemy of this.enemies) {
      if (enemy.friendly) continue;
      const d = Math.hypot(playerPos.x - enemy.position.x, playerPos.z - enemy.position.z);
      if (d < bestDist) {
        bestDist = d;
        target = enemy;
      }
    }
    if (!target) return null;
    target.slowTimer = duration;
    target.eyeMaterial.color.setHex(0x38bdf8);
    return target.id;
  }

  /**
   * ワニのぬいぐるみ：近くの敵を捕食（消去）する！（捕食した敵IDを返す）
   */
  devourNearestEnemy(playerPos: THREE.Vector3, maxRange = 9): string | null {
    let targetIdx = -1;
    let bestDist = maxRange;
    this.enemies.forEach((enemy, idx) => {
      if (enemy.friendly) return;
      const d = Math.hypot(playerPos.x - enemy.position.x, playerPos.z - enemy.position.z);
      if (d < bestDist) {
        bestDist = d;
        targetIdx = idx;
      }
    });
    if (targetIdx === -1) return null;
    const [eaten] = this.enemies.splice(targetIdx, 1);
    this.root.remove(eaten.mesh);
    return eaten.id;
  }

  private pickNextWanderTarget(enemy: WanderingEnemy, levels: LevelManager): void {
    // Level 1 立体駐車場（ステージ2 / ステージ3 地下3階 / ステージ4 2階）および Level 2 通路用のスムーズな徘徊AI
    if (levels.isLevel1MultiStoryParking) {
      for (let attempt = 0; attempt < 12; attempt++) {
        const tx = -14 + Math.random() * 28; // 中央の広い駐車車路エリア (-14 .. +14)
        const tz = -22 + Math.random() * 44; // 南北の車路 (-22 .. +22)
        if (!levels.isPositionBlockedForEnemy(tx, tz, 4.2)) {
          enemy.targetWorld.set(tx, enemy.position.y, tz);
          return;
        }
      }
      enemy.targetWorld.set(0, enemy.position.y, 0);
      return;
    }

    if (levels.isLevel1Stage2Parking) {
      for (let attempt = 0; attempt < 12; attempt++) {
        const tx = -32 + Math.random() * 64;
        const tz = -32 + Math.random() * 64;
        if (Math.hypot(tx, tz) > 7 && !levels.isPositionBlockedForEnemy(tx, tz, 4.5)) {
          enemy.targetWorld.set(tx, 0, tz);
          return;
        }
      }
      enemy.targetWorld.set(0, 0, 14);
      return;
    }

    if (levels.isLevel2Corridor) {
      const tz = 8 + Math.random() * 72;
      enemy.targetWorld.set((Math.random() - 0.5) * 3.0, 0, tz);
      return;
    }

    const cur = levels.worldToGrid(enemy.position.x, enemy.position.z);
    const dirs: Array<[number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    const valid: Array<{ gx: number; gz: number }> = [];
    for (const [dx, dz] of dirs) {
      const nx = cur.gx + dx;
      const nz = cur.gz + dz;
      if (
        levels.isWalkableGrid(nx, nz) &&
        !levels.isPositionBlockedForEnemy(nx * CELL_SIZE, nz * CELL_SIZE)
      ) {
        valid.push({ gx: nx, gz: nz });
      }
    }

    if (valid.length === 0) return;

    const forward = valid.filter(
      (c) => !(c.gx === enemy.lastGrid.gx && c.gz === enemy.lastGrid.gz),
    );
    const choices = forward.length > 0 ? forward : valid;
    const chosen = choices[Math.floor(Math.random() * choices.length)];
    enemy.lastGrid = cur;
    enemy.targetWorld.set(chosen.gx * CELL_SIZE, 0, chosen.gz * CELL_SIZE);
  }

  /**
   * 共有キャッシュ済みPBRテクスチャを用いたリアルなマテリアルを生成し、マテリアルのみを破棄リストに登録する
   */
  private createPBRMat(
    preset: EnemyMaterialPreset,
    opts?: Parameters<typeof createEnemyPBRMaterial>[1],
  ): THREE.MeshStandardMaterial {
    const mat = createEnemyPBRMaterial(preset, opts);
    this.disposables.push(mat);
    return mat;
  }

  /**
   * 肩・肘（または股関節・膝）の関節＋指/爪や靴先付きで自然に曲がる3D手足を生成するヘルパー
   */
  private buildArticulatedLimb(opts: {
    x: number;
    y: number;
    z?: number;
    upperLen: number;
    lowerLen: number;
    topRadius: number;
    midRadius: number;
    endRadius: number;
    material: THREE.Material;
    handOrFootMat?: THREE.Material;
    clawMat?: THREE.Material;
    isLeg: boolean;
    outwardTilt?: number;
    claws?: boolean;
  }): { root: THREE.Group; lower: THREE.Group } {
    const root = new THREE.Group();
    root.position.set(opts.x, opts.y, opts.z ?? 0);
    if (opts.outwardTilt) root.rotation.z = opts.outwardTilt;

    const jointGeo = new THREE.SphereGeometry(opts.topRadius * 1.08, 10, 10);
    const upperGeo = new THREE.CylinderGeometry(opts.topRadius, opts.midRadius, opts.upperLen, 10);
    const midJointGeo = new THREE.SphereGeometry(opts.midRadius * 1.06, 10, 10);
    const lowerGeo = new THREE.CylinderGeometry(opts.midRadius, opts.endRadius, opts.lowerLen, 10);
    this.disposables.push(jointGeo, upperGeo, midJointGeo, lowerGeo);

    const topJoint = new THREE.Mesh(jointGeo, opts.material);
    const upper = new THREE.Mesh(upperGeo, opts.material);
    upper.position.y = -opts.upperLen / 2;
    root.add(topJoint, upper);

    const lower = new THREE.Group();
    lower.position.y = -opts.upperLen;
    const midJoint = new THREE.Mesh(midJointGeo, opts.material);
    const lowerMesh = new THREE.Mesh(lowerGeo, opts.material);
    lowerMesh.position.y = -opts.lowerLen / 2;
    lower.add(midJoint, lowerMesh);

    const endMat = opts.handOrFootMat ?? opts.material;
    if (opts.isLeg) {
      const ankleGeo = new THREE.SphereGeometry(opts.endRadius * 1.02, 8, 8);
      const footGeo = new THREE.BoxGeometry(opts.endRadius * 2.1, opts.endRadius * 1.05, opts.endRadius * 3.5);
      this.disposables.push(ankleGeo, footGeo);
      const ankle = new THREE.Mesh(ankleGeo, endMat);
      ankle.position.set(0, -opts.lowerLen, 0);
      const foot = new THREE.Mesh(footGeo, endMat);
      foot.position.set(0, -opts.lowerLen - opts.endRadius * 0.35, opts.endRadius * 0.9);
      lower.add(ankle, foot);
    } else {
      const handGeo = new THREE.SphereGeometry(opts.endRadius * 1.22, 8, 8);
      this.disposables.push(handGeo);
      const hand = new THREE.Mesh(handGeo, endMat);
      hand.scale.set(0.92, 1.28, 0.7);
      hand.position.set(0, -opts.lowerLen - opts.endRadius * 0.45, 0);
      lower.add(hand);

      if (opts.claws) {
        const clawGeo = new THREE.ConeGeometry(opts.endRadius * 0.28, opts.endRadius * 2.8, 5);
        this.disposables.push(clawGeo);
        const cMat = opts.clawMat ?? endMat;
        for (const ox of [-0.65, 0, 0.65]) {
          const claw = new THREE.Mesh(clawGeo, cMat);
          claw.position.set(
            ox * opts.endRadius,
            -opts.lowerLen - opts.endRadius * 1.75,
            opts.endRadius * 0.32,
          );
          claw.rotation.x = Math.PI + 0.25;
          lower.add(claw);
        }
      }
    }

    root.add(lower);
    return { root, lower };
  }

  private buildEnemyMesh(style: EnemyArchetype): {
    group: THREE.Group;
    eyeMaterial: THREE.MeshBasicMaterial;
    wings?: [THREE.Mesh, THREE.Mesh];
    animParts?: EnemyAnimParts;
  } {
    const group = new THREE.Group();
    const eyeMaterial = new THREE.MeshBasicMaterial({
      color: style === 'smiler' ? 0xffffff : 0xffe066,
    });
    this.disposables.push(eyeMaterial);

    const eyeGeo = new THREE.SphereGeometry(0.06, 8, 8);
    this.disposables.push(eyeGeo);

    if (style === 'partypooper') {
      // Entity 68: Partypooper（パーティープーパー）— 布質感の青いパーカーと悲しい「=(」仮面をつけた友好的な存在
      const hoodieMat = this.createPBRMat('hoodie_blue', { roughness: 0.82, bumpScale: 0.025 });
      const pantsMat = this.createPBRMat('pants_dark', { roughness: 0.88, bumpScale: 0.02 });
      const maskMat = this.createPBRMat('dark_mask', { roughness: 0.42, metalness: 0.12, bumpScale: 0.015 });
      const blueGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      const torsoGeo = new THREE.CylinderGeometry(0.28, 0.25, 0.92, 14);
      const shoulderGeo = new THREE.SphereGeometry(0.28, 12, 10);
      const hoodGeo = new THREE.SphereGeometry(0.29, 14, 14);
      const maskGeo = new THREE.SphereGeometry(0.23, 14, 14);
      const frownGeo = new THREE.TorusGeometry(0.1, 0.022, 6, 14, Math.PI);
      this.disposables.push(blueGlowMat, torsoGeo, shoulderGeo, hoodGeo, maskGeo, frownGeo);

      const torso = new THREE.Group();
      torso.position.y = 1.28;
      const chest = new THREE.Mesh(torsoGeo, hoodieMat);
      chest.scale.set(1.05, 1, 0.68);
      const shoulders = new THREE.Mesh(shoulderGeo, hoodieMat);
      shoulders.scale.set(1.28, 0.55, 0.72);
      shoulders.position.y = 0.36;
      torso.add(chest, shoulders);
      group.add(torso);

      const headGroup = new THREE.Group();
      headGroup.position.set(0, 1.94, 0);
      const hood = new THREE.Mesh(hoodGeo, hoodieMat);
      const mask = new THREE.Mesh(maskGeo, maskMat);
      mask.position.set(0, -0.01, 0.08);
      const lEye = new THREE.Mesh(eyeGeo, blueGlowMat);
      lEye.scale.setScalar(0.8);
      lEye.position.set(-0.08, 0.055, 0.295);
      const rEye = new THREE.Mesh(eyeGeo, blueGlowMat);
      rEye.scale.setScalar(0.8);
      rEye.position.set(0.08, 0.055, 0.295);
      const frown = new THREE.Mesh(frownGeo, blueGlowMat);
      // 仮面の球面最前面 (z≈0.31) より手前に出し、曲面に沿わせて真ん中が埋まらないように配置
      frown.position.set(0, -0.115, 0.316);
      frown.rotation.x = 0.2;
      headGroup.add(hood, mask, lEye, rEye, frown);
      group.add(headGroup);

      const lArm = this.buildArticulatedLimb({
        x: -0.34,
        y: 1.66,
        upperLen: 0.39,
        lowerLen: 0.37,
        topRadius: 0.086,
        midRadius: 0.074,
        endRadius: 0.062,
        material: hoodieMat,
        handOrFootMat: maskMat,
        isLeg: false,
        outwardTilt: 0.08,
      });
      const rArm = this.buildArticulatedLimb({
        x: 0.34,
        y: 1.66,
        upperLen: 0.39,
        lowerLen: 0.37,
        topRadius: 0.086,
        midRadius: 0.074,
        endRadius: 0.062,
        material: hoodieMat,
        handOrFootMat: maskMat,
        isLeg: false,
        outwardTilt: -0.08,
      });
      const lLeg = this.buildArticulatedLimb({
        x: -0.15,
        y: 0.86,
        upperLen: 0.44,
        lowerLen: 0.42,
        topRadius: 0.1,
        midRadius: 0.088,
        endRadius: 0.074,
        material: pantsMat,
        handOrFootMat: maskMat,
        isLeg: true,
      });
      const rLeg = this.buildArticulatedLimb({
        x: 0.15,
        y: 0.86,
        upperLen: 0.44,
        lowerLen: 0.42,
        topRadius: 0.1,
        midRadius: 0.088,
        endRadius: 0.074,
        material: pantsMat,
        handOrFootMat: maskMat,
        isLeg: true,
      });

      group.add(lArm.root, rArm.root, lLeg.root, rLeg.root);
      return {
        group,
        eyeMaterial: blueGlowMat,
        animParts: {
          torso,
          head: headGroup,
          leftArm: lArm.root,
          rightArm: rArm.root,
          leftForearm: lArm.lower,
          rightForearm: rArm.lower,
          leftLeg: lLeg.root,
          rightLeg: rLeg.root,
          leftLowerLeg: lLeg.lower,
          rightLowerLeg: rLeg.lower,
        },
      };
    }

    if (style === 'duller') {
      // Entity 14: Duller（ダルラー）— 死蝋のような灰色の細長い人型（首・肩・関節付き長い手足）
      const grayMat = this.createPBRMat('duller_skin', { roughness: 0.58, metalness: 0.08, bumpScale: 0.025 });
      const torsoGeo = new THREE.CylinderGeometry(0.19, 0.13, 1.18, 14);
      const neckGeo = new THREE.CylinderGeometry(0.065, 0.08, 0.22, 10);
      const headGeo = new THREE.SphereGeometry(0.24, 16, 16);
      this.disposables.push(torsoGeo, neckGeo, headGeo);

      const torso = new THREE.Group();
      torso.position.y = 1.66;
      const bodyMesh = new THREE.Mesh(torsoGeo, grayMat);
      bodyMesh.scale.set(1.08, 1, 0.72);
      const neck = new THREE.Mesh(neckGeo, grayMat);
      neck.position.y = 0.66;
      torso.add(bodyMesh, neck);
      group.add(torso);

      const headGroup = new THREE.Group();
      headGroup.position.set(0, 2.5, 0.03);
      const head = new THREE.Mesh(headGeo, grayMat);
      head.scale.set(0.86, 1.24, 0.9);
      headGroup.add(head);
      group.add(headGroup);

      const lArm = this.buildArticulatedLimb({
        x: -0.24,
        y: 2.18,
        upperLen: 0.62,
        lowerLen: 0.64,
        topRadius: 0.058,
        midRadius: 0.046,
        endRadius: 0.038,
        material: grayMat,
        isLeg: false,
        outwardTilt: 0.07,
        claws: true,
      });
      const rArm = this.buildArticulatedLimb({
        x: 0.24,
        y: 2.18,
        upperLen: 0.62,
        lowerLen: 0.64,
        topRadius: 0.058,
        midRadius: 0.046,
        endRadius: 0.038,
        material: grayMat,
        isLeg: false,
        outwardTilt: -0.07,
        claws: true,
      });
      const lLeg = this.buildArticulatedLimb({
        x: -0.12,
        y: 1.1,
        upperLen: 0.56,
        lowerLen: 0.54,
        topRadius: 0.074,
        midRadius: 0.06,
        endRadius: 0.048,
        material: grayMat,
        isLeg: true,
      });
      const rLeg = this.buildArticulatedLimb({
        x: 0.12,
        y: 1.1,
        upperLen: 0.56,
        lowerLen: 0.54,
        topRadius: 0.074,
        midRadius: 0.06,
        endRadius: 0.048,
        material: grayMat,
        isLeg: true,
      });

      group.add(lArm.root, rArm.root, lLeg.root, rLeg.root);
      return {
        group,
        eyeMaterial,
        animParts: {
          torso,
          head: headGroup,
          leftArm: lArm.root,
          rightArm: rArm.root,
          leftForearm: lArm.lower,
          rightForearm: rArm.lower,
          leftLeg: lLeg.root,
          rightLeg: rLeg.root,
          leftLowerLeg: lLeg.lower,
          rightLowerLeg: rLeg.lower,
        },
      };
    }

    if (style === 'window_entity') {
      // Entity 2: Window（ウィンドウ）— 古びた木枠と曇りガラスの奥から関節付きの黒い腕が這い出す
      const frameMat = this.createPBRMat('window_wood', { roughness: 0.82, bumpScale: 0.035 });
      const glassMat = this.createPBRMat('window_glass', {
        roughness: 0.22,
        metalness: 0.2,
        emissive: 0x1e293b,
        emissiveIntensity: 0.45,
        bumpScale: 0.015,
      });
      const shadowMat = this.createPBRMat('bacteria_wire', { roughness: 0.8, metalness: 0.12, bumpScale: 0.03 });
      const frameOuterGeo = new THREE.BoxGeometry(1.22, 1.54, 0.16);
      const sillGeo = new THREE.BoxGeometry(1.34, 0.1, 0.26);
      const glassGeo = new THREE.BoxGeometry(0.98, 1.28, 0.17);
      const barHGeo = new THREE.BoxGeometry(1.08, 0.075, 0.2);
      const barVGeo = new THREE.BoxGeometry(0.075, 1.36, 0.2);
      this.disposables.push(frameOuterGeo, sillGeo, glassGeo, barHGeo, barVGeo);

      const torso = new THREE.Group();
      torso.position.y = 1.45;
      const frame = new THREE.Mesh(frameOuterGeo, frameMat);
      const sill = new THREE.Mesh(sillGeo, frameMat);
      sill.position.set(0, -0.76, 0.04);
      const glass = new THREE.Mesh(glassGeo, glassMat);
      const barH = new THREE.Mesh(barHGeo, frameMat);
      const barV = new THREE.Mesh(barVGeo, frameMat);
      const lEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      lEye.position.set(-0.18, 0.26, 0.1);
      const rEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      rEye.position.set(0.18, 0.26, 0.1);
      torso.add(frame, sill, glass, barH, barV, lEye, rEye);
      group.add(torso);

      const lArm = this.buildArticulatedLimb({
        x: -0.3,
        y: 1.36,
        z: 0.08,
        upperLen: 0.45,
        lowerLen: 0.48,
        topRadius: 0.062,
        midRadius: 0.05,
        endRadius: 0.04,
        material: shadowMat,
        isLeg: false,
        claws: true,
      });
      lArm.root.rotation.x = -Math.PI / 2;
      const rArm = this.buildArticulatedLimb({
        x: 0.3,
        y: 1.36,
        z: 0.08,
        upperLen: 0.45,
        lowerLen: 0.48,
        topRadius: 0.062,
        midRadius: 0.05,
        endRadius: 0.04,
        material: shadowMat,
        isLeg: false,
        claws: true,
      });
      rArm.root.rotation.x = -Math.PI / 2;
      group.add(lArm.root, rArm.root);

      return {
        group,
        eyeMaterial,
        animParts: {
          torso,
          leftArm: lArm.root,
          rightArm: rArm.root,
          leftForearm: lArm.lower,
          rightForearm: rArm.lower,
          isWindowArms: true,
        },
      };
    }

    if (style === 'game_master') {
      // Entity 99: The Game Master（ゲームマスター）— 布質感の紫ローブと経年変化のある黄金仮面
      const cloakMat = this.createPBRMat('robe_purple', { roughness: 0.72, bumpScale: 0.025 });
      const goldMat = this.createPBRMat('gold_mask', { metalness: 0.68, roughness: 0.32, bumpScale: 0.02 });
      const purpleEyeMat = new THREE.MeshBasicMaterial({ color: 0xe879f9 });
      const robeGeo = new THREE.ConeGeometry(0.56, 1.72, 18);
      const hoodGeo = new THREE.SphereGeometry(0.27, 14, 14);
      const maskGeo = new THREE.SphereGeometry(0.21, 14, 14);
      this.disposables.push(purpleEyeMat, robeGeo, hoodGeo, maskGeo);

      const torso = new THREE.Mesh(robeGeo, cloakMat);
      torso.position.y = 0.9;
      group.add(torso);

      const headGroup = new THREE.Group();
      headGroup.position.set(0, 1.94, 0);
      const hood = new THREE.Mesh(hoodGeo, cloakMat);
      const mask = new THREE.Mesh(maskGeo, goldMat);
      mask.scale.set(0.95, 1.12, 0.55);
      mask.position.set(0, -0.02, 0.16);
      const lEye = new THREE.Mesh(eyeGeo, purpleEyeMat);
      lEye.scale.setScalar(0.75);
      lEye.position.set(-0.08, 0.04, 0.27);
      const rEye = new THREE.Mesh(eyeGeo, purpleEyeMat);
      rEye.scale.setScalar(0.75);
      rEye.position.set(0.08, 0.04, 0.27);
      headGroup.add(hood, mask, lEye, rEye);
      group.add(headGroup);

      const lArm = this.buildArticulatedLimb({
        x: -0.34,
        y: 1.56,
        z: 0.04,
        upperLen: 0.44,
        lowerLen: 0.42,
        topRadius: 0.082,
        midRadius: 0.068,
        endRadius: 0.052,
        material: cloakMat,
        handOrFootMat: goldMat,
        isLeg: false,
        outwardTilt: 0.1,
      });
      const rArm = this.buildArticulatedLimb({
        x: 0.34,
        y: 1.56,
        z: 0.04,
        upperLen: 0.44,
        lowerLen: 0.42,
        topRadius: 0.082,
        midRadius: 0.068,
        endRadius: 0.052,
        material: cloakMat,
        handOrFootMat: goldMat,
        isLeg: false,
        outwardTilt: -0.1,
      });
      group.add(lArm.root, rArm.root);

      return {
        group,
        eyeMaterial: purpleEyeMat,
        animParts: {
          torso,
          head: headGroup,
          leftArm: lArm.root,
          rightArm: rArm.root,
          leftForearm: lArm.lower,
          rightForearm: rArm.lower,
        },
      };
    }

    if (style === 'kitty') {
      // Entity 974: Kitty（キティ）— ベルベット質感の細長い漆黒の人型（身長3m・優しい存在）
      const bodyMat = this.createPBRMat('kitty_velvet', { roughness: 0.78, metalness: 0.06, bumpScale: 0.018 });
      const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.42 });
      const torsoGeo = new THREE.CylinderGeometry(0.16, 0.12, 1.35, 14);
      const neckGeo = new THREE.CylinderGeometry(0.06, 0.075, 0.24, 10);
      const headGeo = new THREE.SphereGeometry(0.24, 16, 16);
      const bowGeo = new THREE.ConeGeometry(0.11, 0.18, 6);
      this.disposables.push(ribbonMat, torsoGeo, neckGeo, headGeo, bowGeo);

      const torso = new THREE.Group();
      torso.position.y = 2.05;
      const chest = new THREE.Mesh(torsoGeo, bodyMat);
      chest.scale.set(1.05, 1, 0.75);
      const neck = new THREE.Mesh(neckGeo, bodyMat);
      neck.position.y = 0.74;
      torso.add(chest, neck);
      group.add(torso);

      const headGroup = new THREE.Group();
      headGroup.position.set(0, 2.94, 0);
      const head = new THREE.Mesh(headGeo, bodyMat);
      head.scale.set(0.9, 1.15, 0.92);
      headGroup.add(head);
      const bowL = new THREE.Mesh(bowGeo, ribbonMat);
      bowL.position.set(-0.1, -0.26, 0.15);
      bowL.rotation.z = -Math.PI / 2;
      const bowR = new THREE.Mesh(bowGeo, ribbonMat);
      bowR.position.set(0.1, -0.26, 0.15);
      bowR.rotation.z = Math.PI / 2;
      headGroup.add(bowL, bowR);
      group.add(headGroup);

      const lArm = this.buildArticulatedLimb({
        x: -0.22,
        y: 2.58,
        upperLen: 0.7,
        lowerLen: 0.7,
        topRadius: 0.054,
        midRadius: 0.046,
        endRadius: 0.038,
        material: bodyMat,
        isLeg: false,
        outwardTilt: 0.06,
      });
      const rArm = this.buildArticulatedLimb({
        x: 0.22,
        y: 2.58,
        upperLen: 0.7,
        lowerLen: 0.7,
        topRadius: 0.054,
        midRadius: 0.046,
        endRadius: 0.038,
        material: bodyMat,
        isLeg: false,
        outwardTilt: -0.06,
      });
      const lLeg = this.buildArticulatedLimb({
        x: -0.11,
        y: 1.42,
        upperLen: 0.72,
        lowerLen: 0.7,
        topRadius: 0.066,
        midRadius: 0.056,
        endRadius: 0.046,
        material: bodyMat,
        isLeg: true,
      });
      const rLeg = this.buildArticulatedLimb({
        x: 0.11,
        y: 1.42,
        upperLen: 0.72,
        lowerLen: 0.7,
        topRadius: 0.066,
        midRadius: 0.056,
        endRadius: 0.046,
        material: bodyMat,
        isLeg: true,
      });

      group.add(lArm.root, rArm.root, lLeg.root, rLeg.root);
      return {
        group,
        eyeMaterial,
        animParts: {
          torso,
          head: headGroup,
          leftArm: lArm.root,
          rightArm: rArm.root,
          leftForearm: lArm.lower,
          rightForearm: rArm.lower,
          leftLeg: lLeg.root,
          rightLeg: rLeg.root,
          leftLowerLeg: lLeg.lower,
          rightLowerLeg: rLeg.lower,
        },
      };
    }

    if (style === 'blanche') {
      // Entity 140: Lady Blanche（ブランチ）— 織り目のある純白ドレスと長い黒髪
      const dressMat = this.createPBRMat('dress_white', {
        emissive: 0xe0f2fe,
        emissiveIntensity: 0.14,
        roughness: 0.62,
        bumpScale: 0.02,
      });
      const skinMat = this.createPBRMat('faceling_skin', { roughness: 0.64, bumpScale: 0.012 });
      const hairMat = this.createPBRMat('hound_hair', { roughness: 0.68, bumpScale: 0.025 });
      const bookMat = this.createPBRMat('window_wood', { roughness: 0.6, bumpScale: 0.02 });
      const dressGeo = new THREE.ConeGeometry(0.55, 1.65, 18);
      const headGeo = new THREE.SphereGeometry(0.2, 14, 14);
      const hairGeo = new THREE.SphereGeometry(0.22, 14, 14);
      const bookGeo = new THREE.BoxGeometry(0.26, 0.06, 0.34);
      this.disposables.push(dressGeo, headGeo, hairGeo, bookGeo);

      const torso = new THREE.Mesh(dressGeo, dressMat);
      torso.position.y = 0.85;
      group.add(torso);

      const headGroup = new THREE.Group();
      headGroup.position.set(0, 1.86, 0);
      const head = new THREE.Mesh(headGeo, skinMat);
      const hair = new THREE.Mesh(hairGeo, hairMat);
      hair.position.set(0, 0.04, -0.05);
      hair.scale.set(1.06, 1.32, 1.06);
      headGroup.add(head, hair);
      group.add(headGroup);

      const lArm = this.buildArticulatedLimb({
        x: -0.26,
        y: 1.56,
        z: 0.05,
        upperLen: 0.34,
        lowerLen: 0.34,
        topRadius: 0.055,
        midRadius: 0.048,
        endRadius: 0.04,
        material: dressMat,
        handOrFootMat: skinMat,
        isLeg: false,
        outwardTilt: 0.08,
      });
      const rArm = this.buildArticulatedLimb({
        x: 0.26,
        y: 1.56,
        z: 0.05,
        upperLen: 0.34,
        lowerLen: 0.34,
        topRadius: 0.055,
        midRadius: 0.048,
        endRadius: 0.04,
        material: dressMat,
        handOrFootMat: skinMat,
        isLeg: false,
        outwardTilt: -0.08,
      });
      const book = new THREE.Mesh(bookGeo, bookMat);
      book.position.set(-0.08, -0.36, 0.16);
      rArm.lower.add(book);
      group.add(lArm.root, rArm.root);

      return {
        group,
        eyeMaterial,
        animParts: {
          torso,
          head: headGroup,
          leftArm: lArm.root,
          rightArm: rArm.root,
          leftForearm: lArm.lower,
          rightForearm: rArm.lower,
        },
      };
    }

    if (style === 'jerry') {
      // Entity 7: Jerry（ジェリー）— 羽毛テクスチャ＆付け根ピボットで自然に羽ばたく青いオウム
      const blueMat = this.createPBRMat('parrot_blue', {
        emissive: 0x0369a1,
        emissiveIntensity: 0.22,
        roughness: 0.52,
        bumpScale: 0.025,
      });
      const bellyMat = this.createPBRMat('parrot_belly', { roughness: 0.55, bumpScale: 0.018 });
      const beakMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38 });
      const bodyGeo = new THREE.SphereGeometry(0.32, 16, 14);
      const bellyGeo = new THREE.SphereGeometry(0.24, 12, 12);
      const headGeo = new THREE.SphereGeometry(0.21, 14, 14);
      const beakGeo = new THREE.ConeGeometry(0.08, 0.2, 6);
      const wingGeo = new THREE.BoxGeometry(0.72, 0.035, 0.34);
      const tailGeo = new THREE.ConeGeometry(0.11, 0.65, 6);
      this.disposables.push(beakMat, bodyGeo, bellyGeo, headGeo, beakGeo, wingGeo, tailGeo);

      const torso = new THREE.Group();
      torso.position.y = 1.0;
      const body = new THREE.Mesh(bodyGeo, blueMat);
      body.scale.set(0.85, 0.9, 1.3);
      const belly = new THREE.Mesh(bellyGeo, bellyMat);
      belly.position.set(0, -0.1, 0.08);
      const tail = new THREE.Mesh(tailGeo, blueMat);
      tail.rotation.x = -Math.PI / 2.2;
      tail.position.set(0, -0.12, -0.58);
      torso.add(body, belly, tail);
      group.add(torso);

      const headGroup = new THREE.Group();
      headGroup.position.set(0, 1.24, 0.28);
      const head = new THREE.Mesh(headGeo, blueMat);
      const beak = new THREE.Mesh(beakGeo, beakMat);
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, -0.02, 0.24);
      const lEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      lEye.scale.setScalar(0.65);
      lEye.position.set(-0.14, 0.05, 0.14);
      const rEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      rEye.scale.setScalar(0.65);
      rEye.position.set(0.14, 0.05, 0.14);
      headGroup.add(head, beak, lEye, rEye);
      group.add(headGroup);

      // Wing pivots anchored at shoulder roots so wings flap naturally without clipping the torso
      const leftWingPivot = new THREE.Group();
      leftWingPivot.position.set(-0.22, 1.08, 0);
      const leftWing = new THREE.Mesh(wingGeo, blueMat);
      leftWing.position.set(-0.36, 0, 0);
      leftWingPivot.add(leftWing);

      const rightWingPivot = new THREE.Group();
      rightWingPivot.position.set(0.22, 1.08, 0);
      const rightWing = new THREE.Mesh(wingGeo, blueMat);
      rightWing.position.set(0.36, 0, 0);
      rightWingPivot.add(rightWing);
      group.add(leftWingPivot, rightWingPivot);

      return {
        group,
        eyeMaterial,
        wings: [leftWing, rightWing],
        animParts: {
          torso,
          head: headGroup,
          wingPivots: [leftWingPivot, rightWingPivot],
        },
      };
    }

    if (style === 'smiler') {
      if (this.appearanceMode === 'classic') {
        const voidMat = new THREE.MeshBasicMaterial({ color: 0x030305 });
        const headGeo = new THREE.SphereGeometry(0.45, 14, 14);
        const smileGeo = new THREE.TorusGeometry(0.24, 0.035, 8, 18, Math.PI);
        this.disposables.push(voidMat, headGeo, smileGeo);
        const head = new THREE.Mesh(headGeo, voidMat);
        head.position.y = 1.65;
        group.add(head);
        const lEye = new THREE.Mesh(eyeGeo, eyeMaterial);
        lEye.position.set(-0.15, 1.78, 0.4);
        const rEye = new THREE.Mesh(eyeGeo, eyeMaterial);
        rEye.position.set(0.15, 1.78, 0.4);
        const smile = new THREE.Mesh(smileGeo, eyeMaterial);
        smile.position.set(0, 1.6, 0.42);
        smile.rotation.z = Math.PI;
        group.add(lEye, rEye, smile);
        return { group, eyeMaterial };
      }

      // Escape the Backrooms 風スマイラー：多層の揺らめく闇オーラ＋鋭く光る両目＋開閉するギザギザの三日月スマイル
      const voidMat = new THREE.MeshBasicMaterial({ color: 0x020204 });
      const auraMat = new THREE.MeshBasicMaterial({
        color: 0x04040a,
        transparent: true,
        opacity: 0.72,
      });
      const outerAuraMat = new THREE.MeshBasicMaterial({
        color: 0x080814,
        transparent: true,
        opacity: 0.34,
      });
      const headGeo = new THREE.SphereGeometry(0.48, 16, 16);
      const auraGeo = new THREE.SphereGeometry(0.76, 14, 14);
      const outerAuraGeo = new THREE.SphereGeometry(1.04, 12, 12);
      const smileGeo = new THREE.TorusGeometry(0.28, 0.03, 8, 24, Math.PI);
      const toothGeo = new THREE.ConeGeometry(0.034, 0.11, 5);
      const smilerEyeGeo = new THREE.SphereGeometry(0.082, 12, 12);
      const tendrilGeo = new THREE.CylinderGeometry(0.035, 0.01, 0.95, 6);
      this.disposables.push(
        voidMat,
        auraMat,
        outerAuraMat,
        headGeo,
        auraGeo,
        outerAuraGeo,
        smileGeo,
        toothGeo,
        smilerEyeGeo,
        tendrilGeo,
      );

      const outerAura = new THREE.Mesh(outerAuraGeo, outerAuraMat);
      outerAura.position.y = 1.62;
      outerAura.scale.set(1.05, 1.25, 0.9);
      const aura = new THREE.Mesh(auraGeo, auraMat);
      aura.position.y = 1.65;
      group.add(outerAura, aura);

      const headGroup = new THREE.Group();
      headGroup.position.set(0, 1.65, 0);
      const head = new THREE.Mesh(headGeo, voidMat);
      headGroup.add(head);

      const lEye = new THREE.Mesh(smilerEyeGeo, eyeMaterial);
      lEye.scale.set(1.15, 0.85, 0.8);
      lEye.position.set(-0.18, 0.17, 0.44);
      const rEye = new THREE.Mesh(smilerEyeGeo, eyeMaterial);
      rEye.scale.set(1.15, 0.85, 0.8);
      rEye.position.set(0.18, 0.17, 0.44);
      const upperSmile = new THREE.Mesh(smileGeo, eyeMaterial);
      upperSmile.position.set(0, -0.02, 0.46);
      upperSmile.rotation.z = Math.PI;
      headGroup.add(lEye, rEye, upperSmile);

      // Upper teeth
      for (let t = -3; t <= 3; t++) {
        const ang = (t / 3.4) * (Math.PI * 0.42);
        const tooth = new THREE.Mesh(toothGeo, eyeMaterial);
        tooth.position.set(Math.sin(ang) * 0.26, -0.08 - Math.cos(ang) * 0.18, 0.47);
        tooth.rotation.z = Math.PI;
        headGroup.add(tooth);
      }

      // Animated lower jaw with lower teeth
      const jaw = new THREE.Group();
      jaw.position.set(0, -0.14, 0.36);
      for (let t = -2; t <= 2; t++) {
        const ang = (t / 2.8) * (Math.PI * 0.36);
        const tooth = new THREE.Mesh(toothGeo, eyeMaterial);
        tooth.scale.set(0.85, 0.8, 0.85);
        tooth.position.set(Math.sin(ang) * 0.21, -0.08, 0.1);
        jaw.add(tooth);
      }
      headGroup.add(jaw);
      group.add(headGroup);

      // Faint dark shadow tendrils drifting beneath
      const extraLimbs: THREE.Object3D[] = [];
      for (let i = 0; i < 4; i++) {
        const pivot = new THREE.Group();
        const a = (i / 4) * Math.PI * 2 + 0.4;
        pivot.position.set(Math.cos(a) * 0.36, 1.25, Math.sin(a) * 0.25);
        const tendril = new THREE.Mesh(tendrilGeo, auraMat);
        tendril.position.y = -0.45;
        pivot.add(tendril);
        group.add(pivot);
        extraLimbs.push(pivot);
      }

      return {
        group,
        eyeMaterial,
        animParts: { aura, outerAura, head: headGroup, jaw, extraLimbs },
      };
    }

    if (style === 'deathmoth') {
      // リアルなデスモス：毛深い胸部・節のある腹部・透過翅脈＆目玉模様の4枚羽（付け根ピボット）・触角・6本脚
      const bodyMat = this.createPBRMat('moth_body', { roughness: 0.88, bumpScale: 0.04 });
      const wingTex = getDeathmothWingTextures();
      const wingMat = new THREE.MeshStandardMaterial({
        map: wingTex.map,
        bumpMap: wingTex.bumpMap,
        bumpScale: 0.03,
        alphaTest: 0.12,
        transparent: true,
        side: THREE.DoubleSide,
        roughness: 0.78,
      });
      const thoraxGeo = new THREE.SphereGeometry(0.24, 14, 12);
      const abdomenGeo = new THREE.CapsuleGeometry(0.17, 0.56, 8, 12);
      const headGeo = new THREE.SphereGeometry(0.15, 12, 12);
      const wingGeo = new THREE.PlaneGeometry(1.12, 0.86);
      const hindWingGeo = new THREE.PlaneGeometry(0.76, 0.62);
      const antennaGeo = new THREE.CylinderGeometry(0.012, 0.022, 0.36, 6);
      const legGeo = new THREE.CylinderGeometry(0.016, 0.01, 0.38, 6);
      this.disposables.push(
        wingMat,
        thoraxGeo,
        abdomenGeo,
        headGeo,
        wingGeo,
        hindWingGeo,
        antennaGeo,
        legGeo,
      );

      const torso = new THREE.Group();
      torso.position.y = 1.45;
      const thorax = new THREE.Mesh(thoraxGeo, bodyMat);
      thorax.scale.set(0.95, 1.12, 1.08);
      thorax.position.set(0, 0.16, 0.04);
      const abdomen = new THREE.Mesh(abdomenGeo, bodyMat);
      abdomen.position.set(0, -0.26, -0.06);
      abdomen.rotation.x = 0.25;
      torso.add(thorax, abdomen);

      // 6 thin insect legs tucked beneath thorax
      for (let i = 0; i < 3; i++) {
        for (const side of [-1, 1]) {
          const leg = new THREE.Mesh(legGeo, bodyMat);
          leg.position.set(side * 0.18, -0.02 - i * 0.12, 0.14);
          leg.rotation.z = side * 0.55;
          leg.rotation.x = 0.5;
          torso.add(leg);
        }
      }

      const headGroup = new THREE.Group();
      headGroup.position.set(0, 0.42, 0.12);
      const head = new THREE.Mesh(headGeo, bodyMat);
      const lEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      lEye.scale.setScalar(0.9);
      lEye.position.set(-0.1, 0.02, 0.12);
      const rEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      rEye.scale.setScalar(0.9);
      rEye.position.set(0.1, 0.02, 0.12);

      const lAnt = new THREE.Group();
      lAnt.position.set(-0.07, 0.12, 0.06);
      const lAntMesh = new THREE.Mesh(antennaGeo, bodyMat);
      lAntMesh.position.y = 0.16;
      lAntMesh.rotation.z = 0.42;
      lAntMesh.rotation.x = 0.35;
      lAnt.add(lAntMesh);

      const rAnt = new THREE.Group();
      rAnt.position.set(0.07, 0.12, 0.06);
      const rAntMesh = new THREE.Mesh(antennaGeo, bodyMat);
      rAntMesh.position.y = 0.16;
      rAntMesh.rotation.z = -0.42;
      rAntMesh.rotation.x = 0.35;
      rAnt.add(rAntMesh);

      headGroup.add(head, lEye, rEye, lAnt, rAnt);
      torso.add(headGroup);

      // Forewings anchored at thorax root (right wing uses standard UV; left wing mirrored via scale.x = -1)
      const leftWingPivot = new THREE.Group();
      leftWingPivot.position.set(-0.14, 0.22, -0.02);
      const leftWing = new THREE.Mesh(wingGeo, wingMat);
      leftWing.scale.x = -1;
      leftWing.position.set(-0.56, 0.08, 0);
      leftWingPivot.add(leftWing);

      const rightWingPivot = new THREE.Group();
      rightWingPivot.position.set(0.14, 0.22, -0.02);
      const rightWing = new THREE.Mesh(wingGeo, wingMat);
      rightWing.position.set(0.56, 0.08, 0);
      rightWingPivot.add(rightWing);

      // Hindwings slightly lower & behind
      const leftHindPivot = new THREE.Group();
      leftHindPivot.position.set(-0.12, 0.02, -0.06);
      const leftHind = new THREE.Mesh(hindWingGeo, wingMat);
      leftHind.scale.x = -1;
      leftHind.position.set(-0.36, -0.08, 0);
      leftHindPivot.add(leftHind);

      const rightHindPivot = new THREE.Group();
      rightHindPivot.position.set(0.12, 0.02, -0.06);
      const rightHind = new THREE.Mesh(hindWingGeo, wingMat);
      rightHind.position.set(0.36, -0.08, 0);
      rightHindPivot.add(rightHind);

      torso.add(leftWingPivot, rightWingPivot, leftHindPivot, rightHindPivot);
      group.add(torso);

      return {
        group,
        eyeMaterial,
        wings: [leftWing, rightWing],
        animParts: {
          torso,
          head: headGroup,
          wingPivots: [leftWingPivot, rightWingPivot],
          secondaryWingPivots: [leftHindPivot, rightHindPivot],
          antennae: [lAnt, rAnt],
        },
      };
    }

    if (style === 'hound') {
      if (this.appearanceMode === 'classic') {
        const furMat = new THREE.MeshStandardMaterial({ color: 0x29211d, roughness: 0.85 });
        const bodyGeo = new THREE.BoxGeometry(0.55, 0.45, 1.15);
        const headGeo = new THREE.SphereGeometry(0.24, 10, 10);
        const legGeo = new THREE.CylinderGeometry(0.07, 0.06, 0.65, 6);
        this.disposables.push(furMat, bodyGeo, headGeo, legGeo);
        const body = new THREE.Mesh(bodyGeo, furMat);
        body.position.y = 0.72;
        const head = new THREE.Mesh(headGeo, furMat);
        head.position.set(0, 0.9, 0.62);
        group.add(body, head);
        for (const [lx, lz] of [
          [-0.2, 0.4],
          [0.2, 0.4],
          [-0.2, -0.4],
          [0.2, -0.4],
        ]) {
          const leg = new THREE.Mesh(legGeo, furMat);
          leg.position.set(lx, 0.35, lz);
          group.add(leg);
        }
        const lEye = new THREE.Mesh(eyeGeo, eyeMaterial);
        lEye.position.set(-0.09, 0.95, 0.82);
        const rEye = new THREE.Mesh(eyeGeo, eyeMaterial);
        rEye.position.set(0.09, 0.95, 0.82);
        group.add(lEye, rEye);
        return { group, eyeMaterial };
      }

      // Escape the Backrooms 風リアル・ハウンド：静脈と傷の浮いた湿った無毛皮膚＋垂れ下がる濡れた黒髪＋開閉する牙の顎＋関節付き四足疾走！
      const skinMat = this.createPBRMat('hound_skin', { roughness: 0.76, metalness: 0.06, bumpScale: 0.038 });
      const hairMat = this.createPBRMat('hound_hair', { roughness: 0.88, bumpScale: 0.03 });
      const mouthMat = new THREE.MeshStandardMaterial({ color: 0x3b0a0a, roughness: 0.4 });
      const toothMat = new THREE.MeshStandardMaterial({ color: 0xe5dec9, roughness: 0.35 });
      const clawMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.5 });

      const chestGeo = new THREE.CapsuleGeometry(0.26, 0.52, 8, 14);
      const hipGeo = new THREE.CapsuleGeometry(0.22, 0.42, 8, 12);
      const spineGeo = new THREE.CylinderGeometry(0.11, 0.1, 0.92, 8);
      const headGeo = new THREE.SphereGeometry(0.25, 14, 14);
      const jawGeo = new THREE.BoxGeometry(0.24, 0.1, 0.24);
      const toothGeo = new THREE.ConeGeometry(0.022, 0.085, 5);
      const hairStrandGeo = new THREE.ConeGeometry(0.075, 0.56, 6);
      this.disposables.push(
        mouthMat,
        toothMat,
        clawMat,
        chestGeo,
        hipGeo,
        spineGeo,
        headGeo,
        jawGeo,
        toothGeo,
        hairStrandGeo,
      );

      const torso = new THREE.Group();
      torso.position.y = 0.78;
      const chest = new THREE.Mesh(chestGeo, skinMat);
      chest.rotation.x = Math.PI / 2;
      chest.position.set(0, 0.04, 0.22);
      const hip = new THREE.Mesh(hipGeo, skinMat);
      hip.rotation.x = Math.PI / 2;
      hip.position.set(0, -0.02, -0.26);
      const spine = new THREE.Mesh(spineGeo, skinMat);
      spine.rotation.x = Math.PI / 2;
      spine.position.set(0, 0.17, -0.02);
      torso.add(chest, hip, spine);
      group.add(torso);

      const headGroup = new THREE.Group();
      headGroup.position.set(0, 0.94, 0.66);
      const head = new THREE.Mesh(headGeo, skinMat);
      head.scale.set(0.96, 0.92, 1.12);
      headGroup.add(head);

      // Strands of wet black hair hanging over face & shoulders
      for (let h = 0; h < 9; h++) {
        const ang = (h / 9) * Math.PI * 2;
        const strand = new THREE.Mesh(hairStrandGeo, hairMat);
        strand.position.set(Math.sin(ang) * 0.16, 0.04, Math.cos(ang) * 0.12 - 0.06);
        strand.rotation.z = -Math.sin(ang) * 0.45;
        strand.rotation.x = Math.cos(ang) * 0.3 + 0.18;
        headGroup.add(strand);
      }

      const lEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      lEye.scale.setScalar(0.85);
      lEye.position.set(-0.09, 0.04, 0.24);
      const rEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      rEye.scale.setScalar(0.85);
      rEye.position.set(0.09, 0.04, 0.24);
      headGroup.add(lEye, rEye);

      // Articulated jaw with fangs
      const jaw = new THREE.Group();
      jaw.position.set(0, -0.1, 0.12);
      const jawMesh = new THREE.Mesh(jawGeo, skinMat);
      jawMesh.position.set(0, -0.04, 0.08);
      const innerMouth = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.18), mouthMat);
      innerMouth.position.set(0, 0.0, 0.08);
      jaw.add(jawMesh, innerMouth);
      for (const tx of [-0.075, -0.025, 0.025, 0.075]) {
        const fang = new THREE.Mesh(toothGeo, toothMat);
        fang.position.set(tx, 0.03, 0.16);
        jaw.add(fang);
      }
      headGroup.add(jaw);
      group.add(headGroup);

      // Articulated quadruped limbs with claws
      const fl = this.buildArticulatedLimb({
        x: -0.24,
        y: 0.78,
        z: 0.42,
        upperLen: 0.4,
        lowerLen: 0.38,
        topRadius: 0.074,
        midRadius: 0.056,
        endRadius: 0.042,
        material: skinMat,
        clawMat,
        isLeg: false,
        claws: true,
      });
      const fr = this.buildArticulatedLimb({
        x: 0.24,
        y: 0.78,
        z: 0.42,
        upperLen: 0.4,
        lowerLen: 0.38,
        topRadius: 0.074,
        midRadius: 0.056,
        endRadius: 0.042,
        material: skinMat,
        clawMat,
        isLeg: false,
        claws: true,
      });
      const bl = this.buildArticulatedLimb({
        x: -0.22,
        y: 0.74,
        z: -0.44,
        upperLen: 0.42,
        lowerLen: 0.38,
        topRadius: 0.082,
        midRadius: 0.058,
        endRadius: 0.044,
        material: skinMat,
        clawMat,
        isLeg: true,
      });
      const br = this.buildArticulatedLimb({
        x: 0.22,
        y: 0.74,
        z: -0.44,
        upperLen: 0.42,
        lowerLen: 0.38,
        topRadius: 0.082,
        midRadius: 0.058,
        endRadius: 0.044,
        material: skinMat,
        clawMat,
        isLeg: true,
      });
      group.add(fl.root, fr.root, bl.root, br.root);

      return {
        group,
        eyeMaterial,
        animParts: {
          torso,
          head: headGroup,
          jaw,
          leftArm: fl.root,
          rightArm: fr.root,
          leftForearm: fl.lower,
          rightForearm: fr.lower,
          leftLeg: bl.root,
          rightLeg: br.root,
          leftLowerLeg: bl.lower,
          rightLowerLeg: br.lower,
          isQuadruped: true,
        },
      };
    }

    if (style === 'clump') {
      // 濡れた肉塊の核＋関節付きでうねる6本の手足（指/爪付き）
      const fleshMat = this.createPBRMat('clump_flesh', {
        roughness: 0.85,
        metalness: 0.08,
        bumpScale: 0.048,
      });
      const clawMat = new THREE.MeshStandardMaterial({ color: 0x2b1212, roughness: 0.5 });
      const coreGeo = new THREE.SphereGeometry(0.42, 14, 14);
      const lumpGeo = new THREE.SphereGeometry(0.24, 10, 10);
      this.disposables.push(clawMat, coreGeo, lumpGeo);

      const core = new THREE.Group();
      core.position.y = 0.95;
      const mainCore = new THREE.Mesh(coreGeo, fleshMat);
      core.add(mainCore);
      for (const [lx, ly, lz, sc] of [
        [-0.26, 0.14, 0.16, 0.9],
        [0.24, -0.1, 0.2, 0.85],
        [0.05, 0.26, -0.18, 0.95],
        [-0.18, -0.18, -0.22, 0.8],
      ]) {
        const lump = new THREE.Mesh(lumpGeo, fleshMat);
        lump.position.set(lx, ly, lz);
        lump.scale.setScalar(sc);
        core.add(lump);
      }
      const lEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      lEye.position.set(-0.14, 0.1, 0.4);
      const rEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      rEye.position.set(0.14, 0.1, 0.4);
      core.add(lEye, rEye);
      group.add(core);

      const extraLimbs: THREE.Object3D[] = [];
      const extraLowerLimbs: THREE.Object3D[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const limb = this.buildArticulatedLimb({
          x: Math.cos(a) * 0.36,
          y: 0.94,
          z: Math.sin(a) * 0.36,
          upperLen: 0.56,
          lowerLen: 0.58,
          topRadius: 0.068,
          midRadius: 0.054,
          endRadius: 0.04,
          material: fleshMat,
          clawMat,
          isLeg: false,
          claws: true,
        });
        limb.root.rotation.y = -a + Math.PI / 2;
        limb.root.rotation.z = 0.85;
        group.add(limb.root);
        extraLimbs.push(limb.root);
        extraLowerLimbs.push(limb.lower);
      }

      return { group, eyeMaterial, animParts: { torso: core, extraLimbs, extraLowerLimbs } };
    }

    if (style === 'bacteria' && this.appearanceMode === 'escape') {
      // Escape the Backrooms 風バクテリア：長身2.7mの絡み合った黒い生体ケーブル＋関節付きの極長四肢＋うねる触手＋不気味な首の痙攣
      const wireMat = this.createPBRMat('bacteria_wire', {
        roughness: 0.72,
        metalness: 0.34,
        bumpScale: 0.045,
      });
      const spineGeo = new THREE.CylinderGeometry(0.052, 0.038, 1.32, 8);
      const ribGeo = new THREE.TorusGeometry(0.18, 0.024, 6, 12, Math.PI * 1.45);
      const tendrilGeo = new THREE.CylinderGeometry(0.022, 0.01, 0.78, 6);
      const headWireGeo = new THREE.TorusKnotGeometry(0.22, 0.048, 32, 8);
      this.disposables.push(spineGeo, ribGeo, tendrilGeo, headWireGeo);

      const torsoGroup = new THREE.Group();
      torsoGroup.position.set(0, 1.56, 0);
      for (const [ox, oz, rz] of [
        [0, 0, 0.04],
        [-0.08, 0.05, -0.1],
        [0.08, -0.04, 0.11],
      ]) {
        const spine = new THREE.Mesh(spineGeo, wireMat);
        spine.position.set(ox, 0, oz);
        spine.rotation.z = rz;
        torsoGroup.add(spine);
      }
      // Tangled rib-like wire hoops
      for (let r = 0; r < 4; r++) {
        const rib = new THREE.Mesh(ribGeo, wireMat);
        rib.position.set(0, 0.38 - r * 0.2, 0.02);
        rib.rotation.x = Math.PI / 2 + 0.15;
        rib.rotation.z = r % 2 === 0 ? 0.3 : -0.3;
        torsoGroup.add(rib);
      }

      // Writhing back tendrils
      const extraLimbs: THREE.Object3D[] = [];
      for (let t = 0; t < 4; t++) {
        const tPivot = new THREE.Group();
        tPivot.position.set((t % 2 === 0 ? -1 : 1) * (0.14 + (t > 1 ? 0.08 : 0)), 0.35 - t * 0.12, -0.08);
        const tMesh = new THREE.Mesh(tendrilGeo, wireMat);
        tMesh.position.y = 0.34;
        tMesh.rotation.z = (t % 2 === 0 ? 1 : -1) * 0.55;
        tMesh.rotation.x = -0.35;
        tPivot.add(tMesh);
        torsoGroup.add(tPivot);
        extraLimbs.push(tPivot);
      }
      group.add(torsoGroup);

      const lLeg = this.buildArticulatedLimb({
        x: -0.18,
        y: 1.06,
        upperLen: 0.56,
        lowerLen: 0.54,
        topRadius: 0.046,
        midRadius: 0.036,
        endRadius: 0.028,
        material: wireMat,
        isLeg: true,
      });
      const rLeg = this.buildArticulatedLimb({
        x: 0.18,
        y: 1.06,
        upperLen: 0.56,
        lowerLen: 0.54,
        topRadius: 0.046,
        midRadius: 0.036,
        endRadius: 0.028,
        material: wireMat,
        isLeg: true,
      });
      const lArm = this.buildArticulatedLimb({
        x: -0.34,
        y: 2.1,
        z: 0.04,
        upperLen: 0.72,
        lowerLen: 0.74,
        topRadius: 0.044,
        midRadius: 0.034,
        endRadius: 0.024,
        material: wireMat,
        isLeg: false,
        outwardTilt: 0.14,
        claws: true,
      });
      const rArm = this.buildArticulatedLimb({
        x: 0.34,
        y: 2.1,
        z: 0.04,
        upperLen: 0.72,
        lowerLen: 0.74,
        topRadius: 0.044,
        midRadius: 0.034,
        endRadius: 0.024,
        material: wireMat,
        isLeg: false,
        outwardTilt: -0.14,
        claws: true,
      });

      const headGroup = new THREE.Group();
      headGroup.position.set(0, 2.4, 0.06);
      const head = new THREE.Mesh(headWireGeo, wireMat);
      const lEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      lEye.scale.setScalar(0.85);
      lEye.position.set(-0.08, 0.04, 0.18);
      const rEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      rEye.scale.setScalar(0.85);
      rEye.position.set(0.08, 0.04, 0.18);
      headGroup.add(head, lEye, rEye);
      group.add(lLeg.root, rLeg.root, lArm.root, rArm.root, headGroup);

      return {
        group,
        eyeMaterial,
        animParts: {
          torso: torsoGroup,
          head: headGroup,
          leftArm: lArm.root,
          rightArm: rArm.root,
          leftForearm: lArm.lower,
          rightForearm: rArm.lower,
          leftLeg: lLeg.root,
          rightLeg: rLeg.root,
          leftLowerLeg: lLeg.lower,
          rightLowerLeg: rLeg.lower,
          extraLimbs,
          baseTorsoX: 0.08,
        },
      };
    }

    if (style === 'skin_stealer' && this.appearanceMode === 'escape') {
      // Escape the Backrooms 風リアル・スキンスティーラー：縫合跡＆血管PBR皮膚・窪んだ眼窩・開閉する裂けた顎・鉤爪
      const paleMat = this.createPBRMat('skin_stealer', {
        roughness: 0.88,
        metalness: 0.04,
        bumpScale: 0.042,
      });
      const darkPitMat = new THREE.MeshBasicMaterial({ color: 0x090505 });
      const mouthMat = new THREE.MeshStandardMaterial({ color: 0x450a0a, roughness: 0.35 });
      const toothMat = new THREE.MeshStandardMaterial({ color: 0xd6cbb8, roughness: 0.4 });
      const clawMat = new THREE.MeshStandardMaterial({ color: 0x3b2620, roughness: 0.55 });

      const torsoGeo = new THREE.CylinderGeometry(0.25, 0.18, 1.18, 14);
      const shoulderGeo = new THREE.SphereGeometry(0.24, 12, 10);
      const neckGeo = new THREE.CylinderGeometry(0.078, 0.095, 0.24, 10);
      const headGeo = new THREE.SphereGeometry(0.25, 16, 16);
      const socketGeo = new THREE.SphereGeometry(0.068, 10, 10);
      const smallEyeGeo = new THREE.SphereGeometry(0.028, 8, 8);
      const jawGeo = new THREE.BoxGeometry(0.22, 0.11, 0.16);
      const toothGeo = new THREE.ConeGeometry(0.018, 0.06, 5);
      this.disposables.push(
        darkPitMat,
        mouthMat,
        toothMat,
        clawMat,
        torsoGeo,
        shoulderGeo,
        neckGeo,
        headGeo,
        socketGeo,
        smallEyeGeo,
        jawGeo,
        toothGeo,
      );

      const torso = new THREE.Group();
      torso.position.set(0, 1.54, 0.04);
      torso.rotation.x = 0.12;
      const chest = new THREE.Mesh(torsoGeo, paleMat);
      chest.scale.set(1.06, 1, 0.72);
      const shoulders = new THREE.Mesh(shoulderGeo, paleMat);
      shoulders.scale.set(1.38, 0.52, 0.72);
      shoulders.position.y = 0.48;
      const neck = new THREE.Mesh(neckGeo, paleMat);
      neck.position.set(0, 0.66, 0.04);
      neck.rotation.x = 0.18;
      torso.add(chest, shoulders, neck);

      const lLeg = this.buildArticulatedLimb({
        x: -0.15,
        y: 0.96,
        upperLen: 0.48,
        lowerLen: 0.46,
        topRadius: 0.085,
        midRadius: 0.072,
        endRadius: 0.058,
        material: paleMat,
        isLeg: true,
      });
      const rLeg = this.buildArticulatedLimb({
        x: 0.15,
        y: 0.96,
        upperLen: 0.48,
        lowerLen: 0.46,
        topRadius: 0.085,
        midRadius: 0.072,
        endRadius: 0.058,
        material: paleMat,
        isLeg: true,
      });
      const lArm = this.buildArticulatedLimb({
        x: -0.33,
        y: 2.04,
        z: 0.08,
        upperLen: 0.54,
        lowerLen: 0.54,
        topRadius: 0.064,
        midRadius: 0.052,
        endRadius: 0.042,
        material: paleMat,
        clawMat,
        isLeg: false,
        outwardTilt: 0.09,
        claws: true,
      });
      const rArm = this.buildArticulatedLimb({
        x: 0.33,
        y: 2.04,
        z: 0.08,
        upperLen: 0.54,
        lowerLen: 0.54,
        topRadius: 0.064,
        midRadius: 0.052,
        endRadius: 0.042,
        material: paleMat,
        clawMat,
        isLeg: false,
        outwardTilt: -0.09,
        claws: true,
      });

      const headGroup = new THREE.Group();
      headGroup.position.set(0, 2.34, 0.14);
      const head = new THREE.Mesh(headGeo, paleMat);
      head.scale.set(0.92, 1.16, 0.96);
      const sockL = new THREE.Mesh(socketGeo, darkPitMat);
      sockL.position.set(-0.09, 0.06, 0.21);
      const sockR = new THREE.Mesh(socketGeo, darkPitMat);
      sockR.position.set(0.09, 0.06, 0.21);
      const lEye = new THREE.Mesh(smallEyeGeo, eyeMaterial);
      lEye.position.set(-0.09, 0.06, 0.26);
      const rEye = new THREE.Mesh(smallEyeGeo, eyeMaterial);
      rEye.position.set(0.09, 0.06, 0.26);

      // Articulated split jaw
      const jaw = new THREE.Group();
      jaw.position.set(0, -0.12, 0.12);
      const jawOuter = new THREE.Mesh(jawGeo, paleMat);
      jawOuter.position.set(0, -0.05, 0.06);
      const mouthBack = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.1), mouthMat);
      mouthBack.position.set(0, 0.0, 0.08);
      jaw.add(jawOuter, mouthBack);
      for (const tx of [-0.06, -0.02, 0.02, 0.06]) {
        const tooth = new THREE.Mesh(toothGeo, toothMat);
        tooth.position.set(tx, 0.02, 0.12);
        jaw.add(tooth);
      }
      headGroup.add(head, sockL, sockR, lEye, rEye, jaw);

      group.add(torso, lLeg.root, rLeg.root, lArm.root, rArm.root, headGroup);
      return {
        group,
        eyeMaterial,
        animParts: {
          torso,
          head: headGroup,
          jaw,
          leftArm: lArm.root,
          rightArm: rArm.root,
          leftForearm: lArm.lower,
          rightForearm: rArm.lower,
          leftLeg: lLeg.root,
          rightLeg: rLeg.root,
          leftLowerLeg: lLeg.lower,
          rightLowerLeg: rLeg.lower,
          baseTorsoX: 0.12,
        },
      };
    }

    // Humanoid Backrooms entities: partygoer, shadow, faceling, wretch, classic bacteria/skin_stealer
    const presetMap: Record<string, EnemyMaterialPreset> = {
      bacteria: 'bacteria_wire',
      partygoer: 'partygoer_suit',
      shadow: 'shadow_mist',
      skin_stealer: 'skin_stealer',
      faceling: 'faceling_skin',
      wretch: 'wretch_flesh',
    };
    const preset = presetMap[style] ?? 'bacteria_wire';
    const bodyMat = this.createPBRMat(preset, {
      roughness: style === 'wretch' ? 0.85 : 0.78,
      metalness: style === 'bacteria' ? 0.25 : 0.06,
      bumpScale: style === 'wretch' ? 0.045 : 0.032,
      transparent: style === 'shadow',
      opacity: style === 'shadow' ? 0.76 : 1,
    });

    const tallFactor = style === 'wretch' ? 0.92 : 1.0;
    const torsoGeo = new THREE.CylinderGeometry(0.24, 0.19, 0.96 * tallFactor, 14);
    const shoulderGeo = new THREE.SphereGeometry(0.24, 12, 10);
    const neckGeo = new THREE.CylinderGeometry(0.075, 0.09, 0.2, 10);
    const torso = new THREE.Group();
    torso.position.y = 1.4 * tallFactor;
    const chest = new THREE.Mesh(torsoGeo, bodyMat);
    chest.scale.set(1.06, 1, 0.72);
    const shoulders = new THREE.Mesh(shoulderGeo, bodyMat);
    shoulders.scale.set(1.32, 0.5, 0.72);
    shoulders.position.y = 0.42 * tallFactor;
    const neck = new THREE.Mesh(neckGeo, bodyMat);
    neck.position.y = 0.56 * tallFactor;
    torso.add(chest, shoulders, neck);
    group.add(torso);

    const lLeg = this.buildArticulatedLimb({
      x: -0.14,
      y: 0.92 * tallFactor,
      upperLen: 0.46 * tallFactor,
      lowerLen: 0.44 * tallFactor,
      topRadius: 0.084,
      midRadius: 0.072,
      endRadius: 0.058,
      material: bodyMat,
      isLeg: true,
    });
    const rLeg = this.buildArticulatedLimb({
      x: 0.14,
      y: 0.92 * tallFactor,
      upperLen: 0.46 * tallFactor,
      lowerLen: 0.44 * tallFactor,
      topRadius: 0.084,
      midRadius: 0.072,
      endRadius: 0.058,
      material: bodyMat,
      isLeg: true,
    });

    const headGroup = new THREE.Group();
    headGroup.position.y = 2.08 * tallFactor;
    const headGeo = new THREE.SphereGeometry(0.26, 16, 16);

    let headMat: THREE.Material = bodyMat;
    if (style === 'partygoer') {
      const pgMaps = getEnemyPBRMaps('partygoer_suit');
      const faceMat = new THREE.MeshStandardMaterial({
        map: getPartygoerFaceTexture(),
        bumpMap: pgMaps.bumpMap,
        bumpScale: 0.028,
        roughness: 0.74,
      });
      this.disposables.push(faceMat);
      headMat = faceMat;
    }

    const head = new THREE.Mesh(headGeo, headMat);
    if (style === 'partygoer') {
      // Align sphere UV center (u=0.5) to +Z front
      head.rotation.y = -Math.PI / 2;
    }
    headGroup.add(head);

    let jaw: THREE.Group | undefined;
    if (style === 'wretch') {
      const mouthMat = new THREE.MeshStandardMaterial({ color: 0x3b0707, roughness: 0.3 });
      const jawGeo = new THREE.BoxGeometry(0.22, 0.1, 0.16);
      this.disposables.push(mouthMat, jawGeo);
      jaw = new THREE.Group();
      jaw.position.set(0, -0.12, 0.12);
      const jawMesh = new THREE.Mesh(jawGeo, bodyMat);
      jawMesh.position.set(0, -0.04, 0.06);
      const mInner = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.1), mouthMat);
      mInner.position.set(0, 0.01, 0.08);
      jaw.add(jawMesh, mInner);
      headGroup.add(jaw);
    }

    const hasClaws = style === 'wretch' || style === 'partygoer' || style === 'skin_stealer';
    const lArm = this.buildArticulatedLimb({
      x: -0.31,
      y: 1.82 * tallFactor,
      upperLen: (style === 'partygoer' ? 0.52 : 0.46) * tallFactor,
      lowerLen: (style === 'partygoer' ? 0.5 : 0.44) * tallFactor,
      topRadius: 0.066,
      midRadius: 0.055,
      endRadius: 0.046,
      material: bodyMat,
      isLeg: false,
      outwardTilt: 0.09,
      claws: hasClaws,
    });
    const rArm = this.buildArticulatedLimb({
      x: 0.31,
      y: 1.82 * tallFactor,
      upperLen: (style === 'partygoer' ? 0.52 : 0.46) * tallFactor,
      lowerLen: (style === 'partygoer' ? 0.5 : 0.44) * tallFactor,
      topRadius: 0.066,
      midRadius: 0.055,
      endRadius: 0.046,
      material: bodyMat,
      isLeg: false,
      outwardTilt: -0.09,
      claws: hasClaws,
    });
    group.add(lLeg.root, rLeg.root, lArm.root, rArm.root, headGroup);
    this.disposables.push(torsoGeo, shoulderGeo, neckGeo, headGeo);

    let shadowAura: THREE.Mesh | undefined;
    if (style === 'shadow') {
      const sAuraMat = new THREE.MeshBasicMaterial({
        color: 0x050814,
        transparent: true,
        opacity: 0.28,
      });
      const sAuraGeo = new THREE.SphereGeometry(0.85, 12, 12);
      this.disposables.push(sAuraMat, sAuraGeo);
      shadowAura = new THREE.Mesh(sAuraGeo, sAuraMat);
      shadowAura.position.y = 1.45;
      shadowAura.scale.set(0.8, 1.45, 0.8);
      group.add(shadowAura);
    }

    if (style !== 'faceling' && style !== 'partygoer') {
      const leftEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      leftEye.position.set(-0.1, 0.04, 0.24);
      const rightEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      rightEye.position.set(0.1, 0.04, 0.24);
      headGroup.add(leftEye, rightEye);
    }

    return {
      group,
      eyeMaterial,
      animParts: {
        torso,
        head: headGroup,
        jaw,
        aura: shadowAura,
        leftArm: lArm.root,
        rightArm: rArm.root,
        leftForearm: lArm.lower,
        rightForearm: rArm.lower,
        leftLeg: lLeg.root,
        rightLeg: rLeg.root,
        leftLowerLeg: lLeg.lower,
        rightLowerLeg: rLeg.lower,
        baseTorsoX: style === 'wretch' ? 0.16 : 0,
      },
    };
  }

  clear(): void {
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    this.enemies = [];
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
  }

  /** 図鑑用：ゲーム内と完全同一の3D敵モデルを生成して返す */
  static createPreviewModel(entityId: string): EnemyPreviewModel {
    if (entityId === 'level7_fish') {
      const group = new THREE.Group();
      const bodyMat = createEnemyPBRMaterial('deep_fish_skin', {
        roughness: 0.42,
        metalness: 0.18,
        bumpScale: 0.036,
      });
      const bellyMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55 });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const toothMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
      const bodyGeo = new THREE.SphereGeometry(0.95, 18, 16);
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.scale.set(0.85, 0.72, 1.55);
      body.position.y = 1.1;
      group.add(body);

      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.65, 12, 10), bellyMat);
      belly.scale.set(0.8, 0.45, 1.35);
      belly.position.set(0, 0.76, 0.05);
      group.add(belly);

      // Eyes
      const eyeGeo = new THREE.SphereGeometry(0.11, 10, 10);
      const lEye = new THREE.Mesh(eyeGeo, eyeMat);
      lEye.position.set(-0.38, 1.28, 1.12);
      const rEye = new THREE.Mesh(eyeGeo, eyeMat);
      rEye.position.set(0.38, 1.28, 1.12);
      group.add(lEye, rEye);

      // Jagged white teeth
      const toothGeo = new THREE.ConeGeometry(0.07, 0.22, 5);
      for (let i = -2; i <= 2; i++) {
        const t = new THREE.Mesh(toothGeo, toothMat);
        t.position.set(i * 0.16, 0.94, 1.36 - Math.abs(i) * 0.06);
        t.rotation.x = Math.PI;
        group.add(t);
      }

      // Dorsal fin & pectoral fins
      const finGeo = new THREE.ConeGeometry(0.28, 0.65, 4);
      const dorsal = new THREE.Mesh(finGeo, bodyMat);
      dorsal.position.set(0, 1.85, -0.1);
      dorsal.rotation.x = -0.35;
      group.add(dorsal);

      const pecFinGeo = new THREE.ConeGeometry(0.22, 0.56, 4);
      const leftFin = new THREE.Mesh(pecFinGeo, bodyMat);
      leftFin.position.set(-0.76, 0.9, 0.25);
      leftFin.rotation.z = 1.25;
      leftFin.rotation.x = -0.25;
      const rightFin = new THREE.Mesh(pecFinGeo, bodyMat);
      rightFin.position.set(0.76, 0.9, 0.25);
      rightFin.rotation.z = -1.25;
      rightFin.rotation.x = -0.25;
      group.add(leftFin, rightFin);

      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 1.1, -1.25);
      const tailMesh = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.95, 4), bodyMat);
      tailMesh.rotation.x = -Math.PI / 2;
      tailMesh.scale.set(0.35, 1, 1);
      tailMesh.position.z = -0.38;
      tailPivot.add(tailMesh);
      group.add(tailPivot);

      return { group, fishTail: tailPivot };
    }

    const tempScene = new THREE.Scene();
    const tempMgr = new EnemyManager(tempScene);
    const built = tempMgr.buildEnemyMesh(entityId as EnemyArchetype);
    return {
      group: built.group,
      wings: built.wings,
      animParts: built.animParts,
    };
  }
}

export interface EnemyPreviewModel {
  group: THREE.Group;
  wings?: [THREE.Mesh, THREE.Mesh];
  animParts?: EnemyAnimParts;
  fishTail?: THREE.Object3D;
}

/**
 * ゲーム本編・図鑑プレビュー共通のリアルなアーキタイプ別＆状態別アニメーション関数
 * 戻り値は mesh.position.y に加算する上下動オフセット
 */
function applyEnemyPoseAnimation(params: {
  archetype: EnemyArchetype | string;
  animParts?: EnemyAnimParts;
  wings?: [THREE.Mesh, THREE.Mesh];
  animTime: number;
  elapsed: number;
  phase: number;
  state: 'wander' | 'chase' | 'flee';
  moveIntensity: number;
  friendly: boolean;
}): number {
  const { archetype, animParts: ap, wings, animTime, elapsed, phase, state, moveIntensity, friendly } = params;
  const isChase = state === 'chase';
  const isFlee = state === 'flee';
  const isUrgent = isChase || isFlee;
  const moveAmp = Math.max(0.12, Math.min(1.4, moveIntensity));

  if (ap) {
    // 1. 四足獣（ハウンド）のリアルなギャロップ＆噛みつき顎アニメーション
    if (ap.isQuadruped) {
      const gallopAmp = (isUrgent ? 0.72 : 0.44) * moveAmp;
      const fL = Math.sin(animTime);
      const fR = Math.sin(animTime + 0.55);
      const bL = Math.sin(animTime + Math.PI);
      const bR = Math.sin(animTime + Math.PI + 0.55);

      if (ap.leftArm) ap.leftArm.rotation.x = fL * gallopAmp;
      if (ap.rightArm) ap.rightArm.rotation.x = fR * gallopAmp;
      if (ap.leftForearm) ap.leftForearm.rotation.x = -0.18 - Math.max(0, -fL) * 0.75 * moveAmp;
      if (ap.rightForearm) ap.rightForearm.rotation.x = -0.18 - Math.max(0, -fR) * 0.75 * moveAmp;
      if (ap.leftLeg) ap.leftLeg.rotation.x = bL * gallopAmp;
      if (ap.rightLeg) ap.rightLeg.rotation.x = bR * gallopAmp;
      if (ap.leftLowerLeg) ap.leftLowerLeg.rotation.x = 0.22 + Math.max(0, bL) * 0.72 * moveAmp;
      if (ap.rightLowerLeg) ap.rightLowerLeg.rotation.x = 0.22 + Math.max(0, bR) * 0.72 * moveAmp;

      if (ap.torso) {
        const breath = 1 + Math.sin(elapsed * (isUrgent ? 9 : 4) + phase) * 0.04;
        ap.torso.scale.set(breath, 1, breath);
        ap.torso.rotation.x = Math.sin(animTime + 0.4) * (isUrgent ? 0.14 : 0.06) * moveAmp;
        ap.torso.rotation.z = Math.cos(animTime) * 0.04 * moveAmp;
      }
      if (ap.head) {
        ap.head.rotation.x = (isFlee ? 0.28 : isChase ? -0.12 : 0.05) + Math.sin(animTime) * 0.09;
        ap.head.rotation.z = Math.sin(elapsed * 3.4 + phase) * 0.11;
      }
      if (ap.jaw) {
        const snap = isChase ? 0.26 + Math.abs(Math.sin(elapsed * 8.5 + phase)) * 0.34 : 0.08 + Math.sin(elapsed * 2.5 + phase) * 0.06;
        ap.jaw.rotation.x = snap;
      }
      return Math.abs(Math.sin(animTime)) * (isUrgent ? 0.16 : 0.07) * moveAmp;
    }

    // 2. ウィンドウ：窓の奥から関節付きの黒い両腕が交互に伸びて掴みかかるモーション
    if (ap.isWindowArms) {
      const reachL = Math.sin(elapsed * (isUrgent ? 5.2 : 2.6) + phase);
      const reachR = Math.sin(elapsed * (isUrgent ? 5.2 : 2.6) + phase + Math.PI * 0.85);
      if (ap.leftArm) {
        ap.leftArm.rotation.x = -Math.PI / 2 + reachL * 0.26;
        ap.leftArm.rotation.y = 0.15 + Math.cos(elapsed * 2.1 + phase) * 0.18;
      }
      if (ap.rightArm) {
        ap.rightArm.rotation.x = -Math.PI / 2 + reachR * 0.26;
        ap.rightArm.rotation.y = -0.15 - Math.cos(elapsed * 2.1 + phase) * 0.18;
      }
      if (ap.leftForearm) ap.leftForearm.rotation.x = -0.35 - Math.max(0, reachL) * 0.45;
      if (ap.rightForearm) ap.rightForearm.rotation.x = -0.35 - Math.max(0, reachR) * 0.45;
      if (ap.torso) {
        ap.torso.rotation.z = Math.sin(elapsed * 1.8 + phase) * 0.04;
      }
      return Math.sin(elapsed * 2.4 + phase) * 0.08;
    }

    // 3. 飛翔型（デスモス・ジェリー）：付け根ピボットからの自然な羽ばたき＋ホバリング姿勢
    if (ap.wingPivots) {
      const flapFreq = archetype === 'jerry' ? 14.5 : isUrgent ? 22 : 16;
      const flapAmp = archetype === 'jerry' ? 0.62 : 0.72;
      const flap = Math.sin(elapsed * flapFreq + phase) * flapAmp;
      ap.wingPivots[0].rotation.z = -flap;
      ap.wingPivots[0].rotation.y = flap * 0.35;
      ap.wingPivots[1].rotation.z = flap;
      ap.wingPivots[1].rotation.y = -flap * 0.35;

      if (ap.secondaryWingPivots) {
        const hindFlap = Math.sin(elapsed * flapFreq + phase - 0.45) * (flapAmp * 0.75);
        ap.secondaryWingPivots[0].rotation.z = -hindFlap;
        ap.secondaryWingPivots[1].rotation.z = hindFlap;
      }
      if (ap.antennae) {
        ap.antennae[0].rotation.x = Math.sin(elapsed * 9 + phase) * 0.15;
        ap.antennae[1].rotation.x = Math.cos(elapsed * 9.5 + phase) * 0.15;
      }
      if (ap.torso) {
        ap.torso.rotation.x = (isUrgent ? 0.24 : 0.1) + Math.sin(elapsed * flapFreq * 0.5 + phase) * 0.05;
        ap.torso.rotation.z = Math.sin(elapsed * 2.6 + phase) * 0.07;
      }
      if (ap.head) {
        ap.head.rotation.z = Math.sin(elapsed * 3.1 + phase) * 0.08;
      }
      return (archetype === 'jerry' ? 1.05 : 0.55) + Math.sin(elapsed * 4.2 + phase) * 0.22;
    }

    // 4. クランプ：脈打つ肉塊と6本の関節付き手足のうねり
    if (archetype === 'clump') {
      if (ap.torso) {
        const pulse = 1 + Math.sin(elapsed * (isUrgent ? 7.5 : 4.2) + phase) * 0.07;
        ap.torso.scale.set(pulse, 1 / Math.sqrt(pulse), pulse);
        ap.torso.rotation.y = Math.sin(elapsed * 1.9 + phase) * 0.18;
      }
      if (ap.extraLimbs) {
        ap.extraLimbs.forEach((limb, idx) => {
          const t = animTime * 0.9 + idx * 1.05;
          limb.rotation.z = 0.85 + Math.sin(t) * 0.42 * moveAmp;
          limb.rotation.x = Math.cos(t * 0.85) * 0.38 * moveAmp;
        });
      }
      if (ap.extraLowerLimbs) {
        ap.extraLowerLimbs.forEach((lower, idx) => {
          const t = animTime * 0.9 + idx * 1.05;
          lower.rotation.x = -0.35 - Math.max(0, Math.sin(t + 0.6)) * 0.65;
        });
      }
      return Math.abs(Math.sin(animTime * 0.85)) * 0.14 * moveAmp;
    }

    // 5. スマイラー：多層闇オーラの脈動・影触手・開閉するギザギザの笑顔
    if (archetype === 'smiler') {
      if (ap.aura) {
        const p1 = 1 + Math.sin(elapsed * 4.2 + phase) * 0.12;
        ap.aura.scale.set(p1, p1 * 1.06, p1);
        ap.aura.rotation.y = elapsed * 0.8;
      }
      if (ap.outerAura) {
        const p2 = 1 + Math.cos(elapsed * 3.1 + phase) * 0.16;
        ap.outerAura.scale.set(p2 * 1.05, p2 * 1.25, p2 * 0.9);
        ap.outerAura.rotation.y = -elapsed * 0.5;
      }
      if (ap.head) {
        const jitter = isUrgent ? Math.sin(elapsed * 28 + phase) * 0.04 : 0;
        ap.head.rotation.z = Math.sin(elapsed * 2.1 + phase) * 0.08 + jitter;
        ap.head.rotation.x = Math.sin(elapsed * 2.8 + phase) * 0.05;
      }
      if (ap.jaw) {
        ap.jaw.rotation.x = isUrgent
          ? 0.16 + Math.abs(Math.sin(elapsed * 7.5 + phase)) * 0.24
          : 0.06 + Math.sin(elapsed * 2.2 + phase) * 0.06;
      }
      if (ap.extraLimbs) {
        ap.extraLimbs.forEach((tendril, idx) => {
          tendril.rotation.z = Math.sin(elapsed * 3.4 + phase + idx * 1.6) * 0.28;
          tendril.rotation.x = Math.cos(elapsed * 2.9 + phase + idx * 1.3) * 0.22;
        });
      }
      return 0.32 + Math.sin(elapsed * 2.9 + phase) * 0.16;
    }

    // 6. 二足人型エンティティ全般（自然な歩行・疾走前傾・腕の掴みかかり・首の痙攣・顎開閉）
    const strideAmp = (isUrgent ? 0.62 : 0.38) * moveAmp;
    const swing = Math.sin(animTime) * strideAmp;
    const doubleStep = Math.abs(Math.sin(animTime));

    if (ap.leftLeg) ap.leftLeg.rotation.x = -swing;
    if (ap.rightLeg) ap.rightLeg.rotation.x = swing;
    if (ap.leftLowerLeg) ap.leftLowerLeg.rotation.x = 0.06 + Math.max(0, swing) * 0.92;
    if (ap.rightLowerLeg) ap.rightLowerLeg.rotation.x = 0.06 + Math.max(0, -swing) * 0.92;

    const reachingHunter =
      isChase &&
      !friendly &&
      (archetype === 'skin_stealer' ||
        archetype === 'wretch' ||
        archetype === 'bacteria' ||
        archetype === 'partygoer');

    if (reachingHunter) {
      // 獲物を掴みにかかる不気味な前伸ばしモーション
      if (ap.leftArm) ap.leftArm.rotation.x = -0.95 + swing * 0.45;
      if (ap.rightArm) ap.rightArm.rotation.x = -0.95 - swing * 0.45;
      if (ap.leftForearm) ap.leftForearm.rotation.x = -0.32 - Math.abs(Math.sin(animTime)) * 0.22;
      if (ap.rightForearm) ap.rightForearm.rotation.x = -0.32 - Math.abs(Math.cos(animTime)) * 0.22;
    } else {
      const armBase = isUrgent ? -0.28 : -0.06;
      if (ap.leftArm) ap.leftArm.rotation.x = swing * 0.68 + armBase;
      if (ap.rightArm) ap.rightArm.rotation.x = -swing * 0.68 + armBase;
      if (ap.leftForearm) ap.leftForearm.rotation.x = -0.2 - Math.max(0, -swing) * 0.55;
      if (ap.rightForearm) ap.rightForearm.rotation.x = -0.2 - Math.max(0, swing) * 0.55;
    }

    if (ap.torso) {
      const breath = 1 + Math.sin(elapsed * (isUrgent ? 7.2 : 2.8) + phase) * 0.032;
      ap.torso.scale.set(breath, 1, breath);
      const baseLean = ap.baseTorsoX ?? 0;
      const chaseLean = isChase && !friendly ? 0.16 : 0;
      ap.torso.rotation.x = baseLean + chaseLean + Math.sin(animTime * 2) * 0.025 * moveAmp;
      ap.torso.rotation.y = -Math.sin(animTime) * 0.09 * moveAmp;
      ap.torso.rotation.z = Math.sin(animTime) * 0.045 * moveAmp;
    }

    if (ap.head) {
      const isHorrorTwitcher =
        !friendly &&
        (archetype === 'bacteria' ||
          archetype === 'skin_stealer' ||
          archetype === 'wretch' ||
          archetype === 'duller');
      const twitchTrigger = Math.sin(elapsed * 17.3 + phase * 3.1) * Math.sin(elapsed * 5.7 + phase);
      const twitch = isHorrorTwitcher && twitchTrigger > 0.86 ? (twitchTrigger - 0.86) * 2.2 : 0;
      ap.head.rotation.z = Math.sin(elapsed * 2.1 + phase) * 0.08 + twitch;
      ap.head.rotation.x = (isChase && !friendly ? -0.1 : 0) + Math.sin(elapsed * 3.0 + phase) * 0.055;
      ap.head.rotation.y = Math.sin(elapsed * 1.4 + phase) * 0.07;
    }

    if (ap.jaw) {
      ap.jaw.rotation.x = isChase
        ? 0.22 + Math.abs(Math.sin(elapsed * 6.8 + phase)) * 0.28
        : 0.05 + Math.sin(elapsed * 2.0 + phase) * 0.05;
    }

    if (ap.extraLimbs) {
      ap.extraLimbs.forEach((limb, idx) => {
        limb.rotation.z = Math.sin(elapsed * 4.5 + phase + idx * 1.2) * 0.32;
        limb.rotation.x = Math.cos(elapsed * 3.8 + phase + idx * 1.4) * 0.26;
      });
    }

    if (ap.aura) {
      const pulse = 1 + Math.sin(elapsed * 3.6 + phase) * 0.12;
      ap.aura.scale.set(pulse * 0.8, pulse * 1.45, pulse * 0.8);
    }

    return doubleStep * (isUrgent ? 0.14 : 0.075) * moveAmp;
  }

  // Fallback for classic models without animParts
  if ((archetype === 'deathmoth' || archetype === 'jerry') && wings) {
    const flap = Math.sin(elapsed * 18 + phase) * 0.65;
    wings[0].rotation.y = flap;
    wings[1].rotation.y = -flap;
    return (archetype === 'jerry' ? 1.15 : 0.65) + Math.sin(elapsed * 4.5 + phase) * 0.25;
  }
  if (archetype === 'smiler') {
    return 0.35 + Math.sin(elapsed * 3.0 + phase) * 0.18;
  }
  return Math.abs(Math.sin(animTime)) * (isUrgent ? 0.15 : 0.08) * moveAmp;
}

/** 図鑑用：ゲーム内の歩行アニメーションをそのまま再生 */
export function animateEnemyWalkPreview(
  model: EnemyPreviewModel,
  entityId: string,
  elapsed: number,
): void {
  if (entityId === 'level7_fish' && model.fishTail) {
    model.fishTail.rotation.y = Math.sin(elapsed * 6.5) * 0.45;
    model.group.position.y = Math.sin(elapsed * 2.8) * 0.08;
    return;
  }

  const yOffset = applyEnemyPoseAnimation({
    archetype: entityId,
    animParts: model.animParts,
    wings: model.wings,
    animTime: elapsed * 5.6,
    elapsed,
    phase: 0,
    state: 'wander',
    moveIntensity: 1.0,
    friendly:
      entityId === 'faceling' ||
      entityId === 'kitty' ||
      entityId === 'blanche' ||
      entityId === 'jerry' ||
      entityId === 'partypooper' ||
      entityId === 'game_master',
  });
  // 図鑑プレビューでは枠の中央に収まるよう高浮遊オフセットを抑える
  if (entityId === 'deathmoth' || entityId === 'jerry') {
    model.group.position.y = Math.sin(elapsed * 4.2) * 0.14;
  } else if (entityId === 'smiler' || entityId === 'shadow') {
    model.group.position.y = Math.sin(elapsed * 3.0) * 0.12;
  } else {
    model.group.position.y = yOffset;
  }
}
