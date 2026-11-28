// Assembles the web files for the Android app into www/ (Capacitor's webDir).
// Keeps the desktop layout (www/src/index.html loads ../assets and ../providers.js).
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const www = path.join(root, 'www');

fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(www, { recursive: true });
fs.cpSync(path.join(root, 'src'), path.join(www, 'src'), { recursive: true });
fs.cpSync(path.join(root, 'assets'), path.join(www, 'assets'), {
  recursive: true,
  filter: (src) => !/icon\.(svg|ico)$/.test(src),
});
fs.copyFileSync(path.join(root, 'providers.js'), path.join(www, 'providers.js'));

// On the phone the page itself talks to AI providers, so allow outgoing connections.
const indexFile = path.join(www, 'src', 'index.html');
const html = fs.readFileSync(indexFile, 'utf8');
const patched = html.replace("script-src 'self'", "script-src 'self'; connect-src *");
if (patched === html) throw new Error('Could not find the CSP to patch in src/index.html');
fs.writeFileSync(indexFile, patched);

// Capacitor opens www/index.html; send it to the real page.
fs.writeFileSync(path.join(www, 'index.html'),
  '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=src/index.html">' +
  '<style>html,body{background:#000;margin:0}</style></head><body></body></html>\n');

console.log('www/ ready');
