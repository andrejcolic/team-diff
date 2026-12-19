const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('fileInput');
const dropPrompt = document.getElementById('dropPrompt');
const previewContainer = document.getElementById('previewContainer');
const statusBar = document.getElementById('statusBar');
const statusText = document.getElementById('statusText');
const playersList = document.getElementById('playersList');
const generateBtn = document.getElementById('generateBtn');
const generateBtnLabel = document.getElementById('generateBtnLabel');
const flipTeamsBtn = document.getElementById('flipTeamsBtn');
const copyBtn = document.getElementById('copyBtn');
const copyBtnLabel = document.getElementById('copyBtnLabel');
const sortBtn = document.getElementById('sortBtn');
const demoBtn = document.getElementById('demoBtn');
const clearBtn = document.getElementById('clearBtn');
const teamsContainer = document.getElementById('teamsContainer');
const scoreSummary = document.getElementById('scoreSummary');

let availableRanks = [];
let rankScoreMap = new Map();
let lastResult = null;
let swapSelection = null; // { matchupIndex, side: 'blue' | 'red' }
const playerRows = [];

const ROLES = ['Top', 'Jungle', 'Mid', 'ADC', 'Support'];
const ROLE_SHORT = { Top: 'TOP', Jungle: 'JG', Mid: 'MID', ADC: 'ADC', Support: 'SUP' };

const TIER_COLORS = {
  Unranked: '#5C5B5E',
  Iron: '#6E6B6B',
  Bronze: '#9A6342',
  Silver: '#97A8B4',
  Gold: '#C89B3C',
  Platinum: '#259B9A',
  Emerald: '#18A86B',
  Diamond: '#5B74E3',
  Master: '#A855F7',
  Grandmaster: '#E84057',
  Challenger: '#F4C874',
};

// Authentic League of Legends position emblems
const ROLE_ICONS = {
  Top: '<svg class="role-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 3h14l-3.2 3.2H6.2v7.6L3 17V3z"/><path d="M21 21H7l3.2-3.2h7.6v-7.6L21 7v14z" opacity="0.28"/><rect x="10" y="10" width="4" height="4" opacity="0.28"/></svg>',
  Jungle: '<svg class="role-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2c-1.8 3.2-2.6 6.2-2.1 9.5-.8-1.4-2.3-3.1-4.5-4.3 1.4 3 1.9 5.9 1.3 8.8-1.2-.8-2.6-1.3-3.9-1.4 1.8 2 3.3 4.3 4.4 7.4h9.6c1.1-3.1 2.6-5.4 4.4-7.4-1.3.1-2.7.6-3.9 1.4-.6-2.9-.1-5.8 1.3-8.8-2.2 1.2-3.7 2.9-4.5 4.3C14.6 8.2 13.8 5.2 12 2z"/></svg>',
  Mid: '<svg class="role-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 3h7.5L3 10.5V3zm18 18h-7.5L21 13.5V21z" opacity="0.28"/><path d="M18.6 3H21v2.4L5.4 21H3v-2.4L18.6 3z"/></svg>',
  ADC: '<svg class="role-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 3h14l-3.2 3.2H6.2v7.6L3 17V3z" opacity="0.28"/><rect x="10" y="10" width="4" height="4" opacity="0.28"/><path d="M21 21H7l3.2-3.2h7.6v-7.6L21 7v14z"/></svg>',
  Support: '<svg class="role-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.5 3.6L12 9 9.5 5.6 12 2zM3 8.2c2.8 0 5.3 1 7.1 2.8L8.4 15C6.1 13.8 4.2 11.4 3 8.2zm18 0c-1.2 3.2-3.1 5.6-5.4 6.8l-1.7-4c1.8-1.8 4.3-2.8 7.1-2.8zM12 11.2l2.4 5.2L12 22l-2.4-5.6L12 11.2z"/></svg>',
};

const SWAP_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>';

function getTierColor(rankLabel) {
  if (!rankLabel) return TIER_COLORS.Unranked;
  const tier = rankLabel.split(' ')[0];
  return TIER_COLORS[tier] || TIER_COLORS.Unranked;
}

