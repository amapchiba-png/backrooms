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
    }
  | {
      type: 'world_event';
      levelKey: string;
      event:
        | 'key_picked'
        | 'keyhole_inserted'
        | 'exit_unlocked'
        | 'shelter_door'
        | 'random_door_tried'
        | 'cardboard_opened'
        | 'enemy_devoured'
        | 'enemy_slowed'
        | 'hound_fled'
        | 'color_clue_found'
        | 'blackout_state'
        | 'level2_pursuer'
        | 'map_unlocked'
        | 'level7_boat'
        | 'breaker_fixed'
        | 'player_corpse'
        | 'player_downed'
        | 'player_revived';
      targetId?: string;
      value?: number | boolean;
      x?: number;
      y?: number;
      z?: number;
    }
  | {
      type: 'wall_sync';
      levelKey: string;
      action: 'add_note' | 'add_image' | 'erase_note';
      noteId: string;
      text?: string;
      imageUrl?: string;
      pos?: [number, number, number];
      normal?: [number, number, number];
    }
  | {
      type: 'basket_sync';
      levelKey: string;
      action: 'items' | 'place' | 'pickup';
      itemsJson?: string;
      x?: number;
      y?: number;
      z?: number;
    }
  | {
      type: 'bird_mail';
      sender: string;
      recipient: string;
      message: string;
      delayMs: number;
    }
  | {
      type: 'party_advance';
      partyName: string;
      difficultyId: string;
      nextStepIndex: number;
      nextLevel1Stage: 1 | 2 | 3 | 4;
      narrative: string;
      title: string;
    }
  | { type: 'save_backup'; code: string; payload: string }
  | { type: 'load_backup'; code: string };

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
  | {
      type: 'world_event';
      levelKey: string;
      event:
        | 'key_picked'
        | 'keyhole_inserted'
        | 'exit_unlocked'
        | 'shelter_door'
        | 'random_door_tried'
        | 'cardboard_opened'
        | 'enemy_devoured'
        | 'enemy_slowed'
        | 'hound_fled'
        | 'color_clue_found'
        | 'blackout_state'
        | 'level2_pursuer'
        | 'map_unlocked'
        | 'level7_boat'
        | 'breaker_fixed'
        | 'player_corpse'
        | 'player_downed'
        | 'player_revived';
      targetId?: string;
      value?: number | boolean;
      x?: number;
      y?: number;
      z?: number;
    }
  | {
      type: 'wall_sync';
      levelKey: string;
      action: 'add_note' | 'add_image' | 'erase_note';
      noteId: string;
      text?: string;
      imageUrl?: string;
      pos?: [number, number, number];
      normal?: [number, number, number];
    }
  | {
      type: 'basket_sync';
      levelKey: string;
      action: 'items' | 'place' | 'pickup';
      itemsJson?: string;
      x?: number;
      y?: number;
      z?: number;
    }
  | {
      type: 'bird_mail';
      sender: string;
      recipient: string;
      message: string;
      delayMs: number;
    }
  | {
      type: 'party_advance';
      partyName: string;
      difficultyId: string;
      nextStepIndex: number;
      nextLevel1Stage: 1 | 2 | 3 | 4;
      narrative: string;
      title: string;
    }
  | { type: 'backup_saved'; code: string; ok: boolean }
  | { type: 'backup_loaded'; code: string; ok: boolean; payload?: string; error?: string }
  | { type: 'error'; message: string };
