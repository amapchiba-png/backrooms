import type { PlayerState } from '@backrooms/shared';
import * as THREE from 'three';

interface AvatarRig {
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  labelSprite: THREE.Sprite;
  labelCanvas: HTMLCanvasElement;
  labelTex: THREE.CanvasTexture;
}

interface RemoteAvatar {
  id: string;
  name: string;
  levelId: string;
  group: THREE.Group;
  rig: AvatarRig;
  targetPos: THREE.Vector3;
  prevPos: THREE.Vector3;
  targetYaw: number;
  lastSeen: number;
  isDowned: boolean;
  lastRenderedDowned: boolean;
  walkPhase: number;
}

interface LocalBroadcastPacket {
  type: 'presence';
  id: string;
  name: string;
  roomId: string;
  levelId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  isDowned?: boolean;
}

const JACKET_COLORS = [0x2563eb, 0x0f766e, 0xd97706, 0x7c3aed, 0xbe123c, 0x334155, 0x15803d];
const HAIR_COLORS = [0x1c1917, 0x451a03, 0x713f12, 0x292524, 0x3f2e21];

export class RemotePlayerManager {
  readonly root = new THREE.Group();
  readonly localId = `p_${Math.random().toString(36).slice(2, 9)}`;

  private readonly avatars = new Map<string, RemoteAvatar>();
  private readonly explicitDownedIds = new Set<string>();
  private readonly channel: BroadcastChannel | null;
  private currentRoomId = 'default';
  private currentLevelId = 'level-0';
  private broadcastAccum = 0;

  constructor(scene: THREE.Scene) {
    this.root.name = 'remote-players';
    scene.add(this.root);

    this.channel =
      typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('backrooms_online_room') : null;
    if (this.channel) {
      this.channel.onmessage = (event) => {
        const pkt = event.data as LocalBroadcastPacket;
        if (!pkt || pkt.type !== 'presence' || pkt.id === this.localId) return;
        if (pkt.roomId !== this.currentRoomId) return;
        this.upsertAvatar(pkt.id, pkt.name, pkt.levelId, pkt.x, pkt.y, pkt.z, pkt.yaw, pkt.isDowned);
      };
    }
  }

  setContext(roomId: string, levelId: string): void {
    this.currentRoomId = roomId;
    this.currentLevelId = levelId;
    for (const av of this.avatars.values()) {
      av.group.visible = levelId !== 'menu' && av.levelId === levelId;
    }
  }

  setPlayerDowned(id: string, downed: boolean): void {
    if (downed) {
      this.explicitDownedIds.add(id);
    } else {
      this.explicitDownedIds.delete(id);
    }
    const av = this.avatars.get(id);
    if (av) {
      av.isDowned = downed;
    }
  }

  syncFromServerSnapshot(players: PlayerState[], myServerId: string | null): void {
    const activeIds = new Set<string>();
    for (const p of players) {
      if (myServerId && p.id === myServerId) continue;
      activeIds.add(p.id);
      // サーバー同期のカメラ高さ (y が床+0.58付近) または player_downed イベントからうずくまり状態を自動検知！
      const fracY = ((p.position.y % 4.2) + 4.2) % 4.2;
      const inferredDowned = fracY > 0.25 && fracY < 1.02;
      const isDowned = this.explicitDownedIds.has(p.id) || inferredDowned;
      this.upsertAvatar(
        p.id,
        p.name,
        p.levelKey ?? 'menu',
        p.position.x,
        p.position.y,
        p.position.z,
        p.rotationY,
        isDowned,
      );
    }
    // Remove server avatars that actually left the room (keep BroadcastChannel local peers)
    for (const [id, av] of this.avatars) {
      if (!id.startsWith('p_') && !activeIds.has(id)) {
        this.root.remove(av.group);
        this.avatars.delete(id);
      }
    }
  }

  removePlayer(id: string): void {
    const av = this.avatars.get(id);
    if (!av) return;
    this.root.remove(av.group);
    this.avatars.delete(id);
    this.explicitDownedIds.delete(id);
  }

