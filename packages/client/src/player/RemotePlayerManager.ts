import type { PlayerState } from '@backrooms/shared';
import * as THREE from 'three';

interface RemoteAvatar {
  id: string;
  name: string;
  levelId: string;
  group: THREE.Group;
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
      av.group.visible = av.levelId === levelId;
    }
  }

  syncFromServerSnapshot(players: PlayerState[], myServerId: string | null): void {
    for (const p of players) {
      if (myServerId && p.id === myServerId) continue;
      this.upsertAvatar(
        p.id,
        p.name,
        this.currentLevelId,
        p.position.x,
        p.position.y,
        p.position.z,
        p.rotationY,
      );
    }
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
    for (const [id, av] of this.avatars) {
      if (now - av.lastSeen > 5000) {
        this.root.remove(av.group);
        this.avatars.delete(id);
      }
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
    let av = this.avatars.get(id);
    if (!av) {
      const group = this.buildAvatarMesh(name);
      this.root.add(group);
      av = { id, name, levelId, group, lastSeen: performance.now() };
      this.avatars.set(id, av);
    }
    av.levelId = levelId;
    av.lastSeen = performance.now();
    av.group.visible = levelId === this.currentLevelId;
    av.group.position.set(x, Math.max(0, y - 1.6), z);
    av.group.rotation.y = yaw;
  }

  private buildAvatarMesh(name: string): THREE.Group {
    const group = new THREE.Group();

    const suitMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.6 });
    const visorMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 1.35, 10), suitMat);
    body.position.y = 0.85;
    group.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 10), suitMat);
    head.position.y = 1.75;
    group.add(head);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.1), visorMat);
    visor.position.set(0, 1.76, -0.22);
    group.add(visor);

    // Floating nameplate
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.roundRect(8, 8, 240, 48, 12);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name.slice(0, 14), 128, 34);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    label.scale.set(1.5, 0.38, 1);
    label.position.y = 2.35;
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
