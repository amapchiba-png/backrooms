import {
  FLASHLIGHT_MAX_SECONDS,
  ITEM_DEFINITIONS,
  MAIN_BAG_COLS,
  MAIN_BAG_ROWS,
  SMALL_BAG_COLS,
  SMALL_BAG_ROWS,
  type ItemTypeId,
} from '@backrooms/shared';

export type BagKind = 'main' | 'small';

export const BASKET_MAX_TYPES = 3;
export const BASKET_MAX_PER_TYPE = 2;

export interface InventoryItem {
  instanceId: string;
  typeId: ItemTypeId;
  bag: BagKind;
  x: number;
  y: number;
  rotated: boolean;
}

export interface SerializedInventoryState {
  version: number;
  items: InventoryItem[];
  mainHand: InventoryItem | null;
  basket: InventoryItem[];
  smallBagUnlocked: boolean;
  flashlightSeconds: number;
  craneCredits: number;
  bestClearedDifficulty: string | null;
  playerName: string;
  roomId: string;
}

const STORAGE_KEY = 'backrooms_inventory_v1';

type ChangeListener = () => void;

export class InventoryManager {
  items: InventoryItem[] = [];
  mainHand: InventoryItem | null = null;
  basket: InventoryItem[] = [];
  basketDroppedInWorld = false;
  smallBagUnlocked = false;
  flashlightSeconds = FLASHLIGHT_MAX_SECONDS;
  craneCredits = 10;
  bestClearedDifficulty: string | null = null;
  playerName = 'Wanderer';
  roomId = 'default';

  private readonly listeners = new Set<ChangeListener>();
  private readonly sharedBasketChannel: BroadcastChannel | null;

  constructor() {
    this.load();
    this.sharedBasketChannel =
      typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('backrooms_shared_basket') : null;
    if (this.sharedBasketChannel) {
      this.sharedBasketChannel.onmessage = (event) => {
        const msg = event.data as { roomId: string; basket: InventoryItem[] };
        if (!msg || msg.roomId !== this.roomId || !Array.isArray(msg.basket)) return;
        this.basket = msg.basket.filter((i) => Boolean(ITEM_DEFINITIONS[i.typeId]));
        this.save();
        for (const listener of this.listeners) {
          listener();
        }
      };
    }
  }

