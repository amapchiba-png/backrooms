import {
  FLASHLIGHT_MAX_SECONDS,
  ITEM_DEFINITIONS,
  LARGE_BAG_COLS,
  LARGE_BAG_ROWS,
  MAIN_BAG_COLS,
  MAIN_BAG_ROWS,
  SMALL_BAG_COLS,
  SMALL_BAG_ROWS,
  type ItemTypeId,
} from '@backrooms/shared';

export type BagKind =
  | 'main'
  | 'small-1'
  | 'small-2'
  | 'small-3'
  | 'small-4'
  | 'small-5'
  | 'large-1'
  | 'large-2'
  | 'large-3';

export const MAX_SMALL_BAGS = 5;
export const SMALL_BAG_KINDS: BagKind[] = ['small-1', 'small-2', 'small-3', 'small-4', 'small-5'];
export const MAX_LARGE_BAGS = 3;
export const LARGE_BAG_KINDS: BagKind[] = ['large-1', 'large-2', 'large-3'];
export const BASKET_MAX_TYPES = 3;
export const BASKET_MAX_PER_TYPE = 2;
export const BATTERY_CASE_CAPACITY = 40;
export const LIGHT_CASE_CAPACITY = 40;
export const MINI_CONTAINER_CAPACITY = 20;
export const TEMP_TRAY_CAPACITY = 6;

export function isMiniContainerEligible(typeId: ItemTypeId): boolean {
  if (typeId === 'mini_container' || typeId === 'mini_container_3') return false;
  return Boolean(ITEM_DEFINITIONS[typeId]);
}

export function getMiniContainerEligibleTypes(): ItemTypeId[] {
  return (Object.keys(ITEM_DEFINITIONS) as ItemTypeId[]).filter(isMiniContainerEligible);
}

export function isMiniContainer3Eligible(typeId: ItemTypeId): boolean {
  return isMiniContainerEligible(typeId);
}

export function getMiniContainer3EligibleTypes(): ItemTypeId[] {
  return getMiniContainerEligibleTypes();
}

export interface LetterMetadata {
  recipient: string;
  targetLevelStep: number;
  message: string;
}

export interface InventoryItem {
  instanceId: string;
  typeId: ItemTypeId;
  bag: BagKind;
  x: number;
  y: number;
  rotated: boolean;
  letterMeta?: LetterMetadata;
  /** ぬいぐるみにライトを装着済み（持ったまま懐中電灯が使える！） */
  hasLightAttached?: boolean;
  /** 裁縫セットで作った「小さいぬいぐるみ」（2×2・効果半減・プレイヤーの気配を小さくしてくれる！） */
  isMiniPlush?: boolean;
}

export const CURRENT_MAP_SCHEMA_VERSION = 2;

export interface FloorMapLayer {
  label: string;
  grid: number[][];
  spawnGx?: number;
  spawnGz?: number;
  exitGx?: number;
  exitGz?: number;
}

export interface DiscoveredLevelMap {
  levelId: string;
  levelNumber: string;
  name: string;
  hint: string;
  grid: number[][];
  spawnGx: number;
  spawnGz: number;
  exitGx: number;
  exitGz: number;
  extraExits?: Array<{ gx: number; gz: number }>;
  breakers?: Array<{ gx: number; gz: number; fixed: boolean }>;
  floors?: FloorMapLayer[];
  mapSchemaVersion?: number;
}

export const RED_COIN_VALUE = 50;
export const BLUE_COIN_RED_REWARD = 12; // 12 red coins = 600 normal coins

export interface OwnedBreedEntity {
  id: string;
  archetype: string;
  nickname: string;
  level: number;
  weaponId: string | null;
}

export interface CraftedEntityWeapon {
  id: string;
  name: string;
  emoji: string;
  attack: number;
  luck: number;
  sourceItem: ItemTypeId;
  description: string;
}

export interface EntityAdventureState {
  active: boolean;
  startedAt: number;
  endsAt: number;
  boostLabel: string;
  powerBonus: number;
  luckBonus: number;
  /** この冒険で戦う敵アーキタイプ */
  targetEnemy?: string;
}

export interface EntityBreedingSave {
  companions: OwnedBreedEntity[];
  specialBoxes: number;
  /** 青い箱：使うと追加したい好きなエンティティを自分で選べる！ */
  blueBoxes?: number;
  defeatedEnemies: Record<string, number>;
  weapons: CraftedEntityWeapon[];
  cookedDishes: Record<string, number>;
  adventure: EntityAdventureState | null;
  /** 育成ゲームで現在選択中の対戦相手の敵 */
  selectedTargetEnemy?: string;
}

export function createEmptyBreedingSave(): EntityBreedingSave {
  return {
    companions: [],
    specialBoxes: 0,
    blueBoxes: 0,
    defeatedEnemies: {},
    weapons: [],
    cookedDishes: {},
    adventure: null,
    selectedTargetEnemy: 'bacteria',
  };
}

export interface SerializedInventoryState {
  version: number;
  items: Array<Omit<InventoryItem, 'bag'> & { bag: string }>;
  mainHand: (Omit<InventoryItem, 'bag'> & { bag: string }) | null;
  subHand: (Omit<InventoryItem, 'bag'> & { bag: string }) | null;
  basket: Array<Omit<InventoryItem, 'bag'> & { bag: string }>;
  smallBagUnlocked?: boolean;
  smallBagCount?: number;
  largeBagCount?: number;
  headphonesOwned: boolean;
  flashlightSeconds: number;
  batteryCaseCount?: number;
  lightCaseCount?: number;
  sewingStoredCloth?: number;
  sewingStoredNeedle?: number;
  pencilCasePens?: number;
  pencilCaseErasers?: number;
  miniContainerItems?: Partial<Record<ItemTypeId, number>>;
  miniContainer3Items?: Partial<Record<ItemTypeId, number>>;
  coinUpdate100Applied?: boolean;
  plushChargeSeconds?: Record<string, number>;
  plushInsertedBatteries?: Record<string, number>;
  unlockedMaps?: Record<string, DiscoveredLevelMap>;
  craneCredits: number;
  redCoins?: number;
  blueCoins?: number;
  entityBreeding?: EntityBreedingSave;
  redeemedSerialCodes?: string[];
  bestClearedDifficulty: string | null;
  playerName: string;
  roomId: string;
  partyName?: string;
  serverUrl?: string;
  backupCode?: string;
}

const STORAGE_KEY = 'backrooms_inventory_v1';

type ChangeListener = () => void;

export const DEFAULT_ONLINE_SERVER_URL = 'wss://bk-j2jr.onrender.com/ws';

export class InventoryManager {
  items: InventoryItem[] = [];
  mainHand: InventoryItem | null = null;
  subHand: InventoryItem | null = null;
  basket: InventoryItem[] = [];
  /** 整理画面の「一旦出す」仮置きトレイ（最大6個まで） */
  tempTray: InventoryItem[] = [];
  basketDroppedInWorld = false;
  smallBagCount = 0; // 0 〜 5 個まで解放可能
  largeBagCount = 0; // 0 〜 3 個まで解放可能
  overflowCompensationNotice = false;
  headphonesOwned = false;
  flashlightSeconds = FLASHLIGHT_MAX_SECONDS;
  /** 電池ケース（4×10）内にしまわれている電池の数（最大40個） */
  batteryCaseCount = 0;
  /** ライトケース（4×10）内にしまわれているライトの数（最大40個） */
  lightCaseCount = 0;
  /** 裁縫セットに無限にしまっておける布と針の数 */
  sewingStoredCloth = 0;
  sewingStoredNeedle = 0;
  /** 筆箱に無限にしまっておけるペンと消しゴムの数 */
  pencilCasePens = 0;
  pencilCaseErasers = 0;
  /** 入れ物（4×x・x×4専用 / 最大50個） */
  miniContainerItems: Partial<Record<ItemTypeId, number>> = {};
  /** 入れ物（3×x・x×3専用 / 最大50個） */
  miniContainer3Items: Partial<Record<ItemTypeId, number>> = {};
  private coinUpdate100Applied = false;
  /** モーター内蔵ぬいぐるみ（イルカ30分/ライオン20分/ワニ15分/鳥30分）の残り稼働秒数 */
  plushChargeSeconds: Record<string, number> = {};
  /** 各ぬいぐるみに現在入れている電池の個数（必要数に達すると稼働可能！） */
  plushInsertedBatteries: Record<string, number> = {};
  unlockedMaps: Record<string, DiscoveredLevelMap> = {};
  craneCredits = 100;
  /** 赤いコイン（1枚 = コイン50枚分） */
  redCoins = 0;
  /** 青いコイン（育成ゲームで入手。コインプッシャーで落とすと赤いコイン12枚＝600コイン分！） */
  blueCoins = 0;
  /** エンティティ育成・武器開発室・料理開発室のセーブデータ */
  entityBreeding: EntityBreedingSave = createEmptyBreedingSave();
  /** 使用済みシリアルナンバー（正規化済みコード一覧） */
  redeemedSerialCodes: string[] = [];
  bestClearedDifficulty: string | null = null;
  playerName = 'Wanderer';
  roomId = 'default';
  partyName = '';
  serverUrl = DEFAULT_ONLINE_SERVER_URL;
  /** 各プレイヤーに自動発行される固有バックアップコード（例: BK-4K8P-9X2M） */
  backupCode = '';

