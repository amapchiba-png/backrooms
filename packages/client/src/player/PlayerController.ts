import * as THREE from 'three';
import type { InventoryManager } from '../inventory/InventoryManager';
import type { LevelManager } from '../world/LevelManager';

export class PlayerController {
  readonly position = new THREE.Vector3(4, 1.6, 4);
  yaw = 0;
  pitch = 0;

  sanity = 100;
  stamina = 100;
  speedBoost = 0;
  speedBoostTimer = 0;
  juiceEffectTimer = 0;
  invincibleTimer = 0;
  jumpBoostTimer = 0;
  sanityShieldTimer = 0;

  jumpOffset = 0;
  private verticalVelocity = 0;
  isGrounded = true;
  private onJumpCallback: (() => void) | null = null;

  flashlightOn = false;
  sprinting = false;
  chasedInfiniteStamina = false;
  staminaExhausted = false;
  sprintingIntoWallTimer = 0;
  inPool = false;
  isDowned = false;
  motionSicknessMode = false;
  private poolBobTime = 0;

  private readonly keys = new Set<string>();
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchSprint = false;
  private active = false;
  private pointerLocked = false;
  private mouseDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private flashlightSaveAccum = 0;

  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private readonly flashlight: THREE.SpotLight;
  private readonly flashlightTarget: THREE.Object3D;

  constructor(
    camera: THREE.PerspectiveCamera,
    scene: THREE.Scene,
    domElement: HTMLElement,
  ) {
    this.camera = camera;
    this.domElement = domElement;

    // 物理減衰ベースの懐中電灯（暗い階層で壁をリアルに照らし出す）
    this.flashlight = new THREE.SpotLight(0xfff7e2, 0, 32, Math.PI / 4.2, 0.42, 1.45);
    this.flashlightTarget = new THREE.Object3D();
    scene.add(this.flashlight);
    scene.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('mousemove', this.onMouseMove);
    // 画面のどこでも左クリックした状態でドラッグして視点回転できるようにする
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('blur', this.onMouseUp);
  }

  setActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.keys.clear();
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      this.touchSprint = false;
      this.mouseDragging = false;
      if (document.pointerLockElement === this.domElement) {
        document.exitPointerLock();
      }
    }
  }

  resetForLevel(spawnPos: THREE.Vector3): void {
    this.position.copy(spawnPos);
    this.position.y = 1.6;
    this.yaw = 0;
    this.pitch = 0;
    this.invincibleTimer = 2.0;
    this.inPool = false;
    this.isDowned = false;
    this.jumpOffset = 0;
    this.verticalVelocity = 0;
    this.isGrounded = true;
    this.syncCamera();
  }

  getStandingEyeHeight(levels: LevelManager): number {
    if (levels.level7) {
      if (levels.level7.submerged) return -3.2;
      return levels.level7.inBoat ? 1.75 : 1.45;
    }
    if (levels.poolBasins.length > 0) {
      return levels.isPositionInPool(this.position) ? 1.04 : 1.6;
    }
    if (levels.isLevel1MultiStoryParking) {
      const floorBase = Math.max(0, Math.round((this.position.y - 0.8) / 4.2)) * 4.2;
      return floorBase + 1.6;
    }
    return 1.6;
  }

  standUp(levels: LevelManager): void {
    this.isDowned = false;
    this.jumpOffset = 0;
    this.verticalVelocity = 0;
    this.isGrounded = true;
    this.position.y = this.getStandingEyeHeight(levels);
    if (levels.isLevel1MultiStoryParking) {
      levels.resolveCollision(this.position, 0.48);
    }
    this.syncCamera();
  }

  resetRunStats(): void {
    this.sanity = 100;
    this.stamina = 100;
    this.speedBoost = 0;
    this.speedBoostTimer = 0;
    this.juiceEffectTimer = 0;
    this.invincibleTimer = 2.0;
    this.jumpBoostTimer = 0;
    this.sanityShieldTimer = 0;
    this.jumpOffset = 0;
    this.verticalVelocity = 0;
    this.isGrounded = true;
    this.flashlightOn = false;
    this.chasedInfiniteStamina = false;
    this.staminaExhausted = false;
  }

  setOnJump(cb: () => void): void {
    this.onJumpCallback = cb;
  }

  triggerJump(): void {
    if (!this.active || this.isDowned || !this.isGrounded) return;
    const boosted = this.jumpBoostTimer > 0;
    this.verticalVelocity = this.inPool ? (boosted ? 5.6 : 4.2) : boosted ? 7.2 : 5.4;
    this.isGrounded = false;
    this.onJumpCallback?.();
  }

  setTouchMove(x: number, y: number): void {
    this.touchMoveX = x;
    this.touchMoveY = y;
  }

  setTouchSprint(sprinting: boolean): void {
    this.touchSprint = sprinting;
  }

  setMotionSicknessMode(enabled: boolean): void {
    this.motionSicknessMode = enabled;
    const targetFov = enabled ? 82 : 75;
    if (this.camera.fov !== targetFov) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
  }

  addLookDelta(dx: number, dy: number): void {
    if (!this.active) return;
    const sensitivity = this.motionSicknessMode ? 0.003 : 0.0042;
    this.yaw -= dx * sensitivity;
    this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch - dy * sensitivity));
  }

  toggleFlashlight(inventory: InventoryManager): { ok: boolean; reason?: string } {
    if (!inventory.canUseFlashlight()) {
      this.flashlightOn = false;
      return {
        ok: false,
        reason: 'メインハンドにアイテムを持っているため懐中電灯は使えません（手を空にするか、ぬいぐるみにライトを装着してください）',
      };
    }
    if (inventory.flashlightSeconds <= 0) {
      this.flashlightOn = false;
      return {
        ok: false,
        reason: '懐中電灯の電池切れです！電池を使って満タンにしてください。',
      };
    }
    this.flashlightOn = !this.flashlightOn;
    return { ok: true };
  }

  applyConsumable(opts: {
    sanity?: number;
    stamina?: number;
    speedBoost?: number;
    speedDuration?: number;
    isJuice?: boolean;
    invincibleSeconds?: number;
    jumpBoostDuration?: number;
    sanityShieldDuration?: number;
  }): void {
    if (opts.sanity) {
      this.sanity = Math.min(100, this.sanity + opts.sanity);
    }
    if (opts.stamina) {
      this.stamina = Math.min(100, this.stamina + opts.stamina);
      if (this.stamina >= 100) {
        this.staminaExhausted = false;
      }
    }
    if (opts.speedBoost && opts.speedDuration) {
      this.speedBoost = Math.max(this.speedBoost, opts.speedBoost);
      this.speedBoostTimer = Math.max(this.speedBoostTimer, opts.speedDuration);
    }
    if (opts.isJuice) {
      this.juiceEffectTimer = Math.max(this.juiceEffectTimer, opts.speedDuration ?? 22);
    }
    if (opts.invincibleSeconds) {
      this.invincibleTimer = Math.max(this.invincibleTimer, opts.invincibleSeconds);
    }
    if (opts.jumpBoostDuration) {
      this.jumpBoostTimer = Math.max(this.jumpBoostTimer, opts.jumpBoostDuration);
    }
    if (opts.sanityShieldDuration) {
      this.sanityShieldTimer = Math.max(this.sanityShieldTimer, opts.sanityShieldDuration);
    }
  }

  update(
    dt: number,
    levels: LevelManager,
    inventory: InventoryManager,
    sanityDrainPerSec: number,
    isChasedByEnemy = false,
  ): void {
    this.chasedInfiniteStamina = isChasedByEnemy;

    if (this.invincibleTimer > 0) {
      this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
    }

    if (this.speedBoostTimer > 0) {
      this.speedBoostTimer = Math.max(0, this.speedBoostTimer - dt);
      if (this.speedBoostTimer <= 0) {
        this.speedBoost = 0;
      }
    }
    if (this.juiceEffectTimer > 0) {
      this.juiceEffectTimer = Math.max(0, this.juiceEffectTimer - dt);
    }
    if (this.jumpBoostTimer > 0) {
      this.jumpBoostTimer = Math.max(0, this.jumpBoostTimer - dt);
    }
    if (this.sanityShieldTimer > 0) {
      this.sanityShieldTimer = Math.max(0, this.sanityShieldTimer - dt);
    }

    // モーター内蔵ぬいぐるみ稼働中はタイマー消費（メインハンド・サブハンドどちらでも有効！）
    const heldTypes = [inventory.mainHand?.typeId ?? null, inventory.subHand?.typeId ?? null];
    for (const motorType of ['dolphin_plush', 'lion_plush', 'crocodile_plush', 'bird_plush'] as const) {
      if (heldTypes.includes(motorType) && inventory.getPlushChargeSeconds(motorType) > 0 && this.active) {
        inventory.consumePlushCharge(motorType, dt);
      }
    }

    if (!inventory.canUseFlashlight() || inventory.flashlightSeconds <= 0) {
      this.flashlightOn = false;
    }

    if (this.flashlightOn && this.active) {
      inventory.consumeFlashlight(dt);
      this.flashlightSaveAccum += dt;
      if (this.flashlightSaveAccum >= 5) {
        this.flashlightSaveAccum = 0;
        inventory.save();
      }
    }

    this.flashlight.intensity = this.flashlightOn ? (levels.isDarkPhysicsLevel() ? 24 : 9.5) : 0;

    if (!this.active) {
      this.syncCamera();
      return;
    }

    if (this.isDowned) {
      this.jumpOffset = 0;
      this.verticalVelocity = 0;
      this.isGrounded = true;
      // 地面にうずくまっている状態：目線を低く下げ、少しずつ這うように移動できる（敵には襲われない）
      let dFwd = 0;
      let dRight = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dFwd += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dFwd -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dRight += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dRight -= 1;
      dFwd += -this.touchMoveY;
      dRight += this.touchMoveX;
      const dLen = Math.hypot(dFwd, dRight);
      if (dLen > 0.08) {
        if (dLen > 1) {
          dFwd /= dLen;
          dRight /= dLen;
        }
        const crawlSpeed = 1.25; // 通常の約1/3のゆっくり移動
        const sinY = Math.sin(this.yaw);
        const cosY = Math.cos(this.yaw);
        const mx = (-sinY * dFwd + cosY * dRight) * crawlSpeed * dt;
        const mz = (-cosY * dFwd - sinY * dRight) * crawlSpeed * dt;
        this.position.x += mx;
        this.position.z += mz;
        levels.resolveCollision(this.position, 0.45);
      }

      const floorBase = levels.isLevel1MultiStoryParking
        ? Math.max(0, Math.round((this.position.y - 1.0) / 4.2)) * 4.2
        : 0;
      const crawlBob = dLen > 0.1 && !this.motionSicknessMode ? Math.sin(performance.now() * 0.008) * 0.035 : 0;
      const crouchY = floorBase + 0.58 + crawlBob;
      this.position.y += (crouchY - this.position.y) * Math.min(1, dt * 8);
      this.sprinting = false;
      this.sprintingIntoWallTimer = 0;
      this.syncCamera();
      return;
    }

    let inputForward = 0;
    let inputRight = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputForward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputForward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputRight -= 1;

    inputForward += -this.touchMoveY;
    inputRight += this.touchMoveX;

    const len = Math.hypot(inputForward, inputRight);
    if (len > 1) {
      inputForward /= len;
      inputRight /= len;
    }

    const wantsSprint =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint) && len > 0.1;

    const juiceActive = this.juiceEffectTimer > 0;
    const dogItem = inventory.getEquippedPlushByType('dog_plush');
    const catItem = inventory.getEquippedPlushByType('cat_plush');
    const holdingDog = Boolean(dogItem);
    const holdingCat = Boolean(catItem);
    // ねこのぬいぐるみ：スタミナ消費が通常の3倍（54/s）で、歩いているだけでも減る！（メイン・サブどちらでも発動）
    const staminaDrainRate = holdingCat ? 54 : holdingDog ? (dogItem?.isMiniPlush ? 15 : 12) : 18;
    const staminaRegenRate = holdingDog ? (dogItem?.isMiniPlush ? 20 : 26) : 13;

    // 1. 敵に襲われている時はスタミナ無限
    // 2. ジュース効果中はスタミナが減らない＆回復中でもジュースの速さを出せる！
    // 3. スタミナが切れたら満タン(100)になるまで歩きになる
    if (isChasedByEnemy) {
      this.stamina = 100;
      this.staminaExhausted = false;
      this.sprinting = wantsSprint;
    } else if (juiceActive) {
      // ジュース効果中：速度UP＆スタミナが無限！
      this.stamina = 100;
      this.staminaExhausted = false;
      this.sprinting = wantsSprint;
    } else if (this.staminaExhausted) {
      this.sprinting = false;
      this.stamina = Math.min(100, this.stamina + staminaRegenRate * dt);
      if (this.stamina >= 100) {
        this.stamina = 100;
        this.staminaExhausted = false;
      }
    } else if ((wantsSprint || (holdingCat && len > 0.1)) && this.stamina > 0) {
      this.sprinting = wantsSprint;
      this.stamina = Math.max(0, this.stamina - staminaDrainRate * dt);
      if (this.stamina <= 0) {
        this.stamina = 0;
        this.sprinting = false;
        this.staminaExhausted = true;
      }
    } else {
      this.sprinting = false;
      this.stamina = Math.min(100, this.stamina + staminaRegenRate * dt);
    }

    // Sanity drain or recovery (正気度の減りを約1/3に緩和し、ライト点灯中はさらに抑える。シチュー等の保護中は減らない)
    if (sanityDrainPerSec < 0) {
      this.sanity = Math.min(100, this.sanity - sanityDrainPerSec * dt);
    } else if (this.sanityShieldTimer <= 0) {
      const sanityFactor = this.flashlightOn ? 0.2 : 0.35;
      this.sanity = Math.max(0, this.sanity - sanityDrainPerSec * sanityFactor * dt);
    }

    const isWaterLevel =
      levels.levelId === 'level-7' ||
      levels.levelId === 'level-37' ||
      levels.levelId === 'level-66' ||
      levels.levelId === 'level-797';
    const dolphinItem = inventory.getEquippedPlushByType('dolphin_plush');
    const dolphinActive =
      Boolean(dolphinItem) && inventory.getPlushChargeSeconds('dolphin_plush') > 0;

    let plushSpeedBonus = 0;
    if (dolphinActive) {
      const dolphinScale = dolphinItem?.isMiniPlush ? 0.5 : 1.0;
      plushSpeedBonus += (isWaterLevel ? 0.65 : 0.15) * dolphinScale;
    }

    const inBoat = Boolean(levels.level7?.inBoat);
    const waterPenalty = isWaterLevel && !dolphinActive && !inBoat ? 0.8 : 1.0;
    const boatBonus = inBoat ? 1.55 : 1.0;
    const sanitySpeedPenalty = this.sanity < 20 ? 0.85 : 1.0;
    const baseSpeed = this.sprinting ? 5.8 : juiceActive ? 5.2 : 3.6;
    // ねこのぬいぐるみ：通常はジュース速度の3倍／小さいぬいは効果半減（1.5倍）（メイン・サブどちらでも発動！）
    const catMultiplier =
      holdingCat && !this.staminaExhausted ? (catItem?.isMiniPlush ? 1.5 : 3.0) : 1.0;
    const effectiveBase = holdingCat && !this.staminaExhausted ? 5.2 * 1.45 : baseSpeed;
    const speed =
      effectiveBase *
      catMultiplier *
      (1 + this.speedBoost + plushSpeedBonus) *
      sanitySpeedPenalty *
      waterPenalty *
      boatBonus;

    if (len > 0.01) {
      const forwardX = -Math.sin(this.yaw);
      const forwardZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);

      const moveX = (forwardX * inputForward + rightX * inputRight) * speed * dt;
      const moveZ = (forwardZ * inputForward + rightZ * inputRight) * speed * dt;
      const beforeX = this.position.x + moveX;
      const beforeZ = this.position.z + moveZ;

      // 高速移動（ねこぬい等）でも壁を絶対に貫通しないよう、0.16m刻みのサブステップ衝突判定を行う！
      // ジャンプ中の高さオフセットを一時的に除いて床・スロープ判定を行い、終了後に戻す
      const savedJumpOffset = this.jumpOffset;
      this.position.y -= savedJumpOffset;
      const totalDist = Math.hypot(moveX, moveZ);
      const subSteps = Math.max(1, Math.min(40, Math.ceil(totalDist / 0.16)));
      const stepX = moveX / subSteps;
      const stepZ = moveZ / subSteps;
      for (let s = 0; s < subSteps; s++) {
        this.position.x += stepX;
        this.position.z += stepZ;
        levels.resolveCollision(this.position, 0.48);
      }
      this.position.y += savedJumpOffset;

      const blockedDist = Math.hypot(this.position.x - beforeX, this.position.z - beforeZ);
      if (this.sprinting && blockedDist > 0.015) {
        this.sprintingIntoWallTimer += dt;
      } else {
        this.sprintingIntoWallTimer = Math.max(0, this.sprintingIntoWallTimer - dt * 2);
      }
    } else {
      this.sprintingIntoWallTimer = 0;
    }

    // ジャンプ物理（重力・最高到達点クランプ・着地）
    if (!this.isGrounded || this.jumpOffset > 0 || this.verticalVelocity > 0) {
      const prevOffset = this.jumpOffset;
      const gravity = this.jumpBoostTimer > 0 ? 13.5 : 16.0;
      const maxJumpH = this.jumpBoostTimer > 0 ? 1.55 : 1.15;
      this.verticalVelocity -= gravity * dt;
      this.jumpOffset += this.verticalVelocity * dt;
      if (this.jumpOffset > maxJumpH) {
        this.jumpOffset = maxJumpH;
        if (this.verticalVelocity > 0) this.verticalVelocity = 0;
      }
      if (this.jumpOffset <= 0) {
        this.jumpOffset = 0;
        this.verticalVelocity = 0;
        this.isGrounded = true;
      }
      this.position.y += this.jumpOffset - prevOffset;
    }

    if (levels.poolBasins.length > 0 && !levels.level7) {
      this.inPool = levels.isPositionInPool(this.position);
      this.poolBobTime += dt;
      const bob = this.motionSicknessMode ? 0 : Math.sin(this.poolBobTime * 3.2) * 0.045;
      const targetY = (this.inPool ? 1.04 + bob : 1.6) + this.jumpOffset;
      this.position.y += (targetY - this.position.y) * Math.min(1, dt * 8);
    } else {
      this.inPool = false;
      if (levels.level7) {
        const targetY =
          (levels.level7.submerged ? -3.2 : levels.level7.inBoat ? 1.75 : 1.45) + this.jumpOffset;
        if (Math.abs(this.position.y - targetY) > 0.001) {
          this.position.y += (targetY - this.position.y) * Math.min(1, dt * 10);
          if (Math.abs(this.position.y - targetY) <= 0.002) {
            this.position.y = targetY;
          }
        }
      } else if (levels.isLevel1MultiStoryParking) {
        if (this.position.y - this.jumpOffset < 1.05) {
          const targetY = 1.6 + this.jumpOffset;
          this.position.y += (targetY - this.position.y) * Math.min(1, dt * 10);
          if (Math.abs(this.position.y - targetY) <= 0.002) {
            this.position.y = targetY;
          }
        }
      } else {
        const targetY = 1.6 + this.jumpOffset;
        if (Math.abs(this.position.y - targetY) > 0.001) {
          this.position.y += (targetY - this.position.y) * Math.min(1, dt * 10);
          if (Math.abs(this.position.y - targetY) <= 0.002) {
            this.position.y = targetY;
          }
        }
      }
    }

    this.syncCamera();
  }

  private syncCamera(): void {
    this.camera.position.copy(this.position);
    this.camera.up.set(0, 1, 0);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.z = 0;

    const forward = new THREE.Vector3(0, 0, -1).applyEuler(this.camera.rotation);
    this.flashlight.position.copy(this.camera.position);
    this.flashlightTarget.position.copy(this.camera.position).addScaledVector(forward, 10);
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!this.active) return;
    this.keys.add(e.code);
    if (e.code === 'Space') {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
        this.triggerJump();
      }
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private readonly onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.domElement;
  };

  private readonly onMouseDown = (e: MouseEvent): void => {
    if (!this.active || e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      target.closest(
        'button, input, textarea, select, .joystick-base, .hud-quick-bar, .hud-top-right, .hud-top-left, .hud-bottom-left, .hud-bottom-right, .hud-minimap-wrap, .modal-card, .result-card, .modal-overlay:not(.hidden)',
      )
    ) {
      return;
    }
    this.mouseDragging = true;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
  };

  private readonly onMouseUp = (): void => {
    this.mouseDragging = false;
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    if (!this.active) return;
    if (this.pointerLocked) {
      this.addLookDelta(e.movementX, e.movementY);
    } else if (this.mouseDragging) {
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.addLookDelta(dx * 1.4, dy * 1.4);
    }
  };

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('blur', this.onMouseUp);
  }
}
