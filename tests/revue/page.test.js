import test from 'node:test';
import assert from 'node:assert/strict';
import { construirePageRevue } from '../../src/revue/page.js';

const items = [
  { mot: 'soleil', raisons: ['code inconnu : Ej'], cubes: [{ g: 'soleil', son: 's+o_ouvert+l+e_ouvert+yod' }], freqP1: 594, statut: null },
  { mot: 'lui', raisons: ['code inconnu : 8'], cubes: [{ g: 'l', son: 'l' }, { g: 'u', son: null, aVerifier: true }, { g: 'i', son: 'i' }], freqP1: 2933, statut: null }
];
const donnees = (plus = {}) => ({ items, sons: ['a', 'b', 'yod'], dossierSons: 'file:///C:/Mes%20sons/', extension: '.wav', date: '2026-11-11', ...plus });
const page = construirePageRevue(donnees());

function donneesIntegrees(html) {
  const m = html.match(/<script type="application\/json" id="donnees">([\s\S]*?)<\/script>/);
  return JSON.parse(m[1]);
}

test('document complet avec les éléments de la revue', () => {
  assert.ok(page.toLowerCase().startsWith('<!doctype html>'));
  for (const t of ['Revue des sons', 'Valider tel quel', 'Enregistrer ma correction', 'Passer', 'Exporter mes corrections', 'Écouter']) {
    assert.ok(page.includes(t), t);
  }
});

test('les données embarquées se relisent à l\'identique', () => {
  const d = donneesIntegrees(page);
  assert.deepEqual(d.items, items);
  assert.equal(d.dossierSons, 'file:///C:/Mes%20sons/');
  assert.equal(d.extension, '.wav');
  assert.ok(d.composes.ij);
});

test('aucune ressource externe : pas de http ni https hors chemin file:///', () => {
  const sansDonnees = page.replace(/file:\/\/\/[^"\s]*/g, '');
  assert.ok(!/https?:\/\//.test(sansDonnees));
  assert.ok(!/<link[^>]+href=/i.test(page));
  assert.ok(!/<script[^>]+src=/i.test(page));
});

test('chaque champ statique a un label associé', () => {
  const champs = [...page.matchAll(/<(input|textarea|select)\b[^>]*\bid="([^"]+)"/g)].map(m => m[2]);
  assert.ok(champs.length >= 4);
  for (const id of champs) assert.ok(page.includes(`<label for="${id}"`), `label pour ${id}`);
  for (const lib of ['Graphèmes', 'Raison de la correction', 'Auteur']) assert.ok(page.includes(lib), lib);
});

test('Arial et aucun texte sous 16 px', () => {
  assert.ok(/font-family:\s*Arial/i.test(page));
  const tailles = [...page.matchAll(/font-size:\s*([\d.]+)px/g)].map(m => Number(m[1]));
  assert.ok(tailles.length > 0);
  assert.ok(tailles.every(t => t >= 16), tailles.join(','));
});

test('un mot contenant </script> ne casse pas la page', () => {
  const mechant = construirePageRevue(donnees({ items: [{ ...items[0], mot: 'a</script><b>b' }] }));
  assert.equal((mechant.match(/<\/script>/g) || []).length, 2);
  assert.equal(donneesIntegrees(mechant).items[0].mot, 'a</script><b>b');
});

test('aucun mot à revoir', () => {
  const vide = construirePageRevue(donnees({ items: [] }));
  assert.ok(vide.includes('Aucun mot à revoir'));
  assert.deepEqual(donneesIntegrees(vide).items, []);
});

test('la logique pure est embarquée sans export et sans import', () => {
  assert.ok(page.includes('function lireGraphemes'));
  assert.ok(!/^\s*export\s/m.test(page));
  assert.ok(!/^\s*import\s/m.test(page));
});