  onChange(listener: ChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(broadcastBasket = false): void {
    this.save();
    if (broadcastBasket && this.sharedBasketChannel) {
      this.sharedBasketChannel.postMessage({
        roomId: this.roomId,
        basket: this.basket,
      });
    }
    for (const listener of this.listeners) {
      listener();
    }
  }

  setBasketDropped(dropped: boolean): void {
    this.basketDroppedInWorld = dropped;
    this.emit(true);
  }

  setPlayerProfile(playerName: string, roomId: string): void {
    this.playerName = playerName.trim().slice(0, 24) || 'Wanderer';
    this.roomId = roomId.trim().slice(0, 24) || 'default';
    this.emit();
  }

  getBagDimensions(bag: BagKind): { cols: number; rows: number } {
    if (bag === 'main') {
      return { cols: MAIN_BAG_COLS, rows: MAIN_BAG_ROWS };
    }
    return { cols: SMALL_BAG_COLS, rows: SMALL_BAG_ROWS };
  }

  getItemSize(typeId: ItemTypeId, rotated: boolean): { w: number; h: number } {
    const def = ITEM_DEFINITIONS[typeId];
    return rotated ? { w: def.height, h: def.width } : { w: def.width, h: def.height };
  }

  canPlace(
    bag: BagKind,
    x: number,
    y: number,
    w: number,
    h: number,
    ignoreInstanceId?: string,
  ): boolean {
    if (bag === 'small' && !this.smallBagUnlocked) {
      return false;
    }
    const { cols, rows } = this.getBagDimensions(bag);
    if (x < 0 || y < 0 || x + w > cols || y + h > rows) {
      return false;
    }

    for (const existing of this.items) {
      if (existing.bag !== bag) continue;
      if (ignoreInstanceId && existing.instanceId === ignoreInstanceId) continue;
      const es = this.getItemSize(existing.typeId, existing.rotated);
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
    const bagsToTry: BagKind[] = preferredBag
      ? preferredBag === 'main'
        ? this.smallBagUnlocked
          ? ['main', 'small']
          : ['main']
        : ['small', 'main']
      : this.smallBagUnlocked
        ? ['main', 'small']
        : ['main'];

    for (const bag of bagsToTry) {
      if (bag === 'small' && !this.smallBagUnlocked) continue;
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

    // Fallback: if bag is full, try adding to Item Basket (3 types, 2 per type)
    if (this.canAddToBasket(typeId)) {
      const item: InventoryItem = {
        instanceId: this.generateId(),
        typeId,
        bag: 'main',
        x: 0,
        y: 0,
        rotated: false,
      };
      this.basket.push(item);
      this.emit();
      return item;
    }

    return null;
  }

  /**
   * アイテムのかご（大きさ無関係・3種類まで・各種類2個まで）
   */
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

  moveToBasket(instanceId: string): boolean {
    if (this.isInBasket(instanceId)) return true;

    const fromHand = this.mainHand?.instanceId === instanceId;
    const bagIdx = this.items.findIndex((i) => i.instanceId === instanceId);
    const item = fromHand ? this.mainHand : bagIdx >= 0 ? this.items[bagIdx] : null;
    if (!item) return false;

    if (!this.canAddToBasket(item.typeId, instanceId)) {
      return false;
    }

    if (fromHand) {
      this.mainHand = null;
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
    if (this.mainHand?.instanceId === instanceId) {
      return this.mainHand;
    }
    return (
      this.items.find((i) => i.instanceId === instanceId) ??
      this.basket.find((i) => i.instanceId === instanceId) ??
      null
    );
  }

  moveItem(
    instanceId: string,
    targetBag: BagKind,
    x: number,
    y: number,
    rotated?: boolean,
  ): boolean {
    const isFromMainHand = this.mainHand?.instanceId === instanceId;
    const basketIdx = this.basket.findIndex((i) => i.instanceId === instanceId);
    const isFromBasket = basketIdx !== -1;

    const item = isFromMainHand
      ? this.mainHand
      : isFromBasket
        ? this.basket[basketIdx]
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
    } else if (isFromBasket) {
      this.basket.splice(basketIdx, 1);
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

  /**
   * メインハンドに入れるアイテムの大きさは関係なく入れられる。
   * カバンからも、アイテムのかごからも装備可能。
   */
  equipToMainHand(instanceId: string): boolean {
    if (this.mainHand?.instanceId === instanceId) {
      return true;
    }

    const bagIdx = this.items.findIndex((i) => i.instanceId === instanceId);
    const basketIdx = this.basket.findIndex((i) => i.instanceId === instanceId);
    if (bagIdx === -1 && basketIdx === -1) return false;

    const targetItem = bagIdx !== -1 ? this.items[bagIdx] : this.basket[basketIdx];
    const previousHand = this.mainHand;

    if (bagIdx !== -1) {
      this.items.splice(bagIdx, 1);
    } else {
      this.basket.splice(basketIdx, 1);
    }

    if (previousHand) {
      const slot = this.findFreeSlot(previousHand.typeId, previousHand.bag);
      if (slot) {
        previousHand.bag = slot.bag;
        previousHand.x = slot.x;
        previousHand.y = slot.y;
        previousHand.rotated = slot.rotated;
        this.items.push(previousHand);
      } else if (this.canAddToBasket(previousHand.typeId)) {
        this.basket.push(previousHand);
      } else {
        // Restore target back
        if (bagIdx !== -1) {
          this.items.splice(bagIdx, 0, targetItem);
        } else {
          this.basket.splice(basketIdx, 0, targetItem);
        }
        return false;
      }
    }

    this.mainHand = targetItem;
    this.emit(basketIdx !== -1);
    return true;
  }

  unequipMainHand(): boolean {
    if (!this.mainHand) return true;
    const item = this.mainHand;
    const slot = this.findFreeSlot(item.typeId, item.bag);
    if (slot) {
      item.bag = slot.bag;
      item.x = slot.x;
      item.y = slot.y;
      item.rotated = slot.rotated;
      this.items.push(item);
      this.mainHand = null;
      this.emit();
      return true;
    }
    if (this.canAddToBasket(item.typeId)) {
      this.basket.push(item);
      this.mainHand = null;
      this.emit();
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

  unlockSmallBag(): boolean {
    if (this.smallBagUnlocked) return false;
    this.smallBagUnlocked = true;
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

  hasAxolotlInMainHand(): boolean {
    return this.mainHand?.typeId === 'axolotl_plush';
  }

  consumeAxolotlInMainHand(): boolean {
    if (!this.hasAxolotlInMainHand()) return false;
    this.mainHand = null;
    this.emit();
    return true;
  }

  addCraneCredits(amount: number): void {
    this.craneCredits = Math.max(0, this.craneCredits + amount);
    this.emit();
  }

  markDifficultyCleared(difficultyId: string): void {
    this.bestClearedDifficulty = difficultyId;
    this.emit();
  }

  getTotalItemCount(): number {
    return this.items.length + this.basket.length + (this.mainHand ? 1 : 0);
  }

  save(): void {
    try {
      const payload: SerializedInventoryState = {
        version: 2,
        items: this.items,
        mainHand: this.mainHand,
        basket: this.basket,
        smallBagUnlocked: this.smallBagUnlocked,
        flashlightSeconds: this.flashlightSeconds,
        craneCredits: this.craneCredits,
        bestClearedDifficulty: this.bestClearedDifficulty,
        playerName: this.playerName,
        roomId: this.roomId,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const data = JSON.parse(raw) as Partial<SerializedInventoryState>;
        if (Array.isArray(data.items)) {
          this.items = data.items.filter((i) => Boolean(ITEM_DEFINITIONS[i.typeId]));
        }
        if (data.mainHand && ITEM_DEFINITIONS[data.mainHand.typeId]) {
          this.mainHand = data.mainHand;
        }
        if (Array.isArray(data.basket)) {
          this.basket = data.basket.filter((i) => Boolean(ITEM_DEFINITIONS[i.typeId]));
        }
        this.smallBagUnlocked = Boolean(data.smallBagUnlocked);
        if (typeof data.flashlightSeconds === 'number' && Number.isFinite(data.flashlightSeconds)) {
          this.flashlightSeconds = Math.max(0, Math.min(FLASHLIGHT_MAX_SECONDS, data.flashlightSeconds));
        }
        if (typeof data.craneCredits === 'number' && Number.isFinite(data.craneCredits)) {
          this.craneCredits = Math.max(0, Math.floor(data.craneCredits));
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
        return;
      }
    } catch {
      // Fallback
    }

    this.items = [];
    this.mainHand = null;
    this.basket = [];
    this.smallBagUnlocked = false;
    this.flashlightSeconds = FLASHLIGHT_MAX_SECONDS;
    this.craneCredits = 10;
    this.addItem('almond_water', 'main');
    this.addItem('battery', 'main');
    this.addItem('juice', 'main');
    this.addItem('energy_bar', 'main');
    this.addItem('pen', 'main');
    this.addItem('eraser', 'main');
  }

  private generateId(): string {
    return `item_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }
}
