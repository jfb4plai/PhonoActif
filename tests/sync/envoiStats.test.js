import test from 'node:test';
import assert from 'node:assert/strict';
import { envoyerStats } from '../../src/sync/envoiStats.js';

const TOKEN = 'a1'.repeat(12);
const ligne = (i, plus = {}) => ({
  id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, jeton: TOKEN, cle: 'k'.repeat(20), code: 'E07', session: 's-secrete', pack: 'Liste', carte: 'bol', mot: 'bol',
  entree: 'audio', vitesse: 100, syllabes: 'toujours', tentative: 1, juste: false, aide: 'aucune', stats: true, date: '2026-12-18T10:00:00.000Z',
  positions: [{ liaison: 'b=b', pose: 'd', juste: false }], ...plus
});
const lignes = n => Array.from({ length: n }, (_, i) => ligne(i + 1));
function supa(reponses) {
  const appels = [];
  return {
    appels, url: 'https://x.supabase.co/', anonKey: 'cle-anon',
    fetch: async (u, init) => {
      appels.push({ u, init, corps: JSON.parse(init.body) });
      const r = reponses(appels.length, appels[appels.length - 1]);
      if (r instanceof Error) throw r;
      return { ok: r.status < 400, status: r.status, json: async () => r.corps };
    }
  };
}
const succes = (n, a) => ({ status: 200, corps: { recus: a.corps.p_evenements.length } });
const go = (s, ls, deja = new Set()) => envoyerStats({ lignes: ls, dejaTraites: deja, token: TOKEN, supabase: s });

test('corps : adresse exacte, jeton + événements, aucun identifiant', async () => {
  const s = supa(succes);
  const r = await go(s, lignes(2));
  const a = s.appels[0];
  assert.equal(a.u, 'https://x.supabase.co/rest/v1/rpc/phono_envoyer_stats');
  assert.deepEqual(Object.keys(a.corps).sort(), ['p_evenements', 'p_token']);
  assert.equal(a.corps.p_evenements.length, 2);
  const brut = a.init.body;
  for (const interdit of ['E07', 's-secrete', '00000000-0000-4000', 'kkkkkkkk', '2026-12-18', 'p_code', 'p_cle', 'Liste']) assert.ok(!brut.includes(interdit), `fuite : ${interdit}`);
  assert.deepEqual(r, { envoyes: 2, restants: 0, erreur: null, ids: lignes(2).map(l => l.id) });
});
test('seules les lignes marquées stats partent, et pas celles déjà traitées', async () => {
  const s = supa(succes);
  const ls = [ligne(1), ligne(2, { stats: false }), ligne(3), ligne(4, { stats: undefined })];
  const r = await go(s, ls, new Set([ls[2].id]));
  assert.equal(s.appels[0].corps.p_evenements.length, 1);
  assert.deepEqual(r.ids, [ls[0].id]);
});
test('opt-in retiré (stats_non_activees) : lignes abandonnées, pas d’erreur', async () => {
  const s = supa(() => ({ status: 400, corps: { message: 'stats_non_activees' } }));
  const r = await go(s, lignes(3));
  assert.equal(r.erreur, null);
  assert.equal(r.ids.length, 3);
  assert.equal(r.restants, 0);
});
test('serveur sans la migration (404) : lignes abandonnées, pas d’erreur', async () => {
  const s = supa(() => ({ status: 404, corps: { message: 'Could not find the function' } }));
  const r = await go(s, lignes(2));
  assert.equal(r.erreur, null);
  assert.equal(r.ids.length, 2);
});
test('réseau coupé : lignes conservées, erreur reseau', async () => {
  const s = supa(() => new Error('offline'));
  const r = await go(s, lignes(2));
  assert.equal(r.erreur, 'reseau');
  assert.deepEqual(r.ids, []);
  assert.equal(r.restants, 2);
});
test('limite_atteinte : lignes conservées, erreur limite', async () => {
  const s = supa(() => ({ status: 400, corps: { message: 'limite_atteinte' } }));
  const r = await go(s, lignes(2));
  assert.equal(r.erreur, 'limite');
  assert.equal(r.restants, 2);
});
test('événement inexploitable (mot trop long) : écarté sans faire échouer le lot, ligne traitée', async () => {
  const s = supa(succes);
  const ls = [ligne(1), ligne(2, { mot: 'x'.repeat(61) })];
  const r = await go(s, ls);
  assert.equal(s.appels[0].corps.p_evenements.length, 1);
  assert.equal(r.ids.length, 2);
  assert.equal(r.erreur, null);
});
test('paquets de 100', async () => {
  const s = supa(succes);
  const r = await go(s, lignes(250));
  assert.deepEqual(s.appels.map(a => a.corps.p_evenements.length), [100, 100, 50]);
  assert.equal(r.envoyes, 250);
});