function resolveRankInput(raw) {
  if (!raw || typeof raw !== 'string') return 'Unranked';
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'Unranked';
  const lower = cleaned.toLowerCase();

  const exact = availableRanks.find((r) => r.label.toLowerCase() === lower);
  if (exact) return exact.label;

  if (lower === 'u' || lower === 'unrank') return 'Unranked';
  if (lower === 'm' || lower === 'masters') return 'Master';
  if (lower === 'gm' || lower === 'grand master') return 'Grandmaster';
  if (lower === 'c' || lower === 'chall') return 'Challenger';

  const shortMap = {
    i: 'Iron',
    b: 'Bronze',
    s: 'Silver',
    g: 'Gold',
    p: 'Platinum',
    e: 'Emerald',
    d: 'Diamond',
  };
  const divMap = { '4': 'IV', '3': 'III', '2': 'II', '1': 'I', iv: 'IV', iii: 'III', ii: 'II', i: 'I' };

  const shortMatch = lower.match(/^([ibsgped])\s*([1-4]|iv|iii|ii|i)$/);
  if (shortMatch) {
    return `${shortMap[shortMatch[1]]} ${divMap[shortMatch[2]]}`;
  }

  const parts = lower.split(' ');
  const tierAliases = [
    [/^iron$/, 'Iron'],
    [/^bronze$/, 'Bronze'],
    [/^silver$/, 'Silver'],
    [/^gold$/, 'Gold'],
    [/^plat(?:inum)?$/, 'Platinum'],
    [/^eme(?:rald)?$/, 'Emerald'],
    [/^dia(?:mond)?$/, 'Diamond'],
    [/^master$/, 'Master'],
    [/^grandmaster$/, 'Grandmaster'],
    [/^challenger$/, 'Challenger'],
  ];
  for (const [re, tier] of tierAliases) {
    if (re.test(parts[0])) {
      if (tier === 'Master' || tier === 'Grandmaster' || tier === 'Challenger') return tier;
      const div = divMap[parts[1]] || 'IV';
      return `${tier} ${div}`;
    }
  }

  return null;
}

function closeAllMenus(except = null) {
  document.querySelectorAll('.rank-menu, .lock-menu, .role-swap-menu').forEach((menu) => {
    if (menu !== except) menu.classList.add('hidden');
  });
}

function openFloatingMenu(menu, anchorEl, { align = 'left', matchWidth = false, gap = 2 } = {}) {
  closeAllMenus(menu);
  menu.classList.remove('hidden');

  const anchorRect = anchorEl.getBoundingClientRect();
  if (matchWidth) {
    menu.style.width = `${anchorRect.width}px`;
  }

  const menuRect = menu.getBoundingClientRect();
  const pad = 8;
  const spaceBelow = window.innerHeight - anchorRect.bottom - gap - pad;
  const spaceAbove = anchorRect.top - gap - pad;

  const top = (spaceBelow >= menuRect.height || spaceBelow >= spaceAbove)
    ? anchorRect.bottom + gap
    : Math.max(pad, anchorRect.top - menuRect.height - gap);

  let left = anchorRect.left;
  if (align === 'right') {
    left = anchorRect.right - menuRect.width;
  } else if (align === 'center') {
    left = anchorRect.left + (anchorRect.width - menuRect.width) / 2;
  }
  left = Math.max(pad, Math.min(left, window.innerWidth - menuRect.width - pad));

  menu.style.top = `${Math.round(top)}px`;
  menu.style.left = `${Math.round(left)}px`;
}

function toggleFloatingMenu(menu, anchorEl, options) {
  if (menu.classList.contains('hidden')) {
    openFloatingMenu(menu, anchorEl, options);
  } else {
    menu.classList.add('hidden');
  }
}

document.addEventListener('mousedown', (e) => {
  if (!e.target.closest('.rank-cell, .lock-cell, .role-cell')) {
    closeAllMenus();
  }
});

playersList.addEventListener('scroll', () => closeAllMenus(), { passive: true });
teamsContainer.addEventListener('scroll', () => closeAllMenus(), { passive: true });
window.addEventListener('resize', () => closeAllMenus(), { passive: true });

