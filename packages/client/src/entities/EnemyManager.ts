import type { EnemyArchetype } from '@backrooms/shared';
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
  state: 'wander' | 'chase';
  phase: number;
  slowTimer: number;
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

  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(scene: THREE.Scene) {
    this.root.name = 'enemy-root';
    scene.add(this.root);
  }

  spawnForLevel(
    levels: LevelManager,
    count: number,
    baseSpeed: number,
    primaryStyle: EnemyArchetype,
  ): void {
    this.clear();
    if (count <= 0) return;

    const cells = levels.getRandomWalkableCells(count, 4);
    cells.forEach((cell, idx) => {
      // First enemy uses the level's iconic entity; additional enemies mix in other Backrooms entities!
      const style: EnemyArchetype =
        idx === 0
          ? primaryStyle
          : ALL_ARCHETYPES[(ALL_ARCHETYPES.indexOf(primaryStyle) + idx * 3) % ALL_ARCHETYPES.length];

      const { group, eyeMaterial, wings } = this.buildEnemyMesh(style);
      const pos = levels.gridToWorld(cell.gx, cell.gz, 0);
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
    opts?: { blackoutOnlySmiler?: boolean; blackoutActive?: boolean; playerInSafeRefuge?: boolean },
  ): { caughtBy: WanderingEnemy | null; nearestDist: number; isChasing: boolean } {
    let caughtBy: WanderingEnemy | null = null;
    let nearestDist = Infinity;
    let isChasing = false;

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

      const canSee =
        !opts?.playerInSafeRefuge &&
        dy < 2.2 &&
        dist < 12.5 &&
        levels.hasLineOfSight(
          new THREE.Vector3(enemy.position.x, enemy.position.y + 1.4, enemy.position.z),
          new THREE.Vector3(playerPos.x, playerPos.y, playerPos.z),
        );

      if (canSee) {
        enemy.state = 'chase';
        enemy.targetWorld.set(playerPos.x, 0, playerPos.z);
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
        (enemy.state === 'chase' ? enemy.speed * 1.18 : enemy.speed * 0.72) * slowFactor;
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

      if (dist < 1.15 && dy < 2.0 && !opts?.playerInSafeRefuge) {
        caughtBy = enemy;
      }
    }

    return { caughtBy, nearestDist, isChasing };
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
   * ライオンのぬいぐるみ：近くの敵を攻撃して速度を下げる
   */
  slowNearestEnemy(playerPos: THREE.Vector3, maxRange = 11, duration = 15): boolean {
    let target: WanderingEnemy | null = null;
    let bestDist = maxRange;
    for (const enemy of this.enemies) {
      const d = Math.hypot(playerPos.x - enemy.position.x, playerPos.z - enemy.position.z);
      if (d < bestDist) {
        bestDist = d;
        target = enemy;
      }
    }
    if (!target) return false;
    target.slowTimer = duration;
    target.eyeMaterial.color.setHex(0x38bdf8);
    return true;
  }

  /**
   * ワニのぬいぐるみ：近くの敵を捕食（消去）する！
   */
  devourNearestEnemy(playerPos: THREE.Vector3, maxRange = 9): boolean {
    let targetIdx = -1;
    let bestDist = maxRange;
    this.enemies.forEach((enemy, idx) => {
      const d = Math.hypot(playerPos.x - enemy.position.x, playerPos.z - enemy.position.z);
      if (d < bestDist) {
        bestDist = d;
        targetIdx = idx;
      }
    });
    if (targetIdx === -1) return false;
    const [eaten] = this.enemies.splice(targetIdx, 1);
    this.root.remove(eaten.mesh);
    return true;
  }

  private pickNextWanderTarget(enemy: WanderingEnemy, levels: LevelManager): void {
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
      // Pitch-black void silhouette with glowing white eyes & wide grin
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
      // Low crouched quadruped hound
      const furMat = new THREE.MeshStandardMaterial({ color: 0x29211d, roughness: 0.85 });
      const bodyGeo = new THREE.BoxGeometry(0.55, 0.45, 1.15);
      const headGeo = new THREE.SphereGeometry(0.24, 10, 10);
      const legGeo = new THREE.CylinderGeometry(0.07, 0.06, 0.65, 6);
      this.disposables.push(furMat, bodyGeo, headGeo, legGeo);

      const body = new THREE.Mesh(bodyGeo, furMat);
      body.position.y = 0.72;
      group.add(body);

      const head = new THREE.Mesh(headGeo, furMat);
      head.position.set(0, 0.9, 0.62);
      group.add(head);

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

    // Humanoid Backrooms entities: bacteria, partygoer, shadow, skin_stealer, faceling, wretch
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

    const tallFactor = style === 'bacteria' ? 1.2 : style === 'wretch' ? 0.9 : 1.0;
    const torsoGeo = new THREE.CylinderGeometry(
      style === 'skin_stealer' ? 0.34 : 0.22,
      style === 'skin_stealer' ? 0.4 : 0.3,
      1.55 * tallFactor,
      10,
    );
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
