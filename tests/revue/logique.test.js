import test from 'node:test';
import assert from 'node:assert/strict';
import { validerCorrection, SONS_COMPOSES } from '../../src/core/index.js';
import {
  ecrireGraphemes, lireGraphemes, partiesSon, joindreSon, resolu, etatDepuisItem, etatDepuisGraphemes,
  identiqueAItem, construireCorrection, peutCorriger
} from '../../src/revue/logique.js';

const item = (cubes, mot = 'soleil') => ({ mot, raisons: ['code inconnu : Ej'], cubes, freqP1: 5, statut: null });
const SOLEIL = [{ g: 's', son: 's' }, { g: 'o', son: 'o_ferme' }, { g: 'l', son: 'l' }, { g: 'eil', son: 'e_ouvert+yod' }];

test('graphèmes : écrire et relire avec le point comme séparateur', () => {
  assert.equal(ecrireGraphemes(SOLEIL), 's.o.l.eil');
  assert.deepEqual(lireGraphemes('soleil', 's.o.l.eil'), { ok: true, graphemes: ['s', 'o', 'l', 'eil'], message: '' });
});

test('graphèmes : ceux qui ne redonnent pas le mot, ou vides, sont refusés avec un message', () => {
  const a = lireGraphemes('soleil', 's.o.l.ei');
  assert.equal(a.ok, false);
  assert.ok(a.message.includes('ne redonnent pas « soleil »'));
  assert.equal(lireGraphemes('soleil', 's..o.leil').ok, false);
  assert.equal(lireGraphemes('soleil', '').ok, false);
});

test('multi-mots : espaces et apostrophes sont des graphèmes comme les autres', () => {
  assert.deepEqual(lireGraphemes('pomme de terre', 'pomme. .de. .terre').graphemes, ['pomme', ' ', 'de', ' ', 'terre']);
  assert.equal(lireGraphemes("l'ami", "l.'.ami").ok, true);
});

test('sons : parties, jointure, et expansion des sons composés', () => {
  assert.deepEqual(partiesSon('e_ouvert+yod'), ['e_ouvert', 'yod']);
  assert.deepEqual(partiesSon(''), []);
  assert.deepEqual(partiesSon(null), [null]);
  assert.deepEqual(partiesSon('ij', SONS_COMPOSES), ['i', 'yod']);
  assert.equal(joindreSon(['e_ouvert', 'yod']), 'e_ouvert+yod');
  assert.equal(joindreSon([]), '');
});

test('état : résolu seulement quand aucun son n\'est à choisir', () => {
  assert.equal(resolu(etatDepuisItem(item(SOLEIL))), true);
  assert.equal(resolu(etatDepuisItem(item([{ g: 'soleil', son: null }]))), false);
  assert.equal(resolu([{ g: 'e', parties: [] }]), true);
  assert.equal(resolu([{ g: 'e', parties: ['a', null] }]), false);
});

test('changer les graphèmes garde les sons des graphèmes inchangés', () => {
  const ancien = etatDepuisItem(item(SOLEIL));
  const nouveau = etatDepuisGraphemes(['s', 'o', 'l', 'e', 'il'], ancien);
  assert.deepEqual(nouveau.slice(0, 3), ancien.slice(0, 3));
  assert.deepEqual(nouveau[3], { g: 'e', parties: [null] });
});

test('identiqueAItem : valider tel quel seulement si rien n\'a changé', () => {
  const it = item(SOLEIL);
  const etat = etatDepuisItem(it);
  assert.equal(identiqueAItem(etat, it, SONS_COMPOSES), true);
  etat[0].parties = ['z'];
  assert.equal(identiqueAItem(etat, it, SONS_COMPOSES), false);
  const fille = item([{ g: 'f', son: 'f' }, { g: 'ill', son: 'ij' }, { g: 'e', son: '' }], 'fille');
  assert.equal(identiqueAItem(etatDepuisItem(fille, SONS_COMPOSES), fille, SONS_COMPOSES), true);
});

test('une proposition à son inconnu n\'est jamais identique à l\'item', () => {
  const it = item([{ g: 'soleil', son: null }]);
  assert.equal(identiqueAItem(etatDepuisItem(it), it, SONS_COMPOSES), false);
});

test('construireCorrection produit une correction que le moteur accepte', () => {
  const c = construireCorrection({ mot: 'soleil', etat: etatDepuisItem(item(SOLEIL)), statut: 'corrige', auteur: ' JF ', date: '2026-11-11', raison: ' eil = /ɛj/ ' });
  assert.deepEqual(validerCorrection(c), []);
  assert.equal(c.auteur, 'JF');
  assert.equal(c.cubes[3].son, 'e_ouvert+yod');
});

test('peutCorriger : graphèmes valides, sons résolus, auteur et raison obligatoires', () => {
  const etat = etatDepuisItem(item(SOLEIL));
  const base = { etat, graphemesOk: true, auteur: 'JF', raison: 'eil = /ɛj/' };
  assert.equal(peutCorriger(base), true);
  assert.equal(peutCorriger({ ...base, graphemesOk: false }), false);
  assert.equal(peutCorriger({ ...base, auteur: ' ' }), false);
  assert.equal(peutCorriger({ ...base, raison: '' }), false);
  assert.equal(peutCorriger({ ...base, etat: [{ g: 'x', parties: [null] }] }), false);
});