  update(
    dt: number,
    playerName: string,
    pos: THREE.Vector3,
    yaw: number,
    localIsDowned = false,
  ): number {
    this.broadcastAccum += dt;
    if (this.broadcastAccum >= 0.12 && this.channel) {
      this.broadcastAccum = 0;
      const pkt: LocalBroadcastPacket = {
        type: 'presence',
        id: this.localId,
        name: playerName,
        roomId: this.currentRoomId,
        levelId: this.currentLevelId,
        x: pos.x,
        y: pos.y,
        z: pos.z,
        yaw,
        isDowned: localIsDowned,
      };
      this.channel.postMessage(pkt);
    }

    const now = performance.now();
    const lerpAlpha = Math.min(1, dt * 12);
    for (const [id, av] of this.avatars) {
      if (now - av.lastSeen > 12000) {
        this.root.remove(av.group);
        this.avatars.delete(id);
        continue;
      }
      av.prevPos.copy(av.group.position);
      if (av.group.position.distanceToSquared(av.targetPos) > 100) {
        av.group.position.copy(av.targetPos);
      } else {
        av.group.position.lerp(av.targetPos, lerpAlpha);
      }
      av.group.rotation.y = av.targetYaw;

      // 移動速度から自然な歩行・這いずりアニメーションを計算
      const moveDist = Math.hypot(
        av.group.position.x - av.prevPos.x,
        av.group.position.z - av.prevPos.z,
      );
      const speed = dt > 0.001 ? moveDist / dt : 0;
      if (speed > 0.15) {
        av.walkPhase += dt * Math.min(12, 4.5 + speed * 1.4);
      }
      this.animateAvatar(av, dt, speed);
    }

    return this.avatars.size;
  }

  getOnlineNames(): string[] {
    return Array.from(this.avatars.values(), (a) => a.name);
  }

  private upsertAvatar(
    id: string,
    name: string,
    levelId: string,
    x: number,
    y: number,
    z: number,
    yaw: number,
    isDowned?: boolean,
  ): void {
    const safeX = Number.isFinite(x) ? x : 4;
    const downed = isDowned ?? this.explicitDownedIds.has(id);
    // 立ち状態はカメラ高さ 1.6m、うずくまり状態は 0.58m なので足元の床高さを正確に復元
    const eyeOffset = downed ? 0.58 : 1.6;
    const safeY = Number.isFinite(y) ? Math.max(0, y - eyeOffset) : 0;
    const safeZ = Number.isFinite(z) ? z : 4;
    const safeYaw = Number.isFinite(yaw) ? yaw : 0;

    let av = this.avatars.get(id);
    if (!av) {
      const { group, rig } = this.buildRealisticHumanAvatar(name);
      group.position.set(safeX, safeY, safeZ);
      group.rotation.y = safeYaw;
      this.root.add(group);
      av = {
        id,
        name,
        levelId,
        group,
        rig,
        targetPos: new THREE.Vector3(safeX, safeY, safeZ),
        prevPos: new THREE.Vector3(safeX, safeY, safeZ),
        targetYaw: safeYaw,
        lastSeen: performance.now(),
        isDowned: downed,
        lastRenderedDowned: false,
        walkPhase: 0,
      };
      this.avatars.set(id, av);
    }
    av.levelId = levelId;
    av.lastSeen = performance.now();
    av.isDowned = downed;
    av.group.visible = this.currentLevelId !== 'menu' && levelId === this.currentLevelId;
    av.targetPos.set(safeX, safeY, safeZ);
    av.targetYaw = safeYaw;
  }

