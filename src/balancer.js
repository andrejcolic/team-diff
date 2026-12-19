const ROLES = ['Top', 'Jungle', 'Mid', 'ADC', 'Support'];

const TIERS_WITH_DIVISIONS = [
  'Iron',
  'Bronze',
  'Silver',
  'Gold',
  'Platinum',
  'Emerald',
  'Diamond',
];
const DIVISIONS = ['IV', 'III', 'II', 'I'];

const RANKS = [{ label: 'Unranked', score: 0 }];
let scoreCounter = 1;
for (const tier of TIERS_WITH_DIVISIONS) {
  for (const div of DIVISIONS) {
    RANKS.push({ label: `${tier} ${div}`, score: scoreCounter++ });
  }
}
RANKS.push({ label: 'Master', score: scoreCounter++ });
RANKS.push({ label: 'Grandmaster', score: scoreCounter++ });
RANKS.push({ label: 'Challenger', score: scoreCounter++ });

const RANK_BY_LABEL = new Map(RANKS.map((r) => [r.label.toLowerCase(), r]));

const TIER_ALIASES = [
  { regex: /^(?:unranked|unrank)$/i, tier: 'Unranked', hasDiv: false },
  { regex: /^(?:ir[o0]n)$/i, tier: 'Iron', hasDiv: true },
  { regex: /^(?:br[o0]nze)$/i, tier: 'Bronze', hasDiv: true },
  { regex: /^(?:s[i1l]lver|s[i1l]1ver)$/i, tier: 'Silver', hasDiv: true },
  { regex: /^(?:g[o0]ld)$/i, tier: 'Gold', hasDiv: true },
  { regex: /^(?:plat(?:[i1l]num)?|p[i1l]at(?:[i1l]num)?)$/i, tier: 'Platinum', hasDiv: true },
  { regex: /^(?:emera[l1]d|eme)$/i, tier: 'Emerald', hasDiv: true },
  { regex: /^(?:d[i1l]a(?:m[o0]nd)?)$/i, tier: 'Diamond', hasDiv: true },
  { regex: /^(?:master|masters)$/i, tier: 'Master', hasDiv: false },
  { regex: /^(?:grandmaster|grand\s*master|gm)$/i, tier: 'Grandmaster', hasDiv: false },
  { regex: /^(?:cha[l1][l1]enger|chall)$/i, tier: 'Challenger', hasDiv: false },
];

const SHORTHAND_TIER = {
  i: 'Iron',
  b: 'Bronze',
  s: 'Silver',
  g: 'Gold',
  p: 'Platinum',
  e: 'Emerald',
  d: 'Diamond',
};

function normalizeDivision(raw) {
  if (!raw) return 'IV';
  const orig = raw.trim();
  if (orig === '4') return 'IV';
  if (orig === '3') return 'III';
  if (orig === '2') return 'II';
  if (orig === '1') return 'I';
  const cleaned = orig.replace(/[1l|i]/gi, 'I').toUpperCase();
  if (cleaned === 'IV') return 'IV';
  if (cleaned === 'III') return 'III';
  if (cleaned === 'II') return 'II';
  if (cleaned === 'I') return 'I';
  return null;
}

/**
 * Parses a rank string (e.g. "Gold II", "Emerald 4", "Plat 1", "Master")
 * into a canonical rank object { label, score }, or null if not recognized.
 */
