const { app, BrowserWindow, ipcMain, clipboard } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { createWorker, PSM } = require('tesseract.js');
const { RANKS, generateMatchups, formatForChat } = require('./balancer');
const { parseOcrText, parseLobbyStrips, cleanPlayerName, extractRankAnchorsFromLines } = require('./ocrParser');

let mainWindow = null;
let ocrWorker = null;

function ensureTrainedDataCache() {
  const cacheDir = path.join(os.tmpdir(), 'team-diff-tesscache');
  fs.mkdirSync(cacheDir, { recursive: true });

  const langs = [
    { code: 'eng', pkg: '@tesseract.js-data/eng' },
    { code: 'nor', pkg: '@tesseract.js-data/nor' },
  ];

  for (const { code, pkg } of langs) {
    const cachedFile = path.join(cacheDir, `${code}.traineddata`);
    if (!fs.existsSync(cachedFile)) {
      const { langPath } = require(pkg);
      const unpackedPath = langPath.replace(/app\.asar(?!\.unpacked)/, 'app.asar.unpacked');
      const gzData = fs.readFileSync(path.join(unpackedPath, `${code}.traineddata.gz`));
      fs.writeFileSync(cachedFile, zlib.gunzipSync(gzData));
    }
  }
  return cacheDir;
}

async function getOcrWorker() {
  if (ocrWorker) return ocrWorker;
  ocrWorker = await createWorker('eng+nor', 1, {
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
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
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

ipcMain.handle('ocr:recognizeRankAnchors', async (_event, { rankStrips, scale }) => {
  const worker = await getOcrWorker();
  await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
  const results = [];
  for (const dataUrl of rankStrips) {
    const {
      data: { lines },
    } = await worker.recognize(dataUrlToBuffer(dataUrl));
    results.push(extractRankAnchorsFromLines(lines, scale));
  }
  return results;
});

ipcMain.handle('ocr:recognizeNames', async (_event, nameDataUrls) => {
  const worker = await getOcrWorker();
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
  const names = [];
  for (const dataUrl of nameDataUrls) {
    const {
      data: { text },
    } = await worker.recognize(dataUrlToBuffer(dataUrl));
    names.push(cleanPlayerName(text || ''));
  }
  await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
  return names;
});

ipcMain.handle('app:generate', (_event, players) => {
  return generateMatchups(players);
});

ipcMain.handle('app:copyChat', (_event, result) => {
  const text = formatForChat(result);
  clipboard.writeText(text);
  return text;
});