  private readonly listeners = new Set<ChangeListener>();
  private readonly basketSyncListeners = new Set<(itemsJson: string) => void>();
  private readonly sharedBasketChannel: BroadcastChannel | null;

  constructor() {
    this.load();
    this.sharedBasketChannel =
      typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('backrooms_shared_basket') : null;
    if (this.sharedBasketChannel) {
      this.sharedBasketChannel.onmessage = (event) => {
        const msg = event.data as { roomId: string; basket: InventoryItem[] };
        if (!msg || msg.roomId !== this.roomId || !Array.isArray(msg.basket)) return;
        this.basket = msg.basket
          .filter((i) => Boolean(ITEM_DEFINITIONS[i.typeId]))
          .map((i) => ({ ...i, bag: this.normalizeBagKind(i.bag) }));
        this.save();
        for (const listener of this.listeners) {
          listener();
        }
      };
    }
  }

  get smallBagUnlocked(): boolean {
    return this.smallBagCount > 0;
  }

  isBagUnlocked(bag: BagKind): boolean {
    if (bag === 'main') return true;
    const sIdx = SMALL_BAG_KINDS.indexOf(bag);
    if (sIdx !== -1) return sIdx < this.smallBagCount;
    const lIdx = LARGE_BAG_KINDS.indexOf(bag);
    return lIdx !== -1 && lIdx < this.largeBagCount;
  }

  getUnlockedBags(): BagKind[] {
    const list: BagKind[] = ['main'];
    for (let i = 0; i < this.smallBagCount; i++) {
      list.push(SMALL_BAG_KINDS[i]);
    }
    for (let i = 0; i < this.largeBagCount; i++) {
      list.push(LARGE_BAG_KINDS[i]);
    }
    return list;
  }

