import type { EnemyArchetype } from '@backrooms/shared';
import * as THREE from 'three';
import { CELL_SIZE, type LevelManager } from '../world/LevelManager';

export interface WanderingEnemy {
  id: string;
  mesh: THREE.Group;
  position: THREE.Vector3;
  targetWorld: THREE.Vector3;
  lastGrid: { gx: number; gz: number };
  speed: number;
  state: 'wander' | 'chase';
  phase: number;
  eyeMaterial: THREE.MeshBasicMaterial;
}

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
    style: EnemyArchetype,
  ): void {
    this.clear();
    if (count <= 0) return;

    const cells = levels.getRandomWalkableCells(count, 4);
    cells.forEach((cell, idx) => {
      const { group, eyeMaterial } = this.buildEnemyMesh(style);
      const pos = levels.gridToWorld(cell.gx, cell.gz, 0);
      group.position.copy(pos);
      this.root.add(group);

      const enemy: WanderingEnemy = {
        id: `enemy_${idx}`,
        mesh: group,
        position: pos,
        targetWorld: pos.clone(),
        lastGrid: { gx: cell.gx, gz: cell.gz },
        speed: baseSpeed * (0.92 + Math.random() * 0.16),
        state: 'wander',
        phase: idx * 1.7,
        eyeMaterial,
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
  ): { caughtBy: WanderingEnemy | null; nearestDist: number } {
    let caughtBy: WanderingEnemy | null = null;
    let nearestDist = Infinity;

    for (const enemy of this.enemies) {
      const dx = playerPos.x - enemy.position.x;
      const dz = playerPos.z - enemy.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < nearestDist) nearestDist = dist;

      // Detection: line of sight within 12m triggers chase, loses aggro past 16m
      const canSee =
        dist < 12 &&
        levels.hasLineOfSight(
          new THREE.Vector3(enemy.position.x, 1.4, enemy.position.z),
          new THREE.Vector3(playerPos.x, 1.4, playerPos.z),
        );

      if (canSee) {
        enemy.state = 'chase';
        enemy.targetWorld.set(playerPos.x, 0, playerPos.z);
        enemy.eyeMaterial.color.setHex(0xff2a2a);
      } else if (enemy.state === 'chase' && dist > 15) {
        enemy.state = 'wander';
        enemy.eyeMaterial.color.setHex(0xffe066);
        this.pickNextWanderTarget(enemy, levels);
      }

      const moveSpeed = enemy.state === 'chase' ? enemy.speed * 1.18 : enemy.speed * 0.72;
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
        enemy.mesh.rotation.y = Math.atan2(toTargetX, toTargetZ);
      }

      // Eerie swaying movement
      enemy.mesh.position.set(
        enemy.position.x,
        Math.abs(Math.sin(elapsed * 5.2 + enemy.phase)) * 0.14,
        enemy.position.z,
      );

      if (dist < 1.15) {
        caughtBy = enemy;
      }
    }

    return { caughtBy, nearestDist };
  }

  /**
   * ウーパールーパーのぬいぐるみ発動時、捕まえた敵を遠くへ吹き飛ばす
   */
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
      if (levels.isWalkableGrid(nx, nz)) {
        valid.push({ gx: nx, gz: nz });
      }
    }

    if (valid.length === 0) return;

    // Prefer not immediately backtracking unless at a dead end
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
  } {
    const group = new THREE.Group();

    const bodyColor =
      style === 'partygoer'
        ? 0xd4b23f
        : style === 'hound'
          ? 0x2b2420
          : style === 'smiler'
            ? 0x050507
            : style === 'shadow'
              ? 0x111118
              : 0x161614;

    const bodyMat = new THREE.MeshStandardMaterial({
      color: bodyColor,
      roughness: 0.7,
      metalness: 0.1,
    });
    const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0xffe066 });
    this.disposables.push(bodyMat, eyeMaterial);

    // Tall eerie torso
    const torsoGeo = new THREE.CylinderGeometry(0.24, 0.34, 1.55, 10);
    const torso = new THREE.Mesh(torsoGeo, bodyMat);
    torso.position.y = 1.25;
    group.add(torso);

    // Head
    const headGeo = new THREE.SphereGeometry(0.28, 12, 12);
    const head = new THREE.Mesh(headGeo, bodyMat);
    head.position.y = 2.22;
    group.add(head);

    // Glowing eyes
    const eyeGeo = new THREE.SphereGeometry(0.055, 8, 8);
    const leftEye = new THREE.Mesh(eyeGeo, eyeMaterial);
    leftEye.position.set(-0.1, 2.26, 0.24);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMaterial);
    rightEye.position.set(0.1, 2.26, 0.24);
    group.add(leftEye, rightEye);

    // Long creepy arms
    const armGeo = new THREE.CylinderGeometry(0.06, 0.05, 1.25, 6);
    const leftArm = new THREE.Mesh(armGeo, bodyMat);
    leftArm.position.set(-0.36, 1.25, 0.12);
    leftArm.rotation.z = 0.2;
    leftArm.rotation.x = -0.35;
    const rightArm = new THREE.Mesh(armGeo, bodyMat);
    rightArm.position.set(0.36, 1.25, 0.12);
    rightArm.rotation.z = -0.2;
    rightArm.rotation.x = -0.35;
    group.add(leftArm, rightArm);

    this.disposables.push(torsoGeo, headGeo, eyeGeo, armGeo);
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
