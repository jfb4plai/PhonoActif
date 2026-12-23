import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { CARTES, cartesPour, urlCarte } from '../../src/app/cartesConsignes.js';

const ids = (c, o) => cartesPour(c, o).map(x => x.id);

test('table des consignes vers les cartes', () => {
  assert.deepEqual(ids('debut', { ecrite: false }), ['ecouter', 'poser']);
  assert.deepEqual(ids('debut', { ecrite: true }), ['regarder', 'poser']);
  assert.deepEqual(ids('faux', {}), ['recommencer']);
  assert.deepEqual(ids('faux_2', {}), ['ecouter']);
  assert.deepEqual(ids('faux_3', {}), ['regarder']);
  assert.deepEqual(ids('incomplet', {}), ['completer', 'verifier']);
  assert.deepEqual(ids('revelation', {}), ['regarder']);
  for (const c of ['juste', 'juste_2', 'fin', 'b_aide', 'inconnue', 'constructor', null]) assert.deepEqual(ids(c, {}), [], String(c));
});

test('adresse d’une image', () => {
  assert.equal(urlCarte('https://x.test/', 'ecouter.jpg'), 'https://x.test/cartes/ecouter.jpg');
});

test('chaque carte a son image', () => {
  for (const c of Object.values(CARTES)) assert.ok(existsSync(new URL(`../../public/cartes/${c.fichier}`, import.meta.url)), c.fichier);
});