  onChange(listener: ChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onBasketSync(listener: (itemsJson: string) => void): () => void {
    this.basketSyncListeners.add(listener);
    return () => this.basketSyncListeners.delete(listener);
  }

  applyRemoteBasketJson(itemsJson: string): void {
    try {
      const parsed = JSON.parse(itemsJson) as InventoryItem[];
      if (!Array.isArray(parsed)) return;
      this.basket = parsed
        .filter((i) => Boolean(ITEM_DEFINITIONS[i.typeId]))
        .map((i) => ({ ...i, bag: this.normalizeBagKind(i.bag) }));
      this.save();
      for (const listener of this.listeners) {
        listener();
      }
    } catch {
      // Ignore malformed payload
    }
  }

  private emit(broadcastBasket = false): void {
    this.save();
    if (broadcastBasket) {
      if (this.sharedBasketChannel) {
        this.sharedBasketChannel.postMessage({
          roomId: this.roomId,
          basket: this.basket,
        });
      }
      const json = JSON.stringify(this.basket);
      for (const cb of this.basketSyncListeners) {
        cb(json);
      }
    }
    for (const listener of this.listeners) {
      listener();
    }
  }

  setBasketDropped(dropped: boolean): void {
    this.basketDroppedInWorld = dropped;
    this.emit(true);
  }

  setPlayerProfile(
    playerName: string,
    roomId: string,
    serverUrl?: string,
    partyName?: string,
  ): void {
    this.playerName = playerName.trim().slice(0, 24) || 'Wanderer';
    this.roomId = roomId.trim().slice(0, 24) || 'default';
    if (typeof partyName === 'string') {
      this.partyName = partyName.trim().slice(0, 24);
    }
    if (typeof serverUrl === 'string') {
      this.serverUrl = serverUrl.trim().slice(0, 120);
    }
    this.emit();
  }

  unlockLevelMap(map: DiscoveredLevelMap): void {
    this.unlockedMaps[map.levelId] = {
      ...map,
      mapSchemaVersion: CURRENT_MAP_SCHEMA_VERSION,
    };
    this.emit();
  }

  replaceAllUnlockedMaps(maps: Record<string, DiscoveredLevelMap>): void {
    this.unlockedMaps = {};
    for (const [k, v] of Object.entries(maps)) {
      this.unlockedMaps[k] = { ...v, mapSchemaVersion: CURRENT_MAP_SCHEMA_VERSION };
    }
    this.emit();
  }

  deleteLevelMap(mapKey: string): void {
    if (this.unlockedMaps[mapKey]) {
      delete this.unlockedMaps[mapKey];
      this.emit();
    }
  }

  getBagDimensions(bag: BagKind): { cols: number; rows: number } {
    if (bag === 'main') {
      return { cols: MAIN_BAG_COLS, rows: MAIN_BAG_ROWS };
    }
    if (LARGE_BAG_KINDS.includes(bag)) {
      return { cols: LARGE_BAG_COLS, rows: LARGE_BAG_ROWS };
    }
    return { cols: SMALL_BAG_COLS, rows: SMALL_BAG_ROWS };
  }

  getItemSize(
    typeId: ItemTypeId,
    rotated: boolean,
    isMiniPlush = false,
  ): { w: number; h: number } {
    if (isMiniPlush) return { w: 3, h: 3 };
    const def = ITEM_DEFINITIONS[typeId];
    return rotated ? { w: def.height, h: def.width } : { w: def.width, h: def.height };
  }

  getInstanceSize(item: InventoryItem, rotatedOverride?: boolean): { w: number; h: number } {
    return this.getItemSize(item.typeId, rotatedOverride ?? item.rotated, Boolean(item.isMiniPlush));
  }

  hasMiniPlushEquipped(): boolean {
    return Boolean(this.mainHand?.isMiniPlush || this.subHand?.isMiniPlush);
  }

  canPlace(
    bag: BagKind,
    x: number,
    y: number,
    w: number,
    h: number,
    ignoreInstanceId?: string,
  ): boolean {
    if (!this.isBagUnlocked(bag)) {
      return false;
    }
    const { cols, rows } = this.getBagDimensions(bag);
    if (x < 0 || y < 0 || x + w > cols || y + h > rows) {
      return false;
    }

    for (const existing of this.items) {
      if (existing.bag !== bag) continue;
      if (ignoreInstanceId && existing.instanceId === ignoreInstanceId) continue;
      const es = this.getInstanceSize(existing);
      const overlap =
        x < existing.x + es.w &&
        x + w > existing.x &&
        y < existing.y + es.h &&
        y + h > existing.y;
      if (overlap) {
        return false;
      }
    }

    return true;
  }

  findFreeSlot(
    typeId: ItemTypeId,
    preferredBag?: BagKind,
  ): { bag: BagKind; x: number; y: number; rotated: boolean } | null {
    const unlocked = this.getUnlockedBags();
    const bagsToTry: BagKind[] =
      preferredBag && this.isBagUnlocked(preferredBag)
        ? [preferredBag, ...unlocked.filter((b) => b !== preferredBag)]
        : unlocked;

    for (const bag of bagsToTry) {
      const { cols, rows } = this.getBagDimensions(bag);
      for (const rotated of [false, true]) {
        const { w, h } = this.getItemSize(typeId, rotated);
        for (let y = 0; y <= rows - h; y++) {
          for (let x = 0; x <= cols - w; x++) {
            if (this.canPlace(bag, x, y, w, h)) {
              return { bag, x, y, rotated };
            }
          }
        }
      }
    }

    return null;
  }

  addItem(typeId: ItemTypeId, preferredBag?: BagKind): InventoryItem | null {
    const slot = this.findFreeSlot(typeId, preferredBag);
    if (slot) {
      const item: InventoryItem = {
        instanceId: this.generateId(),
        typeId,
        bag: slot.bag,
        x: slot.x,
        y: slot.y,
        rotated: slot.rotated,
      };
      this.items.push(item);
      this.emit();
      return item;
    }

    if (!this.basketDroppedInWorld && this.canAddToBasket(typeId)) {
      const item: InventoryItem = {
        instanceId: this.generateId(),
        typeId,
        bag: 'main',
        x: 0,
        y: 0,
        rotated: false,
      };
      this.basket.push(item);
      this.emit(true);
      return item;
    }

    return null;
  }

  canAddToBasket(typeId: ItemTypeId, ignoreInstanceId?: string): boolean {
    const relevant = this.basket.filter((i) => i.instanceId !== ignoreInstanceId);
    const sameTypeCount = relevant.filter((i) => i.typeId === typeId).length;
    if (sameTypeCount >= BASKET_MAX_PER_TYPE) {
      return false;
    }
    if (sameTypeCount > 0) {
      return true;
    }
    const distinctTypes = new Set(relevant.map((i) => i.typeId));
    return distinctTypes.size < BASKET_MAX_TYPES;
  }

  isInBasket(instanceId: string): boolean {
    return this.basket.some((i) => i.instanceId === instanceId);
  }

  isInTempTray(instanceId: string): boolean {
    return this.tempTray.some((i) => i.instanceId === instanceId);
  }

  /**
   * 整理画面の「一旦出す」仮置きトレイ（最大6個）へアイテムを移す
   */
  moveToTempTray(instanceId: string): boolean {
    if (this.isInTempTray(instanceId)) return true;
    if (this.tempTray.length >= TEMP_TRAY_CAPACITY) return false;

    const fromHand = this.mainHand?.instanceId === instanceId;
    const fromSub = this.subHand?.instanceId === instanceId;
    const bagIdx = this.items.findIndex((i) => i.instanceId === instanceId);
    const basketIdx = this.basket.findIndex((i) => i.instanceId === instanceId);

    let item: InventoryItem | null = null;
    if (fromHand) {
      item = this.mainHand;
      this.mainHand = null;
    } else if (fromSub) {
      item = this.subHand;
      this.subHand = null;
    } else if (bagIdx !== -1) {
      item = this.items.splice(bagIdx, 1)[0];
    } else if (basketIdx !== -1) {
      item = this.basket.splice(basketIdx, 1)[0];
    }
    if (!item) return false;

    this.tempTray.push(item);
    this.emit(basketIdx !== -1);
    return true;
  }

  /**
   * 整理終了時など、一旦出すトレイに残ったアイテムを空きカバンへ可能な限り戻す
   */
  returnAllTempTrayToBags(): number {
    let returned = 0;
    for (let i = this.tempTray.length - 1; i >= 0; i--) {
      const item = this.tempTray[i];
      if (this.returnItemToStorage(item)) {
        this.tempTray.splice(i, 1);
        returned += 1;
      }
    }
    if (returned > 0) this.emit();
    return returned;
  }

  moveToBasket(instanceId: string): boolean {
    if (this.isInBasket(instanceId)) return true;

    const fromHand = this.mainHand?.instanceId === instanceId;
    const fromSub = this.subHand?.instanceId === instanceId;
    const bagIdx = this.items.findIndex((i) => i.instanceId === instanceId);
    const item = fromHand
      ? this.mainHand
      : fromSub
        ? this.subHand
        : bagIdx >= 0
          ? this.items[bagIdx]
          : null;
    if (!item) return false;

    if (!this.canAddToBasket(item.typeId, instanceId)) {
      return false;
    }

    if (fromHand) {
      this.mainHand = null;
    } else if (fromSub) {
      this.subHand = null;
    } else if (bagIdx >= 0) {
      this.items.splice(bagIdx, 1);
    }

    this.basket.push(item);
    this.emit(true);
    return true;
  }

  moveFromBasketToBag(instanceId: string): boolean {
    const idx = this.basket.findIndex((i) => i.instanceId === instanceId);
    if (idx === -1) return false;
    const item = this.basket[idx];
    const slot = this.findFreeSlot(item.typeId, item.bag);
    if (!slot) return false;
    this.basket.splice(idx, 1);
    item.bag = slot.bag;
    item.x = slot.x;
    item.y = slot.y;
    item.rotated = slot.rotated;
    this.items.push(item);
    this.emit(true);
    return true;
  }

  getBasketSummary(): Array<{ typeId: ItemTypeId; items: InventoryItem[] }> {
    const map = new Map<ItemTypeId, InventoryItem[]>();
    for (const item of this.basket) {
      const arr = map.get(item.typeId) ?? [];
      arr.push(item);
      map.set(item.typeId, arr);
    }
    return Array.from(map.entries(), ([typeId, items]) => ({ typeId, items }));
  }

  getItemById(instanceId: string): InventoryItem | null {
    if (this.mainHand?.instanceId === instanceId) return this.mainHand;
    if (this.subHand?.instanceId === instanceId) return this.subHand;
    return (
      this.items.find((i) => i.instanceId === instanceId) ??
      this.basket.find((i) => i.instanceId === instanceId) ??
      this.tempTray.find((i) => i.instanceId === instanceId) ??
      null
    );
  }

  /**
   * アイテムを指定したカバン（メイン／小さいカバン1〜3）の空きマスへワンタップで直接移動する
   */
  moveItemToBagAuto(instanceId: string, targetBag: BagKind): boolean {
    if (!this.isBagUnlocked(targetBag)) return false;
    const item = this.getItemById(instanceId);
    if (!item) return false;

    const { cols, rows } = this.getBagDimensions(targetBag);
    let found: { x: number; y: number; rotated: boolean } | null = null;
    for (const rotated of [item.rotated, !item.rotated]) {
      const { w, h } = this.getItemSize(item.typeId, rotated);
      for (let y = 0; y <= rows - h; y++) {
        for (let x = 0; x <= cols - w; x++) {
          if (this.canPlace(targetBag, x, y, w, h, instanceId)) {
            found = { x, y, rotated };
            break;
          }
        }
        if (found) break;
      }
      if (found) break;
    }

    if (!found) return false;
    return this.moveItem(instanceId, targetBag, found.x, found.y, found.rotated);
  }

  /**
   * 同じ種類のアイテムをすべて取得する（選択中のアイテムを先頭にする）
   */
  getItemsOfType(typeId: ItemTypeId, prioritizeInstanceId?: string): InventoryItem[] {
    const all: InventoryItem[] = [
      ...this.items,
      ...this.tempTray,
      ...(this.mainHand ? [this.mainHand] : []),
      ...(this.subHand ? [this.subHand] : []),
      ...(this.basketDroppedInWorld ? [] : this.basket),
    ].filter((i) => i.typeId === typeId);

    if (prioritizeInstanceId) {
      all.sort((a, b) =>
        a.instanceId === prioritizeInstanceId ? -1 : b.instanceId === prioritizeInstanceId ? 1 : 0,
      );
    }
    return all;
  }

  /**
   * 指定した個数だけ同じ種類のアイテムをまとめて削除して返す（まとめて捨てる／落とす用）
   */
  removeMultipleOfType(
    typeId: ItemTypeId,
    count: number,
    prioritizeInstanceId?: string,
  ): InventoryItem[] {
    const targets = this.getItemsOfType(typeId, prioritizeInstanceId).slice(0, Math.max(0, count));
    const removed: InventoryItem[] = [];
    let touchedBasket = false;

    for (const t of targets) {
      if (this.mainHand?.instanceId === t.instanceId) {
        removed.push(this.mainHand);
        this.mainHand = null;
        continue;
      }
      if (this.subHand?.instanceId === t.instanceId) {
        removed.push(this.subHand);
        this.subHand = null;
        continue;
      }
      const bagIdx = this.items.findIndex((i) => i.instanceId === t.instanceId);
      if (bagIdx !== -1) {
        removed.push(this.items.splice(bagIdx, 1)[0]);
        continue;
      }
      const basketIdx = this.basket.findIndex((i) => i.instanceId === t.instanceId);
      if (basketIdx !== -1) {
        removed.push(this.basket.splice(basketIdx, 1)[0]);
        touchedBasket = true;
        continue;
      }
      const trayIdx = this.tempTray.findIndex((i) => i.instanceId === t.instanceId);
      if (trayIdx !== -1) {
        removed.push(this.tempTray.splice(trayIdx, 1)[0]);
      }
    }

    if (removed.length > 0) {
      this.emit(touchedBasket);
    }
    return removed;
  }

  isItemTwoHanded(item: InventoryItem): boolean {
    if (item.isMiniPlush) return false;
    return Boolean(ITEM_DEFINITIONS[item.typeId].twoHanded);
  }

  isHoldingTwoHanded(): boolean {
    if (!this.mainHand) return false;
    return this.isItemTwoHanded(this.mainHand);
  }

  isHoldingPaperAndPen(): boolean {
    if (!this.mainHand || !this.subHand) return false;
    const a = this.mainHand.typeId;
    const b = this.subHand.typeId;
    return (a === 'paper' && b === 'pen') || (a === 'pen' && b === 'paper');
  }

  buyHeadphones(cost: number): boolean {
    if (this.headphonesOwned || this.craneCredits < cost) return false;
    this.craneCredits -= cost;
    this.headphonesOwned = true;
    this.emit();
    return true;
  }

  moveItem(
    instanceId: string,
    targetBag: BagKind,
    x: number,
    y: number,
    rotated?: boolean,
  ): boolean {
    const isFromMainHand = this.mainHand?.instanceId === instanceId;
    const isFromSubHand = this.subHand?.instanceId === instanceId;
    const basketIdx = this.basket.findIndex((i) => i.instanceId === instanceId);
    const isFromBasket = basketIdx !== -1;
    const trayIdx = this.tempTray.findIndex((i) => i.instanceId === instanceId);
    const isFromTray = trayIdx !== -1;

    const item = isFromMainHand
      ? this.mainHand
      : isFromSubHand
        ? this.subHand
        : isFromBasket
          ? this.basket[basketIdx]
          : isFromTray
            ? this.tempTray[trayIdx]
            : this.items.find((i) => i.instanceId === instanceId) ?? null;
    if (!item) return false;

    const nextRotated = rotated ?? item.rotated;
    const { w, h } = this.getItemSize(item.typeId, nextRotated);
    if (!this.canPlace(targetBag, x, y, w, h, instanceId)) {
      return false;
    }

    item.bag = targetBag;
    item.x = x;
    item.y = y;
    item.rotated = nextRotated;

    if (isFromMainHand) {
      this.mainHand = null;
      this.items.push(item);
    } else if (isFromSubHand) {
      this.subHand = null;
      this.items.push(item);
    } else if (isFromBasket) {
      this.basket.splice(basketIdx, 1);
      this.items.push(item);
    } else if (isFromTray) {
      this.tempTray.splice(trayIdx, 1);
      this.items.push(item);
    }

    this.emit(isFromBasket);
    return true;
  }

  rotateItem(instanceId: string): boolean {
    const item = this.items.find((i) => i.instanceId === instanceId);
    if (!item) return false;
    const nextRotated = !item.rotated;
    const { w, h } = this.getItemSize(item.typeId, nextRotated);
    if (this.canPlace(item.bag, item.x, item.y, w, h, instanceId)) {
      item.rotated = nextRotated;
      this.emit();
      return true;
    }
    return false;
  }

  equipToMainHand(instanceId: string): boolean {
    if (this.mainHand?.instanceId === instanceId) return true;

    const fromSub = this.subHand?.instanceId === instanceId;
    const bagIdx = this.items.findIndex((i) => i.instanceId === instanceId);
    const basketIdx = this.basket.findIndex((i) => i.instanceId === instanceId);
    const trayIdx = this.tempTray.findIndex((i) => i.instanceId === instanceId);
    if (!fromSub && bagIdx === -1 && basketIdx === -1 && trayIdx === -1) return false;

    const targetItem = fromSub
      ? this.subHand!
      : bagIdx !== -1
        ? this.items[bagIdx]
        : basketIdx !== -1
          ? this.basket[basketIdx]
          : this.tempTray[trayIdx];
    const previousHand = this.mainHand;

    if (fromSub) {
      this.subHand = null;
    } else if (bagIdx !== -1) {
      this.items.splice(bagIdx, 1);
    } else if (basketIdx !== -1) {
      this.basket.splice(basketIdx, 1);
    } else {
      this.tempTray.splice(trayIdx, 1);
    }

    if (this.isItemTwoHanded(targetItem) && this.subHand) {
      this.returnItemToStorage(this.subHand);
      this.subHand = null;
    }

    if (previousHand) {
      if (!this.returnItemToStorage(previousHand)) {
        if (fromSub) this.subHand = targetItem;
        else if (bagIdx !== -1) this.items.splice(bagIdx, 0, targetItem);
        else if (basketIdx !== -1) this.basket.splice(basketIdx, 0, targetItem);
        else this.tempTray.splice(trayIdx, 0, targetItem);
        return false;
      }
    }

    this.mainHand = targetItem;
    this.emit(basketIdx !== -1);
    return true;
  }

  equipToSubHand(instanceId: string): boolean {
    if (this.subHand?.instanceId === instanceId) return true;

    const fromMain = this.mainHand?.instanceId === instanceId;
    const bagIdx = this.items.findIndex((i) => i.instanceId === instanceId);
    const basketIdx = this.basket.findIndex((i) => i.instanceId === instanceId);
    const trayIdx = this.tempTray.findIndex((i) => i.instanceId === instanceId);
    if (!fromMain && bagIdx === -1 && basketIdx === -1 && trayIdx === -1) return false;

    const targetItem = fromMain
      ? this.mainHand!
      : bagIdx !== -1
        ? this.items[bagIdx]
        : basketIdx !== -1
          ? this.basket[basketIdx]
          : this.tempTray[trayIdx];

    if (this.isItemTwoHanded(targetItem)) {
      return this.equipToMainHand(instanceId);
    }

    if (this.mainHand && this.isItemTwoHanded(this.mainHand) && !fromMain) {
      if (!this.unequipMainHand()) return false;
    }

    const previousSub = this.subHand;
    if (fromMain) {
      this.mainHand = null;
    } else if (bagIdx !== -1) {
      this.items.splice(bagIdx, 1);
    } else if (basketIdx !== -1) {
      this.basket.splice(basketIdx, 1);
    } else {
      this.tempTray.splice(trayIdx, 1);
    }

    if (previousSub) {
      if (!this.returnItemToStorage(previousSub)) {
        if (fromMain) this.mainHand = targetItem;
        else if (bagIdx !== -1) this.items.splice(bagIdx, 0, targetItem);
        else if (basketIdx !== -1) this.basket.splice(basketIdx, 0, targetItem);
        else this.tempTray.splice(trayIdx, 0, targetItem);
        return false;
      }
    }

    this.subHand = targetItem;
    this.emit(basketIdx !== -1);
    return true;
  }

  unequipMainHand(): boolean {
    if (!this.mainHand) return true;
    const item = this.mainHand;
    if (!this.returnItemToStorage(item)) return false;
    this.mainHand = null;
    this.emit();
    return true;
  }

  unequipSubHand(): boolean {
    if (!this.subHand) return true;
    const item = this.subHand;
    if (!this.returnItemToStorage(item)) return false;
    this.subHand = null;
    this.emit();
    return true;
  }

  private returnItemToStorage(item: InventoryItem): boolean {
    const slot = this.findFreeSlot(item.typeId, item.bag);
    if (slot) {
      item.bag = slot.bag;
      item.x = slot.x;
      item.y = slot.y;
      item.rotated = slot.rotated;
      this.items.push(item);
      return true;
    }
    if (!this.basketDroppedInWorld && this.canAddToBasket(item.typeId)) {
      this.basket.push(item);
      return true;
    }
    return false;
  }

  removeItem(instanceId: string): InventoryItem | null {
    if (this.mainHand?.instanceId === instanceId) {
      const removed = this.mainHand;
      this.mainHand = null;
      this.emit();
      return removed;
    }
    if (this.subHand?.instanceId === instanceId) {
      const removed = this.subHand;
      this.subHand = null;
      this.emit();
      return removed;
    }
    const bagIdx = this.items.findIndex((i) => i.instanceId === instanceId);
    if (bagIdx !== -1) {
      const [removed] = this.items.splice(bagIdx, 1);
      this.emit();
      return removed;
    }
    const basketIdx = this.basket.findIndex((i) => i.instanceId === instanceId);
    if (basketIdx !== -1) {
      const [removed] = this.basket.splice(basketIdx, 1);
      this.emit(true);
      return removed;
    }
    return null;
  }

  /**
   * 小さいカバンを1つ解放する（最大3つまで）
   */
  unlockSmallBag(): boolean {
    if (this.smallBagCount >= MAX_SMALL_BAGS) return false;
    this.smallBagCount += 1;
    this.emit();
    return true;
  }

  /**
   * 大きいカバンを1つ解放する（最大2つまで・各24×24）
   */
  unlockLargeBag(): boolean {
    if (this.largeBagCount >= MAX_LARGE_BAGS) return false;
    this.largeBagCount += 1;
    this.emit();
    return true;
  }

  rechargeFlashlight(): void {
    this.flashlightSeconds = FLASHLIGHT_MAX_SECONDS;
    this.emit();
  }

  consumeFlashlight(dtSeconds: number): void {
    if (this.flashlightSeconds <= 0) return;
    this.flashlightSeconds = Math.max(0, this.flashlightSeconds - dtSeconds);
  }

  countItemType(typeId: ItemTypeId): number {
    return this.getItemsOfType(typeId).length;
  }

  getPlushChargeSeconds(typeId: ItemTypeId): number {
    return this.plushChargeSeconds[typeId] ?? 0;
  }

  getPlushInsertedBatteries(typeId: ItemTypeId): number {
    return this.plushInsertedBatteries[typeId] ?? 0;
  }

  /**
   * ぬいぐるみが動くまでに「あと何個の電池が必要か」を返す（稼働中なら 0）
   */
  getPlushRemainingBatteriesNeeded(typeId: ItemTypeId): number {
    const def = ITEM_DEFINITIONS[typeId];
    const req = def.batteriesRequired ?? 0;
    if (req <= 0) return 0;
    if (this.getPlushChargeSeconds(typeId) > 0) return 0;
    return Math.max(0, req - this.getPlushInsertedBatteries(typeId));
  }

  /**
   * 電池を1個、指定したぬいぐるみに投入する（必要数に達すると稼働開始！）
   */
  insertOneBatteryIntoPlush(
    plushTypeId: ItemTypeId,
    batteryInstanceId?: string,
    fromCaseOnly = false,
  ): { ok: boolean; activated: boolean; remaining: number; reason?: string } {
    const def = ITEM_DEFINITIONS[plushTypeId];
    const req = def.batteriesRequired ?? 0;
    const duration = def.motorDurationSeconds ?? 0;
    if (req <= 0 || duration <= 0) {
      return { ok: false, activated: false, remaining: 0, reason: 'このぬいぐるみは電池不要です' };
    }
    if (this.getPlushChargeSeconds(plushTypeId) > 0) {
      return {
        ok: false,
        activated: false,
        remaining: 0,
        reason: `${def.name}はすでに電池満タンで稼働可能です！`,
      };
    }

    // Consume 1 battery from battery case only, or from specified instance / bag / battery case
    if (fromCaseOnly) {
      if (this.batteryCaseCount <= 0) {
        return {
          ok: false,
          activated: false,
          remaining: this.getPlushRemainingBatteriesNeeded(plushTypeId),
          reason: '電池ケースに電池が入っていません！',
        };
      }
      this.batteryCaseCount -= 1;
    } else if (batteryInstanceId && this.getItemById(batteryInstanceId)?.typeId === 'battery') {
      this.removeItem(batteryInstanceId);
    } else if (this.countItemType('battery') > 0) {
      this.removeMultipleOfType('battery', 1);
    } else if (this.batteryCaseCount > 0) {
      this.batteryCaseCount -= 1;
    } else {
      return {
        ok: false,
        activated: false,
        remaining: this.getPlushRemainingBatteriesNeeded(plushTypeId),
        reason: '電池がありません！',
      };
    }

    const nextInserted = this.getPlushInsertedBatteries(plushTypeId) + 1;
    if (nextInserted >= req) {
      this.plushInsertedBatteries[plushTypeId] = 0;
      this.plushChargeSeconds[plushTypeId] = duration;
      this.emit();
      return { ok: true, activated: true, remaining: 0 };
    }

    this.plushInsertedBatteries[plushTypeId] = nextInserted;
    this.emit();
    return { ok: true, activated: false, remaining: req - nextInserted };
  }

  /**
   * 懐中電灯が使える状態か（メインハンドが空、またはライト装着済みのぬいぐるみを持っている時）
   */
  canUseFlashlight(): boolean {
    return (
      this.mainHand === null ||
      Boolean(this.mainHand.hasLightAttached) ||
      Boolean(this.subHand?.hasLightAttached)
    );
  }

  /**
   * 「ライト」をぬいぐるみにドラッグ＆ドロップで装着する
   */
  attachLightToPlush(lightInstanceId: string, plushInstanceId: string): boolean {
    const lightItem = this.getItemById(lightInstanceId);
    const plushItem = this.getItemById(plushInstanceId);
    if (!lightItem || !plushItem) return false;
    if (lightItem.typeId !== 'plush_light') return false;
    if (ITEM_DEFINITIONS[plushItem.typeId].category !== 'plush') return false;
    if (plushItem.hasLightAttached) return false;

    plushItem.hasLightAttached = true;
    this.removeItem(lightInstanceId);
    this.emit();
    return true;
  }

  /**
   * 特定の電池アイテム1個をドラッグ＆ドロップ等で電池ケースへしまう
   */
  storeSingleBatteryInstanceInCase(instanceId: string): boolean {
    if (this.batteryCaseCount >= BATTERY_CASE_CAPACITY) return false;
    const item = this.getItemById(instanceId);
    if (!item || item.typeId !== 'battery') return false;
    this.removeItem(instanceId);
    this.batteryCaseCount += 1;
    this.emit();
    return true;
  }

  /**
   * 電池ケースから1個消費して懐中電灯を満タンにする
   */
  useBatteryFromCaseForFlashlight(): boolean {
    if (this.batteryCaseCount <= 0) return false;
    this.batteryCaseCount -= 1;
    this.rechargeFlashlight();
    return true;
  }

  /**
   * ライトケースにカバンのライトをまとめてしまう（最大40個）
   */
  storeLightsInCase(count: number): number {
    const space = LIGHT_CASE_CAPACITY - this.lightCaseCount;
    const owned = this.countItemType('plush_light');
    const toStore = Math.min(space, owned, Math.max(0, count));
    if (toStore <= 0) return 0;
    this.removeMultipleOfType('plush_light', toStore);
    this.lightCaseCount += toStore;
    this.emit();
    return toStore;
  }

  storeSingleLightInstanceInCase(instanceId: string): boolean {
    if (this.lightCaseCount >= LIGHT_CASE_CAPACITY) return false;
    const item = this.getItemById(instanceId);
    if (!item || item.typeId !== 'plush_light') return false;
    this.removeItem(instanceId);
    this.lightCaseCount += 1;
    this.emit();
    return true;
  }

  withdrawLightsFromCase(count: number): number {
    const available = Math.min(this.lightCaseCount, Math.max(0, count));
    let moved = 0;
    for (let i = 0; i < available; i++) {
      const added = this.addItem('plush_light');
      if (!added) break;
      this.lightCaseCount -= 1;
      moved += 1;
    }
    if (moved > 0) this.emit();
    return moved;
  }

  attachLightFromCaseToPlush(plushInstanceId: string): boolean {
    if (this.lightCaseCount <= 0) return false;
    const plush = this.getItemById(plushInstanceId);
    if (!plush || ITEM_DEFINITIONS[plush.typeId].category !== 'plush' || plush.hasLightAttached) {
      return false;
    }
    this.lightCaseCount -= 1;
    plush.hasLightAttached = true;
    this.emit();
    return true;
  }

  /**
   * 裁縫セットに布・針を無限にしまう
   */
  storeClothInSewing(count: number): number {
    const owned = this.countItemType('cloth');
    const toStore = Math.min(owned, Math.max(0, count));
    if (toStore <= 0) return 0;
    this.removeMultipleOfType('cloth', toStore);
    this.sewingStoredCloth += toStore;
    this.emit();
    return toStore;
  }

  storeNeedleInSewing(count: number): number {
    const owned = this.countItemType('needle');
    const toStore = Math.min(owned, Math.max(0, count));
    if (toStore <= 0) return 0;
    this.removeMultipleOfType('needle', toStore);
    this.sewingStoredNeedle += toStore;
    this.emit();
    return toStore;
  }

  /**
   * 筆箱にペン・消しゴムを無限にしまう／取り出す
   */
  storePensInPencilCase(count: number): number {
    const owned = this.countItemType('pen');
    const toStore = Math.min(owned, Math.max(0, count));
    if (toStore <= 0) return 0;
    this.removeMultipleOfType('pen', toStore);
    this.pencilCasePens += toStore;
    this.emit();
    return toStore;
  }

  storeSinglePenInPencilCase(instanceId: string): boolean {
    const item = this.getItemById(instanceId);
    if (!item || item.typeId !== 'pen') return false;
    this.removeItem(instanceId);
    this.pencilCasePens += 1;
    this.emit();
    return true;
  }

  withdrawPensFromPencilCase(count: number): number {
    const available = Math.min(this.pencilCasePens, Math.max(0, count));
    let moved = 0;
    for (let i = 0; i < available; i++) {
      const added = this.addItem('pen');
      if (!added) break;
      this.pencilCasePens -= 1;
      moved += 1;
    }
    if (moved > 0) this.emit();
    return moved;
  }

  storeErasersInPencilCase(count: number): number {
    const owned = this.countItemType('eraser');
    const toStore = Math.min(owned, Math.max(0, count));
    if (toStore <= 0) return 0;
    this.removeMultipleOfType('eraser', toStore);
    this.pencilCaseErasers += toStore;
    this.emit();
    return toStore;
  }

  storeSingleEraserInPencilCase(instanceId: string): boolean {
    const item = this.getItemById(instanceId);
    if (!item || item.typeId !== 'eraser') return false;
    this.removeItem(instanceId);
    this.pencilCaseErasers += 1;
    this.emit();
    return true;
  }

  withdrawErasersFromPencilCase(count: number): number {
    const available = Math.min(this.pencilCaseErasers, Math.max(0, count));
    let moved = 0;
    for (let i = 0; i < available; i++) {
      const added = this.addItem('eraser');
      if (!added) break;
      this.pencilCaseErasers -= 1;
      moved += 1;
    }
    if (moved > 0) this.emit();
    return moved;
  }

  /**
   * 入れ物（1×2・2×1アイテム専用・合計最大50個）の操作メソッド
   */
  getMiniContainerTotal(): number {
    let total = 0;
    for (const v of Object.values(this.miniContainerItems)) {
      if (typeof v === 'number' && v > 0) total += v;
    }
    return total;
  }

  getMiniContainerCount(typeId: ItemTypeId): number {
    return this.miniContainerItems[typeId] ?? 0;
  }

  storeInMiniContainer(typeId: ItemTypeId, count: number): number {
    if (!isMiniContainerEligible(typeId)) return 0;
    const space = MINI_CONTAINER_CAPACITY - this.getMiniContainerTotal();
    const owned = this.countItemType(typeId);
    const toStore = Math.min(space, owned, Math.max(0, count));
    if (toStore <= 0) return 0;
    this.removeMultipleOfType(typeId, toStore);
    this.miniContainerItems[typeId] = this.getMiniContainerCount(typeId) + toStore;
    this.emit();
    return toStore;
  }

  storeSingleInstanceInMiniContainer(instanceId: string): boolean {
    if (this.getMiniContainerTotal() >= MINI_CONTAINER_CAPACITY) return false;
    const item = this.getItemById(instanceId);
    if (!item || !isMiniContainerEligible(item.typeId)) return false;
    this.removeItem(instanceId);
    this.miniContainerItems[item.typeId] = this.getMiniContainerCount(item.typeId) + 1;
    this.emit();
    return true;
  }

  withdrawFromMiniContainer(typeId: ItemTypeId, count: number): number {
    const available = Math.min(this.getMiniContainerCount(typeId), Math.max(0, count));
    let moved = 0;
    for (let i = 0; i < available; i++) {
      const added = this.addItem(typeId);
      if (!added) break;
      this.miniContainerItems[typeId] = this.getMiniContainerCount(typeId) - 1;
      moved += 1;
    }
    if (moved > 0) this.emit();
    return moved;
  }

  consumeOneFromMiniContainer(typeId: ItemTypeId): boolean {
    const cur = this.getMiniContainerCount(typeId);
    if (cur <= 0) return false;
    this.miniContainerItems[typeId] = cur - 1;
    this.emit();
    return true;
  }

  /**
   * 入れ物（3×x・x×3専用 / 最大50個）の操作メソッド
   */
  getMiniContainer3Total(): number {
    let total = 0;
    for (const v of Object.values(this.miniContainer3Items)) {
      if (typeof v === 'number' && v > 0) total += v;
    }
    return total;
  }

  getMiniContainer3Count(typeId: ItemTypeId): number {
    return this.miniContainer3Items[typeId] ?? 0;
  }

  storeInMiniContainer3(typeId: ItemTypeId, count: number): number {
    if (!isMiniContainer3Eligible(typeId)) return 0;
    const space = MINI_CONTAINER_CAPACITY - this.getMiniContainer3Total();
    const owned = this.countItemType(typeId);
    const toStore = Math.min(space, owned, Math.max(0, count));
    if (toStore <= 0) return 0;
    this.removeMultipleOfType(typeId, toStore);
    this.miniContainer3Items[typeId] = this.getMiniContainer3Count(typeId) + toStore;
    this.emit();
    return toStore;
  }

  storeSingleInstanceInMiniContainer3(instanceId: string): boolean {
    if (this.getMiniContainer3Total() >= MINI_CONTAINER_CAPACITY) return false;
    const item = this.getItemById(instanceId);
    if (!item || !isMiniContainer3Eligible(item.typeId)) return false;
    this.removeItem(instanceId);
    this.miniContainer3Items[item.typeId] = this.getMiniContainer3Count(item.typeId) + 1;
    this.emit();
    return true;
  }

  withdrawFromMiniContainer3(typeId: ItemTypeId, count: number): number {
    const available = Math.min(this.getMiniContainer3Count(typeId), Math.max(0, count));
    let moved = 0;
    for (let i = 0; i < available; i++) {
      const added = this.addItem(typeId);
      if (!added) break;
      this.miniContainer3Items[typeId] = this.getMiniContainer3Count(typeId) - 1;
      moved += 1;
    }
    if (moved > 0) this.emit();
    return moved;
  }

  consumeOneFromMiniContainer3(typeId: ItemTypeId): boolean {
    const cur = this.getMiniContainer3Count(typeId);
    if (cur <= 0) return false;
    this.miniContainer3Items[typeId] = cur - 1;
    this.emit();
    return true;
  }

  /**
   * 電池ケースにカバンの電池をしまう（最大40個）
   */
  storeBatteriesInCase(count: number): number {
    const space = BATTERY_CASE_CAPACITY - this.batteryCaseCount;
    const owned = this.countItemType('battery');
    const toStore = Math.min(space, owned, Math.max(0, count));
    if (toStore <= 0) return 0;
    this.removeMultipleOfType('battery', toStore);
    this.batteryCaseCount += toStore;
    this.emit();
    return toStore;
  }

  /**
   * 電池ケースから電池をカバンへ取り出す
   */
  withdrawBatteriesFromCase(count: number): number {
    const available = Math.min(this.batteryCaseCount, Math.max(0, count));
    let moved = 0;
    for (let i = 0; i < available; i++) {
      const added = this.addItem('battery');
      if (!added) break;
      this.batteryCaseCount -= 1;
      moved += 1;
    }
    if (moved > 0) this.emit();
    return moved;
  }

  /**
   * 電池を消費してモーター内蔵ぬいぐるみ（イルカ2個/30分・ライオン3個/20分・ワニ4個/15分）を起動する
   */
  chargePlushWithBatteries(typeId: ItemTypeId): { ok: boolean; reason?: string } {
    const def = ITEM_DEFINITIONS[typeId];
    const req = def.batteriesRequired ?? 0;
    const duration = def.motorDurationSeconds ?? 0;
    if (req <= 0 || duration <= 0) return { ok: true };

    const ownedBatteries = this.countItemType('battery');
    if (ownedBatteries < req) {
      return {
        ok: false,
        reason: `🔋 ${def.name}のモーター起動には電池が${req}個必要です（現在${ownedBatteries}個）`,
      };
    }

    this.removeMultipleOfType('battery', req);
    this.plushChargeSeconds[typeId] = duration;
    this.emit();
    return { ok: true };
  }

  consumePlushCharge(typeId: ItemTypeId, dtSeconds: number): void {
    const cur = this.plushChargeSeconds[typeId] ?? 0;
    if (cur <= 0) return;
    this.plushChargeSeconds[typeId] = Math.max(0, cur - dtSeconds);
  }

  addLetterItem(meta: LetterMetadata): InventoryItem | null {
    const item = this.addItem('letter');
    if (!item) return null;
    item.letterMeta = meta;
    this.emit();
    return item;
  }

  /**
   * 裁縫セット（布＋針）でぬいぐるみをクラフトする
   * ・裁縫セットに無限収納した布・針とカバン内の布・針の両方を使用可能
   * ・withLight = true の場合、ライトを1個消費して最初からライト装着済みのぬいぐるみを作成！
   * ・針は20%の確率で折れて1本消えてしまう
   */
  craftPlushWithSewing(
    targetPlushId: ItemTypeId,
    availableCloth?: number,
    availableNeedle?: number,
    withLight = false,
    isMiniPlush = false,
  ): { ok: boolean; needleBroke?: boolean; lightAttached?: boolean; isMiniPlush?: boolean; reason?: string } {
    const def = ITEM_DEFINITIONS[targetPlushId];
    const clothNeeded = isMiniPlush
      ? Math.max(1, Math.ceil((def.clothCost ?? 2) / 2))
      : (def.clothCost ?? 2);
    const totalCloth = this.sewingStoredCloth + this.countItemType('cloth');
    const totalNeedle = this.sewingStoredNeedle + this.countItemType('needle');
    const needleCount = availableNeedle ?? totalNeedle;
    const clothCount = availableCloth ?? totalCloth;

    if (needleCount < 1 || totalNeedle < 1) {
      return { ok: false, reason: '🪡 針が1本以上必要です！' };
    }
    if (clothCount < clothNeeded || totalCloth < clothNeeded) {
      return {
        ok: false,
        reason: `🧵 ${isMiniPlush ? '小さい' : ''}${def.name}を作るには布が${clothNeeded}枚必要です（合計: ${totalCloth}枚）`,
      };
    }

    const totalLights = this.countItemType('plush_light') + this.lightCaseCount;
    if (withLight && totalLights < 1) {
      return {
        ok: false,
        reason: '🔦 ライトを入れて作るにはライトが1個以上必要です（カバンまたはライトケース）！',
      };
    }

    const created = this.addItem(targetPlushId);
    if (!created) {
      return { ok: false, reason: '⚠ カバンがいっぱいでぬいぐるみを作れません！' };
    }
    if (isMiniPlush) {
      created.isMiniPlush = true;
    }

    // 布を消費（裁縫セット内から優先）
    const fromStoredCloth = Math.min(this.sewingStoredCloth, clothNeeded);
    this.sewingStoredCloth -= fromStoredCloth;
    const remCloth = clothNeeded - fromStoredCloth;
    if (remCloth > 0) {
      this.removeMultipleOfType('cloth', remCloth);
    }

    // ライトを入れて作る場合はライトを1個消費して即装着！
    if (withLight) {
      if (this.lightCaseCount > 0) {
        this.lightCaseCount -= 1;
      } else {
        this.removeMultipleOfType('plush_light', 1);
      }
      created.hasLightAttached = true;
    }

    // 針は20%の確率で折れて1本消える（裁縫セット内から優先）
    const needleBroke = Math.random() < 0.2;
    if (needleBroke) {
      if (this.sewingStoredNeedle > 0) {
        this.sewingStoredNeedle -= 1;
      } else {
        this.removeMultipleOfType('needle', 1);
      }
    }
    this.emit();
    return { ok: true, needleBroke, lightAttached: withLight, isMiniPlush };
  }

  getEquippedPlushByType(typeId: ItemTypeId): InventoryItem | null {
    if (this.mainHand?.typeId === typeId) return this.mainHand;
    if (this.subHand?.typeId === typeId) return this.subHand;
    return null;
  }

  hasTurtleInMainHand(): boolean {
    return this.mainHand?.typeId === 'turtle_plush' || this.subHand?.typeId === 'turtle_plush';
  }

  consumeMainHandPlush(): boolean {
    if (this.mainHand && ITEM_DEFINITIONS[this.mainHand.typeId].category === 'plush') {
      this.mainHand = null;
      this.emit();
      return true;
    }
    if (this.subHand && ITEM_DEFINITIONS[this.subHand.typeId].category === 'plush') {
      this.subHand = null;
      this.emit();
      return true;
    }
    return false;
  }

  hasAxolotlInMainHand(): boolean {
    return this.mainHand?.typeId === 'axolotl_plush' || this.subHand?.typeId === 'axolotl_plush';
  }

  consumeAxolotlInMainHand(): boolean {
    if (this.mainHand?.typeId === 'axolotl_plush') {
      this.mainHand = null;
      this.emit();
      return true;
    }
    if (this.subHand?.typeId === 'axolotl_plush') {
      this.subHand = null;
      this.emit();
      return true;
    }
    return false;
  }

  addCraneCredits(amount: number): void {
    this.craneCredits = Math.max(0, this.craneCredits + amount);
    this.emit();
  }

  addRedCoins(amount: number): void {
    this.redCoins = Math.max(0, Math.floor(this.redCoins + amount));
    this.emit();
  }

  addBlueCoins(amount: number): void {
    this.blueCoins = Math.max(0, Math.floor(this.blueCoins + amount));
    this.emit();
  }

  /** 通常コイン → 赤いコイン（50枚 = 1枚） */
  exchangeCoinsToRed(redCount: number): boolean {
    const n = Math.floor(redCount);
    if (n <= 0 || this.craneCredits < n * RED_COIN_VALUE) return false;
    this.craneCredits -= n * RED_COIN_VALUE;
    this.redCoins += n;
    this.emit();
    return true;
  }

  /** 赤いコイン → 通常コイン（1枚 = 50枚） */
  exchangeRedToCoins(redCount: number): boolean {
    const n = Math.floor(redCount);
    if (n <= 0 || this.redCoins < n) return false;
    this.redCoins -= n;
    this.craneCredits += n * RED_COIN_VALUE;
    this.emit();
    return true;
  }

  /** エンティティ育成・武器・料理データの更新を保存＆通知 */
  commitBreedingState(): void {
    this.emit();
  }

  markDifficultyCleared(difficultyId: string): void {
    this.bestClearedDifficulty = difficultyId;
    this.emit();
  }

  getTotalItemCount(): number {
    return (
      this.items.length +
      this.basket.length +
      (this.mainHand ? 1 : 0) +
      (this.subHand ? 1 : 0)
    );
  }

  save(): void {
    try {
      const payload: SerializedInventoryState = {
        version: 4,
        items: this.items,
        mainHand: this.mainHand,
        subHand: this.subHand,
        basket: this.basket,
        smallBagUnlocked: this.smallBagCount > 0,
        smallBagCount: this.smallBagCount,
        largeBagCount: this.largeBagCount,
        headphonesOwned: this.headphonesOwned,
        flashlightSeconds: this.flashlightSeconds,
        batteryCaseCount: this.batteryCaseCount,
        lightCaseCount: this.lightCaseCount,
        sewingStoredCloth: this.sewingStoredCloth,
        sewingStoredNeedle: this.sewingStoredNeedle,
        pencilCasePens: this.pencilCasePens,
        pencilCaseErasers: this.pencilCaseErasers,
        miniContainerItems: this.miniContainerItems,
        miniContainer3Items: this.miniContainer3Items,
        coinUpdate100Applied: this.coinUpdate100Applied,
        plushChargeSeconds: this.plushChargeSeconds,
        plushInsertedBatteries: this.plushInsertedBatteries,
        unlockedMaps: this.unlockedMaps,
        craneCredits: this.craneCredits,
        redCoins: this.redCoins,
        blueCoins: this.blueCoins,
        entityBreeding: this.entityBreeding,
        redeemedSerialCodes: this.redeemedSerialCodes,
        bestClearedDifficulty: this.bestClearedDifficulty,
        playerName: this.playerName,
        roomId: this.roomId,
        partyName: this.partyName,
        serverUrl: this.serverUrl,
        backupCode: this.backupCode,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore
    }
  }

  private generateBackupCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const part = (n: number) =>
      Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    return `BK-${part(4)}-${part(4)}`;
  }

  exportBackupJson(): string {
    this.save();
    return localStorage.getItem(STORAGE_KEY) ?? '{}';
  }

  exportOfflineBackupCode(): string {
    const json = this.exportBackupJson();
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return `BKSAVE1:${btoa(bin)}`;
  }

  importBackupData(rawInput: string): { ok: boolean; reason?: string } {
    try {
      const trimmed = rawInput.trim();
      let jsonStr = trimmed;
      if (trimmed.startsWith('BKSAVE1:')) {
        const b64 = trimmed.slice('BKSAVE1:'.length).trim();
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        jsonStr = new TextDecoder().decode(bytes);
      }
      const parsed = JSON.parse(jsonStr) as Partial<SerializedInventoryState>;
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.items)) {
        return { ok: false, reason: 'セーブデータの形式が正しくありません。' };
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
      this.load();
      this.emit(true);
      return { ok: true };
    } catch {
      return { ok: false, reason: 'コードの読み取りに失敗しました。正しくコピーされているか確認してください。' };
    }
  }

