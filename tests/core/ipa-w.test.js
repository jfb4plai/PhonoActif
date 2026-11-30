import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ipaDeCubes, ipaDeSons } from '../../src/core/ipa.js';
import { etatsDuMot, composants, creerLexique } from '../../src/core/index.js';

// Décision de JF (2026-11-30) : la lettre w jouée SEULE = /wœ/ (le /w/ seul s'entendait « ou »). « ou » de oui garde /w/ ; wagon = v.
const lexique = creerLexique(JSON.parse(fs.readFileSync(new URL('../../data/lexique.json', import.meta.url), 'utf8')));
const ipas = mot => etatsDuMot(mot, lexique).map(e => ipaDeCubes(e.cubes, e.cubes.flatMap(c => composants(c.son))));

test('w seul : /wœ/ (premier état de wapiti, western, whisky, watt)', () => {
  for (const m of ['wapiti', 'western', 'whisky', 'watt']) assert.equal(ipas(m)[0], 'wœ', m);
  assert.equal(ipas('whisky')[1], 'wœ'); // état « wh » : toujours le groupe seul
});
test('w dans une suite de sons : /w/ inchangé (kiwi, wapiti entier)', () => {
  assert.equal(ipas('kiwi').at(-1), 'kiwi');
  assert.equal(ipas('wapiti')[1], 'wa');
  assert.equal(ipas('wapiti').at(-1), 'wapiti');
});
test('« ou » de oui garde /w/ : il se prononce « ou »', () => {
  assert.equal(ipas('oui')[1], 'w');
});
test('wagon : w = v, jamais /wœ/', () => {
  assert.equal(ipas('wagon')[0], 'v');
  assert.equal(ipas('wagon').at(-1), 'vaɡɔ̃');
});
test('ipaDeSons inchangé', () => assert.equal(ipaDeSons(['w']), 'w'));
