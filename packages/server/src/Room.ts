import {
  MAX_PLAYERS_PER_ROOM,
  SERVER_TICK_RATE,
  type LevelId,
  type PlayerState,
  type ServerMessage,
  type Vec3,
} from '@backrooms/shared';
import { WebSocket } from 'ws';

interface RoomClient {
  socket: WebSocket;
  state: PlayerState;
}

export class Room {
  readonly id: string;
  readonly levelId: LevelId = 'level-0';
  private readonly clients = new Map<string, RoomClient>();
  private tickTimer: ReturnType<typeof setInterval> | null = null;

  constructor(id: string) {
    this.id = id;
  }

  get size(): number {
    return this.clients.size;
  }

  isEmpty(): boolean {
    return this.clients.size === 0;
  }

  addPlayer(socket: WebSocket, playerId: string, playerName: string): boolean {
    if (this.clients.size >= MAX_PLAYERS_PER_ROOM) {
      this.send(socket, { type: 'error', message: 'Room is full.' });
      return false;
    }

    const state: PlayerState = {
      id: playerId,
      name: playerName,
      position: { x: 4, y: 1.6, z: 4 },
      rotationY: 0,
      levelKey: 'menu',
    };

    this.clients.set(playerId, { socket, state });

    this.send(socket, {
      type: 'welcome',
      playerId,
      roomId: this.id,
      levelId: this.levelId,
      players: this.getPlayerStates(),
    });

    this.broadcast({ type: 'player_joined', player: state }, playerId);
    this.ensureTickLoop();
    return true;
  }

  removePlayer(playerId: string): void {
    if (!this.clients.delete(playerId)) {
      return;
    }

    this.broadcast({ type: 'player_left', playerId });

    if (this.clients.size === 0) {
      this.stopTickLoop();
    }
  }

  updatePlayerState(
    playerId: string,
    position: Vec3,
    rotationY: number,
    levelKey?: string,
  ): void {
    const client = this.clients.get(playerId);
    if (!client) {
      return;
    }

    client.state.position = position;
    client.state.rotationY = rotationY;
    if (typeof levelKey === 'string') {
      client.state.levelKey = levelKey;
    }
  }

  getPlayerStates(): PlayerState[] {
    return Array.from(this.clients.values(), (client) => client.state);
  }

  broadcast(message: ServerMessage, excludePlayerId?: string): void {
    const payload = JSON.stringify(message);

    for (const [id, client] of this.clients) {
      if (id === excludePlayerId) {
        continue;
      }
      if (client.socket.readyState === WebSocket.OPEN) {
        client.socket.send(payload);
      }
    }
  }

  dispose(): void {
    this.stopTickLoop();
    this.clients.clear();
  }

  private ensureTickLoop(): void {
    if (this.tickTimer !== null) {
      return;
    }

    const intervalMs = Math.round(1000 / SERVER_TICK_RATE);
    this.tickTimer = setInterval(() => {
      this.tick();
    }, intervalMs);
  }

  private stopTickLoop(): void {
    if (this.tickTimer === null) {
      return;
    }

    clearInterval(this.tickTimer);
    this.tickTimer = null;
  }

  private tick(): void {
    if (this.clients.size === 0) {
      return;
    }

    this.broadcast({
      type: 'state_snapshot',
      players: this.getPlayerStates(),
    });
  }

  private send(socket: WebSocket, message: ServerMessage): void {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(message));
    }
  }
}
