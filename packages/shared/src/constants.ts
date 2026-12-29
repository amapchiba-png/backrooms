export const DEFAULT_SERVER_PORT = 3001;
export const SERVER_TICK_RATE = 20;
export const MAX_PLAYERS_PER_ROOM = 4;

export const MAIN_BAG_COLS = 50;
export const MAIN_BAG_ROWS = 50;
export const SMALL_BAG_COLS = 25;
export const SMALL_BAG_ROWS = 25;
export const LARGE_BAG_COLS = 50;
export const LARGE_BAG_ROWS = 50;

/** 懐中電灯は満タンで1時間（3600秒）使用可能 */
export const FLASHLIGHT_MAX_SECONDS = 3600;

export type LevelId = string;

export type DifficultyId =
  | 'easy'
  | 'hard'
  | 'dangerous'
  | 'brutal'
  | 'skilled'
  | 'veteran'
  | 'lastboss'
  | 'true_conqueror';
