export interface TransceiverCallbacks {
  getPlayerName: () => string;
  onSend: (mode: 'direct' | 'group', target: string, text: string) => void;
  onSendVoiceChunk: (
    mode: 'direct' | 'group',
    target: string,
    sampleRate: number,
    pcm16Base64: string,
  ) => void;
  onIncomingVoice?: (sender: string, target: string) => void;
  onClose: () => void;
}

const VOICE_TARGET_SAMPLE_RATE = 12000;
const VOICE_CHUNK_SAMPLES = 2400; // 200ms at 12kHz

function pcm16ToBase64(samples: Int16Array): string {
  const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToFloat32(b64: string): Float32Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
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
  private readonly voiceBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly voiceStatusEl: HTMLSpanElement;
  private readonly micMeterFillEl: HTMLDivElement;
  private readonly channel: BroadcastChannel | null;

  private voiceStream: MediaStream | null = null;
  private captureCtx: AudioContext | null = null;
  private captureProcessor: ScriptProcessorNode | null = null;
  private captureSource: MediaStreamAudioSourceNode | null = null;
  private playbackCtx: AudioContext | null = null;
  private nextPlayTime = 0;
  private pcmBuffer: number[] = [];

  private voiceActive = false;
  private micMuted = false;
  private activeVoiceTarget = '全体';
  private activeVoiceMode: 'direct' | 'group' = 'group';
  private lastIncomingToastAt = 0;

  constructor(callbacks: TransceiverCallbacks) {
    this.callbacks = callbacks;
    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card helper-modal-card">
        <div class="modal-header">
          <h2 data-title>📻 トランシーバー</h2>
          <button class="btn btn-secondary" data-action="close">閉じる（通話継続）</button>
        </div>
        <div class="helper-form">
          <label data-target-label>連絡したい相手の名前</label>
          <input type="text" data-target-input placeholder="例: Wanderer / 空欄なら全員" maxlength="32" />
          <label>テキストメッセージ（任意）</label>
          <input type="text" data-msg-input placeholder="例: Level 0にいます、応答せよ！" maxlength="120" />
          <div class="transceiver-btn-row">
            <button class="btn btn-primary" data-action="send">📡 メッセージ送信</button>
            <button class="btn btn-accent" data-action="voice">🎙️ ボイス通話開始</button>
          </div>
          <div class="voice-controls-row">
            <button type="button" class="btn btn-small btn-secondary hidden" data-action="mute">🎙️ マイクON</button>
            <div class="mic-meter"><div class="mic-meter-fill" data-mic-meter></div></div>
          </div>
          <span class="voice-status" data-voice-status>🎙️ ボイスチャット: 待機中（通話開始後は閉じても歩きながら通話できます）</span>
        </div>
        <div class="comms-log" data-log></div>
      </div>
    `;

    this.titleEl = this.root.querySelector('[data-title]')!;
    this.targetLabelEl = this.root.querySelector('[data-target-label]')!;
    this.targetInput = this.root.querySelector('[data-target-input]')!;
    this.messageInput = this.root.querySelector('[data-msg-input]')!;
    this.logEl = this.root.querySelector('[data-log]')!;
    this.voiceBtn = this.root.querySelector('[data-action="voice"]')!;
    this.muteBtn = this.root.querySelector('[data-action="mute"]')!;
    this.voiceStatusEl = this.root.querySelector('[data-voice-status]')!;
    this.micMeterFillEl = this.root.querySelector('[data-mic-meter]')!;

    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.root.querySelector('[data-action="send"]')?.addEventListener('click', () => this.submit());
    this.voiceBtn.addEventListener('click', () => {
      void this.toggleVoiceChat();
    });
    this.muteBtn.addEventListener('click', () => {
      this.micMuted = !this.micMuted;
      this.muteBtn.textContent = this.micMuted ? '🔇 ミュート中' : '🎙️ マイクON';
      this.muteBtn.classList.toggle('btn-danger', this.micMuted);
      this.muteBtn.classList.toggle('btn-secondary', !this.micMuted);
    });

    this.channel =
      typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('backrooms_transceiver') : null;
    if (this.channel) {
      this.channel.onmessage = (event) => {
        const data = event.data as {
          kind?: 'voice' | 'text';
          mode: 'direct' | 'group';
          target: string;
          sender: string;
          text?: string;
          sampleRate?: number;
          pcm16Base64?: string;
        };
        if (data?.kind === 'voice' && data.pcm16Base64 && data.sampleRate) {
          this.receiveVoiceChunk(
            data.mode,
            data.target,
            data.sender,
            data.sampleRate,
            data.pcm16Base64,
          );
        } else if (data && data.text) {
          this.appendLog(
            `[受信/${data.mode === 'group' ? `グループ:${data.target}` : `宛先:${data.target}`}] ${data.sender}: ${data.text}`,
            'incoming',
          );
        }
      };
    }
  }

  get isVoiceActive(): boolean {
    return this.voiceActive;
  }

  private ensurePlaybackCtx(): AudioContext | null {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.playbackCtx) {
      this.playbackCtx = new AudioCtx();
    }
    if (this.playbackCtx.state === 'suspended') {
      void this.playbackCtx.resume().catch(() => {});
    }
    return this.playbackCtx;
  }

  private playRadioBeep(freq = 1150): void {
    const ctx = this.ensurePlaybackCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.085);
  }

  /**
   * サーバーまたは別タブから届いたリアルタイム音声チャンクをトランシーバー音質で再生する
   */
  receiveVoiceChunk(
    mode: 'direct' | 'group',
    target: string,
    sender: string,
    sampleRate: number,
    pcm16Base64: string,
  ): void {
    const myName = this.callbacks.getPlayerName().trim().toLowerCase();
    const cleanTarget = target.trim().toLowerCase();
    const isBroadcast = !cleanTarget || cleanTarget === '全体' || cleanTarget === 'all';

    if (mode === 'direct' && !isBroadcast) {
      const callingSender =
        this.voiceActive && this.activeVoiceTarget.trim().toLowerCase() === sender.trim().toLowerCase();
      if (cleanTarget !== myName && !callingSender) {
        return;
      }
    } else if (mode === 'group' && !isBroadcast) {
      const myGroup = this.targetInput.value.trim().toLowerCase() || this.activeVoiceTarget.trim().toLowerCase();
      if (myGroup && myGroup !== '全体' && myGroup !== cleanTarget) {
        return;
      }
    }

    const ctx = this.ensurePlaybackCtx();
    if (!ctx) return;

    try {
      const float32 = base64ToFloat32(pcm16Base64);
      if (float32.length === 0) return;

      const audioBuf = ctx.createBuffer(1, float32.length, sampleRate);
      audioBuf.getChannelData(0).set(float32);

      const src = ctx.createBufferSource();
      src.buffer = audioBuf;

      // トランシーバーらしいクリアな無線帯域フィルタ（350Hz〜3400Hz）
      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.value = 1450;
      bandpass.Q.value = 0.7;

      const gain = ctx.createGain();
      gain.gain.value = 1.35;

      src.connect(bandpass);
      bandpass.connect(gain);
      gain.connect(ctx.destination);

      const now = ctx.currentTime;
      if (this.nextPlayTime < now) {
        this.nextPlayTime = now + 0.04;
      }
      src.start(this.nextPlayTime);
      this.nextPlayTime += audioBuf.duration;

      const nowMs = Date.now();
      if (nowMs - this.lastIncomingToastAt > 3500) {
        this.lastIncomingToastAt = nowMs;
        this.playRadioBeep(1320);
        this.appendLog(`🔊 [通話受信 / ${target || '全体'}] ${sender} が話しています`, 'incoming');
        this.callbacks.onIncomingVoice?.(sender, target || '全体');
      }
    } catch {
      // Ignore malformed chunk
    }
  }

  private async toggleVoiceChat(): Promise<void> {
    if (this.voiceActive) {
      this.stopVoiceChat();
      return;
    }
    const target = this.targetInput.value.trim() || '全体';
    if (!navigator.mediaDevices?.getUserMedia) {
      this.voiceStatusEl.textContent = '⚠ このブラウザはマイク通話に対応していません（HTTPS環境が必要です）';
      return;
    }

    try {
      this.ensurePlaybackCtx();
      this.voiceStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const capCtx = new AudioCtx();
      if (capCtx.state === 'suspended') {
        await capCtx.resume();
      }
      this.captureCtx = capCtx;

      const source = capCtx.createMediaStreamSource(this.voiceStream);
      const processor = capCtx.createScriptProcessor(4096, 1, 1);
      // Silent sink so ScriptProcessorNode runs in all browsers without local echo
      const silentGain = capCtx.createGain();
      silentGain.gain.value = 0;

      this.captureSource = source;
      this.captureProcessor = processor;
      this.pcmBuffer = [];
      this.activeVoiceTarget = target;
      this.activeVoiceMode = this.mode;
      this.micMuted = false;
      this.voiceActive = true;

      const ratio = capCtx.sampleRate / VOICE_TARGET_SAMPLE_RATE;

      processor.onaudioprocess = (ev) => {
        if (!this.voiceActive) return;
        const input = ev.inputBuffer.getChannelData(0);

        // Compute RMS volume for live meter & noise gate
        let sumSq = 0;
        for (let i = 0; i < input.length; i++) {
          sumSq += input[i] * input[i];
        }
        const rms = Math.sqrt(sumSq / input.length);
        const meterPct = this.micMuted ? 0 : Math.min(100, Math.round(rms * 420));
        this.micMeterFillEl.style.width = `${meterPct}%`;

        if (this.micMuted || rms < 0.008) {
          return;
        }

        // Downsample cleanly to 12kHz Int16 PCM
        const outLen = Math.floor(input.length / ratio);
        for (let i = 0; i < outLen; i++) {
          const sample = Math.max(-1, Math.min(1, input[Math.floor(i * ratio)]));
          this.pcmBuffer.push(sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767));
        }

        while (this.pcmBuffer.length >= VOICE_CHUNK_SAMPLES) {
          const slice = this.pcmBuffer.splice(0, VOICE_CHUNK_SAMPLES);
          const int16 = new Int16Array(slice);
          const b64 = pcm16ToBase64(int16);
          this.callbacks.onSendVoiceChunk(
            this.activeVoiceMode,
            this.activeVoiceTarget,
            VOICE_TARGET_SAMPLE_RATE,
            b64,
          );
          this.channel?.postMessage({
            kind: 'voice',
            mode: this.activeVoiceMode,
            target: this.activeVoiceTarget,
            sender: this.callbacks.getPlayerName(),
            sampleRate: VOICE_TARGET_SAMPLE_RATE,
            pcm16Base64: b64,
          });
        }
      };

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(capCtx.destination);

      this.playRadioBeep(980);
      this.voiceBtn.textContent = '📞 ボイス通話終了';
      this.voiceBtn.classList.remove('btn-accent');
      this.voiceBtn.classList.add('btn-danger');
      this.muteBtn.classList.remove('hidden');
      this.muteBtn.textContent = '🎙️ マイクON';
      this.muteBtn.classList.remove('btn-danger');
      this.muteBtn.classList.add('btn-secondary');
      this.voiceStatusEl.textContent = `🎙️ オンライン通話中（${target}）— 閉じても歩きながら通話できます！`;
      this.appendLog(`🎙️ [オンライン通話開始 → ${target}] リアルタイム音声送信中`, 'sent');
    } catch {
      this.voiceStatusEl.textContent = '⚠ マイクの許可が必要です（ブラウザ設定を確認してください）';
    }
  }

  stopVoiceChat(): void {
    this.voiceActive = false;
    this.micMuted = false;
    this.pcmBuffer = [];
    this.micMeterFillEl.style.width = '0%';
    if (this.captureProcessor) {
      this.captureProcessor.disconnect();
      this.captureProcessor = null;
    }
    if (this.captureSource) {
      this.captureSource.disconnect();
      this.captureSource = null;
    }
    if (this.captureCtx) {
      void this.captureCtx.close().catch(() => {});
      this.captureCtx = null;
    }
    if (this.voiceStream) {
      this.voiceStream.getTracks().forEach((t) => t.stop());
      this.voiceStream = null;
    }
    this.voiceBtn.textContent = '🎙️ ボイス通話開始';
    this.voiceBtn.classList.remove('btn-danger');
    this.voiceBtn.classList.add('btn-accent');
    this.muteBtn.classList.add('hidden');
    this.voiceStatusEl.textContent = '🎙️ ボイスチャット: 待機中（通話開始後は閉じても歩きながら通話できます）';
  }

  open(mode: 'direct' | 'group'): void {
    this.mode = mode;
    this.ensurePlaybackCtx();
    if (mode === 'direct') {
      this.titleEl.textContent = '📻 トランシーバー（個人連絡・通話）';
      this.targetLabelEl.textContent = '連絡したい相手の名前（空欄で全員）';
      this.targetInput.placeholder = '例: タロウ / 空欄なら全員に届く';
    } else {
      this.titleEl.textContent = '📡 トランシーバー（グループ連絡・通話）';
      this.targetLabelEl.textContent = '連絡したいグループ名（空欄で全体）';
      this.targetInput.placeholder = '例: 脱出チームA / 空欄なら全体';
    }
    this.root.classList.remove('hidden');
    this.targetInput.focus();
  }

  close(): void {
    // ボイス通話は閉じても継続し、探索しながら話せるようにする！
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

export type ColorCodeId = 'red' | 'blue' | 'yellow' | 'green';

const COLOR_LABELS: Record<ColorCodeId, { label: string; emoji: string; hex: string }> = {
  red: { label: '赤', emoji: '🟥', hex: '#ef4444' },
  blue: { label: '青', emoji: '🟦', hex: '#3b82f6' },
  yellow: { label: '黄', emoji: '🟨', hex: '#eab308' },
  green: { label: '緑', emoji: '🟩', hex: '#22c55e' },
};

export class KeypadModal {
  readonly root: HTMLDivElement;
  private readonly displayEl: HTMLDivElement;
  private readonly hintEl: HTMLDivElement;
  private entered: ColorCodeId[] = [];
  private expectedColors: ColorCodeId[] = ['red', 'blue', 'yellow', 'green'];
  private onUnlock: (() => void) | null = null;
  private readonly onCloseCb: () => void;

  constructor(onClose: () => void) {
    this.onCloseCb = onClose;
    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card keypad-modal-card">
        <div class="modal-header">
          <h2>🎨 Level 1 色パスワード入力</h2>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>
        <div class="keypad-hint" data-hint>落ちている「色紙」と「番号の紙」を確認し、①→②→③→④の順番に色を押してください</div>
        <div class="keypad-display" data-display>⬜ ⬜ ⬜ ⬜</div>
        <div class="color-keypad-grid">
          <button type="button" class="btn color-key-btn" style="background:#dc2626;border-color:#fca5a5" data-color="red">🟥 赤</button>
          <button type="button" class="btn color-key-btn" style="background:#2563eb;border-color:#93c5fd" data-color="blue">🟦 青</button>
          <button type="button" class="btn color-key-btn" style="background:#ca8a04;border-color:#fde047" data-color="yellow">🟨 黄</button>
          <button type="button" class="btn color-key-btn" style="background:#16a34a;border-color:#86efac" data-color="green">🟩 緑</button>
        </div>
        <div class="color-keypad-actions">
          <button type="button" class="btn btn-secondary" data-action="clear">クリア</button>
          <button type="button" class="btn btn-primary" data-action="ok">決定</button>
        </div>
      </div>
    `;

    this.displayEl = this.root.querySelector('[data-display]')!;
    this.hintEl = this.root.querySelector('[data-hint]')!;

    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
    this.root.querySelector('[data-action="clear"]')?.addEventListener('click', () => {
      this.entered = [];
      this.updateDisplay();
    });
    this.root.querySelector('[data-action="ok"]')?.addEventListener('click', () => this.submit());

    this.root.querySelectorAll('[data-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const col = (btn as HTMLElement).dataset.color as ColorCodeId;
        if (this.entered.length < 4) {
          this.entered.push(col);
          this.updateDisplay();
        }
      });
    });
  }

  open(expectedColors: ColorCodeId[], foundCluesText: string, onUnlock: () => void): void {
    this.expectedColors = expectedColors;
    this.onUnlock = onUnlock;
    this.entered = [];
    this.updateDisplay();
    this.hintEl.textContent = foundCluesText
      ? `メモ済みの手がかり: ${foundCluesText}`
      : '落ちている「色紙」と「番号の紙」を確認し、①→②→③→④の順番に色を押してください';
    this.root.classList.remove('hidden');
  }

  close(): void {
    this.root.classList.add('hidden');
    this.onCloseCb();
  }

  private submit(): void {
    const match =
      this.entered.length === 4 &&
      this.entered.every((c, i) => c === this.expectedColors[i]);
    if (match) {
      const cb = this.onUnlock;
      this.close();
      cb?.();
    } else {
      this.hintEl.textContent = '❌ 色の順番が違います！落ちている色紙と番号の紙を確認してください。';
      this.entered = [];
      this.updateDisplay();
    }
  }

  private updateDisplay(): void {
    const slots = [0, 1, 2, 3].map((i) =>
      this.entered[i] ? COLOR_LABELS[this.entered[i]].emoji : '⬜',
    );
    this.displayEl.textContent = slots.join(' ');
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
  private readonly recipientInput: HTMLInputElement;
  private readonly levelDiffInput: HTMLInputElement;
  private readonly letterTextInput: HTMLInputElement;
  private onPickImage: ((url: string) => void) | null = null;
  private onWriteLetter: ((recipient: string, targetLevelStep: number, message: string) => void) | null = null;
  private readonly onCloseCb: () => void;

  constructor(onClose: () => void) {
    this.onCloseCb = onClose;
    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card helper-modal-card">
        <div class="modal-header">
          <h2>📄 紙 ＋ ペン</h2>
          <button class="btn btn-secondary" data-action="close">キャンセル</button>
        </div>

        <div class="settings-section">
          <h3>🖼️ 壁に画像を貼る</h3>
          <label class="btn btn-primary file-upload-btn" style="justify-content:center; padding:11px;">
            📁 画像ファイルを選んで壁に貼る
            <input type="file" accept="image/*" data-wall-img-input hidden />
          </label>
        </div>

        <div class="settings-section">
          <h3>✉️ 鳥のぬいぐるみ用の手紙を書く（手紙 2×3）</h3>
          <div class="helper-form">
            <label>宛先（相手の名前）</label>
            <input type="text" data-letter-recipient placeholder="例: タロウ / Wanderer" maxlength="24" />
            <label>相手のレベル（現在との差: 同じ=4秒 / 1レベルごと=10秒）</label>
            <input type="number" data-letter-level min="0" max="40" value="0" />
            <label>メッセージ</label>
            <input type="text" data-letter-msg placeholder="例: 出口は右の通路にあるよ！" maxlength="120" />
            <button class="btn btn-accent" data-action="write-letter">✉️ 手紙を書く（手紙アイテム作成）</button>
          </div>
        </div>
      </div>
    `;

    this.fileInput = this.root.querySelector('[data-wall-img-input]')!;
    this.recipientInput = this.root.querySelector('[data-letter-recipient]')!;
    this.levelDiffInput = this.root.querySelector('[data-letter-level]')!;
    this.letterTextInput = this.root.querySelector('[data-letter-msg]')!;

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

    this.root.querySelector('[data-action="write-letter"]')?.addEventListener('click', () => {
      const recipient = this.recipientInput.value.trim() || 'Wanderer';
      const targetLevel = Math.max(0, parseInt(this.levelDiffInput.value, 10) || 0);
      const msg = this.letterTextInput.value.trim();
      if (!msg) return;
      this.letterTextInput.value = '';
      const cb = this.onWriteLetter;
      this.close();
      cb?.(recipient, targetLevel, msg);
    });
  }

  open(
    currentStepIndex: number,
    onPickImage: (url: string) => void,
    onWriteLetter: (recipient: string, targetLevelStep: number, message: string) => void,
  ): void {
    this.onPickImage = onPickImage;
    this.onWriteLetter = onWriteLetter;
    this.levelDiffInput.value = String(currentStepIndex);
    this.root.classList.remove('hidden');
  }

  close(): void {
    this.root.classList.add('hidden');
    this.onCloseCb();
  }
}

export class BirdMessageModal {
  readonly root: HTMLDivElement;
  private readonly bodyEl: HTMLDivElement;
  private readonly onCloseCb: () => void;

  constructor(onClose: () => void) {
    this.onCloseCb = onClose;
    this.root = document.createElement('div');
    this.root.className = 'modal-overlay hidden';
    this.root.innerHTML = `
      <div class="modal-card helper-modal-card">
        <div class="modal-header">
          <h2>🐦 鳥のぬいぐるみが手紙を届けました！</h2>
          <button class="btn btn-secondary" data-action="close">閉じる</button>
        </div>
        <div class="bird-mail-card" data-bird-body></div>
      </div>
    `;
    this.bodyEl = this.root.querySelector('[data-bird-body]')!;
    this.root.querySelector('[data-action="close"]')?.addEventListener('click', () => this.close());
  }

  open(sender: string, recipient: string, message: string): void {
    this.bodyEl.innerHTML = `
      <div class="bird-mail-meta">差出人: <strong>${sender}</strong> → 宛先: <strong>${recipient}</strong></div>
      <div class="bird-mail-text">${message}</div>
    `;
    this.root.classList.remove('hidden');
  }

  close(): void {
    this.root.classList.add('hidden');
    this.onCloseCb();
  }
}