function setStatus(message, type = '') {
  statusText.textContent = message;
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
    idx.textContent = String(i + 1).padStart(2, '0');

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.placeholder = `Player ${i + 1}`;
    nameInput.setAttribute('aria-label', `Ime igrača ${i + 1}`);

    const rankCell = document.createElement('div');
    rankCell.className = 'rank-cell';

    const tierDot = document.createElement('span');
    tierDot.className = 'tier-dot';
    tierDot.setAttribute('aria-hidden', 'true');

    const rankInput = document.createElement('input');
    rankInput.type = 'text';
    rankInput.className = 'rank-input';
    rankInput.value = 'Unranked';
    rankInput.placeholder = 'e.g. d4';
    rankInput.setAttribute('aria-label', `Rank igrača ${i + 1}`);

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'rank-toggle';
    toggleBtn.setAttribute('aria-label', `Otvori listu rankova za igrača ${i + 1}`);
    toggleBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';

    const menu = document.createElement('div');
    menu.className = 'rank-menu hidden';

    const applyRank = (label) => {
      rankInput.value = label;
      tierDot.style.background = getTierColor(label);
    };

    for (const r of availableRanks) {
      const opt = document.createElement('button');
      opt.type = 'button';
      opt.className = 'rank-option';
      opt.innerHTML = `<span class="rank-option-dot" style="background:${getTierColor(r.label)}"></span><span>${escapeHtml(r.label)}</span>`;
      opt.addEventListener('mousedown', (e) => {
        e.preventDefault();
        applyRank(r.label);
        menu.classList.add('hidden');
      });
      menu.appendChild(opt);
    }

    const commitTypedRank = () => {
      const resolved = resolveRankInput(rankInput.value);
      applyRank(resolved || 'Unranked');
    };

    rankInput.addEventListener('focus', () => rankInput.select());
    rankInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitTypedRank();
        menu.classList.add('hidden');
        rankInput.blur();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        openFloatingMenu(menu, rankCell, { align: 'left', matchWidth: true, gap: 2 });
      } else if (e.key === 'Escape') {
        menu.classList.add('hidden');
      }
    });
    rankInput.addEventListener('blur', () => {
      commitTypedRank();
      setTimeout(() => menu.classList.add('hidden'), 120);
    });

    toggleBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      toggleFloatingMenu(menu, rankCell, { align: 'left', matchWidth: true, gap: 2 });
    });

    rankCell.appendChild(tierDot);
    rankCell.appendChild(rankInput);
    rankCell.appendChild(toggleBtn);
    rankCell.appendChild(menu);

    // Role Lock cell
    const lockCell = document.createElement('div');
    lockCell.className = 'lock-cell';

    const assignedBadge = document.createElement('span');
    assignedBadge.className = 'assigned-badge hidden';
    assignedBadge.setAttribute('aria-hidden', 'true');

    let currentLock = null;
    const lockBtn = document.createElement('button');
    lockBtn.type = 'button';
    lockBtn.className = 'lock-btn';
    lockBtn.title = 'Lock role before generating';
    lockBtn.textContent = 'Auto';

    const lockMenu = document.createElement('div');
    lockMenu.className = 'lock-menu hidden';

    const applyLock = (role) => {
      currentLock = role && ROLES.includes(role) ? role : null;
      if (currentLock) {
        lockBtn.classList.add('locked');
        lockBtn.innerHTML = `${ROLE_ICONS[currentLock]}<span>${ROLE_SHORT[currentLock]}</span>`;
      } else {
        lockBtn.classList.remove('locked');
        lockBtn.textContent = 'Auto';
      }
    };

    const autoOpt = document.createElement('button');
    autoOpt.type = 'button';
    autoOpt.className = 'lock-option';
    autoOpt.textContent = 'Auto (Random)';
    autoOpt.addEventListener('mousedown', (e) => {
      e.preventDefault();
      applyLock(null);
      lockMenu.classList.add('hidden');
    });
    lockMenu.appendChild(autoOpt);

    for (const r of ROLES) {
      const opt = document.createElement('button');
      opt.type = 'button';
      opt.className = 'lock-option';
      opt.innerHTML = `${ROLE_ICONS[r]}<span>${r}</span>`;
      opt.addEventListener('mousedown', (e) => {
        e.preventDefault();
        applyLock(r);
        lockMenu.classList.add('hidden');
      });
      lockMenu.appendChild(opt);
    }

    lockBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      toggleFloatingMenu(lockMenu, lockCell, { align: 'right', gap: 2 });
    });

    lockCell.appendChild(lockBtn);
    lockCell.appendChild(lockMenu);

    row.appendChild(idx);
    row.appendChild(nameInput);
    row.appendChild(assignedBadge);
    row.appendChild(rankCell);
    row.appendChild(lockCell);
    playersList.appendChild(row);

    playerRows.push({
      row,
      nameInput,
      rankInput,
      tierDot,
      assignedBadge,
      applyRank,
      commitTypedRank,
      applyLock,
      getLock: () => currentLock,
    });
  }
}

