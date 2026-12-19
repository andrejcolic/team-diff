const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { parseRank, generateMatchups, formatForChat, ROLES } = require('../src/balancer');

describe('parseRank', () => {
  it('parses standard LoL ranks and divisions', () => {
    assert.equal(parseRank('Iron IV').score, 1);
    assert.equal(parseRank('Gold II').label, 'Gold II');
    assert.equal(parseRank('Emerald 4').label, 'Emerald IV');
    assert.equal(parseRank('Platinum 1').label, 'Platinum I');
    assert.equal(parseRank('Master').label, 'Master');
    assert.equal(parseRank('Grandmaster').label, 'Grandmaster');
    assert.equal(parseRank('Challenger').label, 'Challenger');
  });

  it('handles common OCR typos and shorthand', () => {
    assert.equal(parseRank('G0ld ll').label, 'Gold II');
    assert.equal(parseRank('Plat 3').label, 'Platinum III');
    assert.equal(parseRank('d4').label, 'Diamond IV');
    assert.equal(parseRank('D1').label, 'Diamond I');
    assert.equal(parseRank('E4').label, 'Emerald IV');
    assert.equal(parseRank('m').label, 'Master');
    assert.equal(parseRank('GM').label, 'Grandmaster');
    assert.equal(parseRank('c').label, 'Challenger');
    assert.equal(parseRank('u').label, 'Unranked');
  });

  it('returns null for non-rank text', () => {
    assert.equal(parseRank('SummonerName'), null);
    assert.equal(parseRank(''), null);
  });
});

describe('generateMatchups', () => {
  const tenPlayers = [
    { name: 'P1', rank: 'Challenger' },
    { name: 'P2', rank: 'Grandmaster' },
    { name: 'P3', rank: 'Diamond I' },
    { name: 'P4', rank: 'Diamond II' },
    { name: 'P5', rank: 'Emerald I' },
    { name: 'P6', rank: 'Emerald II' },
    { name: 'P7', rank: 'Platinum I' },
    { name: 'P8', rank: 'Platinum II' },
    { name: 'P9', rank: 'Gold I' },
    { name: 'P10', rank: 'Gold II' },
  ];

  it('pairs adjacent rank players, splits them across Blue and Red, and assigns all 5 unique roles', () => {
    const result = generateMatchups(tenPlayers);
    assert.equal(result.matchups.length, 5);

    const assignedRoles = result.matchups.map((m) => m.role).sort();
    assert.deepEqual(assignedRoles, [...ROLES].sort());

    const expectedPairs = [
      new Set(['P1', 'P2']),
      new Set(['P3', 'P4']),
      new Set(['P5', 'P6']),
      new Set(['P7', 'P8']),
      new Set(['P9', 'P10']),
    ];

    for (const m of result.matchups) {
      const pairSet = new Set([m.blue.name, m.red.name]);
      assert.ok(
        expectedPairs.some((ep) => ep.size === pairSet.size && [...ep].every((x) => pairSet.has(x))),
        `Unexpected matchup pair: ${m.blue.name} vs ${m.red.name}`
      );
    }

    assert.ok(result.diff <= 2, `Expected balanced teams, got diff=${result.diff}`);
  });

  it('produces different team assignments across rerolls', () => {
    const signatures = new Set();
    for (let i = 0; i < 30; i++) {
      const res = generateMatchups(tenPlayers);
      const blueNames = res.matchups.map((m) => m.blue.name).sort().join(',');
      signatures.add(blueNames);
    }
    assert.ok(signatures.size > 1, 'Expected multiple different team combinations across rerolls');
  });

  it('respects lockedRole on players when assigning matchup roles', () => {
    const withLocks = tenPlayers.map((p) =>
      p.name === 'P1' ? { ...p, lockedRole: 'Jungle' } : p.name === 'P9' ? { ...p, lockedRole: 'Support' } : p
    );
    for (let i = 0; i < 10; i++) {
      const res = generateMatchups(withLocks);
      const jg = res.matchups.find((m) => m.role === 'Jungle');
      const sup = res.matchups.find((m) => m.role === 'Support');
      assert.ok(jg.blue.name === 'P1' || jg.red.name === 'P1');
      assert.ok(sup.blue.name === 'P9' || sup.red.name === 'P9');
    }
  });

  it('formats result for chat', () => {
    const res = generateMatchups(tenPlayers);
    const text = formatForChat(res);
    assert.match(text, /TEAM DIFF/);
    assert.match(text, /Top/);
    assert.match(text, /PLAVI TIM/);
    assert.match(text, /CRVENI TIM/);
  });
});
