@echo off
cd /d "%~dp0"
echo BACKROOMS 3999 単体デスクトップアプリを起動しています（Edge不要）...
if not exist "node_modules\electron" (
  echo 初回のみ Electron をインストールします...
  call npm install
)
call npm run desktop