  private normalizeBagKind(raw: string | undefined): BagKind {
    if (raw === 'small' || raw === 'small-1') return 'small-1';
    if (raw === 'small-2') return 'small-2';
    if (raw === 'small-3') return 'small-3';
    if (raw === 'small-4') return 'small-4';
    if (raw === 'small-5') return 'small-5';
    if (raw === 'large-1') return 'large-1';
    if (raw === 'large-2') return 'large-2';
    if (raw === 'large-3') return 'large-3';
    return 'main';
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const data = JSON.parse(raw) as Partial<SerializedInventoryState>;
        // 入れ物B（mini_container_3）はすべて「入れ物（mini_container）」へ自動変換！
        const migrateType = (t: ItemTypeId): ItemTypeId =>
          t === 'mini_container_3' ? 'mini_container' : t;

        if (Array.isArray(data.items)) {
          this.items = data.items
            .filter((i) => Boolean(ITEM_DEFINITIONS[i.typeId]))
            .map((i) => ({ ...i, typeId: migrateType(i.typeId), bag: this.normalizeBagKind(i.bag) }));
        }
        if (data.mainHand && ITEM_DEFINITIONS[data.mainHand.typeId]) {
          this.mainHand = {
            ...data.mainHand,
            typeId: migrateType(data.mainHand.typeId),
            bag: this.normalizeBagKind(data.mainHand.bag),
          };
        }
        if (data.subHand && ITEM_DEFINITIONS[data.subHand.typeId]) {
          this.subHand = {
            ...data.subHand,
            typeId: migrateType(data.subHand.typeId),
            bag: this.normalizeBagKind(data.subHand.bag),
          };
        }
        if (Array.isArray(data.basket)) {
          this.basket = data.basket
            .filter((i) => Boolean(ITEM_DEFINITIONS[i.typeId]))
            .map((i) => ({ ...i, typeId: migrateType(i.typeId), bag: this.normalizeBagKind(i.bag) }));
        }
        if (typeof data.smallBagCount === 'number' && Number.isFinite(data.smallBagCount)) {
          this.smallBagCount = Math.max(0, Math.min(MAX_SMALL_BAGS, Math.floor(data.smallBagCount)));
        } else if (data.smallBagUnlocked) {
          this.smallBagCount = 1;
        }
        if (typeof data.largeBagCount === 'number' && Number.isFinite(data.largeBagCount)) {
          this.largeBagCount = Math.max(0, Math.min(MAX_LARGE_BAGS, Math.floor(data.largeBagCount)));
        }
        this.headphonesOwned = Boolean(data.headphonesOwned);
        if (typeof data.flashlightSeconds === 'number' && Number.isFinite(data.flashlightSeconds)) {
          this.flashlightSeconds = Math.max(0, Math.min(FLASHLIGHT_MAX_SECONDS, data.flashlightSeconds));
        }
        if (typeof data.batteryCaseCount === 'number' && Number.isFinite(data.batteryCaseCount)) {
          this.batteryCaseCount = Math.max(
            0,
            Math.min(BATTERY_CASE_CAPACITY, Math.floor(data.batteryCaseCount)),
          );
        }
        if (typeof data.lightCaseCount === 'number' && Number.isFinite(data.lightCaseCount)) {
          this.lightCaseCount = Math.max(
            0,
            Math.min(LIGHT_CASE_CAPACITY, Math.floor(data.lightCaseCount)),
          );
        }
        if (typeof data.sewingStoredCloth === 'number' && Number.isFinite(data.sewingStoredCloth)) {
          this.sewingStoredCloth = Math.max(0, Math.floor(data.sewingStoredCloth));
        }
        if (typeof data.sewingStoredNeedle === 'number' && Number.isFinite(data.sewingStoredNeedle)) {
          this.sewingStoredNeedle = Math.max(0, Math.floor(data.sewingStoredNeedle));
        }
        if (typeof data.pencilCasePens === 'number' && Number.isFinite(data.pencilCasePens)) {
          this.pencilCasePens = Math.max(0, Math.floor(data.pencilCasePens));
        }
        if (typeof data.pencilCaseErasers === 'number' && Number.isFinite(data.pencilCaseErasers)) {
          this.pencilCaseErasers = Math.max(0, Math.floor(data.pencilCaseErasers));
        }
        // 入れ物Bの中身もすべて「入れ物（最大20個）」へ統合し、溢れた分はカバンへ出す！
        const overflowToBag: ItemTypeId[] = [];
        const mergedContainer: Partial<Record<ItemTypeId, number>> = {};
        let running = 0;
        const mergeSource = (src: Partial<Record<ItemTypeId, number>> | undefined) => {
          if (!src || typeof src !== 'object') return;
          for (const [k, v] of Object.entries(src)) {
            const tid = migrateType(k as ItemTypeId);
            if (!isMiniContainerEligible(tid)) continue;
            if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
              const totalQty = Math.floor(v);
              const allowed = Math.min(totalQty, MINI_CONTAINER_CAPACITY - running);
              if (allowed > 0) {
                mergedContainer[tid] = (mergedContainer[tid] ?? 0) + allowed;
                running += allowed;
              }
              const spilled = totalQty - allowed;
              for (let sp = 0; sp < spilled; sp++) overflowToBag.push(tid);
            }
          }
        };
        mergeSource(data.miniContainerItems);
        mergeSource(data.miniContainer3Items);
        this.miniContainerItems = mergedContainer;
        this.miniContainer3Items = {};

