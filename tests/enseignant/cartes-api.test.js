import test from 'node:test';
import assert from 'node:assert/strict';
import { creerTache, listerTaches, resumeTache } from '../../src/enseignant/api.js';
import { fauxClient } from './fauxClient.js';

const MASTER = 'u-master';
const base = { modeMot: 'sans', habillage: 'album', nbIntrus: 0, exigerAccents: false, syllabes: 'toujours', vitesse: 100, vitesseVerrou: false, mots: ['ami'], listesNoms: 'Essai' };
const client = () => fauxClient({ tables: { phono_classes: [{ id: 'c1', name: '3P A' }], phono_class_members: [{ class_id: 'c1', user_id: MASTER, role: 'master' }], phono_tasks: [] } });
const creer = (c, plus) => creerTache(c, 'c1', { ...base, ...plus }, MASTER, 'https://x.test/');

test('cartes : envoyées seulement si activées, jamais en maternelle', async () => {
  const c = client();
  await creer(c, { cartes: true });
  await creer(c, { cartes: false });
  await creer(c, {});
  await creer(c, { niveau: 'maternelle', cartes: true });
  const [a, b, d, m] = c.tables.phono_tasks;
  assert.equal(a.cartes_consignes, true);
  for (const t of [b, d, m]) assert.ok(!('cartes_consignes' in t));
});

test('cartes : serveur sans la colonne -> message clair', async () => {
  const faux = { from: () => ({ insert: () => ({ select: () => ({ single: async () => ({ data: null, error: { message: 'column "cartes_consignes" of relation "phono_tasks" does not exist' } }) }) }) }) };
  await assert.rejects(creerTache(faux, 'c1', { ...base, cartes: true }, MASTER, 'https://x.test/'), /Les cartes de consignes ne sont pas encore activées sur le serveur/);
});

test('cartes : lues dans la liste des tâches (colonne absente = non) et dites dans le résumé', async () => {
  const c = client();
  await creer(c, { cartes: true });
  await creer(c, {});
  c.tables.phono_tasks.forEach((t, i) => { t.created_at = `2026-12-23T1${i}:00:00Z`; });
  const l = await listerTaches(c, 'c1', 'https://x.test/');
  assert.deepEqual(l.map(t => t.cartes), [false, true]);
  assert.ok(resumeTache(l[1]).includes('cartes de consignes'));
  assert.ok(!resumeTache(l[0]).includes('cartes'));
});
