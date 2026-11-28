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

const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

// Capacitor's core script: registers native plugins (App, ApkInstaller) for the page.
fs.copyFileSync(path.join(root, 'node_modules', '@capacitor', 'core', 'dist', 'capacitor.js'), path.join(www, 'capacitor-core.js'));
// The app version, for the in-app updater.
fs.writeFileSync(path.join(www, 'src', 'js', 'app-version.js'), `window.SQUAWK_VERSION = ${JSON.stringify(version)};\n`);

// On the phone the page itself talks to AI providers, so allow outgoing connections.
const indexFile = path.join(www, 'src', 'index.html');
const html = fs.readFileSync(indexFile, 'utf8');
const patched = html
  .replace("script-src 'self'", "script-src 'self'; connect-src *")
  .replace('<script src="../providers.js"></script>',
    '<script src="../capacitor-core.js"></script>\n  <script src="js/app-version.js"></script>\n  <script src="../providers.js"></script>');
if (!patched.includes("connect-src *") || !patched.includes('capacitor-core.js')) throw new Error('Could not patch src/index.html for mobile');
fs.writeFileSync(indexFile, patched);

// Android needs a rising versionCode to accept an update: 1.4.1 -> 10401.
const gradleFile = path.join(root, 'android', 'app', 'build.gradle');
if (fs.existsSync(gradleFile)) {
  const [maj, min, pat] = version.split('.').map((n) => parseInt(n, 10) || 0);
  const gradle = fs.readFileSync(gradleFile, 'utf8')
    .replace(/versionCode \d+/, `versionCode ${maj * 10000 + min * 100 + pat}`)
    .replace(/versionName "[^"]*"/, `versionName "${version}"`);
  fs.writeFileSync(gradleFile, gradle);
}

// Capacitor opens www/index.html; send it to the real page.
fs.writeFileSync(path.join(www, 'index.html'),
  '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=src/index.html">' +
  '<style>html,body{background:#000;margin:0}</style></head><body></body></html>\n');

console.log('www/ ready');
