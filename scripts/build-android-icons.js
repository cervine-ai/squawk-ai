// Renders the crow icon into the Android project's launcher icons and splash screens.
// Run with: npx electron scripts/build-android-icons.js   (after `npx cap add android`)
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const res = path.join(root, 'android', 'app', 'src', 'main', 'res');
const svg = fs.readFileSync(path.join(root, 'assets', 'icon.svg'), 'utf8');
const squareSvg = svg.replace(' clip-path="url(#tile)"', ''); // full-bleed art, no rounded corners
const BG = '#6f8a4a';
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

const pngSize = (file) => { const b = fs.readFileSync(file); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
  await win.loadURL('data:text/html,<html><body></body></html>');
  const render = (src, w, h, mode) => win.webContents.executeJavaScript(`new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = ${w}; c.height = ${h};
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      const mode = ${JSON.stringify(mode)};
      if (mode === 'round') { g.beginPath(); g.arc(${w} / 2, ${h} / 2, ${w} / 2, 0, Math.PI * 2); g.clip(); g.drawImage(img, 0, 0, ${w}, ${h}); }
      else if (mode === 'foreground') { const s = ${w} * 72 / 108; g.drawImage(img, (${w} - s) / 2, (${h} - s) / 2, s, s); }
      else if (mode === 'splash') { g.fillStyle = '#000'; g.fillRect(0, 0, ${w}, ${h}); const s = Math.min(${w}, ${h}) * 0.28; g.drawImage(img, (${w} - s) / 2, (${h} - s) / 2, s, s); }
      else g.drawImage(img, 0, 0, ${w}, ${h});
      resolve(c.toDataURL('image/png').split(',')[1]);
    };
    img.onerror = reject;
    img.src = 'data:image/svg+xml;base64,' + ${JSON.stringify(Buffer.from(src).toString('base64'))};
  })`);
  const write = async (file, src, w, h, mode) => fs.writeFileSync(file, Buffer.from(await render(src, w, h, mode), 'base64'));

  for (const [d, k] of Object.entries(DENSITIES)) {
    const dir = path.join(res, `mipmap-${d}`);
    await write(path.join(dir, 'ic_launcher.png'), svg, 48 * k, 48 * k, 'plain');
    await write(path.join(dir, 'ic_launcher_round.png'), squareSvg, 48 * k, 48 * k, 'round');
    await write(path.join(dir, 'ic_launcher_foreground.png'), squareSvg, 108 * k, 108 * k, 'foreground');
  }
  fs.writeFileSync(path.join(res, 'values', 'ic_launcher_background.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BG}</color>\n</resources>\n`);

  let splashes = 0;
  for (const dir of fs.readdirSync(res).filter((d) => d.startsWith('drawable'))) {
    const file = path.join(res, dir, 'splash.png');
    if (!fs.existsSync(file)) continue;
    const [w, h] = pngSize(file);
    await write(file, svg, w, h, 'splash');
    splashes++;
  }
  console.log(`Android icons written; ${splashes} splash screens replaced`);
  app.quit();
});
