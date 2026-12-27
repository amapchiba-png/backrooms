# Backrooms Co-op Game

Vite + TypeScript + Three.js と WebSocket マルチプレイサーバーで構成された、Backrooms 系 3D 協力ホラーゲームの初期プロジェクトです。

## 構成

```text
packages/
├── shared/   # クライアント・サーバー共通の型定義・通信プロトコル・定数
├── client/   # Vite + TypeScript + Three.js クライアント
└── server/   # Node.js + TypeScript + ws マルチプレイサーバー
```

### `packages/client/src`
- `core/` — Three.js レンダラー・シーン・カメラ・メインループ
- `network/` — WebSocket クライアント
- `world/` — レベル（Level 0 など）の生成・管理用ディレクトリ
- `player/` — FPS 操作・他プレイヤー同期用ディレクトリ
- `entities/` — エンティティ（敵 AI・描画）用ディレクトリ
- `audio/` — 環境音・空間音響・ボイスチャット用ディレクトリ
- `ui/` — HUD・ロビー・メニュー用ディレクトリ

### `packages/server/src`
- `index.ts` — WebSocket サーバー起動
- `RoomManager.ts` — ルームの作成・参加・退出管理
- `Room.ts` — ルーム内プレイヤー管理・ブロードキャスト・ティックループ基盤

## コマンド

```bash
# 依存関係のインストール
npm install

# クライアント + サーバーを同時起動
npm run dev

# 個別起動
npm run dev:client
npm run dev:server

# 型チェック
npm run typecheck

# 全体ビルド
npm run build
```

## デフォルトポート
- Client (Vite): `http://localhost:5173`
- Server (WebSocket): `ws://localhost:3001/ws`（Vite のプロキシ経由で `/ws` に接続）