function clearPlayerAssignments() {
  for (const r of playerRows) {
    r.row.classList.remove('has-assignment');
    r.assignedBadge.className = 'assigned-badge hidden';
    r.assignedBadge.innerHTML = '';
    r.assignedBadge.removeAttribute('title');
    r.assignedBadge.style.removeProperty('--reveal-delay');
  }
}

function updatePlayerAssignments(result, animate) {
  clearPlayerAssignments();
  if (!result || !Array.isArray(result.matchups)) return;

  const usedRows = new Set();
  const findRowForName = (name) => {
    const target = (name || '').trim();
    for (let i = 0; i < playerRows.length; i++) {
      if (!usedRows.has(i) && playerRows[i].nameInput.value.trim() === target) {
        usedRows.add(i);
        return playerRows[i];
      }
    }
    return null;
  };

  result.matchups.forEach((m, index) => {
    const delay = `${index * 220}ms`;
    for (const side of ['blue', 'red']) {
      const player = m[side];
      if (!player) continue;
      const rowObj = findRowForName(player.name);
      if (!rowObj) continue;

      const isBlue = side === 'blue';
      const sideLabel = isBlue ? 'Blue (Left)' : 'Red (Right)';
      const arrow = '<span class="side-arrow">' + (isBlue ? '◀' : '▶') + '</span>';
      const icon = ROLE_ICONS[m.role] || '';

      rowObj.row.classList.add('has-assignment');
      rowObj.assignedBadge.className = `assigned-badge ${side}`;
      rowObj.assignedBadge.title = `${sideLabel} — ${m.role}`;
      rowObj.assignedBadge.innerHTML = isBlue ? `${arrow}${icon}` : `${icon}${arrow}`;

      if (animate) {
        rowObj.assignedBadge.style.setProperty('--reveal-delay', delay);
        void rowObj.assignedBadge.offsetWidth;
        rowObj.assignedBadge.classList.add('reveal');
      }
    }
  });
}

function setPlayers(players) {
  clearPlayerAssignments();
  for (let i = 0; i < 10; i++) {
    const p = players[i];
    const rank = p && p.rank ? p.rank : 'Unranked';
    playerRows[i].nameInput.value = p ? p.name : '';
    playerRows[i].applyRank(rank);
    playerRows[i].applyLock(p && p.lockedRole ? p.lockedRole : null);
  }
}

function getPlayers() {
  return playerRows.map((r) => {
    r.commitTypedRank();
    return {
      name: r.nameInput.value.trim(),
      rank: r.rankInput.value,
      lockedRole: r.getLock(),
    };
  });
}

