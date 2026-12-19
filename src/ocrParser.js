const { parseRank } = require('./balancer');

const NOISE_PATTERNS = [
  /custom\s*game/i,
  /summoner'?s?\s*rift/i,
  /howling\s*abyss/i,
  /blue\s*team/i,
  /red\s*team/i,
  /team\s*[12]/i,
  /spectators?/i,
  /start\s*game/i,
  /invite/i,
  /lobby/i,
  /tournament/i,
  /blind\s*pick/i,
  /draft\s*pick/i,
  /swap\s*teams?/i,
  /add\s*bot/i,
  /\(ranked\)/i,
  /^w:\s*\d+/i,
  /^\d+v\d+$/i,
  /^lvl?\s*\d+$/i,
];

const RANK_INLINE_REGEX =
  /\b(unranked|iron|bronze|silver|gold|plat(?:inum)?|emerald|diamond|master|grand\s*master|challenger)(?:\s+(?:[ivl1-4]{1,3}))?\b/i;

function isNoiseLine(line) {
  const trimmed = line.trim();
  if (trimmed.length < 2) return true;
  if (/^\d+$/.test(trimmed)) return true;
  return NOISE_PATTERNS.some((re) => re.test(trimmed));
}

function cleanPlayerName(raw) {
  return raw
    .replace(/[|[\]{}()<>\\/,.:;~"'`®©]+/g, ' ')
    .replace(/^\s*\d{1,4}\s+[A-Za-z0-9®©]{1,3}\s+/g, '')
    .replace(/^\s*(?:[Xx]|MM|oo|fo|A)\s+/g, '')
    .replace(/^\s*[-–—•:]+\s*/g, '')
    .replace(/\s*[-–—•:]+\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseNamesList(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];
  const names = [];
  for (const line of rawText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || isNoiseLine(trimmed)) continue;
    const cleaned = cleanPlayerName(trimmed);
    if (cleaned.length >= 3 && /[a-zA-Z0-9]/.test(cleaned)) {
      names.push(cleaned);
    }
  }
  return names.slice(0, 5);
}

function parseRanksList(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];
  const ranks = [];
  for (const line of rawText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || /\(ranked\)/i.test(trimmed) || /^w:/i.test(trimmed)) continue;
    const match = trimmed.match(RANK_INLINE_REGEX);
    if (match) {
      const parsed = parseRank(match[0]);
      if (parsed) ranks.push(parsed.label);
    }
  }
  return ranks.slice(0, 5);
}

/**
 * Parses 4 cropped strips from a 2-column LoL custom lobby screenshot.
 */
function parseLobbyStrips({ t1Names, t1Ranks, t2Names, t2Ranks }) {
  const n1 = parseNamesList(t1Names);
  const r1 = parseRanksList(t1Ranks);
  const n2 = parseNamesList(t2Names);
  const r2 = parseRanksList(t2Ranks);

  const players = [];
  for (let i = 0; i < Math.max(n1.length, r1.length); i++) {
    if (n1[i]) players.push({ name: n1[i], rank: r1[i] || 'Unranked' });
  }
  for (let i = 0; i < Math.max(n2.length, r2.length); i++) {
    if (n2[i]) players.push({ name: n2[i], rank: r2[i] || 'Unranked' });
  }
  return players.slice(0, 10);
}

/**
 * Extracts [{ name, rank }] from raw OCR text of a single-column screenshot.
 */
function parseOcrText(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const players = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (isNoiseLine(line)) continue;

    const fullLineRank = parseRank(line);
    if (fullLineRank) {
      if (players.length > 0 && players[players.length - 1].rank === 'Unranked') {
        players[players.length - 1].rank = fullLineRank.label;
      }
      continue;
    }

    const inlineMatch = line.match(RANK_INLINE_REGEX);
    if (inlineMatch) {
      const parsedRank = parseRank(inlineMatch[0]);
      const namePart = cleanPlayerName(
        line.slice(0, inlineMatch.index) + ' ' + line.slice(inlineMatch.index + inlineMatch[0].length)
      );
      if (namePart.length >= 2 && parsedRank) {
        players.push({ name: namePart, rank: parsedRank.label });
        continue;
      }
    }

    const name = cleanPlayerName(line);
    if (name.length >= 2) {
      let rank = 'Unranked';
      if (i + 1 < lines.length) {
        const nextRank = parseRank(lines[i + 1]);
        if (nextRank) {
          rank = nextRank.label;
          i++;
        }
      }
      players.push({ name, rank });
    }
  }

  return players.slice(0, 10);
}

function extractRankAnchorsFromLines(lines, scale = 2) {
  const anchors = [];
  for (const line of lines || []) {
    const text = (line.text || '').trim();
    if (!text || /\(ranked\)/i.test(text) || /^w:/i.test(text)) continue;
    const match = text.match(RANK_INLINE_REGEX);
    if (match) {
      const parsed = parseRank(match[0]);
      if (parsed && line.bbox) {
        anchors.push({
          rank: parsed.label,
          y0: Math.round(line.bbox.y0 / scale),
          y1: Math.round(line.bbox.y1 / scale),
        });
      }
    }
  }
  return anchors.slice(0, 5);
}

module.exports = {
  parseOcrText,
  parseLobbyStrips,
  cleanPlayerName,
  extractRankAnchorsFromLines,
};
