import test from 'node:test';
import assert from 'node:assert/strict';
import { creerTache, listerTaches, resumeTache } from '../../src/enseignant/api.js';
import { fauxClient } from './fauxClient.js';

const MASTER = 'u-master';
const base = { modeMot: 'sans', habillage: 'album', nbIntrus: 0, exigerAccents: false, syllabes: 'toujours', vitesse: 100, vitesseVerrou: false, mots: ['ami'], listesNoms: 'Essai' };
const client = () => fauxClient({ tables: { phono_classes: [{ id: 'c1', name: '3P A' }], phono_class_members: [{ class_id: 'c1', user_id: MASTER, role: 'master' }], phono_tasks: [] } });
const creer = (c, plus) => creerTache(c, 'c1', { ...base, ...plus }, MASTER, 'https://x.test/');

test('entrée : « ecrite » et la durée sont envoyées ; audio ou absent n’envoie rien ; maternelle jamais', async () => {
  const c = client();
  await creer(c, { entree: 'ecrite', copie: 3 });
  await creer(c, { entree: 'audio', copie: 3 });
  await creer(c, {});
  await creer(c, { entree: 'ecrite', copie: 4 });
  await creer(c, { niveau: 'maternelle', entree: 'ecrite', copie: 3 });
  const [a, b, d, e, m] = c.tables.phono_tasks;
  assert.deepEqual([a.entree, a.copie], ['ecrite', 3]);
  assert.ok(!('entree' in b) && !('copie' in b));
  assert.ok(!('entree' in d) && !('copie' in d));
  assert.deepEqual([e.entree, e.copie], ['ecrite', 0]); // durée invalide : toujours visible
  assert.ok(!('entree' in m) && !('copie' in m));
});

test('entrée : serveur sans les colonnes -> message clair ; une tâche audio n’est pas touchée', async () => {
  const faux = { from: t => (t === 'phono_tasks' ? { insert: () => ({ select: () => ({ single: async () => ({ data: null, error: { message: 'column "entree" of relation "phono_tasks" does not exist' } }) }) }) } : {}) };
  await assert.rejects(creerTache(faux, 'c1', { ...base, entree: 'ecrite', copie: 0 }, MASTER, 'https://x.test/'), /« Je copie le mot » n’est pas encore activée sur le serveur/);
  const c = client();
  await creer(c, {});
  assert.equal(c.tables.phono_tasks.length, 1);
});

test('listerTaches : entrée et durée lues ; colonnes absentes = audio et 0', async () => {
  const c = client();
  await creer(c, { entree: 'ecrite', copie: 2 });
  await creer(c, {});
  c.tables.phono_tasks.forEach((t, i) => { t.created_at = `2026-12-18T1${i}:00:00Z`; });
  c.tables.phono_tasks[1] = (({ entree, copie, ...reste }) => reste)(c.tables.phono_tasks[1]);
  const l = await listerTaches(c, 'c1', 'https://x.test/');
  assert.deepEqual(l.map(t => [t.entree, t.copie]), [['audio', 0], ['ecrite', 2]]);
});

test('résumé : entrée écrite avec ou sans durée ; rien pour l’audio ni pour la maternelle', () => {
  const t = { niveau: 'primaire', habillage: 'album', modeMot: 'sans', nbIntrus: 2, exigerAccents: false, syllabes: 'toujours' };
  assert.equal(resumeTache({ ...t, entree: 'ecrite', copie: 3 }), 'album · sans le mot · 2 cubes en trop · accents non exigés · syllabes toujours proposées · entrée : copie du mot · mot visible 3 s par lettre');
  assert.ok(resumeTache({ ...t, entree: 'ecrite', copie: 0 }).endsWith('entrée : copie du mot'));
  assert.ok(!/entrée/.test(resumeTache({ ...t, entree: 'audio', copie: 0 })));
  assert.ok(!/entrée/.test(resumeTache({ niveau: 'maternelle', entree: 'ecrite', copie: 3 })));
});
