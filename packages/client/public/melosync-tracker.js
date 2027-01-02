(() => {
  const STORAGE_KEY = 'melosync_game_cards_v1';
  const UNLOCK_SECONDS = 3 * 60 * 60; // 3 hours (10,800 seconds)
  const MELOSYNC_URL = 'https://amapchiba-png.github.io/melosync/';

  const scriptEl =
    document.currentScript || document.querySelector('script[data-melosync-game-id]');
  const gameId = scriptEl?.getAttribute('data-melosync-game-id');
  const gameName = scriptEl?.getAttribute('data-melosync-game-name') || gameId || 'Game';

  if (!gameId) return;

  let pendingSeconds = 0;

  function readPayload() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { version: 1, records: {} };
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.records) {
        return { version: 1, records: {} };
      }
      return { version: 1, records: { ...parsed.records } };
    } catch {
      return { version: 1, records: {} };
    }
  }

  function showUnlockBanner() {
    if (document.getElementById('melosync-unlock-toast')) return;

    const wrap = document.createElement('div');
    wrap.id = 'melosync-unlock-toast';
    wrap.style.cssText = [
      'position:fixed',
      'top:16px',
      'right:16px',
      'z-index:2147483647',
      'max-width:340px',
      'padding:14px 16px',
      'border-radius:16px',
      'background:linear-gradient(135deg,rgba(24,20,48,0.96),rgba(38,22,68,0.96))',
      'color:#f8fafc',
      'font-family:system-ui,-apple-system,sans-serif',
      'box-shadow:0 16px 40px rgba(0,0,0,0.45)',
      'border:1px solid rgba(217,70,239,0.55)',
      'backdrop-filter:blur(10px)',
      'display:flex',
      'flex-direction:column',
      'gap:8px',
    ].join(';');

    wrap.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <span style="font-size:12px;font-weight:800;color:#f0abfc;letter-spacing:0.04em;">🎵 MELOSYNC 音楽カード解放！</span>
        <button type="button" aria-label="閉じる" style="background:none;border:none;color:#94a3b8;cursor:pointer;font-size:16px;line-height:1;padding:0;">×</button>
      </div>
      <div style="font-size:13px;line-height:1.45;color:#e2e8f0;">
        <strong>${gameName}</strong> を累計3時間プレイしました！MeloSyncに音楽カードが追加されました。
      </div>
      <a href="${MELOSYNC_URL}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;justify-content:center;padding:8px 12px;border-radius:10px;background:linear-gradient(135deg,#ec4899,#6366f1);color:#ffffff;font-size:12px;font-weight:700;text-decoration:none;">
        MeloSyncで音楽を聴く ↗
      </a>
    `;

    const closeBtn = wrap.querySelector('button');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => wrap.remove());
    }

    document.body.appendChild(wrap);
    window.setTimeout(() => {
      wrap.remove();
    }, 14000);
  }

  function flushPlaytime() {
    if (pendingSeconds <= 0) return;
    const delta = pendingSeconds;
    pendingSeconds = 0;

    try {
      const payload = readPayload();
      const prev = payload.records[gameId] || { gameId, playSeconds: 0 };
      const wasUnlocked = Boolean(prev.unlockedAt) || (prev.playSeconds || 0) >= UNLOCK_SECONDS;
      const nextSeconds = Math.max(0, Math.floor(Number(prev.playSeconds) || 0)) + delta;
      const now = Date.now();
      const nowUnlocked = wasUnlocked || nextSeconds >= UNLOCK_SECONDS;

      payload.records[gameId] = {
        gameId,
        playSeconds: nextSeconds,
        unlockedAt: prev.unlockedAt || (nowUnlocked ? now : undefined),
        lastPlayedAt: now,
      };

      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));

      if (!wasUnlocked && nowUnlocked) {
        showUnlockBanner();
      }
    } catch {
      // Ignore storage errors
    }
  }

  window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      pendingSeconds += 1;
      if (pendingSeconds >= 5) {
        flushPlaytime();
      }
    }
  }, 1000);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushPlaytime();
    }
  });
  window.addEventListener('pagehide', flushPlaytime);
  window.addEventListener('beforeunload', flushPlaytime);
})();
