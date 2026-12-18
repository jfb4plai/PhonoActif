import { SON_PAR_DEFAUT } from './sons.js';

/* Classification de la PREMIÈRE erreur d'un essai raté (statistiques anonymes, décision de JF 2026-12-18).
   Choix de conception, hors corpus RISS. Une seule erreur par essai : en mode lettres, une lettre en trop décale toutes les positions suivantes.
   Ordre de priorité : on cherche d'abord un lien avec la lettre attendue ; « intrus » = aucun lien trouvé. */
export const TYPES_ERREUR = ['accent', 'decoupage', 'homophone', 'visuelle', 'son_voisin', 'muette', 'inversion', 'intrus', 'autre'];

// Sons que peut produire un graphème posé : son par défaut + lectures contextuelles courantes.
const EXTRA = { c: ['k', 's'], g: ['g', 'j'], s: ['s', 'z'], t: ['t', 's'], x: ['ks', 'z', 's'], e: ['schwa', 'e_ferme', 'e_ouvert'], o: ['o_ouvert', 'o_ferme'], eu: ['eu_ferme', 'eu_ouvert'], y: ['i'] };
export const SONS_POSSIBLES = g => [...new Set([SON_PAR_DEFAUT[g], ...(EXTRA[g] || [])].filter(s => s))];

const paires = liste => new Set(liste.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));
export const PAIRES_SON_VOISIN = paires([['p', 'b'], ['t', 'd'], ['k', 'g'], ['f', 'v'], ['s', 'z'], ['ch', 'j'], ['e_ferme', 'e_ouvert'], ['o_ferme', 'o_ouvert'], ['eu_ferme', 'eu_ouvert'], ['an', 'on'], ['in', 'un'], ['in', 'an'], ['u', 'ou'], ['u', 'i']]);
export const PAIRES_VISUELLES = paires([['b', 'd'], ['p', 'q'], ['m', 'n'], ['u', 'n']]);

const sansAccents = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const trier = s => [...s].sort().join('');

function classer(pose, attendu, son, autresAttendus, lettresDuMot) {
  const pa = sansAccents(pose), aa = sansAccents(attendu);
  if (pa === aa && pose !== attendu) return 'accent';
  if ([...attendu].length > 1 && pose !== attendu && ([...pose].length === 1 ? aa.includes(pa) : aa.startsWith(pa) && pa.length < aa.length)) return 'decoupage';
  if (son && son !== '?' && SONS_POSSIBLES(pose).includes(son)) return 'homophone';
  if (PAIRES_VISUELLES.has(`${pose}|${attendu}`)) return 'visuelle';
  if (son && son !== '?' && SONS_POSSIBLES(pose).some(s => PAIRES_SON_VOISIN.has(`${s}|${son}`))) return 'son_voisin';
  if (son === '') return 'muette';
  if (autresAttendus.some(a => sansAccents(a) === pa) || (pa.length > 1 && trier(pa) === trier(aa))) return 'inversion';
  if ([...pa].some(l => !lettresDuMot.has(l))) return 'intrus';
  return 'autre';
}

export function premiereErreur(positions) {
  const attendus = positions.map(p => p.liaison.split('=')[0].toLowerCase());
  const lettresDuMot = new Set([...sansAccents(attendus.join(''))]);
  for (let i = 0; i < positions.length; i++) {
    const p = positions[i];
    if (p.juste || p.pose === null || p.pose === undefined) continue;
    const pose = p.pose.toLowerCase();
    const son = p.liaison.slice(p.liaison.indexOf('=') + 1);
    const autres = attendus.filter((_, j) => j !== i);
    return { type: classer(pose, attendus[i], son, autres, lettresDuMot), attendu: attendus[i], pose };
  }
  return null;
}
