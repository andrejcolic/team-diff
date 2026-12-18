const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('fileInput');
const dropPrompt = document.getElementById('dropPrompt');
const previewImg = document.getElementById('previewImg');
const statusBar = document.getElementById('statusBar');
const playersList = document.getElementById('playersList');
const generateBtn = document.getElementById('generateBtn');
const copyBtn = document.getElementById('copyBtn');
const demoBtn = document.getElementById('demoBtn');
const clearBtn = document.getElementById('clearBtn');
const teamsContainer = document.getElementById('teamsContainer');
const scoreSummary = document.getElementById('scoreSummary');

let availableRanks = [];
let lastResult = null;
const playerRows = [];

function setStatus(message, type = '') {
  statusBar.textContent = message;
  statusBar.className = `status-bar ${type}`.trim();
}

function buildPlayersTable() {
  playersList.innerHTML = '';
  playerRows.length = 0;

  for (let i = 0; i < 10; i++) {
    const row = document.createElement('div');
    row.className = 'player-row';

    const idx = document.createElement('span');
    idx.className = 'player-idx';
    idx.textContent = `${i + 1}.`;

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.placeholder = `Igrač ${i + 1}`;

    const rankSelect = document.createElement('select');
    for (const r of availableRanks) {
      const opt = document.createElement('option');
      opt.value = r.label;
      opt.textContent = r.label;
      rankSelect.appendChild(opt);
    }

    row.appendChild(idx);
    row.appendChild(nameInput);
    row.appendChild(rankSelect);
    playersList.appendChild(row);

    playerRows.push({ nameInput, rankSelect });
  }
}

function setPlayers(players) {
  for (let i = 0; i < 10; i++) {
    const p = players[i];
    playerRows[i].nameInput.value = p ? p.name : '';
    playerRows[i].rankSelect.value = p && p.rank ? p.rank : 'Unranked';
  }
}

function getPlayers() {
  return playerRows.map((r) => ({
    name: r.nameInput.value.trim(),
    rank: r.rankSelect.value,
  }));
}

function preprocessCrop(img, x1Ratio, x2Ratio) {
  const sx = Math.floor(img.width * x1Ratio);
  const sw = Math.floor(img.width * (x2Ratio - x1Ratio));
  const sh = img.height;
  const w = sw * 2;
  const h = sh * 2;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, 0, sw, sh, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    let inv = 255 - lum;
    if (inv > 195) inv = 255;
    else if (inv < 90) inv = 0;
    d[i] = d[i + 1] = d[i + 2] = inv;
    d[i + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

function loadImageElement(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });
}

async function processImageFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    setStatus('Molim te ubaci validnu sliku (PNG/JPG).', 'error');
    return;
  }

  const reader = new FileReader();
  reader.onload = async () => {
    const dataUrl = reader.result;
    previewImg.src = dataUrl;
    previewImg.classList.remove('hidden');
    dropPrompt.classList.add('hidden');

    setStatus('Čitam imena i rankove sa screenshota...');
    try {
      const img = await loadImageElement(dataUrl);
      let players;
      if (img.width > img.height * 1.5) {
        const strips = {
          t1Names: preprocessCrop(img, 0.09, 0.32),
          t1Ranks: preprocessCrop(img, 0.37, 0.50),
          t2Names: preprocessCrop(img, 0.59, 0.82),
          t2Ranks: preprocessCrop(img, 0.87, 1.00),
        };
        ({ players } = await window.teamDiff.recognizeLobby(strips));
      } else {
        const processed = preprocessCrop(img, 0, 1);
        ({ players } = await window.teamDiff.recognizeImage(processed));
      }

      setPlayers(players);
      if (players.length === 0) {
        setStatus('Nisam uspeo da pročitam igrače — probaj jasniji screenshot ili unesi ručno.', 'error');
      } else {
        setStatus(`Pročitano ${players.length} igrača. Proveri tabelu i klikni Generiši timove.`, 'ok');
      }
    } catch (err) {
      setStatus(`Greška pri čitanju slike: ${err.message}`, 'error');
    }
  };
  reader.readAsDataURL(file);
}

