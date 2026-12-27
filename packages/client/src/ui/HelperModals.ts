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
