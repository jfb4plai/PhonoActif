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
