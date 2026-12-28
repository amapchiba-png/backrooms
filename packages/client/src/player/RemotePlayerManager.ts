import type { PlayerState } from '@backrooms/shared';
import * as THREE from 'three';

interface RemoteAvatar {
  id: string;
  name: string;
  levelId: string;
  group: THREE.Group;
  targetPos: THREE.Vector3;
  targetYaw: number;
  lastSeen: number;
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
}

export class RemotePlayerManager {
  readonly root = new THREE.Group();
  readonly localId = `p_${Math.random().toString(36).slice(2, 9)}`;

  private readonly avatars = new Map<string, RemoteAvatar>();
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
        this.upsertAvatar(pkt.id, pkt.name, pkt.levelId, pkt.x, pkt.y, pkt.z, pkt.yaw);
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

  syncFromServerSnapshot(players: PlayerState[], myServerId: string | null): void {
    const activeIds = new Set<string>();
    for (const p of players) {
      if (myServerId && p.id === myServerId) continue;
      activeIds.add(p.id);
      this.upsertAvatar(
        p.id,
        p.name,
        p.levelKey ?? 'menu',
        p.position.x,
        p.position.y,
        p.position.z,
        p.rotationY,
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
  }

  update(
    dt: number,
    playerName: string,
    pos: THREE.Vector3,
    yaw: number,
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
      // Smoothly interpolate toward latest network position so moving players never stutter or vanish
      if (av.group.position.distanceToSquared(av.targetPos) > 100) {
        av.group.position.copy(av.targetPos);
      } else {
        av.group.position.lerp(av.targetPos, lerpAlpha);
      }
      av.group.rotation.y = av.targetYaw;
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
  ): void {
    const safeX = Number.isFinite(x) ? x : 4;
    const safeY = Number.isFinite(y) ? Math.max(0, y - 1.6) : 0;
    const safeZ = Number.isFinite(z) ? z : 4;
    const safeYaw = Number.isFinite(yaw) ? yaw : 0;

    let av = this.avatars.get(id);
    if (!av) {
      const group = this.buildAvatarMesh(name);
      group.position.set(safeX, safeY, safeZ);
      group.rotation.y = safeYaw;
      this.root.add(group);
      av = {
        id,
        name,
        levelId,
        group,
        targetPos: new THREE.Vector3(safeX, safeY, safeZ),
        targetYaw: safeYaw,
        lastSeen: performance.now(),
      };
      this.avatars.set(id, av);
    }
    av.levelId = levelId;
    av.lastSeen = performance.now();
    av.group.visible = this.currentLevelId !== 'menu' && levelId === this.currentLevelId;
    av.targetPos.set(safeX, safeY, safeZ);
    av.targetYaw = safeYaw;
  }

  private buildAvatarMesh(name: string): THREE.Group {
    const group = new THREE.Group();

    const suitMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0x854d0e,
      emissiveIntensity: 0.48,
      roughness: 0.55,
    });
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.55,
      roughness: 0.2,
    });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 1.35, 10), suitMat);
    body.position.y = 0.85;
    group.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 10), suitMat);
    head.position.y = 1.75;
    group.add(head);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.1), visorMat);
    visor.position.set(0, 1.76, -0.22);
    group.add(visor);

    // Floating nameplate (cross-browser safe without roundRect for older mobile WebViews)
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(8, 8, 240, 48);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.strokeRect(8, 8, 240, 48);
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((name || 'Wanderer').slice(0, 14), 128, 34);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }),
    );
    label.scale.set(1.6, 0.4, 1);
    label.position.y = 2.4;
    group.add(label);

    return group;
  }

  clear(): void {
    for (const av of this.avatars.values()) {
      this.root.remove(av.group);
    }
    this.avatars.clear();
  }
}