        // はみ出し・重なりチェック＆自動再配置（入りきらない物は捨て、発生時は各アイテム最大30個補償！）
        let hadDiscardedOverflow = false;
        const originalItems = [...this.items];
        this.items = [];
        for (const it of originalItems) {
          const { w, h } = this.getInstanceSize(it);
          if (this.canPlace(it.bag, it.x, it.y, w, h)) {
            this.items.push(it);
          } else {
            const slot = this.findFreeSlot(it.typeId, it.bag);
            if (slot) {
              it.bag = slot.bag;
              it.x = slot.x;
              it.y = slot.y;
              it.rotated = slot.rotated;
              this.items.push(it);
            } else {
              hadDiscardedOverflow = true;
            }
          }
        }
        for (const tid of overflowToBag) {
          if (!this.addItem(tid)) {
            hadDiscardedOverflow = true;
          }
        }
        if (hadDiscardedOverflow) {
          // お詫び補償：入りきらなかったものが出た場合、各主要アイテムを最大30個まで補充！
          const compItems: ItemTypeId[] = [
            'almond_water',
            'juice_small',
            'juice_medium',
            'juice',
            'energy_bar',
            'battery',
            'plush_light',
            'cloth',
            'needle',
          ];
          for (const cid of compItems) {
            const cur = this.countItemType(cid);
            const toAdd = Math.max(0, 30 - cur);
            for (let k = 0; k < toAdd; k++) {
              if (!this.addItem(cid)) break;
            }
          }
          this.overflowCompensationNotice = true;
          this.save();
        }
        if (data.plushChargeSeconds && typeof data.plushChargeSeconds === 'object') {
          this.plushChargeSeconds = { ...data.plushChargeSeconds };
        }
        if (data.plushInsertedBatteries && typeof data.plushInsertedBatteries === 'object') {
          this.plushInsertedBatteries = { ...data.plushInsertedBatteries };
        }
        if (data.unlockedMaps && typeof data.unlockedMaps === 'object') {
          const cleaned: Record<string, DiscoveredLevelMap> = {};
          for (const [k, v] of Object.entries(data.unlockedMaps)) {
            // 昔の古い地図キー（統合前の 'level-1' や 'test-room' など）を削除する
            if (k === 'level-1' || k === 'test-room' || !v) continue;
            cleaned[k] = v;
          }
          this.unlockedMaps = cleaned;
        }
        if (typeof data.serverUrl === 'string' && data.serverUrl.trim()) {
          this.serverUrl = data.serverUrl.trim().slice(0, 120);
        } else {
          this.serverUrl = DEFAULT_ONLINE_SERVER_URL;
        }
        if (typeof data.craneCredits === 'number' && Number.isFinite(data.craneCredits)) {
          this.craneCredits = Math.max(0, Math.floor(data.craneCredits));
        }
        if (typeof data.redCoins === 'number' && Number.isFinite(data.redCoins)) {
          this.redCoins = Math.max(0, Math.floor(data.redCoins));
        }
        if (typeof data.blueCoins === 'number' && Number.isFinite(data.blueCoins)) {
          this.blueCoins = Math.max(0, Math.floor(data.blueCoins));
        }
        if (data.entityBreeding && typeof data.entityBreeding === 'object') {
          this.entityBreeding = {
            companions: Array.isArray(data.entityBreeding.companions)
              ? data.entityBreeding.companions
              : [],
            specialBoxes:
              typeof data.entityBreeding.specialBoxes === 'number'
                ? Math.max(0, Math.floor(data.entityBreeding.specialBoxes))
                : 0,
            blueBoxes:
              typeof data.entityBreeding.blueBoxes === 'number'
                ? Math.max(0, Math.floor(data.entityBreeding.blueBoxes))
                : 0,
            defeatedEnemies:
              data.entityBreeding.defeatedEnemies && typeof data.entityBreeding.defeatedEnemies === 'object'
                ? { ...data.entityBreeding.defeatedEnemies }
                : {},
            weapons: Array.isArray(data.entityBreeding.weapons) ? data.entityBreeding.weapons : [],
            cookedDishes:
              data.entityBreeding.cookedDishes && typeof data.entityBreeding.cookedDishes === 'object'
                ? { ...data.entityBreeding.cookedDishes }
                : {},
            adventure: data.entityBreeding.adventure ?? null,
            selectedTargetEnemy:
              typeof data.entityBreeding.selectedTargetEnemy === 'string'
                ? data.entityBreeding.selectedTargetEnemy
                : 'bacteria',
          };
        } else {
          this.entityBreeding = createEmptyBreedingSave();
        }
        this.redeemedSerialCodes = Array.isArray(data.redeemedSerialCodes)
          ? data.redeemedSerialCodes.filter((c): c is string => typeof c === 'string')
          : [];
        // この更新を適用した際に一度だけコインの数を 100 にする！
        if (!data.coinUpdate100Applied) {
          this.craneCredits = 100;
          this.coinUpdate100Applied = true;
          this.save();
        } else {
          this.coinUpdate100Applied = true;
        }
        if (typeof data.bestClearedDifficulty === 'string') {
          this.bestClearedDifficulty = data.bestClearedDifficulty;
        }
        if (typeof data.playerName === 'string' && data.playerName.trim()) {
          this.playerName = data.playerName.trim().slice(0, 24);
        }
        if (typeof data.roomId === 'string' && data.roomId.trim()) {
          this.roomId = data.roomId.trim().slice(0, 24);
        }
        if (typeof data.partyName === 'string') {
          this.partyName = data.partyName.trim().slice(0, 24);
        }
        if (typeof data.backupCode === 'string' && data.backupCode.trim()) {
          this.backupCode = data.backupCode.trim().toUpperCase();
        } else {
          this.backupCode = this.generateBackupCode();
          this.save();
        }
        return;
      }
    } catch {
      // Fallback
    }

    this.items = [];
    this.mainHand = null;
    this.subHand = null;
    this.basket = [];
    this.smallBagCount = 0;
    this.largeBagCount = 0;
    this.backupCode = this.generateBackupCode();
    this.flashlightSeconds = FLASHLIGHT_MAX_SECONDS;
    this.craneCredits = 10;
    this.addItem('almond_water', 'main');
    this.addItem('battery', 'main');
    this.addItem('juice', 'main');
    this.addItem('energy_bar', 'main');
    this.addItem('pen', 'main');
    this.addItem('eraser', 'main');
    this.addItem('paper', 'main');
  }

  private generateId(): string {
    return `item_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }
}
