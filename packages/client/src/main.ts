import './style.css';
import { GameApp } from './core/GameApp';

const container = document.getElementById('app');
if (!container) {
  throw new Error('Missing #app container element.');
}

const app = new GameApp(container);
app.start();

// Register lightweight Service Worker so Android/PC browsers allow installing as a Home Screen / Desktop app icon
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Ignore registration failure on unsupported origins
    });
  });
}

// Optional WebSocket multiplayer connection (gracefully ignored on static GitHub Pages)
if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
  app.network.onOpen(() => {
    console.info('[client] Connected to multiplayer server.');
    app.network.send({
      type: 'join',
      roomId: 'default',
      playerName: 'Wanderer',
    });
  });

  app.network.onClose(() => {
    console.info('[client] Disconnected from multiplayer server.');
  });

  try {
    app.network.connect();
  } catch {
    // Offline / static mode
  }
}
