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