function smoothInvertCanvas(srcCanvas, sx, sy, sw, sh, scale) {
  const w = Math.max(8, Math.floor(sw * scale));
  const h = Math.max(8, Math.floor(sh * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    let norm = (lum - 25) / 165;
    if (norm < 0) norm = 0;
    else if (norm > 1) norm = 1;
    const inv = Math.round(255 * (1 - norm));
    d[i] = d[i + 1] = d[i + 2] = inv;
    d[i + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

function findColumnSplitX(ctx, width, height) {
  const startX = Math.floor(width * 0.40);
  const endX = Math.floor(width * 0.60);
  const imgData = ctx.getImageData(startX, 0, endX - startX, height).data;
  const stripW = endX - startX;

  let minSum = Infinity;
  let splitX = Math.floor(width / 2);
  for (let dx = 0; dx < stripW; dx++) {
    let sum = 0;
    for (let y = 0; y < height; y += 2) {
      const idx = (y * stripW + dx) * 4;
      sum += 0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2];
    }
    if (sum < minSum) {
      minSum = sum;
      splitX = startX + dx;
    }
  }
  return splitX;
}

function findNameBoxX(ctx, colX0, colW, y0, rowH, imgHeight) {
  const safeH = Math.min(rowH, imgHeight - y0);
  if (safeH <= 12) return { nx0: colX0 + Math.floor(colW * 0.16), nx1: colX0 + Math.floor(colW * 0.54) };

  const iconScanMax = Math.floor(colW * 0.32);
  const nameScanMax = Math.floor(colW * 0.62);
  const data = ctx.getImageData(colX0, y0, nameScanMax, safeH).data;

  let iconEnd = 0;
  let run = 0;
  let darkRun = 0;
  let inIcon = false;

  for (let dx = 0; dx < iconScanMax; dx++) {
    let bright = 0;
    for (let dy = 4; dy < safeH - 4; dy++) {
      const idx = (dy * nameScanMax + dx) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      if (lum > 38) bright++;
    }
    if (bright > (safeH - 8) * 0.25) {
      run++;
      darkRun = 0;
      if (run >= 14) {
        inIcon = true;
        iconEnd = dx;
      }
    } else if (inIcon) {
      darkRun++;
      if (darkRun >= 4) break;
    } else {
      run = 0;
    }
  }

  if (iconEnd === 0) {
    iconEnd = Math.floor(colW * 0.16);
  }

  const nx0 = colX0 + iconEnd + 3;
  let nx1 = colX0 + Math.floor(colW * 0.54);
  let nameStarted = false;
  let nameCols = 0;
  let gap = 0;

  for (let dx = iconEnd + 6; dx < nameScanMax; dx++) {
    let bright = 0;
    for (let dy = 5; dy < safeH - 5; dy++) {
      const idx = (dy * nameScanMax + dx) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      if (lum > 48) bright++;
    }
    if (bright >= 2) {
      nameCols++;
      gap = 0;
      if (nameCols >= 12) nameStarted = true;
    } else if (nameStarted) {
      gap++;
      if (gap >= 14) {
        nx1 = colX0 + dx - 8;
        break;
      }
    }
  }

  if (nx1 < nx0 + 40) {
    nx1 = colX0 + Math.floor(colW * 0.54);
  }
  return { nx0, nx1 };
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
    setStatus('Please provide a valid image (PNG or JPG).', 'error');
    return;
  }

  const reader = new FileReader();
  reader.onload = async () => {
    const dataUrl = reader.result;
    const previewImg = document.createElement('img');
    previewImg.className = 'preview-img';
    previewImg.alt = 'Lobby screenshot';
    previewImg.src = dataUrl;
    previewContainer.innerHTML = '';
    previewContainer.appendChild(previewImg);
    previewContainer.classList.remove('hidden');
    dropPrompt.classList.add('hidden');

    setStatus('Scanning lobby layout and reading players...', 'busy');
    try {
      const img = await loadImageElement(dataUrl);
      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = img.width;
      srcCanvas.height = img.height;
      const srcCtx = srcCanvas.getContext('2d');
      srcCtx.drawImage(img, 0, 0);

      let players = [];

      if (img.width > img.height * 1.35) {
        const splitX = findColumnSplitX(srcCtx, img.width, img.height);
        const columns = [
          { x0: 0, x1: splitX },
          { x0: splitX, x1: img.width },
        ];

        const rankScale = 2;
        const rankStrips = columns.map((col) => {
          const colW = col.x1 - col.x0;
          const rx0 = col.x0 + Math.floor(colW * 0.64);
          return smoothInvertCanvas(srcCanvas, rx0, 0, col.x1 - rx0, img.height, rankScale);
        });

        const anchorsByCol = await window.teamDiff.recognizeRankAnchors({ rankStrips, scale: rankScale });

        const steps = [];
        for (const colAnchors of anchorsByCol) {
          for (let i = 1; i < colAnchors.length; i++) {
            const dy = colAnchors[i].y0 - colAnchors[i - 1].y0;
            if (dy > 20 && dy < 120) steps.push(dy);
          }
        }
        steps.sort((a, b) => a - b);
        const medianStep = steps.length > 0 ? steps[Math.floor(steps.length / 2)] : Math.round(img.height / 5.8);
        const stableRowH = Math.max(30, Math.min(56, Math.round(medianStep * 0.72)));

        const nameJobs = [];
        const nameDataUrls = [];

        columns.forEach((col, colIdx) => {
          const anchors = anchorsByCol[colIdx] || [];
          const colW = col.x1 - col.x0;

          for (let i = 0; i < anchors.length; i++) {
            const a = anchors[i];
            const rowY0 = Math.max(0, a.y0 - 2);
            const rowH = Math.min(img.height - rowY0, stableRowH);
            const { nx0, nx1 } = findNameBoxX(srcCtx, col.x0, colW, rowY0, rowH, img.height);

            nameDataUrls.push(smoothInvertCanvas(srcCanvas, nx0, rowY0, nx1 - nx0, rowH, 3));
            nameJobs.push({ rank: a.rank });
          }
        });

        if (nameDataUrls.length > 0) {
          const names = await window.teamDiff.recognizeNames(nameDataUrls);
          players = nameJobs.map((job, idx) => ({
            name: names[idx] || `Igrač ${idx + 1}`,
            rank: job.rank,
          }));
        }
      }

      if (players.length === 0) {
        const processed = smoothInvertCanvas(srcCanvas, 0, 0, img.width, img.height, 2);
        ({ players } = await window.teamDiff.recognizeImage(processed));
      }

      setPlayers(players);
      if (players.length === 0) {
        setStatus('Could not read players — try a clearer screenshot or enter manually.', 'error');
      } else {
        setStatus(`Detected ${players.length} players. Review roster and click Generate Teams.`, 'ok');
      }
    } catch (err) {
      setStatus(`Error reading image: ${err.message}`, 'error');
    }
  };
  reader.readAsDataURL(file);
}

function recalculateResultTotals() {
  if (!lastResult) return;
  let blueTotal = 0;
  let redTotal = 0;
  for (const m of lastResult.matchups) {
    blueTotal += m.blue.score ?? (rankScoreMap.get(m.blue.rank) || 0);
    redTotal += m.red.score ?? (rankScoreMap.get(m.red.rank) || 0);
  }
  lastResult.blueTotal = blueTotal;
  lastResult.redTotal = redTotal;
  lastResult.diff = Math.abs(blueTotal - redTotal);
}

function swapRolesBetweenMatchups(indexA, targetRole) {
  if (!lastResult) return;
  const currentRole = lastResult.matchups[indexA].role;
  if (currentRole === targetRole) return;

  const indexB = lastResult.matchups.findIndex((m, idx) => idx !== indexA && m.role === targetRole);
  if (indexB !== -1) {
    lastResult.matchups[indexB].role = currentRole;
  }
  lastResult.matchups[indexA].role = targetRole;
  lastResult.matchups.sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role));
  renderResult(lastResult, false);
  setStatus(`Swapped roles: ${currentRole} ⇄ ${targetRole}.`, 'ok');
}

