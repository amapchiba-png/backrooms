import type { ClientMessage, ServerMessage } from '@backrooms/shared';

type MessageListener = (message: ServerMessage) => void;
type VoidListener = () => void;

export class NetworkClient {
  private socket: WebSocket | null = null;
  private lastUrl: string | null = null;
  private shouldReconnect = false;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private readonly messageListeners = new Set<MessageListener>();
  private readonly openListeners = new Set<VoidListener>();
  private readonly closeListeners = new Set<VoidListener>();

  get isConnected(): boolean {
    return this.socket?.readyState === WebSocket.OPEN;
  }

  connect(url = this.resolveDefaultUrl()): void {
    this.lastUrl = url;
    this.shouldReconnect = true;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.socket && this.socket.readyState <= WebSocket.OPEN) {
      return;
    }

    const socket = new WebSocket(url);
    this.socket = socket;

    socket.addEventListener('open', () => {
      if (this.pingTimer !== null) clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => {
        if (this.isConnected) {
          this.send({ type: 'ping', timestamp: Date.now() });
        }
      }, 20000);
      for (const listener of this.openListeners) {
        listener();
      }
    });

    socket.addEventListener('message', (event) => {
      if (typeof event.data !== 'string') {
        return;
      }

      try {
        const message = JSON.parse(event.data) as ServerMessage;
        for (const listener of this.messageListeners) {
          listener(message);
        }
      } catch {
        console.warn('[network] Ignored malformed message from server.');
      }
    });

    socket.addEventListener('close', () => {
      if (this.socket === socket) {
        this.socket = null;
      }
      if (this.pingTimer !== null) {
        clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      for (const listener of this.closeListeners) {
        listener();
      }
      if (this.shouldReconnect && this.lastUrl) {
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          if (this.shouldReconnect && this.lastUrl && !this.socket) {
            this.connect(this.lastUrl);
          }
        }, 3000);
      }
    });
  }

  disconnect(): void {
    this.shouldReconnect = false;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.socket?.close();
    this.socket = null;
  }

  send(message: ClientMessage): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return;
    }
    this.socket.send(JSON.stringify(message));
  }

  onMessage(listener: MessageListener): () => void {
    this.messageListeners.add(listener);
    return () => this.messageListeners.delete(listener);
  }

  onOpen(listener: VoidListener): () => void {
    this.openListeners.add(listener);
    return () => this.openListeners.delete(listener);
  }

  onClose(listener: VoidListener): () => void {
    this.closeListeners.add(listener);
    return () => this.closeListeners.delete(listener);
  }

  private resolveDefaultUrl(): string {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws`;
  }
}
