export interface TransceiverCallbacks {
  onSend: (mode: 'direct' | 'group', target: string, text: string) => void;
  onClose: () => void;
}

export class TransceiverModal {
  readonly root: HTMLDivElement;
  private mode: 'direct' | 'group' = 'direct';
  private readonly callbacks: TransceiverCallbacks;

  private readonly titleEl: HTMLHeadingElement;
  private readonly targetLabelEl: HTMLLabelElement;
  private readonly targetInput: HTMLInputElement;
  private readonly messageInput: HTMLInputElement;
  private readonly logEl: HTMLDivElement;
  private readonly channel: BroadcastChannel | null;

  constructor(callbacks: TransceiverCallbacks) {
    this.callbacks = callbacks;
    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card helper-modal-card">
        <div class="modal-header">
          <h2 data-title>📻 トランシーバー</h2>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>
        <div class="helper-form">
          <label data-target-label>連絡したい相手の名前</label>
          <input type="text" data-target-input placeholder="例: Wanderer / M.E.G.隊員" maxlength="32" />
          <label>メッセージ（任意）</label>
          <input type="text" data-msg-input placeholder="例: Level 0にいます、応答せよ！" maxlength="120" />
          <button class="btn btn-primary" data-action="send">📡 連絡する</button>
        </div>
        <div class="comms-log" data-log></div>
      </div>
    `;

    this.titleEl = this.root.querySelector('[data-title]')!;
    this.targetLabelEl = this.root.querySelector('[data-target-label]')!;
    this.targetInput = this.root.querySelector('[data-target-input]')!;
    this.messageInput = this.root.querySelector('[data-msg-input]')!;
    this.logEl = this.root.querySelector('[data-log]')!;

    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.root.querySelector('[data-action="send"]')?.addEventListener('click', () => this.submit());

    // Cross-tab BroadcastChannel so transceiver works live across tabs even on GitHub Pages!
    this.channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('backrooms_transceiver') : null;
    if (this.channel) {
      this.channel.onmessage = (event) => {
        const data = event.data as { mode: string; target: string; sender: string; text: string };
        if (data && data.text) {
          this.appendLog(
            `[受信/${data.mode === 'group' ? `グループ:${data.target}` : `宛先:${data.target}`}] ${data.sender}: ${data.text}`,
            'incoming',
          );
        }
      };
    }
  }

  open(mode: 'direct' | 'group'): void {
    this.mode = mode;
    if (mode === 'direct') {
      this.titleEl.textContent = '📻 トランシーバー（個人連絡）';
      this.targetLabelEl.textContent = '連絡したい相手の名前';
      this.targetInput.placeholder = '例: タロウ / M.E.G.探索者';
    } else {
      this.titleEl.textContent = '📡 トランシーバー（グループ連絡）';
      this.targetLabelEl.textContent = '連絡したいグループ名';
      this.targetInput.placeholder = '例: 脱出チームA / Level3999攻略班';
    }
    this.root.classList.remove('hidden');
    this.targetInput.focus();
  }

  close(): void {
    this.root.classList.add('hidden');
    this.callbacks.onClose();
  }

  appendLog(line: string, kind: 'sent' | 'incoming' | 'system' = 'system'): void {
    const div = document.createElement('div');
    div.className = `comms-line comms-${kind}`;
    div.textContent = line;
    this.logEl.appendChild(div);
    this.logEl.scrollTop = this.logEl.scrollHeight;
  }

  private submit(): void {
    const target = this.targetInput.value.trim();
    if (!target) {
      this.appendLog('⚠ 名前またはグループ名を入力してください。', 'system');
      return;
    }
    const text = this.messageInput.value.trim() || '応答してください！';

    if (this.mode === 'direct') {
      this.appendLog(`[送信 → ${target}] ${text}`, 'sent');
    } else {
      this.appendLog(`[グループ送信 → #${target}] ${text}`, 'sent');
    }

    this.callbacks.onSend(this.mode, target, text);
    this.channel?.postMessage({ mode: this.mode, target, sender: 'あなた', text });
    this.messageInput.value = '';

    // Atmospheric simulated reply for solo / GitHub Pages play
    const currentMode = this.mode;
    window.setTimeout(() => {
      if (currentMode === 'direct') {
        const replies = [
          `…ザザッ…こちら${target}！聞こえてるぞ。緑の光る出口を目指せ！`,
          `…ザッ…${target}だ。アーモンドウォーターで正気度を保てよ！`,
          `…応答あり（${target}）: 敵が近くを徘徊してる、懐中電灯の電池に気をつけて！`,
        ];
        this.appendLog(
          `[受信 ← ${target}] ${replies[Math.floor(Math.random() * replies.length)]}`,
          'incoming',
        );
      } else {
        const replies = [
          `[#${target} / 隊員A] 了解！Level 3999に向けてルートを進んでるよ！`,
          `[#${target} / 隊員B] グループ通信受信！ウーパールーパーをメインハンドに持つと安心だぞ！`,
          `[#${target} / 隊員C] 壁にペンで目印を残しておいた、気をつけて進め！`,
        ];
        this.appendLog(replies[Math.floor(Math.random() * replies.length)], 'incoming');
      }
    }, 650);
  }
}

