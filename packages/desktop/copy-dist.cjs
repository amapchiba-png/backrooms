const fs = require('node:fs');
const path = require('node:path');

const clientDist = path.resolve(__dirname, '../client/dist');
const targetDist = path.resolve(__dirname, 'app-dist');
const iconSrc = path.resolve(__dirname, '../client/public/icons/app-icon-512-v3.png');
const iconDst = path.resolve(__dirname, 'icon.png');

if (!fs.existsSync(clientDist)) {
  console.error('Error: packages/client/dist not found. Run client build first.');
  process.exit(1);
}

fs.rmSync(targetDist, { recursive: true, force: true });
fs.cpSync(clientDist, targetDist, { recursive: true });
if (fs.existsSync(iconSrc)) {
  fs.copyFileSync(iconSrc, iconDst);
}
console.log('Copied client dist and icon into packages/desktop.');
