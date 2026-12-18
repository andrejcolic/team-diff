const { app, BrowserWindow, ipcMain, clipboard } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { createWorker } = require('tesseract.js');
const { RANKS, generateMatchups, formatForChat } = require('./balancer');
const { parseOcrText, parseLobbyStrips } = require('./ocrParser');

let mainWindow = null;
let ocrWorker = null;

function ensureTrainedDataCache() {
  const cacheDir = path.join(os.tmpdir(), 'team-diff-tesscache');
  const cachedFile = path.join(cacheDir, 'eng.traineddata');
  if (!fs.existsSync(cachedFile)) {
    fs.mkdirSync(cacheDir, { recursive: true });
    const { langPath } = require('@tesseract.js-data/eng');
    const unpackedPath = langPath.replace(/app\.asar(?!\.unpacked)/, 'app.asar.unpacked');
    const gzData = fs.readFileSync(path.join(unpackedPath, 'eng.traineddata.gz'));
    fs.writeFileSync(cachedFile, zlib.gunzipSync(gzData));
  }
  return cacheDir;
}

async function getOcrWorker() {
  if (ocrWorker) return ocrWorker;
  ocrWorker = await createWorker('eng', 1, {
    cachePath: ensureTrainedDataCache(),
    cacheMethod: 'readOnly',
  });
  return ocrWorker;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 780,
    minWidth: 900,
    minHeight: 650,
    backgroundColor: '#091428',
    title: 'Team Diff — LoL Custom Balancer',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', async () => {
  if (ocrWorker) {
    try {
      await ocrWorker.terminate();
    } catch {
      // ignore cleanup errors on exit
    }
    ocrWorker = null;
  }
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('app:getRanks', () => RANKS);

function dataUrlToBuffer(dataUrl) {
  const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, '');
  return Buffer.from(base64, 'base64');
}

ipcMain.handle('ocr:recognize', async (_event, imageDataUrl) => {
  const worker = await getOcrWorker();
  const {
    data: { text },
  } = await worker.recognize(dataUrlToBuffer(imageDataUrl));
  const players = parseOcrText(text);
  return { rawText: text, players };
});

ipcMain.handle('ocr:recognizeLobby', async (_event, strips) => {
  const worker = await getOcrWorker();
  const t1Names = (await worker.recognize(dataUrlToBuffer(strips.t1Names))).data.text;
  const t1Ranks = (await worker.recognize(dataUrlToBuffer(strips.t1Ranks))).data.text;
  const t2Names = (await worker.recognize(dataUrlToBuffer(strips.t2Names))).data.text;
  const t2Ranks = (await worker.recognize(dataUrlToBuffer(strips.t2Ranks))).data.text;
  const players = parseLobbyStrips({ t1Names, t1Ranks, t2Names, t2Ranks });
  return { players };
});

ipcMain.handle('app:generate', (_event, players) => {
  return generateMatchups(players);
});

ipcMain.handle('app:copyChat', (_event, result) => {
  const text = formatForChat(result);
  clipboard.writeText(text);
  return text;
});
