import test from 'node:test';
import assert from 'node:assert/strict';
import { ipaDeSons } from '../../src/core/ipa.js';

// Lot 3 de Virginie (2026-11-28) : k, s, t + o ouvert s'écrivent avec o ; f, v, ʒ, ʁ, m, p gardent ɔ ; tor/kor/pol inchangés.
test('k, s, t + o ouvert : écrit /o/', () => {
  for (const c of ['k', 's', 't']) assert.equal(ipaDeSons([c, 'o_ouvert']), c + 'o');
});
test('f, v, j, r, m, p + o ouvert : ɔ conservé', () => {
  const att = { f: 'fɔ', v: 'vɔ', j: 'ʒɔ', r: 'ʁɔ', m: 'mɔ', p: 'pɔ' };
  for (const [c, ipa] of Object.entries(att)) assert.equal(ipaDeSons([c, 'o_ouvert']), ipa);
});
test('chaînes de trois sons inchangées (tor, kor, pol)', () => {
  assert.equal(ipaDeSons(['t', 'o_ouvert', 'r']), 'tɔʁ');
  assert.equal(ipaDeSons(['k', 'o_ouvert', 'r']), 'kɔʁ');
  assert.equal(ipaDeSons(['p', 'o_ouvert', 'l']), 'pɔl');
});
test('o fermé inchangé', () => assert.equal(ipaDeSons(['l', 'o_ferme']), 'lo'));

import { eMuetApresGroupe } from '../../src/core/packAtelier.js';
test('note e muet : arbre oui, petit et la non', () => {
  assert.equal(eMuetApresGroupe('arbre', [{ g: 'r', son: 'r' }, { g: 'e', son: '' }]), true);
  assert.equal(eMuetApresGroupe('table', [{ g: 'l', son: 'l' }, { g: 'e', son: '' }]), true);
  assert.equal(eMuetApresGroupe('lune', [{ g: 'n', son: 'n' }, { g: 'e', son: '' }]), false);
  assert.equal(eMuetApresGroupe('mer', [{ g: 'r', son: 'r' }]), false);
  assert.equal(eMuetApresGroupe('le', [{ g: 'e', son: 'schwa' }]), false);
});

import { syllabesPourCubes } from '../../src/core/packAtelier.js';
test('e muet : consonne doublée (elle, terre) non concernée', () => {
  assert.equal(eMuetApresGroupe('elle', [{ g: 'l', son: 'l' }, { g: 'l', son: 'l' }, { g: 'e', son: '' }]), false);
  assert.equal(eMuetApresGroupe('terre', [{ g: 'r', son: 'r' }, { g: 'r', son: 'r' }, { g: 'e', son: '' }]), false);
});
test('e muet après groupe : deux syllabes, sans schwa (arbre = aʁ + bʁ)', () => {
  const cubes = [{ g: 'a', son: 'a' }, { g: 'r', son: 'r' }, { g: 'b', son: 'b' }, { g: 'r', son: 'r' }, { g: 'e', son: '' }];
  const s = syllabesPourCubes(cubes);
  assert.deepEqual(s.map(x => x.ipa), ['aʁ', 'bʁ']);
  assert.deepEqual(s.map(x => x.cubes), [2, 3]);
});
