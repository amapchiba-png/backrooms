import type { ClientMessage, ServerMessage } from '@backrooms/shared';

type MessageListener = (message: ServerMessage) => void;
type VoidListener = () => void;

export class NetworkClient {
  private socket: WebSocket | null = null;
  private readonly messageListeners = new Set<MessageListener>();
  private readonly openListeners = new Set<VoidListener>();
  private readonly closeListeners = new Set<VoidListener>();

  get isConnected(): boolean {
    return this.socket?.readyState === WebSocket.OPEN;
  }

  connect(url = this.resolveDefaultUrl()): void {
    if (this.socket && this.socket.readyState <= WebSocket.OPEN) {
      return;
    }

    const socket = new WebSocket(url);
    this.socket = socket;

    socket.addEventListener('open', () => {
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
      this.socket = null;
      for (const listener of this.closeListeners) {
        listener();
      }
    });
  }

  disconnect(): void {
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
