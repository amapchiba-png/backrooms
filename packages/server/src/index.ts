import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import {
  DEFAULT_SERVER_PORT,
  type ClientMessage,
  type ServerMessage,
} from '@backrooms/shared';
import { WebSocket, WebSocketServer } from 'ws';
import { RoomManager } from './RoomManager.js';

const port = Number(process.env.PORT ?? DEFAULT_SERVER_PORT);
const roomManager = new RoomManager();
const backupStore = new Map<string, string>();

const httpServer = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok' }));
    return;
  }

  res.writeHead(404);
  res.end('Not Found');
});

const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

function send(socket: WebSocket, message: ServerMessage): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message));
  }
}

wss.on('connection', (socket) => {
  const playerId = randomUUID();
  let currentRoomId: string | null = null;

  socket.on('message', (raw) => {
    let message: ClientMessage;
    try {
      message = JSON.parse(raw.toString()) as ClientMessage;
    } catch {
      send(socket, { type: 'error', message: 'Invalid JSON payload.' });
      return;
    }

    switch (message.type) {
      case 'join': {
        if (currentRoomId) {
          roomManager.removePlayer(currentRoomId, playerId);
          currentRoomId = null;
        }

        const roomId = message.roomId.trim() || 'default';
        const playerName = message.playerName.trim() || 'Wanderer';
        const room = roomManager.getOrCreateRoom(roomId);

        if (room.addPlayer(socket, playerId, playerName)) {
          currentRoomId = roomId;
        }
        break;
      }

      case 'state': {
        if (!currentRoomId) {
          return;
        }
        const room = roomManager.getRoom(currentRoomId);
        room?.updatePlayerState(playerId, message.position, message.rotationY, message.levelKey);
        break;
      }

      case 'ping': {
        send(socket, {
          type: 'pong',
          timestamp: message.timestamp,
          serverTime: Date.now(),
        });
        break;
      }

      case 'transceiver': {
        if (!currentRoomId) return;
        const room = roomManager.getRoom(currentRoomId);
        room?.broadcast(
          {
            type: 'transceiver_msg',
            mode: message.mode,
            target: message.target,
            sender: message.sender,
            text: message.text,
          },
          playerId,
        );
        break;
      }

      case 'voice_chunk': {
        if (!currentRoomId) return;
        const room = roomManager.getRoom(currentRoomId);
        room?.broadcast(
          {
            type: 'voice_chunk',
            mode: message.mode,
            target: message.target,
            sender: message.sender,
            sampleRate: message.sampleRate,
            pcm16Base64: message.pcm16Base64,
          },
          playerId,
        );
        break;
      }

      case 'enemy_sync': {
        if (!currentRoomId) return;
        const room = roomManager.getRoom(currentRoomId);
        room?.broadcast(
          {
            type: 'enemy_sync',
            levelKey: message.levelKey,
            enemies: message.enemies,
          },
          playerId,
        );
        break;
      }

      case 'pickup_sync': {
        if (!currentRoomId) return;
        const room = roomManager.getRoom(currentRoomId);
        room?.broadcast(
          {
            type: 'pickup_sync',
            levelKey: message.levelKey,
            action: message.action,
            pickupId: message.pickupId,
            typeId: message.typeId,
            x: message.x,
            y: message.y,
            z: message.z,
          },
          playerId,
        );
        break;
      }

      case 'world_event': {
        if (!currentRoomId) return;
        const room = roomManager.getRoom(currentRoomId);
        room?.broadcast(
          {
            type: 'world_event',
            levelKey: message.levelKey,
            event: message.event,
            targetId: message.targetId,
            value: message.value,
            x: message.x,
            y: message.y,
            z: message.z,
          },
          playerId,
        );
        break;
      }

      case 'wall_sync': {
        if (!currentRoomId) return;
        const room = roomManager.getRoom(currentRoomId);
        room?.broadcast(
          {
            type: 'wall_sync',
            levelKey: message.levelKey,
            action: message.action,
            noteId: message.noteId,
            text: message.text,
            imageUrl: message.imageUrl,
            pos: message.pos,
            normal: message.normal,
          },
          playerId,
        );
        break;
      }

      case 'basket_sync': {
        if (!currentRoomId) return;
        const room = roomManager.getRoom(currentRoomId);
        room?.broadcast(
          {
            type: 'basket_sync',
            levelKey: message.levelKey,
            action: message.action,
            itemsJson: message.itemsJson,
            x: message.x,
            y: message.y,
            z: message.z,
          },
          playerId,
        );
        break;
      }

      case 'bird_mail': {
        if (!currentRoomId) return;
        const room = roomManager.getRoom(currentRoomId);
        room?.broadcast(
          {
            type: 'bird_mail',
            sender: message.sender,
            recipient: message.recipient,
            message: message.message,
            delayMs: message.delayMs,
          },
          playerId,
        );
        break;
      }

      case 'save_backup': {
        const code = message.code.trim().toUpperCase().slice(0, 32);
        if (!code || typeof message.payload !== 'string' || message.payload.length > 250000) {
          send(socket, { type: 'backup_saved', code, ok: false });
          break;
        }
        backupStore.set(code, message.payload);
        send(socket, { type: 'backup_saved', code, ok: true });
        break;
      }

      case 'load_backup': {
        const code = message.code.trim().toUpperCase().slice(0, 32);
        const payload = backupStore.get(code);
        if (!payload) {
          send(socket, {
            type: 'backup_loaded',
            code,
            ok: false,
            error: 'そのバックアップコードのデータが見つかりませんでした（オフラインコード BKSAVE1:... でも読み込み可能です）',
          });
          break;
        }
        send(socket, { type: 'backup_loaded', code, ok: true, payload });
        break;
      }

      case 'party_advance': {
        if (!currentRoomId) return;
        const room = roomManager.getRoom(currentRoomId);
        room?.broadcast(
          {
            type: 'party_advance',
            partyName: message.partyName,
            difficultyId: message.difficultyId,
            nextStepIndex: message.nextStepIndex,
            nextLevel1Stage: message.nextLevel1Stage,
            narrative: message.narrative,
            title: message.title,
          },
          playerId,
        );
        break;
      }
    }
  });

  socket.on('close', () => {
    if (currentRoomId) {
      roomManager.removePlayer(currentRoomId, playerId);
      currentRoomId = null;
    }
  });
});

httpServer.listen(port, () => {
  console.log(`[server] WebSocket server listening on ws://localhost:${port}/ws`);
});

function shutdown(): void {
  roomManager.disposeAll();
  wss.close();
  httpServer.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