export class WallPenModal {
  readonly root: HTMLDivElement;
  private readonly input: HTMLInputElement;
  private onSubmit: ((text: string) => void) | null = null;
  private onCloseCb: () => void;

  constructor(onClose: () => void) {
    this.onCloseCb = onClose;
    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card helper-modal-card">
        <div class="modal-header">
          <h2>🖊️ ペン（壁に文を残す）</h2>
          <button class="btn btn-secondary" data-action="close">キャンセル</button>
        </div>
        <div class="helper-form">
          <label>目の前の壁に書き残すメッセージ</label>
          <input type="text" data-pen-input placeholder="例: この先に行き止まり / 出口は右！" maxlength="48" />
          <button class="btn btn-primary" data-action="write">壁に書く</button>
        </div>
      </div>
    `;

    this.input = this.root.querySelector('[data-pen-input]')!;
    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.root.querySelector('[data-action="write"]')?.addEventListener('click', () => {
      const val = this.input.value.trim();
      if (!val) return;
      const cb = this.onSubmit;
      this.input.value = '';
      this.close();
      cb?.(val);
    });
  }

  open(onSubmit: (text: string) => void): void {
    this.onSubmit = onSubmit;
    this.root.classList.remove('hidden');
    this.input.focus();
  }

  close(): void {
    this.root.classList.add('hidden');
    this.onCloseCb();
  }
}

export class KeypadModal {
  readonly root: HTMLDivElement;
  private readonly displayEl: HTMLDivElement;
  private readonly hintEl: HTMLDivElement;
  private entered = '';
  private expectedCode = '3999';
  private onUnlock: (() => void) | null = null;
  private readonly onCloseCb: () => void;

  constructor(onClose: () => void) {
    this.onCloseCb = onClose;
    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card keypad-modal-card">
        <div class="modal-header">
          <h2>🔢 Level 1 エレベーター・キーパッド</h2>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>
        <div class="keypad-hint" data-hint>壁に書かれた4桁コードを入力するか、倉庫の鍵を見つけてください</div>
        <div class="keypad-display" data-display>----</div>
        <div class="keypad-grid">
          ${['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK']
            .map((k) => `<button type="button" class="btn btn-secondary keypad-key" data-key="${k}">${k}</button>`)
            .join('')}
        </div>
      </div>
    `;

    this.displayEl = this.root.querySelector('[data-display]')!;
    this.hintEl = this.root.querySelector('[data-hint]')!;

    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.root.querySelectorAll('[data-key]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = (btn as HTMLElement).dataset.key ?? '';
        this.handleKey(key);
      });
    });
  }

  open(expectedCode: string, onUnlock: () => void): void {
    this.expectedCode = expectedCode;
    this.onUnlock = onUnlock;
    this.entered = '';
    this.updateDisplay();
    this.hintEl.textContent = 'スタート付近の壁に書かれた4桁コードを入力してください（鍵を拾っても自動解錠されます）';
    this.root.classList.remove('hidden');
  }

  close(): void {
    this.root.classList.add('hidden');
    this.onCloseCb();
  }

  private handleKey(key: string): void {
    if (key === 'C') {
      this.entered = '';
      this.updateDisplay();
      return;
    }
    if (key === 'OK') {
      if (this.entered === this.expectedCode) {
        const cb = this.onUnlock;
        this.close();
        cb?.();
      } else {
        this.hintEl.textContent = '❌ パスコードが違います！スタート付近の壁の数字を確認してください。';
        this.entered = '';
        this.updateDisplay();
      }
      return;
    }
    if (this.entered.length < 4) {
      this.entered += key;
      this.updateDisplay();
    }
  }

  private updateDisplay(): void {
    this.displayEl.textContent = this.entered.padEnd(4, '-');
  }
}

import { ITEM_DEFINITIONS } from '@backrooms/shared';
import type { InventoryManager } from '../inventory/InventoryManager';
import { getItemIconDataUrl } from '../inventory/ItemArt';

export interface WorldBasketModalCallbacks {
  onPickupBasket: () => void;
  onClose: () => void;
}

export class WorldBasketModal {
  readonly root: HTMLDivElement;
  private readonly inventory: InventoryManager;
  private readonly callbacks: WorldBasketModalCallbacks;
  private readonly contentsEl: HTMLDivElement;
  private readonly depositEl: HTMLDivElement;
  private isOpen = false;

