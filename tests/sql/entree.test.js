import test from 'node:test';
import assert from 'node:assert/strict';
import { baseDeTest, creerUtilisateur, comme } from './harness.js';

const T = 'a1'.repeat(12);
async function monde(colonnes = '', valeurs = '') {
  const db = await baseDeTest();
  const m = await creerUtilisateur(db);
  const c = (await comme(db, 'authenticated', m, () => db.query("insert into phono_classes (name, created_by) values ('3P A', $1) returning id", [m]))).rows[0].id;
  const inserer = () => comme(db, 'authenticated', m, () => db.query(`insert into phono_tasks (class_id, token, pack, mode_mot, habillage, nb_intrus, exiger_accents, created_by${colonnes}) values ($1, $2, 'demo', 'avec', 'sobre', 2, true, $3${valeurs})`, [c, T, m]));
  return { db, inserer };
}
const lire = db => comme(db, 'anon', null, async () => (await db.query('select public.phono_lire_tache($1) as r', [T])).rows[0].r);

test('tâche sans réglage : entrée audio, copie 0', async () => {
  const { db, inserer } = await monde();
  await inserer();
  const r = await lire(db);
  assert.deepEqual([r.entree, r.copie], ['audio', 0]);
});
test('tâche écrite à 3 s par lettre : lue telle quelle', async () => {
  const { db, inserer } = await monde(', entree, copie', ", 'ecrite', 3");
  await inserer();
  const r = await lire(db);
  assert.deepEqual([r.entree, r.copie], ['ecrite', 3]);
});
test('refus : copie sans entrée écrite, copie hors valeurs, entrée inconnue', async () => {
  await assert.rejects((async () => { const { inserer } = await monde(', copie', ', 3'); await inserer(); })(), /phono_tasks_copie_entree/);
  await assert.rejects((async () => { const { inserer } = await monde(", entree, copie", ", 'ecrite', 4"); await inserer(); })(), /phono_tasks_copie_valeurs/);
  await assert.rejects((async () => { const { inserer } = await monde(", entree", ", 'x'"); await inserer(); })(), /phono_tasks_entree_valeurs/);
});
