import test from 'node:test';
import assert from 'node:assert/strict';
import { baseDeTest, creerUtilisateur, comme } from './harness.js';

const T1 = 'a1'.repeat(12);
const T2 = 'b2'.repeat(12);

async function monde() {
  const db = await baseDeTest();
  const [m1, inv] = [await creerUtilisateur(db), await creerUtilisateur(db)];
  const c1 = (await comme(db, 'authenticated', m1, () => db.query("insert into phono_classes (name, created_by) values ('3P A', $1) returning id", [m1]))).rows[0].id;
  const c2 = (await comme(db, 'authenticated', m1, () => db.query("insert into phono_classes (name, created_by) values ('3P B', $1) returning id", [m1]))).rows[0].id;
  await db.query("insert into phono_class_members (class_id, user_id, role) values ($1, $2, 'invite')", [c1, inv]);
  const tache = (c, token) => comme(db, 'authenticated', m1, () => db.query("insert into phono_tasks (class_id, token, pack, mode_mot, habillage, nb_intrus, exiger_accents, created_by) values ($1, $2, 'demo', 'avec', 'sobre', 2, true, $3)", [c, token, m1]));
  await tache(c1, T1); await tache(c2, T2);
  return { db, m1, inv, c1, c2 };
}
const activer = (db, m1, c, niveau = 'p2') => comme(db, 'authenticated', m1, () => db.query('update phono_classes set stats_anonymes = true, niveau_classe = $2 where id = $1', [c, niveau]));
const ev = (plus = {}) => ({ mot: 'bol', entree: 'audio', vitesse: 100, syllabes: 'toujours', tentative: 1, juste: false, aide: 'aucune', erreur: { type: 'visuelle', attendu: 'b', pose: 'd' }, ...plus });
const envoyer = (db, token, evenements) => comme(db, 'anon', null, async () => (await db.query('select public.phono_envoyer_stats($1, $2::jsonb) as r', [token, JSON.stringify(evenements)])).rows[0].r);
const compte = async (db, table) => (await db.query(`select count(*)::int as n from ${table}`)).rows[0].n;

