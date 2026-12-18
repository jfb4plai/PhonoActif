import test from 'node:test';
import assert from 'node:assert/strict';
import { premiereErreur, TYPES_ERREUR } from '../../src/core/typesErreurs.js';

// Une position : attendu (graphème), son ('' = muette), pose (null = rien posé). `juste` vaut vrai si pose === attendu.
const pos = (attendu, son, pose) => ({ liaison: `${attendu}=${son}`, pose, juste: pose !== null && pose === attendu });
const type = positions => { const e = premiereErreur(positions); return e && e.type; };

test('accent : même lettre de base, accent différent', () => {
  assert.equal(type([pos('é', 'e_ferme', 'e'), pos('t', 't', 't'), pos('é', 'e_ferme', 'é')]), 'accent');
});
test('decoupage : un morceau du digraphe attendu', () => {
  assert.equal(type([pos('ch', 'ch', 'c'), pos('a', 'a', 'a'), pos('t', '', 't')]), 'decoupage');
});
test('homophone : la lettre posée peut produire le son attendu', () => {
  assert.equal(type([pos('an', 'an', 'en'), pos('t', 't', 't')]), 'homophone');
  assert.equal(type([pos('s', 's', 'c'), pos('e', 'e_ouvert', 'e')]), 'homophone');
  assert.equal(type([pos('z', 'z', 's'), pos('e', '', 'e')]), 'homophone');
});
test('visuelle : lettres qui se ressemblent', () => {
  assert.equal(type([pos('b', 'b', 'd'), pos('o', 'o_ouvert', 'o'), pos('l', 'l', 'l')]), 'visuelle');
  assert.equal(type([pos('p', 'p', 'q')]), 'visuelle');
  assert.equal(type([pos('m', 'm', 'n')]), 'visuelle');
  assert.equal(type([pos('n', 'n', 'u')]), 'visuelle');
});
test('son_voisin : son proche (trait sourd/sonore, voyelle proche)', () => {
  assert.equal(type([pos('b', 'b', 'p'), pos('o', 'o_ouvert', 'o'), pos('l', 'l', 'l')]), 'son_voisin');
  assert.equal(type([pos('l', 'l', 'l'), pos('an', 'an', 'on'), pos('t', '', 't')]), 'son_voisin');
});
test('muette : lettre muette attendue, lettre sans lien posée', () => {
  assert.equal(type([pos('ch', 'ch', 'ch'), pos('a', 'a', 'a'), pos('t', '', 'a')]), 'muette');
});
test('inversion : lettre du mot à la mauvaise place, ou mêmes lettres dans un autre ordre', () => {
  assert.equal(type([pos('a', 'a', 'm'), pos('m', 'm', 'm'), pos('i', 'i', 'i')]), 'inversion');
  assert.equal(type([pos('oi', 'oi', 'io')]), 'inversion');
});
test('intrus : lettre absente du mot et sans lien', () => {
  assert.equal(type([pos('s', 's', 's'), pos('o', 'o_ouvert', 'a'), pos('l', 'l', 'l')]), 'intrus');
});
test('autre : pose de plusieurs lettres sans aucun lien (mode lettres)', () => {
  assert.equal(type([pos('ch', 'ch', 'ca'), pos('a', 'a', 'a'), pos('t', '', 't')]), 'autre');
});
test('priorité : homophone avant inversion', () => {
  assert.equal(type([pos('s', 's', 'c'), pos('a', 'a', 'a'), pos('c', 'k', 'c')]), 'homophone');
});
test('une erreur par essai : seule la première position fausse est classée', () => {
  const e = premiereErreur([pos('b', 'b', 'd'), pos('o', 'o_ouvert', 'a')]);
  assert.deepEqual(e, { type: 'visuelle', attendu: 'b', pose: 'd' });
});
test('aucune erreur classable : positions justes, ou rien posé', () => {
  assert.equal(premiereErreur([pos('a', 'a', 'a'), pos('b', 'b', 'b')]), null);
  assert.equal(premiereErreur([{ liaison: 'a=a', pose: null, juste: false }]), null);
});
test('pose en majuscules : minuscules en sortie', () => {
  assert.equal(premiereErreur([{ liaison: 'b=b', pose: 'D', juste: false }]).pose, 'd');
});
test('TYPES_ERREUR : les neuf types, dans l’ordre de priorité', () => {
  assert.deepEqual(TYPES_ERREUR, ['accent', 'decoupage', 'homophone', 'visuelle', 'son_voisin', 'muette', 'inversion', 'intrus', 'autre']);
});
