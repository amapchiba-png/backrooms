import type { EnemyArchetype, SyncedEnemyState } from '@backrooms/shared';
import * as THREE from 'three';
import { CELL_SIZE, type LevelManager } from '../world/LevelManager';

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
  slowTimer: number;
  /** ハウンド専用：光を当てた回数（3回で怯えて逃げる！） */
  lightHitCount: number;
  lightHitCooldown: number;
  fleeTimer: number;
  eyeMaterial: THREE.MeshBasicMaterial;
  wings?: [THREE.Mesh, THREE.Mesh];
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
];

export class EnemyManager {
  readonly root = new THREE.Group();
  enemies: WanderingEnemy[] = [];
  private appearanceMode: 'escape' | 'classic' = 'escape';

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
      const { group, eyeMaterial, wings } = this.buildEnemyMesh(enemy.archetype);
      group.position.copy(oldPos);
      group.rotation.y = oldRot;
      if (enemy.state === 'chase') eyeMaterial.color.setHex(0xff2a2a);
      this.root.add(group);
      enemy.mesh = group;
      enemy.eyeMaterial = eyeMaterial;
      enemy.wings = wings;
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

      const { group, eyeMaterial, wings } = this.buildEnemyMesh(style);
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
        slowTimer: 0,
        lightHitCount: 0,
        lightHitCooldown: 0,
        fleeTimer: 0,
        eyeMaterial,
        wings,
      };
      this.pickNextWanderTarget(enemy, levels);
      this.enemies.push(enemy);
    });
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
    },
  ): {
    caughtBy: WanderingEnemy | null;
    nearestDist: number;
    isChasing: boolean;
    houndLightEvent?: { hits: number; fled: boolean };
  } {
    let caughtBy: WanderingEnemy | null = null;
    let nearestDist = Infinity;
    let isChasing = false;
    let houndLightEvent: { hits: number; fled: boolean } | undefined;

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
      if (dy < 2.2 && dist < nearestDist) nearestDist = dist;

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
            new THREE.Vector3(playerPos.x, playerPos.y, playerPos.z),
            new THREE.Vector3(enemy.position.x, enemy.position.y + 1.2, enemy.position.z),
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

      const canSee =
        enemy.state !== 'flee' &&
        !opts?.playerInSafeRefuge &&
        dy < 2.2 &&
        dist < 12.5 &&
        levels.hasLineOfSight(
          new THREE.Vector3(enemy.position.x, enemy.position.y + 1.4, enemy.position.z),
          new THREE.Vector3(playerPos.x, playerPos.y, playerPos.z),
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

      if (distToTarget < 0.28) {
        if (enemy.state === 'wander') {
          this.pickNextWanderTarget(enemy, levels);
        }
      } else {
        const step = Math.min(distToTarget, moveSpeed * dt);
        enemy.position.x += (toTargetX / distToTarget) * step;
        enemy.position.z += (toTargetZ / distToTarget) * step;
        levels.resolveCollision(enemy.position, 0.42);
        if (levels.pushEnemyOutOfSafeZones(enemy.position)) {
          enemy.state = 'wander';
          enemy.eyeMaterial.color.setHex(enemy.archetype === 'smiler' ? 0xffffff : 0xffe066);
          this.pickNextWanderTarget(enemy, levels);
        }
        enemy.mesh.rotation.y = Math.atan2(toTargetX, toTargetZ);
      }

      // Archetype-specific motion (preserving multi-floor base Y on 2-story parking)
      const baseY = enemy.position.y;
      if (enemy.archetype === 'deathmoth' && enemy.wings) {
        enemy.mesh.position.set(
          enemy.position.x,
          baseY + 0.65 + Math.sin(elapsed * 4.5 + enemy.phase) * 0.25,
          enemy.position.z,
        );
        const flap = Math.sin(elapsed * 18 + enemy.phase) * 0.65;
        enemy.wings[0].rotation.y = flap;
        enemy.wings[1].rotation.y = -flap;
      } else if (enemy.archetype === 'smiler') {
        enemy.mesh.position.set(
          enemy.position.x,
          baseY + 0.35 + Math.sin(elapsed * 3.0 + enemy.phase) * 0.18,
          enemy.position.z,
        );
      } else if (enemy.archetype === 'clump') {
        enemy.mesh.position.set(
          enemy.position.x,
          baseY + Math.abs(Math.sin(elapsed * 7 + enemy.phase)) * 0.2,
          enemy.position.z,
        );
      } else {
        enemy.mesh.position.set(
          enemy.position.x,
          baseY + Math.abs(Math.sin(elapsed * 5.2 + enemy.phase)) * 0.14,
          enemy.position.z,
        );
      }

      if (dist < 1.15 && dy < 2.0 && !opts?.playerInSafeRefuge && enemy.state !== 'flee') {
        caughtBy = enemy;
      }
    }

    return { caughtBy, nearestDist, isChasing, houndLightEvent };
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
    const { group, eyeMaterial, wings } = this.buildEnemyMesh('smiler');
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
      slowTimer: 0,
      lightHitCount: 0,
      lightHitCooldown: 0,
      fleeTimer: 0,
      eyeMaterial,
      wings,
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

  private buildEnemyMesh(style: EnemyArchetype): {
    group: THREE.Group;
    eyeMaterial: THREE.MeshBasicMaterial;
    wings?: [THREE.Mesh, THREE.Mesh];
  } {
    const group = new THREE.Group();
    const eyeMaterial = new THREE.MeshBasicMaterial({
      color: style === 'smiler' ? 0xffffff : 0xffe066,
    });
    this.disposables.push(eyeMaterial);

    const eyeGeo = new THREE.SphereGeometry(0.06, 8, 8);
    this.disposables.push(eyeGeo);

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

      // Escape the Backrooms 風スマイラー：漆黒の霧シルエット＋鋭く光る両目＋ギザギザの白い歯が並ぶ三日月スマイル
      const voidMat = new THREE.MeshBasicMaterial({ color: 0x020204 });
      const auraMat = new THREE.MeshBasicMaterial({
        color: 0x05050a,
        transparent: true,
        opacity: 0.72,
      });
      const headGeo = new THREE.SphereGeometry(0.48, 14, 14);
      const auraGeo = new THREE.SphereGeometry(0.76, 12, 12);
      const smileGeo = new THREE.TorusGeometry(0.28, 0.032, 8, 22, Math.PI);
      const toothGeo = new THREE.ConeGeometry(0.038, 0.11, 5);
      this.disposables.push(voidMat, auraMat, headGeo, auraGeo, smileGeo, toothGeo);

      const aura = new THREE.Mesh(auraGeo, auraMat);
      aura.position.y = 1.65;
      const head = new THREE.Mesh(headGeo, voidMat);
      head.position.y = 1.65;
      group.add(aura, head);

      const lEye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), eyeMaterial);
      lEye.position.set(-0.18, 1.82, 0.44);
      const rEye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), eyeMaterial);
      rEye.position.set(0.18, 1.82, 0.44);
      const smile = new THREE.Mesh(smileGeo, eyeMaterial);
      smile.position.set(0, 1.62, 0.46);
      smile.rotation.z = Math.PI;
      group.add(lEye, rEye, smile);

      // ギザギザに光る鋭い歯
      for (let t = -3; t <= 3; t++) {
        const ang = (t / 3.4) * (Math.PI * 0.42);
        const tooth = new THREE.Mesh(toothGeo, eyeMaterial);
        tooth.position.set(Math.sin(ang) * 0.26, 1.56 - Math.cos(ang) * 0.18, 0.47);
        tooth.rotation.z = Math.PI;
        group.add(tooth);
      }

      return { group, eyeMaterial };
    }

    if (style === 'deathmoth') {
      // Hovering giant moth with flapping wings
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x4a3b2c, roughness: 0.8 });
      const wingMat = new THREE.MeshStandardMaterial({
        color: 0x9c7a4c,
        side: THREE.DoubleSide,
        roughness: 0.7,
      });
      const bodyGeo = new THREE.CapsuleGeometry(0.2, 0.75, 6, 10);
      const wingGeo = new THREE.PlaneGeometry(0.95, 0.75);
      this.disposables.push(bodyMat, wingMat, bodyGeo, wingGeo);

      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = 1.4;
      group.add(body);

      const leftWing = new THREE.Mesh(wingGeo, wingMat);
      leftWing.position.set(-0.55, 1.5, -0.05);
      const rightWing = new THREE.Mesh(wingGeo, wingMat);
      rightWing.position.set(0.55, 1.5, -0.05);
      group.add(leftWing, rightWing);

      const lEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      lEye.position.set(-0.09, 1.82, 0.18);
      const rEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      rEye.position.set(0.09, 1.82, 0.18);
      group.add(lEye, rEye);

      return { group, eyeMaterial, wings: [leftWing, rightWing] };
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

      // Escape the Backrooms 風ハウンド：青白い無毛の四足獣＋顔を覆う長い黒髪＋奥で光る目
      const skinMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85 });
      const hairMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.95 });
      const bodyGeo = new THREE.BoxGeometry(0.56, 0.46, 1.2);
      const headGeo = new THREE.SphereGeometry(0.26, 10, 10);
      const hairGeo = new THREE.ConeGeometry(0.32, 0.56, 8);
      const legGeo = new THREE.CylinderGeometry(0.065, 0.05, 0.72, 6);
      this.disposables.push(skinMat, hairMat, bodyGeo, headGeo, hairGeo, legGeo);

      const body = new THREE.Mesh(bodyGeo, skinMat);
      body.position.y = 0.72;
      const head = new THREE.Mesh(headGeo, skinMat);
      head.position.set(0, 0.92, 0.65);
      const mane = new THREE.Mesh(hairGeo, hairMat);
      mane.position.set(0, 1.02, 0.6);
      mane.rotation.x = 0.5;
      group.add(body, head, mane);

      for (const [lx, lz] of [
        [-0.22, 0.44],
        [0.22, 0.44],
        [-0.22, -0.44],
        [0.22, -0.44],
      ]) {
        const leg = new THREE.Mesh(legGeo, skinMat);
        leg.position.set(lx, 0.36, lz);
        group.add(leg);
      }

      const lEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      lEye.position.set(-0.09, 0.94, 0.88);
      const rEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      rEye.position.set(0.09, 0.94, 0.88);
      group.add(lEye, rEye);

      return { group, eyeMaterial };
    }

    if (style === 'clump') {
      // Grotesque cluster of spheres & limbs
      const fleshMat = new THREE.MeshStandardMaterial({ color: 0x6b3b3b, roughness: 0.75 });
      const coreGeo = new THREE.SphereGeometry(0.45, 10, 10);
      const limbGeo = new THREE.CylinderGeometry(0.06, 0.05, 0.95, 6);
      this.disposables.push(fleshMat, coreGeo, limbGeo);

      const core = new THREE.Mesh(coreGeo, fleshMat);
      core.position.y = 0.95;
      group.add(core);

      for (let i = 0; i < 6; i++) {
        const limb = new THREE.Mesh(limbGeo, fleshMat);
        const a = (i / 6) * Math.PI * 2;
        limb.position.set(Math.cos(a) * 0.42, 0.85, Math.sin(a) * 0.42);
        limb.rotation.z = Math.cos(a) * 0.9;
        limb.rotation.x = Math.sin(a) * 0.9;
        group.add(limb);
      }

      const lEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      lEye.position.set(-0.14, 1.05, 0.42);
      const rEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      rEye.position.set(0.14, 1.05, 0.42);
      group.add(lEye, rEye);

      return { group, eyeMaterial };
    }

    if (style === 'bacteria' && this.appearanceMode === 'escape') {
      // Escape the Backrooms 風バクテリア：長身2.7mの黒い絡み合った針金・触手シルエット！
      const wireMat = new THREE.MeshStandardMaterial({
        color: 0x09090b,
        roughness: 0.9,
        metalness: 0.2,
      });
      const rodGeo = new THREE.CylinderGeometry(0.04, 0.032, 1.35, 6);
      const limbGeo = new THREE.CylinderGeometry(0.035, 0.025, 1.6, 6);
      const headWireGeo = new THREE.TorusKnotGeometry(0.22, 0.045, 24, 6);
      this.disposables.push(wireMat, rodGeo, limbGeo, headWireGeo);

      // 絡み合った細長い胴体＋脚
      for (const [ox, oz, rz] of [
        [0, 0, 0.05],
        [-0.1, 0.06, -0.12],
        [0.1, -0.05, 0.14],
      ]) {
        const spine = new THREE.Mesh(rodGeo, wireMat);
        spine.position.set(ox, 1.55, oz);
        spine.rotation.z = rz;
        group.add(spine);
      }
      const legL = new THREE.Mesh(rodGeo, wireMat);
      legL.position.set(-0.2, 0.65, 0);
      legL.rotation.z = 0.08;
      const legR = new THREE.Mesh(rodGeo, wireMat);
      legR.position.set(0.2, 0.65, 0);
      legR.rotation.z = -0.08;
      // 異様に長く曲がった両腕
      const armL = new THREE.Mesh(limbGeo, wireMat);
      armL.position.set(-0.46, 1.55, 0.22);
      armL.rotation.z = 0.28;
      armL.rotation.x = -0.45;
      const armR = new THREE.Mesh(limbGeo, wireMat);
      armR.position.set(0.46, 1.55, 0.22);
      armR.rotation.z = -0.28;
      armR.rotation.x = -0.45;
      // 針金が絡まった不気味な頭部
      const head = new THREE.Mesh(headWireGeo, wireMat);
      head.position.set(0, 2.38, 0.06);
      group.add(legL, legR, armL, armR, head);

      const lEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      lEye.position.set(-0.08, 2.42, 0.22);
      const rEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      rEye.position.set(0.08, 2.42, 0.22);
      group.add(lEye, rEye);

      return { group, eyeMaterial };
    }

    if (style === 'skin_stealer' && this.appearanceMode === 'escape') {
      // Escape the Backrooms 風スキンスティーラー：痩せこけた青白い肌・窪んだ黒い眼窩・大きく裂けた口・長い腕！
      const paleMat = new THREE.MeshStandardMaterial({ color: 0xd6c7b2, roughness: 0.78 });
      const darkPitMat = new THREE.MeshBasicMaterial({ color: 0x090505 });
      const mouthMat = new THREE.MeshBasicMaterial({ color: 0x450a0a });
      const torsoGeo = new THREE.CylinderGeometry(0.26, 0.2, 1.32, 10);
      const legGeo = new THREE.CylinderGeometry(0.085, 0.065, 1.05, 8);
      const armGeo = new THREE.CylinderGeometry(0.06, 0.045, 1.38, 8);
      const headGeo = new THREE.SphereGeometry(0.26, 12, 12);
      this.disposables.push(paleMat, darkPitMat, mouthMat, torsoGeo, legGeo, armGeo, headGeo);

      const torso = new THREE.Mesh(torsoGeo, paleMat);
      torso.position.set(0, 1.52, 0.06);
      torso.rotation.x = 0.14; // 不気味な猫背
      const legL = new THREE.Mesh(legGeo, paleMat);
      legL.position.set(-0.16, 0.52, 0);
      const legR = new THREE.Mesh(legGeo, paleMat);
      legR.position.set(0.16, 0.52, 0);
      const armL = new THREE.Mesh(armGeo, paleMat);
      armL.position.set(-0.36, 1.36, 0.18);
      armL.rotation.x = -0.3;
      const armR = new THREE.Mesh(armGeo, paleMat);
      armR.position.set(0.36, 1.36, 0.18);
      armR.rotation.x = -0.3;

      const head = new THREE.Mesh(headGeo, paleMat);
      head.scale.set(0.92, 1.15, 0.95);
      head.position.set(0, 2.32, 0.16);
      // 窪んだ黒い眼窩＋奥で光る小さな瞳
      const socketGeo = new THREE.SphereGeometry(0.065, 8, 8);
      const sockL = new THREE.Mesh(socketGeo, darkPitMat);
      sockL.position.set(-0.09, 2.38, 0.37);
      const sockR = new THREE.Mesh(socketGeo, darkPitMat);
      sockR.position.set(0.09, 2.38, 0.37);
      const lEye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), eyeMaterial);
      lEye.position.set(-0.09, 2.38, 0.42);
      const rEye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), eyeMaterial);
      rEye.position.set(0.09, 2.38, 0.42);
      // 大きく裂けた口
      const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.08), mouthMat);
      mouth.position.set(0, 2.18, 0.38);

      group.add(torso, legL, legR, armL, armR, head, sockL, sockR, lEye, rEye, mouth);
      return { group, eyeMaterial };
    }

    // Humanoid Backrooms entities: partygoer, shadow, faceling, wretch
    const colorMap: Record<string, number> = {
      bacteria: 0x111110,
      partygoer: 0xd9b83c,
      shadow: 0x10131f,
      skin_stealer: 0xc2b29b,
      faceling: 0xd8c8b8,
      wretch: 0x7a1c1c,
    };

    const bodyMat = new THREE.MeshStandardMaterial({
      color: colorMap[style] ?? 0x161614,
      roughness: 0.75,
      transparent: style === 'shadow',
      opacity: style === 'shadow' ? 0.72 : 1,
    });
    this.disposables.push(bodyMat);

    const tallFactor = style === 'wretch' ? 0.9 : 1.0;
    const torsoGeo = new THREE.CylinderGeometry(0.22, 0.3, 1.55 * tallFactor, 10);
    const torso = new THREE.Mesh(torsoGeo, bodyMat);
    torso.position.y = 1.15 * tallFactor;
    group.add(torso);

    const headGeo = new THREE.SphereGeometry(0.28, 12, 12);
    const head = new THREE.Mesh(headGeo, bodyMat);
    head.position.y = 2.1 * tallFactor;
    group.add(head);

    const armGeo = new THREE.CylinderGeometry(0.055, 0.045, 1.25 * tallFactor, 6);
    const leftArm = new THREE.Mesh(armGeo, bodyMat);
    leftArm.position.set(-0.36, 1.2 * tallFactor, 0.12);
    leftArm.rotation.z = 0.2;
    leftArm.rotation.x = -0.35;
    const rightArm = new THREE.Mesh(armGeo, bodyMat);
    rightArm.position.set(0.36, 1.2 * tallFactor, 0.12);
    rightArm.rotation.z = -0.2;
    rightArm.rotation.x = -0.35;
    group.add(leftArm, rightArm);
    this.disposables.push(torsoGeo, headGeo, armGeo);

    // Faceling has no eyes; Partygoer has red painted smile
    if (style !== 'faceling') {
      const leftEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      leftEye.position.set(-0.1, 2.14 * tallFactor, 0.24);
      const rightEye = new THREE.Mesh(eyeGeo, eyeMaterial);
      rightEye.position.set(0.1, 2.14 * tallFactor, 0.24);
      group.add(leftEye, rightEye);
    }

    if (style === 'partygoer') {
      const smileMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
      const smileGeo = new THREE.TorusGeometry(0.12, 0.025, 6, 12, Math.PI);
      const smile = new THREE.Mesh(smileGeo, smileMat);
      smile.position.set(0, 2.04 * tallFactor, 0.26);
      smile.rotation.z = Math.PI;
      group.add(smile);
      this.disposables.push(smileMat, smileGeo);
    }

    return { group, eyeMaterial };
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
}