function parseRank(text) {
  if (!text || typeof text !== 'string') return null;
  const cleaned = text.trim().replace(/[()[\],:;•|]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;

  const exact = RANK_BY_LABEL.get(cleaned.toLowerCase());
  if (exact) return exact;

  // Single-letter tier shorthands: u, m, gm, c
  const lower = cleaned.toLowerCase();
  if (lower === 'u') return RANK_BY_LABEL.get('unranked');
  if (lower === 'm') return RANK_BY_LABEL.get('master');
  if (lower === 'c') return RANK_BY_LABEL.get('challenger');

  // Shorthand like "G2", "E4", "D1", "d 4"
  const shortMatch = cleaned.match(/^([ibsgped])\s*([1-4])$/i);
  if (shortMatch) {
    const tier = SHORTHAND_TIER[shortMatch[1].toLowerCase()];
    const div = normalizeDivision(shortMatch[2]);
    return RANK_BY_LABEL.get(`${tier} ${div}`.toLowerCase()) || null;
  }

  // "Grand Master" two-word alias
  if (/^grand\s*master$/i.test(cleaned)) {
    return RANK_BY_LABEL.get('grandmaster');
  }

  const parts = cleaned.split(' ');
  const tierToken = parts[0];
  const divToken = parts[1];

  for (const alias of TIER_ALIASES) {
    if (alias.regex.test(tierToken)) {
      if (!alias.hasDiv) {
        return RANK_BY_LABEL.get(alias.tier.toLowerCase()) || null;
      }
      let div = 'IV';
      if (divToken) {
        const parsedDiv = normalizeDivision(divToken);
        if (parsedDiv) div = parsedDiv;
      }
      return RANK_BY_LABEL.get(`${alias.tier} ${div}`.toLowerCase()) || null;
    }
  }

  return null;
}

function getRankScore(rankLabel) {
  const parsed = parseRank(rankLabel);
  return parsed ? parsed.score : 0;
}

function shuffle(arr, rng = Math.random) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Sorts players by rank descending, pairs adjacent players into matchups,
 * splits each matchup across Blue and Red randomly while keeping total rank balanced,
 * and assigns a random role to each matchup.
 */
function generateMatchups(players, rng = Math.random) {
  const validPlayers = players
    .filter((p) => p && p.name && p.name.trim().length > 0)
    .map((p) => {
      const parsed = parseRank(p.rank) || { label: 'Unranked', score: 0 };
      const lockedRole = ROLES.includes(p.lockedRole) ? p.lockedRole : null;
      return {
        name: p.name.trim(),
        rank: parsed.label,
        score: parsed.score,
        lockedRole,
        tieBreaker: rng(),
      };
    });

  if (validPlayers.length < 2 || validPlayers.length % 2 !== 0) {
    throw new Error('Potreban je paran broj igrača (npr. 10 za 5v5).');
  }

  const sorted = [...validPlayers].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.tieBreaker - a.tieBreaker;
  });

  const pairs = [];
  for (let i = 0; i < sorted.length; i += 2) {
    pairs.push([sorted[i], sorted[i + 1]]);
  }

  const pairCount = pairs.length;
  const totalMasks = 1 << pairCount;
  const candidates = [];
  let minDiff = Infinity;

  for (let mask = 0; mask < totalMasks; mask++) {
    let blueSum = 0;
    let redSum = 0;
    for (let i = 0; i < pairCount; i++) {
      const [p0, p1] = pairs[i];
      if ((mask >> i) & 1) {
        blueSum += p1.score;
        redSum += p0.score;
      } else {
        blueSum += p0.score;
        redSum += p1.score;
      }
    }
    const diff = Math.abs(blueSum - redSum);
    if (diff < minDiff) minDiff = diff;
    candidates.push({ mask, diff, blueSum, redSum });
  }

  let pool = candidates.filter((c) => c.diff === minDiff);
  if (pool.length < 2) {
    const nearPool = candidates.filter((c) => c.diff <= minDiff + 1);
    if (nearPool.length >= 2) pool = nearPool;
  }

  const chosen = pool[Math.floor(rng() * pool.length)];

  // Respect locked roles on pairs first, then assign remaining roles randomly
  const rolePool = ROLES.slice(0, pairCount);
  const usedRoles = new Set();
  const assignedRoles = new Array(pairCount).fill(null);

  // Shuffle pair indices so if two pairs lock the same role, priority varies on reroll
  const pairOrder = shuffle(
    Array.from({ length: pairCount }, (_, idx) => idx),
    rng
  );

  for (const idx of pairOrder) {
    const [p0, p1] = pairs[idx];
    const locks = shuffle(
      [p0.lockedRole, p1.lockedRole].filter((r) => r && rolePool.includes(r)),
      rng
    );
    for (const lock of locks) {
      if (!usedRoles.has(lock)) {
        assignedRoles[idx] = lock;
        usedRoles.add(lock);
        break;
      }
    }
  }

  const remainingRoles = shuffle(
    rolePool.filter((r) => !usedRoles.has(r)),
    rng
  );
  let remIdx = 0;
  for (let i = 0; i < pairCount; i++) {
    if (!assignedRoles[i]) {
      assignedRoles[i] = remainingRoles[remIdx++] || `Slot ${i + 1}`;
    }
  }

  const matchups = pairs.map(([p0, p1], i) => {
    const flip = ((chosen.mask >> i) & 1) === 1;
    return {
      role: assignedRoles[i] || `Slot ${i + 1}`,
      blue: flip ? p1 : p0,
      red: flip ? p0 : p1,
    };
  });

  // Order matchups by standard LoL role order
  matchups.sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role));

  return {
    matchups,
    blueTotal: chosen.blueSum,
    redTotal: chosen.redSum,
    diff: chosen.diff,
  };
}

function formatForChat(result) {
  const blueLines = result.matchups.map(
    (m) => `  ${m.role.padEnd(7)} | ${m.blue.name} (${m.blue.rank})`
  );
  const redLines = result.matchups.map(
    (m) => `  ${m.role.padEnd(7)} | ${m.red.name} (${m.red.rank})`
  );
  return [
    '⚔️ TEAM DIFF — CUSTOM LOBBY',
    `🔵 PLAVI TIM (Skor: ${result.blueTotal})`,
    ...blueLines,
    '',
    `🔴 CRVENI TIM (Skor: ${result.redTotal})`,
    ...redLines,
  ].join('\n');
}

module.exports = {
  ROLES,
  RANKS,
  parseRank,
  getRankScore,
  generateMatchups,
  formatForChat,
};
