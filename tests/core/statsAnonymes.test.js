import test from 'node:test';
import assert from 'node:assert/strict';
import { evenementAnonyme, CLES_EVENEMENT } from '../../src/core/statsAnonymes.js';

const pos = (attendu, son, pose) => ({ liaison: `${attendu}=${son}`, pose, juste: pose !== null && pose === attendu });
const ligne = (plus = {}) => ({
  id: 'u-1', jeton: 'a'.repeat(24), cle: 'c'.repeat(20), code: 'E07', session: 's-1', pack: 'Liste', carte: 'bol', mot: 'bol', modeMot: 'sans',
  entree: 'audio', vitesse: 100, syllabes: 'toujours', tentative: 1, juste: false, aide: 'aucune', stats: true, date: '2026-12-18T10:00:00.000Z',
  positions: [pos('b', 'b', 'd'), pos('o', 'o_ouvert', 'o'), pos('l', 'l', 'l')], ...plus
});

test('aucun identifiant : seules les clés prévues sortent, même si la ligne en porte beaucoup', () => {
  assert.deepEqual(Object.keys(evenementAnonyme(ligne())).sort(), [...CLES_EVENEMENT].sort());
});
test('essai faux : l’erreur est la première erreur classée', () => {
  assert.deepEqual(evenementAnonyme(ligne()).erreur, { type: 'visuelle', attendu: 'b', pose: 'd' });
});
test('essai juste : pas d’erreur', () => {
  const e = evenementAnonyme(ligne({ juste: true, positions: [pos('b', 'b', 'b')] }));
  assert.equal(e.erreur, null);
  assert.equal(e.juste, true);
});
test('mot : minuscules, apostrophe conservée ; plus de 60 caractères ou vide : écarté', () => {
  assert.equal(evenementAnonyme(ligne({ mot: 'Pomme' })).mot, 'pomme');
  assert.equal(evenementAnonyme(ligne({ mot: 'L’eau' })).mot, 'l’eau');
  assert.equal(evenementAnonyme(ligne({ mot: 'a'.repeat(61) })), null);
  assert.equal(evenementAnonyme(ligne({ mot: '  ' })), null);
});
test('abandon sans pose : essai raté, aide revelation, aucune erreur de type', () => {
  const e = evenementAnonyme(ligne({ aide: 'revelation', positions: [{ liaison: 'b=b', pose: null, juste: false }] }));
  assert.equal(e.erreur, null);
  assert.equal(e.juste, false);
  assert.equal(e.aide, 'revelation');
});
test('valeurs par défaut et plafond : entrée audio, tentative plafonnée à 3', () => {
  const e = evenementAnonyme(ligne({ entree: undefined, tentative: 5 }));
  assert.equal(e.entree, 'audio');
  assert.equal(e.tentative, 3);
});
