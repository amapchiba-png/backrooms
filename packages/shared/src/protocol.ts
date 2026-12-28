import type { LevelId } from './constants.js';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PlayerState {
  id: string;
  name: string;
  position: Vec3;
  rotationY: number;
  levelKey?: string;
}

export interface SyncedEnemyState {
  id: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  state: 'wander' | 'chase';
}

export type ClientMessage =
  | { type: 'join'; roomId: string; playerName: string }
  | { type: 'state'; position: Vec3; rotationY: number; levelKey?: string }
  | { type: 'ping'; timestamp: number }
  | { type: 'transceiver'; mode: 'direct' | 'group'; target: string; sender: string; text: string }
  | {
      type: 'voice_chunk';
      mode: 'direct' | 'group';
      target: string;
      sender: string;
      sampleRate: number;
      pcm16Base64: string;
    }
  | {
      type: 'enemy_sync';
      levelKey: string;
      enemies: SyncedEnemyState[];
    }
  | {
      type: 'pickup_sync';
      levelKey: string;
      action: 'remove' | 'drop';
      pickupId?: string;
      typeId?: string;
      x?: number;
      y?: number;
      z?: number;
    };

export type ServerMessage =
  | {
      type: 'welcome';
      playerId: string;
      roomId: string;
      levelId: LevelId;
      players: PlayerState[];
    }
  | { type: 'player_joined'; player: PlayerState }
  | { type: 'player_left'; playerId: string }
  | { type: 'state_snapshot'; players: PlayerState[] }
  | { type: 'pong'; timestamp: number; serverTime: number }
  | { type: 'transceiver_msg'; mode: 'direct' | 'group'; target: string; sender: string; text: string }
  | {
      type: 'voice_chunk';
      mode: 'direct' | 'group';
      target: string;
      sender: string;
      sampleRate: number;
      pcm16Base64: string;
    }
  | {
      type: 'enemy_sync';
      levelKey: string;
      enemies: SyncedEnemyState[];
    }
  | {
      type: 'pickup_sync';
      levelKey: string;
      action: 'remove' | 'drop';
      pickupId?: string;
      typeId?: string;
      x?: number;
      y?: number;
      z?: number;
    }
  | { type: 'error'; message: string };