function renderResult(result) {
  lastResult = result;
  copyBtn.disabled = false;
  generateBtn.textContent = 'Reroll';

  teamsContainer.innerHTML = '';

  const header = document.createElement('div');
  header.className = 'matchup-header-row';
  header.innerHTML = `
    <div class="col-blue">Plavi Tim</div>
    <div class="col-role">Rola</div>
    <div class="col-red">Crveni Tim</div>
  `;
  teamsContainer.appendChild(header);

  for (const m of result.matchups) {
    const card = document.createElement('div');
    card.className = 'matchup-card';
    card.innerHTML = `
      <div class="team-side blue">
        <span class="player-name">${escapeHtml(m.blue.name)}</span>
        <span class="player-rank">${escapeHtml(m.blue.rank)}</span>
      </div>
      <div class="role-badge">${escapeHtml(m.role)}</div>
      <div class="team-side red">
        <span class="player-name">${escapeHtml(m.red.name)}</span>
        <span class="player-rank">${escapeHtml(m.red.rank)}</span>
      </div>
    `;
    teamsContainer.appendChild(card);
  }

  scoreSummary.classList.remove('hidden');
  scoreSummary.innerHTML = `
    <span>Plavi tim skor: <strong style="color:var(--blue)">${result.blueTotal}</strong></span>
    <span>Razlika: <strong>${result.diff}</strong></span>
    <span>Crveni tim skor: <strong style="color:var(--red)">${result.redTotal}</strong></span>
  `;
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

dropzone.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', (e) => {
  if (e.target.files[0]) processImageFile(e.target.files[0]);
});

dropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzone.classList.add('dragover');
});
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('dragover');
  if (e.dataTransfer.files[0]) processImageFile(e.dataTransfer.files[0]);
});

window.addEventListener('paste', (e) => {
  const items = e.clipboardData && e.clipboardData.items;
  if (!items) return;
  for (const item of items) {
    if (item.type.startsWith('image/')) {
      const file = item.getAsFile();
      if (file) processImageFile(file);
      break;
    }
  }
});

generateBtn.addEventListener('click', async () => {
  const players = getPlayers().filter((p) => p.name.length > 0);
  if (players.length < 2 || players.length % 2 !== 0) {
    setStatus('Unesi paran broj igrača (idealno 10 za 5v5).', 'error');
    return;
  }
  try {
    const result = await window.teamDiff.generateMatchups(players);
    renderResult(result);
    setStatus('Timovi i role su generisani! Klikni Reroll za novu kombinaciju.', 'ok');
  } catch (err) {
    setStatus(err.message, 'error');
  }
});

copyBtn.addEventListener('click', async () => {
  if (!lastResult) return;
  await window.teamDiff.copyChat(lastResult);
  setStatus('Kopirano u clipboard! Nalepi u LoL chat ili Discord.', 'ok');
});

demoBtn.addEventListener('click', () => {
  setPlayers([
    { name: 'Marko', rank: 'Diamond II' },
    { name: 'Nikola', rank: 'Diamond III' },
    { name: 'Jovan', rank: 'Emerald I' },
    { name: 'Stefan', rank: 'Emerald II' },
    { name: 'Luka', rank: 'Platinum I' },
    { name: 'Petar', rank: 'Platinum III' },
    { name: 'Miloš', rank: 'Gold I' },
    { name: 'Filip', rank: 'Gold II' },
    { name: 'Aleksa', rank: 'Silver I' },
    { name: 'Vuk', rank: 'Silver II' },
  ]);
  setStatus('Ubačen primer od 10 igrača. Klikni Generiši timove.', 'ok');
});

clearBtn.addEventListener('click', () => {
  setPlayers([]);
  previewImg.classList.add('hidden');
  previewImg.src = '';
  dropPrompt.classList.remove('hidden');
  teamsContainer.innerHTML = `
    <div class="empty-state">
      <p>Ubaci screenshot lobija i klikni <strong>Generiši timove</strong>.</p>
    </div>
  `;
  scoreSummary.classList.add('hidden');
  copyBtn.disabled = true;
  generateBtn.textContent = 'Generiši timove';
  lastResult = null;
  setStatus('Očišćeno.');
});

(async () => {
  availableRanks = await window.teamDiff.getRanks();
  buildPlayersTable();
})();