  constructor(inventory: InventoryManager, callbacks: WorldBasketModalCallbacks) {
    this.inventory = inventory;
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card helper-modal-card">
        <div class="modal-header">
          <div>
            <h2>🧺 共有アイテムのかご（中身）</h2>
            <p class="modal-sub">他のプレイヤーが入れたアイテムも出し入れできます（3種類・各2個まで）</p>
          </div>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>

        <div class="section-label">かごの中身（タップで取り出す）</div>
        <div class="world-basket-grid" data-contents></div>

        <div class="section-label">自分のカバンからかごに入れる</div>
        <div class="world-basket-grid" data-deposit></div>

        <div class="world-basket-footer">
          <button class="btn btn-accent" data-action="pickup-basket">🧺 かごを回収して持ち運ぶ</button>
        </div>
      </div>
    `;

    this.contentsEl = this.root.querySelector('[data-contents]')!;
    this.depositEl = this.root.querySelector('[data-deposit]')!;

    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.root.querySelector('[data-action="pickup-basket"]')?.addEventListener('click', () => {
      this.callbacks.onPickupBasket();
      this.close();
    });

    this.inventory.onChange(() => {
      if (this.isOpen) this.render();
    });
  }

  open(): void {
    this.isOpen = true;
    this.root.classList.remove('hidden');
    this.render();
  }

  close(): void {
    this.isOpen = false;
    this.root.classList.add('hidden');
    this.callbacks.onClose();
  }

  private render(): void {
    this.contentsEl.innerHTML = '';
    if (this.inventory.basket.length === 0) {
      this.contentsEl.innerHTML = `<div class="hand-empty">かごは空です</div>`;
    } else {
      for (const item of this.inventory.basket) {
        const def = ITEM_DEFINITIONS[item.typeId];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'basket-item-pill';
        btn.style.borderColor = def.accentColor;
        btn.style.backgroundColor = def.bgColor;
        btn.innerHTML = `<img src="${getItemIconDataUrl(item.typeId)}" alt="${def.shortName}" /><span>${def.shortName} を取る</span>`;
        btn.addEventListener('click', () => {
          if (!this.inventory.moveFromBasketToBag(item.instanceId)) {
            alert('カバンに空きスペースがありません！');
          }
          this.render();
        });
        this.contentsEl.appendChild(btn);
      }
    }

    this.depositEl.innerHTML = '';
    const bagItems = [...this.inventory.items];
    if (this.inventory.mainHand) bagItems.unshift(this.inventory.mainHand);
    if (bagItems.length === 0) {
      this.depositEl.innerHTML = `<div class="hand-empty">カバンにアイテムがありません</div>`;
    } else {
      for (const item of bagItems.slice(0, 12)) {
        const def = ITEM_DEFINITIONS[item.typeId];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'basket-item-pill';
        btn.style.borderColor = def.accentColor;
        btn.style.backgroundColor = def.bgColor;
        btn.innerHTML = `<img src="${getItemIconDataUrl(item.typeId)}" alt="${def.shortName}" /><span>＋ ${def.shortName}</span>`;
        btn.addEventListener('click', () => {
          if (!this.inventory.moveToBasket(item.instanceId)) {
            alert('かごがいっぱいです（3種類まで・各種類2個まで）');
          }
          this.render();
        });
        this.depositEl.appendChild(btn);
      }
    }
  }
}

export class WallImageModal {
  readonly root: HTMLDivElement;
  private readonly fileInput: HTMLInputElement;
  private onPickImage: ((url: string) => void) | null = null;
  private readonly onCloseCb: () => void;

  constructor(onClose: () => void) {
    this.onCloseCb = onClose;
    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card helper-modal-card">
        <div class="modal-header">
          <h2>🖼️ 紙＋ペン（壁に画像を貼る）</h2>
          <button class="btn btn-secondary" data-action="close">キャンセル</button>
        </div>
        <div class="helper-form">
          <p class="modal-sub">目の前の壁に貼り付けたい画像ファイルを選んでください（消しゴムで消すこともできます）</p>
          <label class="btn btn-primary file-upload-btn" style="justify-content:center; padding:14px;">
            📁 画像ファイルを選んで壁に貼る
            <input type="file" accept="image/*" data-wall-img-input hidden />
          </label>
        </div>
      </div>
    `;

    this.fileInput = this.root.querySelector('[data-wall-img-input]')!;
    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.fileInput.addEventListener('change', () => {
      const file = this.fileInput.files?.[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      this.fileInput.value = '';
      const cb = this.onPickImage;
      this.close();
      cb?.(url);
    });
  }

  open(onPickImage: (url: string) => void): void {
    this.onPickImage = onPickImage;
    this.root.classList.remove('hidden');
  }

  close(): void {
    this.root.classList.add('hidden');
    this.onCloseCb();
  }
}