test('classe sans opt-in : stats_non_activees, rien d’enregistré', async () => {
  const { db } = await monde();
  await assert.rejects(envoyer(db, T1, [ev()]), /stats_non_activees/);
  assert.equal(await compte(db, 'phono_stats_essais'), 0);
});
test('opt-in avec niveau : deux appels identiques cumulent sur une seule ligne ; niveau et mois viennent du serveur', async () => {
  const { db, m1, c1 } = await monde();
  await activer(db, m1, c1, 'p2');
  assert.deepEqual(await envoyer(db, T1, [ev()]), { recus: 1 });
  await envoyer(db, T1, [ev()]);
  const e = (await db.query('select niveau, mois::text as mois, n::int as n from phono_stats_essais')).rows;
  assert.equal(e.length, 1);
  assert.equal(e[0].niveau, 'p2');
  assert.equal(e[0].n, 2);
  assert.match(e[0].mois, /^\d{4}-\d{2}-01$/);
  const x = (await db.query('select type, attendu, pose, n::int as n from phono_stats_erreurs')).rows;
  assert.deepEqual(x, [{ type: 'visuelle', attendu: 'b', pose: 'd', n: 2 }]);
});
test('essai juste ou abandon : pas de ligne d’erreur', async () => {
  const { db, m1, c1 } = await monde();
  await activer(db, m1, c1);
  await envoyer(db, T1, [ev({ juste: true, erreur: null }), ev({ aide: 'revelation', erreur: null })]);
  assert.equal(await compte(db, 'phono_stats_essais'), 2);
  assert.equal(await compte(db, 'phono_stats_erreurs'), 0);
});
test('activer sans niveau est refusé ; un invité ne peut pas modifier le réglage, un master oui', async () => {
  const { db, m1, inv, c1 } = await monde();
  await assert.rejects(comme(db, 'authenticated', m1, () => db.query('update phono_classes set stats_anonymes = true where id = $1', [c1])), /phono_classes_stats_niveau/);
  await assert.rejects(comme(db, 'authenticated', inv, () => db.query("update phono_classes set niveau_classe = 'p1' where id = $1", [c1])), /reserve_master/);
  await activer(db, m1, c1, 'm3');
  assert.equal((await db.query('select niveau_classe from phono_classes where id = $1', [c1])).rows[0].niveau_classe, 'm3');
  await comme(db, 'authenticated', inv, () => db.query("update phono_classes set name = 'Renommée' where id = $1", [c1])); // le nom reste modifiable par tout membre
});
test('un champ hors énumération fait échouer tout l’appel sans rien écrire', async () => {
  const { db, m1, c1 } = await monde();
  await activer(db, m1, c1);
  for (const mauvais of [ev({ entree: 'autre' }), ev({ vitesse: 60 }), ev({ tentative: 4 }), ev({ aide: 'x' }), ev({ mot: '' }), ev({ erreur: { type: 'zzz', attendu: 'b', pose: 'd' } }), ev({ erreur: { type: 'autre', attendu: 'b'.repeat(13), pose: 'd' } })]) {
    await assert.rejects(envoyer(db, T1, [ev(), mauvais]), /charge_invalide/);
  }
  assert.equal(await compte(db, 'phono_stats_essais'), 0);
});
test('201 événements : charge_invalide ; plafond horaire de 2000 : limite_atteinte', async () => {
  const { db, m1, c1 } = await monde();
  await activer(db, m1, c1);
  await assert.rejects(envoyer(db, T1, Array.from({ length: 201 }, () => ev())), /charge_invalide/);
  for (let i = 0; i < 10; i++) await envoyer(db, T1, Array.from({ length: 200 }, () => ev()));
  await assert.rejects(envoyer(db, T1, [ev()]), /limite_atteinte/);
});
test('jeton inconnu ou révoqué : tache_inconnue', async () => {
  const { db, m1, c1 } = await monde();
  await activer(db, m1, c1);
  await assert.rejects(envoyer(db, 'c3'.repeat(12), [ev()]), /tache_inconnue/);
  await db.query('update phono_tasks set revoked = true where token = $1', [T1]);
  await assert.rejects(envoyer(db, T1, [ev()]), /tache_inconnue/);
});
test('droits : anon et authenticated ne lisent aucune des tables ni des vues', async () => {
  const { db, m1, c1 } = await monde();
  await activer(db, m1, c1);
  await envoyer(db, T1, [ev()]);
  for (const table of ['phono_stats_essais', 'phono_stats_erreurs', 'phono_stats_debit', 'phono_stats_essais_vue', 'phono_stats_erreurs_vue']) {
    await assert.rejects(comme(db, 'anon', null, () => db.query(`select * from ${table}`)), /permission denied/, table);
    await assert.rejects(comme(db, 'authenticated', m1, () => db.query(`select * from ${table}`)), /permission denied/, table);
  }
});
test('phono_lire_tache : stats_anonymes reflète la classe', async () => {
  const { db, m1, c1 } = await monde();
  const lire = token => comme(db, 'anon', null, async () => (await db.query('select public.phono_lire_tache($1) as r', [token])).rows[0].r);
  assert.equal((await lire(T1)).stats_anonymes, false);
  await activer(db, m1, c1);
  assert.equal((await lire(T1)).stats_anonymes, true);
  assert.equal((await lire(T2)).stats_anonymes, false);
});
test('vues : un groupe de 19 essais est masqué, 20 essais visible ; erreurs jointes au même seuil', async () => {
  const { db, m1, c1 } = await monde();
  await activer(db, m1, c1);
  await envoyer(db, T1, Array.from({ length: 19 }, () => ev()));
  assert.equal(await compte(db, 'phono_stats_essais_vue'), 0);
  assert.equal(await compte(db, 'phono_stats_erreurs_vue'), 0);
  await envoyer(db, T1, [ev({ juste: true, erreur: null })]);
  const v = (await db.query('select mot, essais, justes, avec_aide from phono_stats_essais_vue')).rows;
  assert.deepEqual(v.map(r => [r.mot, Number(r.essais), Number(r.justes), Number(r.avec_aide)]), [['bol', 20, 1, 0]]);
  assert.equal((await db.query('select n::int as n from phono_stats_erreurs_vue')).rows[0].n, 19);
});
test('aucune colonne d’identification dans les tables de compteurs', async () => {
  const { db } = await monde();
  const cols = (await db.query("select column_name from information_schema.columns where table_name in ('phono_stats_essais', 'phono_stats_erreurs')")).rows.map(r => r.column_name);
  const interdites = ['id', 'student_id', 'class_id', 'task_id', 'session', 'code', 'cle', 'jeton', 'date', 'played_at', 'received_at', 'carte', 'pack'];
  for (const c of cols) assert.ok(!interdites.includes(c), `colonne d’identification : ${c}`);
  assert.deepEqual(cols.filter(c => c === 'mois').length, 2);
});
