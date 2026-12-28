import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { creerLexique, etatsDuMot, etatsEcritsDuMot, lireRegles } from '../../src/core/index.js';

const lex = creerLexique(JSON.parse(fs.readFileSync(new URL('../fixtures/lexique-extrait.json', import.meta.url), 'utf8')));
const lecture = e => e.cubes.map(c => c.son || '_').join(' ');

test('entrée écrite : chaque chaîne posée est lue comme un mot complet, sans la lettre suivante', () => {
  const e = etatsEcritsDuMot('petit', lex);
  assert.deepEqual(e.map(x => x.lettres), ['p', 'pe', 'pet', 'peti', 'petit']);
  // « pet » lu seul : e devant consonne finale = /ɛ/ (en entrée audio, il resterait /ə/ comme dans « petit »)
  assert.equal(lecture(e[2]), lecture({ cubes: lireRegles('pet') }));
  assert.notEqual(lecture(e[2]), lecture(etatsDuMot('petit', lex)[2]));
});

test('entrée écrite : le dernier état est le mot entier, lu par le lexique comme en entrée audio', () => {
  for (const mot of ['sept', 'chat', 'petit']) {
    const ecrit = etatsEcritsDuMot(mot, lex).at(-1), audio = etatsDuMot(mot, lex).at(-1);
    assert.equal(lecture(ecrit), lecture(audio));
    assert.equal(ecrit.source, audio.source);
    assert.equal(ecrit.ecartAvecRegles, audio.ecartAvecRegles);
  }
});

test('entrée écrite : l\'écart entre règles et lexique reste signalé au dernier état (mot irrégulier à vérifier)', () => {
  assert.equal(etatsEcritsDuMot('sept', lex).at(-1).ecartAvecRegles, true);
});

test('entrée écrite : mot vide, aucun état ; la lettre muette finale ne change pas le son (mai, mais)', () => {
  assert.deepEqual(etatsEcritsDuMot('', lex), []);
  const e = etatsEcritsDuMot('maison', lex);
  const sons = x => x.cubes.map(c => c.son).filter(Boolean).join(' ');
  assert.equal(sons(e[2]), sons(e[3])); // « mai » et « mais » : mêmes sons, le s final est muet
});

// Troisième voie (JF 2026-12-28) : en entrée écrite, un p en fin de chaîne posée se dit, sauf s'il est muet dans le mot visé.
test('entrée écrite : le p qui termine la chaîne posée se dit s\'il se dit dans le mot visé (sapin, papa)', () => {
  const dire = (mot, k) => lecture(etatsEcritsDuMot(mot, lex)[k]);
  assert.equal(dire('sapin', 2), 's a p');
  assert.equal(dire('papa', 2), 'p a p');
});

test('entrée écrite : le p reste muet s\'il l\'est dans le mot visé (sept) ou s\'il suit un m (compter) ; les règles seules ne changent pas', () => {
  assert.equal(lecture(etatsEcritsDuMot('sept', lex)[2]), 's e_ouvert _');
  assert.equal(lecture(etatsEcritsDuMot('compter', lex)[3]), 'k on _');
  assert.equal(lecture({ cubes: lireRegles('sap') }), 's a _');
});
