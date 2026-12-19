const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { parseOcrText, parseLobbyStrips, cleanPlayerName } = require('../src/ocrParser');

describe('parseOcrText', () => {
  it('extracts inline name + rank pairs and ignores lobby UI noise', () => {
    const sample = `
      Custom Game - Summoner's Rift
      Blue Team
      Marko   Gold II
      Jovan - Emerald 4
      Stefan (Platinum I)
      Red Team
      Nikola   Diamond III
      Luka   Silver 1
      Start Game
    `;
    const players = parseOcrText(sample);
    assert.deepEqual(players, [
      { name: 'Marko', rank: 'Gold II' },
      { name: 'Jovan', rank: 'Emerald IV' },
      { name: 'Stefan', rank: 'Platinum I' },
      { name: 'Nikola', rank: 'Diamond III' },
      { name: 'Luka', rank: 'Silver I' },
    ]);
  });

  it('extracts name on one line and rank on the next line', () => {
    const sample = `
      PlayerOne
      Master
      PlayerTwo
      Bronze II
    `;
    const players = parseOcrText(sample);
    assert.deepEqual(players, [
      { name: 'PlayerOne', rank: 'Master' },
      { name: 'PlayerTwo', rank: 'Bronze II' },
    ]);
  });

  it('extracts 10 players and ranks from 2-column lobby OCR strips', () => {
    const players = parseLobbyStrips({
      t1Names: 'X Bishgp\n} NiberLengelo1v9\n| Rakun8\n>\n, MistaAze\n: MM wizard',
      t1Ranks: 'i Silver II\n~ W: 20 (Ranked)\ni Diamond Ill\n~ W: 57 (Ranked)\n: | Gold Il\n“JW: 4 (Ranked)\n) Diamond Ili\n~ W: 43 (Ranked)\nDiamond IV\n~ W: 169 (Ranked)',
      t2Names: '2\n) moonkiler2\n) kikirac\nfo)\n) JoNieRv\n) JeDeMpApUCE\n\\ Mangulica',
      t2Ranks: 'i Master\n~ W: 470 (Ranked)\noo Emerald IV\n" W: 46 (Ranked)\na Gold Iii\n" W: 30 (Ranked)\ni Diamond IV\n~ W: 265 (Ranked)\noo Diamond I\n© W: 16 (Ranked)',
    });
    assert.equal(players.length, 10);
    assert.deepEqual(players[0], { name: 'Bishgp', rank: 'Silver II' });
    assert.deepEqual(players[1], { name: 'NiberLengelo1v9', rank: 'Diamond III' });
    assert.deepEqual(players[2], { name: 'Rakun8', rank: 'Gold II' });
    assert.deepEqual(players[3], { name: 'MistaAze', rank: 'Diamond III' });
    assert.deepEqual(players[4], { name: 'wizard', rank: 'Diamond IV' });
    assert.deepEqual(players[5], { name: 'moonkiler2', rank: 'Master' });
    assert.deepEqual(players[6], { name: 'kikirac', rank: 'Emerald IV' });
    assert.deepEqual(players[7], { name: 'JoNieRv', rank: 'Gold III' });
    assert.deepEqual(players[8], { name: 'JeDeMpApUCE', rank: 'Diamond IV' });
    assert.deepEqual(players[9], { name: 'Mangulica', rank: 'Diamond I' });
  });

  it('cleans icon/level artifacts while preserving Nordic special characters', () => {
    assert.equal(cleanPlayerName('| Bishøp'), 'Bishøp');
    assert.equal(cleanPlayerName('| MM wizard'), 'wizard');
    assert.equal(cleanPlayerName('416 A) JeDeMpApUCE'), 'JeDeMpApUCE');
    assert.equal(cleanPlayerName('> JoNieRv'), 'JoNieRv');
  });
});
