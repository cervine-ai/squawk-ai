const { app, BrowserWindow, ipcMain, safeStorage, shell, Menu, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const providers = require('./providers');

const dataDir = () => app.getPath('userData');
const dataFile = () => path.join(dataDir(), 'squawk-data.json');
const secretsFile = () => path.join(dataDir(), 'squawk-keys.json');

// ---------- storage ----------

function writeAtomic(file, text) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
}

function loadData() {
  const file = dataFile();
  if (!fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, 'utf8');
  try {
    return JSON.parse(text);
  } catch {
    // Keep the unreadable file instead of overwriting it.
    fs.renameSync(file, `${file}.corrupt-${Date.now()}`);
    return null;
  }
}

function saveData(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.worlds)) throw new Error('Refusing to save invalid data.');
  fs.mkdirSync(dataDir(), { recursive: true });
  writeAtomic(dataFile(), JSON.stringify(data));
  return true;
}

// API keys live in their own file, encrypted with the OS keychain when available.
function readSecrets() {
  try { return JSON.parse(fs.readFileSync(secretsFile(), 'utf8')); } catch { return {}; }
}

function writeSecrets(s) {
  fs.mkdirSync(dataDir(), { recursive: true });
  writeAtomic(secretsFile(), JSON.stringify(s));
}

function getKey(id) {
  const entry = readSecrets()[id];
  if (!entry) return '';
  if (entry.enc) return safeStorage.decryptString(Buffer.from(entry.enc, 'base64'));
  return entry.plain || '';
}

function setKey(id, key) {
  const s = readSecrets();
  if (!key) delete s[id];
  else if (safeStorage.isEncryptionAvailable()) s[id] = { enc: safeStorage.encryptString(key).toString('base64') };
  else s[id] = { plain: key };
  writeSecrets(s);
}

// ---------- IPC ----------

const safe = (fn) => async (_e, ...args) => {
  try { return { ok: true, value: await fn(...args) }; } catch (err) { return { ok: false, error: err.message || String(err) }; }
};

ipcMain.handle('data:load', safe(() => loadData()));
ipcMain.handle('data:save', safe((data) => saveData(data)));
ipcMain.handle('key:set', safe((id, key) => setKey(String(id), String(key || '').trim())));
ipcMain.handle('key:status', safe((ids) => {
  const s = readSecrets();
  return Object.fromEntries((ids || []).map((id) => [id, Boolean(s[id])]));
}));
ipcMain.handle('ai:chat', safe(({ provider, messages, temperature }) =>
  providers.chat(provider, getKey(provider?.id), messages, temperature)));
// Export: ask where to save, then write the text the page produced.
ipcMain.handle('file:save', async (e, name, text) => {
  try {
    if (typeof text !== 'string' || text.length > 80e6) throw new Error('Nothing valid to save.');
    const win = BrowserWindow.fromWebContents(e.sender);
    const safeName = String(name || 'export.squawk.json').replace(/[\\/:*?"<>|]/g, '_');
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      defaultPath: path.join(app.getPath('documents'), safeName),
      filters: [{ name: 'Squawk AI export', extensions: ['json'] }],
    });
    if (canceled || !filePath) return { ok: true, value: null };
    fs.writeFileSync(filePath, text, 'utf8');
    return { ok: true, value: filePath };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
});
ipcMain.handle('avatars:list', safe(() =>
  JSON.parse(fs.readFileSync(path.join(__dirname, 'assets', 'avatars', 'credits.json'), 'utf8'))));
ipcMain.handle('ai:models', safe((provider) => providers.listModels(provider, getKey(provider?.id))));

// ---------- updates ----------
// An installed copy (from the Setup exe) updates itself with electron-updater, which checks the
// public releases repo, verifies the download's sha512 and runs the installer. Other copies
// (portable exe, unpacked folder, npm start) can only point you to the installer download.

const RELEASES = 'cervine-ai/squawk-ai-releases';
const DOWNLOAD_PREFIX = `https://github.com/${RELEASES}/releases/`;
const installed = () => app.isPackaged && !process.env.PORTABLE_EXECUTABLE_DIR &&
  fs.existsSync(path.join(path.dirname(process.execPath), `Uninstall ${app.getName()}.exe`));
let updater = null;
function getUpdater() {
  if (updater) return updater;
  updater = require('electron-updater').autoUpdater;
  updater.autoDownload = false;
  updater.autoInstallOnAppQuit = true;
  updater.on('download-progress', (p) => {
    for (const w of BrowserWindow.getAllWindows()) w.webContents.send('update:progress', Math.round(p.percent));
  });
  return updater;
}

const notesText = (n) => (Array.isArray(n) ? n.map((x) => x.note).join('\n') : String(n || '')).replace(/<[^>]+>/g, '').slice(0, 3000);

ipcMain.handle('app:version', safe(() => app.getVersion()));
ipcMain.handle('update:check', safe(async () => {
  const current = app.getVersion();
  if (installed()) {
    const r = await getUpdater().checkForUpdates();
    const u = r?.updateInfo;
    return { current, auto: true, version: u?.version || current, notes: notesText(u?.releaseNotes), size: u?.files?.[0]?.size || 0 };
  }
  const res = await fetch(`https://api.github.com/repos/${RELEASES}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
  if (res.status === 404) return { current, auto: false, version: current };
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  const j = await res.json();
  const setup = (j.assets || []).find((a) => /setup.*\.exe$/i.test(a.name));
  return { current, auto: false, version: String(j.tag_name || '').replace(/^v/i, ''), notes: notesText(j.body), size: setup?.size || 0, url: setup?.browser_download_url || j.html_url };
}));
ipcMain.handle('update:download', safe(async () => {
  if (!installed()) throw new Error('Only an installed copy can update itself.');
  await getUpdater().downloadUpdate();
  return true;
}));
ipcMain.handle('update:install', safe(() => {
  if (!installed()) throw new Error('Only an installed copy can update itself.');
  setImmediate(() => getUpdater().quitAndInstall(true, true)); // silent install, then reopen
  return true;
}));
ipcMain.handle('update:open', safe((url) => {
  if (typeof url !== 'string' || !url.startsWith(DOWNLOAD_PREFIX)) throw new Error('Not a Squawk AI release link.');
  return shell.openExternal(url);
}));

// ---------- window ----------

function createWindow() {
  const win = new BrowserWindow({
    width: 1320,
    height: 880,
    minWidth: 820,
    minHeight: 600,
    backgroundColor: '#000000',
    title: 'Squawk AI',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('before-input-event', (_e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools();
  });
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
