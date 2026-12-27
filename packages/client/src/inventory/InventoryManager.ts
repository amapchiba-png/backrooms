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
  smallBagUnlocked: boolean;
  flashlightSeconds: number;
  craneCredits: number;
  bestClearedDifficulty: string | null;
}

const STORAGE_KEY = 'backrooms_inventory_v1';

type ChangeListener = () => void;

export class InventoryManager {
  items: InventoryItem[] = [];
  mainHand: InventoryItem | null = null;
  smallBagUnlocked = false;
  flashlightSeconds = FLASHLIGHT_MAX_SECONDS;
  craneCredits = 10;
  bestClearedDifficulty: string | null = null;

  private readonly listeners = new Set<ChangeListener>();

  constructor() {
    this.load();
  }

  onChange(listener: ChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    this.save();
    for (const listener of this.listeners) {
      listener();
    }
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
    if (!slot) {
      return null;
    }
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

  getItemById(instanceId: string): InventoryItem | null {
    if (this.mainHand?.instanceId === instanceId) {
      return this.mainHand;
    }
    return this.items.find((i) => i.instanceId === instanceId) ?? null;
  }

  moveItem(
    instanceId: string,
    targetBag: BagKind,
    x: number,
    y: number,
    rotated?: boolean,
  ): boolean {
    const isFromMainHand = this.mainHand?.instanceId === instanceId;
    const item = isFromMainHand
      ? this.mainHand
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
    }

    this.emit();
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
   * すでにメインハンドに別のアイテムがある場合はカバンに戻す（戻せない場合は入れ替え不可）。
   */
  equipToMainHand(instanceId: string): boolean {
    if (this.mainHand?.instanceId === instanceId) {
      return true;
    }
    const idx = this.items.findIndex((i) => i.instanceId === instanceId);
    if (idx === -1) return false;

    const targetItem = this.items[idx];
    const previousHand = this.mainHand;

    // Remove target from bag temporarily
    this.items.splice(idx, 1);

    if (previousHand) {
      const slot = this.findFreeSlot(previousHand.typeId, previousHand.bag);
      if (!slot) {
        // Restore target back
        this.items.splice(idx, 0, targetItem);
        return false;
      }
      previousHand.bag = slot.bag;
      previousHand.x = slot.x;
      previousHand.y = slot.y;
      previousHand.rotated = slot.rotated;
      this.items.push(previousHand);
    }

    this.mainHand = targetItem;
    this.emit();
    return true;
  }

  /**
   * メインハンドを空にする（懐中電灯を使えるようにする）
   */
  unequipMainHand(): boolean {
    if (!this.mainHand) return true;
    const item = this.mainHand;
    const slot = this.findFreeSlot(item.typeId, item.bag);
    if (!slot) {
      return false;
    }
    item.bag = slot.bag;
    item.x = slot.x;
    item.y = slot.y;
    item.rotated = slot.rotated;
    this.items.push(item);
    this.mainHand = null;
    this.emit();
    return true;
  }

  removeItem(instanceId: string): InventoryItem | null {
    if (this.mainHand?.instanceId === instanceId) {
      const removed = this.mainHand;
      this.mainHand = null;
      this.emit();
      return removed;
    }
    const idx = this.items.findIndex((i) => i.instanceId === instanceId);
    if (idx === -1) return null;
    const [removed] = this.items.splice(idx, 1);
    this.emit();
    return removed;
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
    // Persist periodically without spamming every frame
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

  save(): void {
    try {
      const payload: SerializedInventoryState = {
        version: 1,
        items: this.items,
        mainHand: this.mainHand,
        smallBagUnlocked: this.smallBagUnlocked,
        flashlightSeconds: this.flashlightSeconds,
        craneCredits: this.craneCredits,
        bestClearedDifficulty: this.bestClearedDifficulty,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota / private mode errors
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
        return;
      }
    } catch {
      // Fallback to starter kit
    }

    // Initial starter kit for a brand-new player
    this.items = [];
    this.mainHand = null;
    this.smallBagUnlocked = false;
    this.flashlightSeconds = FLASHLIGHT_MAX_SECONDS;
    this.craneCredits = 10;
    this.addItem('almond_water', 'main');
    this.addItem('battery', 'main');
    this.addItem('juice', 'main');
    this.addItem('energy_bar', 'main');
    this.addItem('pen', 'main');
  }

  private generateId(): string {
    return `item_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }
}