  private animateAvatar(av: RemoteAvatar, dt: number, speed: number): void {
    const r = av.rig;
    const blend = Math.min(1, dt * 10);

    // ネームプレートを「うずくまり中」表示へ自動切替
    if (av.isDowned !== av.lastRenderedDowned) {
      av.lastRenderedDowned = av.isDowned;
      this.redrawNameplate(r.labelCanvas, r.labelTex, av.name, av.isDowned);
    }

    if (av.isDowned) {
      // リアルに地面へうずくまり、膝を抱えて小さく丸まる姿勢（移動中はゆっくり這う揺れ）
      const crawlSwing = speed > 0.12 ? Math.sin(av.walkPhase) * 0.28 : 0;
      r.bodyPivot.position.y += (0.42 - r.bodyPivot.position.y) * blend;
      r.bodyPivot.rotation.x += (0.72 - r.bodyPivot.rotation.x) * blend;
      r.headGroup.rotation.x += (0.35 - r.headGroup.rotation.x) * blend;

      r.leftArm.rotation.x += (-1.25 + crawlSwing - r.leftArm.rotation.x) * blend;
      r.rightArm.rotation.x += (-1.25 - crawlSwing - r.rightArm.rotation.x) * blend;
      r.leftForearm.rotation.x += (-0.85 - r.leftForearm.rotation.x) * blend;
      r.rightForearm.rotation.x += (-0.85 - r.rightForearm.rotation.x) * blend;

      r.leftLeg.rotation.x += (-1.35 + crawlSwing * 0.5 - r.leftLeg.rotation.x) * blend;
      r.rightLeg.rotation.x += (-1.35 - crawlSwing * 0.5 - r.rightLeg.rotation.x) * blend;
      r.leftShin.rotation.x += (2.15 - r.leftShin.rotation.x) * blend;
      r.rightShin.rotation.x += (2.15 - r.rightShin.rotation.x) * blend;

      r.labelSprite.position.y += (1.35 - r.labelSprite.position.y) * blend;
    } else {
      // 自然な二足歩行＆アイドル呼吸姿勢
      const swing = speed > 0.15 ? Math.sin(av.walkPhase) * Math.min(0.68, 0.25 + speed * 0.08) : 0;
      const bob = speed > 0.15 ? Math.abs(Math.cos(av.walkPhase)) * 0.045 : 0;

      r.bodyPivot.position.y += (0.86 + bob - r.bodyPivot.position.y) * blend;
      r.bodyPivot.rotation.x += (0 - r.bodyPivot.rotation.x) * blend;
      r.headGroup.rotation.x += (0 - r.headGroup.rotation.x) * blend;

      r.leftArm.rotation.x += (swing * 0.85 - r.leftArm.rotation.x) * blend;
      r.rightArm.rotation.x += (-swing * 0.85 - r.rightArm.rotation.x) * blend;
      r.leftForearm.rotation.x += (-Math.max(0, -swing) * 0.55 - 0.12 - r.leftForearm.rotation.x) * blend;
      r.rightForearm.rotation.x += (-Math.max(0, swing) * 0.55 - 0.12 - r.rightForearm.rotation.x) * blend;

      r.leftLeg.rotation.x += (-swing - r.leftLeg.rotation.x) * blend;
      r.rightLeg.rotation.x += (swing - r.rightLeg.rotation.x) * blend;
      r.leftShin.rotation.x += (Math.max(0, swing) * 0.72 - r.leftShin.rotation.x) * blend;
      r.rightShin.rotation.x += (Math.max(0, -swing) * 0.72 - r.rightShin.rotation.x) * blend;

      r.labelSprite.position.y += (2.22 - r.labelSprite.position.y) * blend;
    }
  }

