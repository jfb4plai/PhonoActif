import test from 'node:test';
import assert from 'node:assert/strict';
import { baseDeTest, creerUtilisateur, comme } from './harness.js';

const T = 'c3'.repeat(12);
async function lire(colonnes = '', valeurs = '') {
  const db = await baseDeTest();
  const m = await creerUtilisateur(db);
  const c = (await comme(db, 'authenticated', m, () => db.query("insert into phono_classes (name, created_by) values ('2P B', $1) returning id", [m]))).rows[0].id;
  await comme(db, 'authenticated', m, () => db.query(`insert into phono_tasks (class_id, token, pack, mode_mot, habillage, nb_intrus, exiger_accents, created_by${colonnes}) values ($1, $2, 'demo', 'sans', 'album', 0, false, $3${valeurs})`, [c, T, m]));
  return comme(db, 'anon', null, async () => (await db.query('select public.phono_lire_tache($1) as r', [T])).rows[0].r);
}

test('tâche sans réglage : pas de cartes ; les autres réglages restent lus', async () => {
  const r = await lire();
  assert.equal(r.cartes_consignes, false);
  for (const cle of ['entree', 'copie', 'consignes', 'niveau', 'felicitation', 'stats_anonymes']) assert.ok(cle in r, cle);
});
test('tâche avec cartes : lue telle quelle', async () => {
  assert.equal((await lire(', cartes_consignes', ', true')).cartes_consignes, true);
});

test('réglages modifiés par un membre : le même jeton les rend aux élèves', async () => {
  const db = await baseDeTest();
  const m = await creerUtilisateur(db);
  const c = (await comme(db, 'authenticated', m, () => db.query("insert into phono_classes (name, created_by) values ('2P B', $1) returning id", [m]))).rows[0].id;
  await comme(db, 'authenticated', m, () => db.query("insert into phono_tasks (class_id, token, pack, mode_mot, habillage, nb_intrus, exiger_accents, created_by) values ($1, $2, 'demo', 'sans', 'album', 0, false, $3)", [c, T, m]));
  await comme(db, 'authenticated', m, () => db.query('update phono_tasks set cartes_consignes = true, nb_intrus = 2 where token = $1', [T]));
  const r = await comme(db, 'anon', null, async () => (await db.query('select public.phono_lire_tache($1) as r', [T])).rows[0].r);
  assert.equal(r.cartes_consignes, true);
  assert.equal(r.nb_intrus, 2);
});