function handlePlayerSwapClick(matchupIndex, side) {
  if (!lastResult) return;
  if (!swapSelection) {
    swapSelection = { matchupIndex, side };
    const selectedName = lastResult.matchups[matchupIndex][side].name;
    renderResult(lastResult, false);
    setStatus(`Selected ${selectedName} — click another player to swap (Esc to cancel).`);
    return;
  }

  if (swapSelection.matchupIndex === matchupIndex && swapSelection.side === side) {
    swapSelection = null;
    renderResult(lastResult, false);
    setStatus('Swap cancelled.');
    return;
  }

  const pA = lastResult.matchups[swapSelection.matchupIndex][swapSelection.side];
  const pB = lastResult.matchups[matchupIndex][side];
  lastResult.matchups[swapSelection.matchupIndex][swapSelection.side] = pB;
  lastResult.matchups[matchupIndex][side] = pA;

  swapSelection = null;
  recalculateResultTotals();
  renderResult(lastResult, false);
  setStatus(`Swapped players: ${pA.name} ⇄ ${pB.name}.`, 'ok');
}

function renderResult(result, animate = true) {
  lastResult = result;
  copyBtn.disabled = false;
  flipTeamsBtn.disabled = false;
  generateBtnLabel.textContent = 'Reroll';

  teamsContainer.innerHTML = '';
  updatePlayerAssignments(result, animate);

  const header = document.createElement('div');
  header.className = 'matchup-header-row';
  header.innerHTML = `
    <div class="col-blue">Blue Team</div>
    <div class="col-role">Role</div>
    <div class="col-red">Red Team</div>
  `;
  teamsContainer.appendChild(header);

  result.matchups.forEach((m, index) => {
    const card = document.createElement('div');
    card.className = animate ? 'matchup-card champ-select-reveal' : 'matchup-card';
    if (animate) {
      card.style.setProperty('--reveal-delay', `${index * 220}ms`);
    } else {
      card.style.animation = 'none';
    }

    const createSideEl = (player, side) => {
      const el = document.createElement('div');
      const isSelected = swapSelection && swapSelection.matchupIndex === index && swapSelection.side === side;
      el.className = `team-side ${side}${isSelected ? ' swap-selected' : ''}${swapSelection && !isSelected ? ' swap-target' : ''}`;

      const info = document.createElement('div');
      info.className = 'team-side-info';
      info.innerHTML = `
        <span class="player-name">${escapeHtml(player.name)}</span>
        <span class="player-rank-tag">
          <span class="inline-tier-dot" style="background:${getTierColor(player.rank)}"></span>
          <span>${escapeHtml(player.rank)}</span>
        </span>
      `;

      const swapBtn = document.createElement('button');
      swapBtn.type = 'button';
      swapBtn.className = 'swap-player-btn';
      swapBtn.title = isSelected ? 'Cancel swap' : `Swap player ${player.name}`;
      swapBtn.innerHTML = SWAP_ICON;
      swapBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        handlePlayerSwapClick(index, side);
      });

      if (swapSelection && !isSelected) {
        el.addEventListener('click', () => handlePlayerSwapClick(index, side));
      }

      el.appendChild(info);
      el.appendChild(swapBtn);
      return el;
    };

    const roleCell = document.createElement('div');
    roleCell.className = 'role-cell';

    const roleBtn = document.createElement('button');
    roleBtn.type = 'button';
    roleBtn.className = 'role-emblem-btn';
    roleBtn.title = 'Click to swap role with another matchup';
    roleBtn.innerHTML = `${ROLE_ICONS[m.role] || ''}<span>${escapeHtml(m.role)}</span>`;

    const roleMenu = document.createElement('div');
    roleMenu.className = 'role-swap-menu hidden';

    for (const r of ROLES) {
      const opt = document.createElement('button');
      opt.type = 'button';
      opt.className = `role-swap-option${r === m.role ? ' current' : ''}`;
      opt.innerHTML = `${ROLE_ICONS[r]}<span>${r}</span>`;
      opt.addEventListener('mousedown', (e) => {
        e.preventDefault();
        roleMenu.classList.add('hidden');
        swapRolesBetweenMatchups(index, r);
      });
      roleMenu.appendChild(opt);
    }

    roleBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      toggleFloatingMenu(roleMenu, roleCell, { align: 'center', gap: 4 });
    });

    roleCell.appendChild(roleBtn);
    roleCell.appendChild(roleMenu);

    card.appendChild(createSideEl(m.blue, 'blue'));
    card.appendChild(roleCell);
    card.appendChild(createSideEl(m.red, 'red'));
    teamsContainer.appendChild(card);
  });

  const total = result.blueTotal + result.redTotal;
  const bluePct = total > 0 ? (result.blueTotal / total) * 100 : 50;

  scoreSummary.classList.remove('hidden');
  if (animate) {
    scoreSummary.style.setProperty('--summary-delay', `${result.matchups.length * 220}ms`);
    scoreSummary.classList.remove('summary-reveal');
    void scoreSummary.offsetWidth;
    scoreSummary.classList.add('summary-reveal');
  } else {
    scoreSummary.classList.remove('summary-reveal');
    scoreSummary.style.removeProperty('--summary-delay');
  }
  scoreSummary.innerHTML = `
    <div class="score-labels">
      <span>Blue team: <span class="blue-val">${result.blueTotal}</span></span>
      <span>Diff: <span class="diff-val">${result.diff}</span></span>
      <span>Red team: <span class="red-val">${result.redTotal}</span></span>
    </div>
    <div class="balance-track" aria-hidden="true">
      <div class="balance-fill-blue" style="width:${bluePct.toFixed(1)}%"></div>
    </div>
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
dropzone.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    fileInput.click();
  }
});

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

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && swapSelection) {
    swapSelection = null;
    if (lastResult) renderResult(lastResult, false);
    setStatus('Swap cancelled.');
  } else if (e.ctrlKey && e.key === 'Enter') {
    e.preventDefault();
    generateBtn.click();
  }
});

generateBtn.addEventListener('click', async () => {
  const players = getPlayers().filter((p) => p.name.length > 0);
  if (players.length < 2 || players.length % 2 !== 0) {
    setStatus('Enter an even number of players (10 for 5v5).', 'error');
    return;
  }
  swapSelection = null;
  try {
    const result = await window.teamDiff.generateMatchups(players);
    renderResult(result, true);
    setStatus('Teams and roles ready. Click a role or ⇄ to adjust manually.', 'ok');
  } catch (err) {
    setStatus(err.message, 'error');
  }
});

flipTeamsBtn.addEventListener('click', () => {
  if (!lastResult) return;
  for (const m of lastResult.matchups) {
    const tmp = m.blue;
    m.blue = m.red;
    m.red = tmp;
  }
  swapSelection = null;
  recalculateResultTotals();
  renderResult(lastResult, false);
  setStatus('Blue and Red teams swapped sides.', 'ok');
});

copyBtn.addEventListener('click', async () => {
  if (!lastResult) return;
  await window.teamDiff.copyChat(lastResult);
  copyBtnLabel.textContent = 'Copied!';
  setStatus('Copied to clipboard — paste into LoL chat or Discord.', 'ok');
  setTimeout(() => {
    copyBtnLabel.textContent = 'Copy';
  }, 1800);
});

sortBtn.addEventListener('click', () => {
  const current = getPlayers();
  const filled = current.filter((p) => p.name.length > 0);
  if (filled.length === 0) return;
  filled.sort((a, b) => (rankScoreMap.get(b.rank) || 0) - (rankScoreMap.get(a.rank) || 0));
  setPlayers(filled);
  setStatus('Roster sorted from highest to lowest rank.', 'ok');
});

demoBtn.addEventListener('click', () => {
  setPlayers([
    { name: 'Bishøp', rank: 'Silver II' },
    { name: 'NiberLengelo1v9', rank: 'Diamond III' },
    { name: 'Butch 3', rank: 'Emerald IV' },
    { name: 'MistaAze', rank: 'Diamond III' },
    { name: 'wizard', rank: 'Diamond IV' },
    { name: 'moonkiler2', rank: 'Master' },
    { name: 'Paradox', rank: 'Diamond IV' },
    { name: 'Mrinkognito', rank: 'Emerald III' },
    { name: 'JeDeMpApUcE', rank: 'Diamond IV' },
    { name: 'Mangulica', rank: 'Diamond II' },
  ]);
  setStatus('Loaded 10 sample players. Click Generate Teams.', 'ok');
});

clearBtn.addEventListener('click', () => {
  setPlayers([]);
  swapSelection = null;
  previewContainer.classList.add('hidden');
  previewContainer.innerHTML = '';
  dropPrompt.classList.remove('hidden');
  teamsContainer.innerHTML = `
    <div class="empty-state">
      <svg class="empty-emblem" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <path d="M32 6L56 32L32 58L8 32L32 6Z" stroke="#463714" stroke-width="1.5"/>
        <path d="M32 14L48 32L32 50L16 32L32 14Z" stroke="#785A28" stroke-width="1" stroke-dasharray="3 3"/>
        <path d="M22 32H42M32 22V42" stroke="#C8AA6E" stroke-width="1.5" stroke-linecap="round"/>
      </svg>
      <p class="empty-title">Waiting for Draft</p>
      <p class="empty-desc">Drop a lobby screenshot on the left and click <strong>Generate Teams</strong>.</p>
    </div>
  `;
  scoreSummary.classList.add('hidden');
  copyBtn.disabled = true;
  flipTeamsBtn.disabled = true;
  generateBtnLabel.textContent = 'Generate Teams';
  lastResult = null;
  setStatus('Cleared — ready for a new screenshot.');
});

(async () => {
  availableRanks = await window.teamDiff.getRanks();
  rankScoreMap = new Map(availableRanks.map((r) => [r.label, r.score]));
  buildPlayersTable();
})();