  private redrawNameplate(
    canvas: HTMLCanvasElement,
    tex: THREE.CanvasTexture,
    name: string,
    isDowned: boolean,
  ): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = isDowned ? 'rgba(120, 32, 12, 0.92)' : 'rgba(15, 23, 42, 0.86)';
    ctx.fillRect(6, 6, 308, 68);
    ctx.strokeStyle = isDowned ? '#facc15' : '#38bdf8';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(6, 6, 308, 68);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (isDowned) {
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 21px sans-serif';
      ctx.fillText(`🩹 ${(name || 'Wanderer').slice(0, 12)}`, 160, 27);
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 17px sans-serif';
      ctx.fillText('うずくまり中（蘇生できます）', 160, 54);
    } else {
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText((name || 'Wanderer').slice(0, 14), 160, 40);
    }
    tex.needsUpdate = true;
  }

  private buildRealisticHumanAvatar(name: string): { group: THREE.Group; rig: AvatarRig } {
    const group = new THREE.Group();
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.68 });
    const hairMat = new THREE.MeshStandardMaterial({
      color: HAIR_COLORS[hash % HAIR_COLORS.length],
      roughness: 0.85,
    });
    const jacketMat = new THREE.MeshStandardMaterial({
      color: JACKET_COLORS[hash % JACKET_COLORS.length],
      roughness: 0.72,
    });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.65 });
    const packMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 0.86; // 腰の高さ
    group.add(bodyPivot);

    // 胴体（ジャケット＋シャツ襟＋腰ベルト＋背中のバックパック）
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), jacketMat);
    torso.position.y = 0.28;
    bodyPivot.add(torso);

    const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.52, 0.25), shirtMat);
    chestStripe.position.set(0, 0.28, -0.005);
    bodyPivot.add(chestStripe);

    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.22), pantsMat);
    pelvis.position.y = -0.04;
    bodyPivot.add(pelvis);

    const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.16), packMat);
    backpack.position.set(0, 0.3, 0.19);
    bodyPivot.add(backpack);

    // 首＋リアルな頭部（髪・耳・目・眉）
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.12, 10), skinMat);
    neck.position.y = 0.61;
    bodyPivot.add(neck);

    const headGroup = new THREE.Group();
    headGroup.position.y = 0.66;
    bodyPivot.add(headGroup);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), skinMat);
    head.position.y = 0.12;
    head.scale.set(0.95, 1.06, 0.98);
    headGroup.add(head);

    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.155, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairMat,
    );
    hairCap.position.set(0, 0.135, 0.015);
    headGroup.add(hairCap);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), skinMat);
      ear.position.set(side * 0.138, 0.11, 0);
      headGroup.add(ear);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), eyeMat);
      eye.position.set(side * 0.052, 0.125, -0.128);
      headGroup.add(eye);
    }

    // 関節付きの腕（肩→上腕→肘→前腕→手）
    const makeArm = (side: -1 | 1) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.27, 0.52, 0);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.05, 0.29, 10), jacketMat);
      upper.position.y = -0.14;
      shoulder.add(upper);

      const elbow = new THREE.Group();
      elbow.position.y = -0.28;
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.04, 0.26, 10), jacketMat);
      fore.position.y = -0.13;
      elbow.add(fore);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), skinMat);
      hand.position.y = -0.27;
      elbow.add(hand);

      shoulder.add(elbow);
      bodyPivot.add(shoulder);
      return { shoulder, elbow };
    };
    const lArm = makeArm(-1);
    const rArm = makeArm(1);

    // 関節付きの脚（股関節→太もも→膝→すね→靴）
    const makeLeg = (side: -1 | 1) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.11, -0.06, 0);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.064, 0.4, 10), pantsMat);
      thigh.position.y = -0.2;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.y = -0.4;
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.048, 0.38, 10), pantsMat);
      shin.position.y = -0.19;
      knee.add(shin);

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.22), shoeMat);
      shoe.position.set(0, -0.39, -0.04);
      knee.add(shoe);

      hip.add(knee);
      bodyPivot.add(hip);
      return { hip, knee };
    };
    const lLeg = makeLeg(-1);
    const rLeg = makeLeg(1);

    // ネームプレート（うずくまり時は赤黄バッジに自動更新）
    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 320;
    labelCanvas.height = 80;
    const labelTex = new THREE.CanvasTexture(labelCanvas);
    labelTex.colorSpace = THREE.SRGBColorSpace;
    this.redrawNameplate(labelCanvas, labelTex, name, false);

    const labelSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: labelTex, transparent: true, depthTest: false }),
    );
    labelSprite.scale.set(1.85, 0.46, 1);
    labelSprite.position.y = 2.22;
    group.add(labelSprite);

    return {
      group,
      rig: {
        bodyPivot,
        headGroup,
        leftArm: lArm.shoulder,
        rightArm: rArm.shoulder,
        leftForearm: lArm.elbow,
        rightForearm: rArm.elbow,
        leftLeg: lLeg.hip,
        rightLeg: rLeg.hip,
        leftShin: lLeg.knee,
        rightShin: rLeg.knee,
        labelSprite,
        labelCanvas,
        labelTex,
      },
    };
  }

  clear(): void {
    for (const av of this.avatars.values()) {
      this.root.remove(av.group);
    }
    this.avatars.clear();
    this.explicitDownedIds.clear();
  }
}
