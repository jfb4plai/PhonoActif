/* Logique pure de la page de revue (sans DOM) : testée dans Node, copiée telle quelle dans la page.
   Un « état » est la liste des cubes en cours d'édition : { g, parties } où parties = liste d'ids de sons
   (liste vide = lettre muette ; null dans la liste = son pas encore choisi). */

export const SEPARATEUR = '.';

export function ecrireGraphemes(cubes) {
  return cubes.map(c => c.g).join(SEPARATEUR);
}

export function lireGraphemes(mot, texte) {
  const graphemes = String(texte).split(SEPARATEUR);
  if (graphemes.some(g => g === '')) return { ok: false, graphemes: [], message: 'Un graphème est vide : vérifier les points.' };
  if (graphemes.join('') !== mot) return { ok: false, graphemes: [], message: 'Ces graphèmes ne redonnent pas « ' + mot + ' ».' };
  return { ok: true, graphemes, message: '' };
}

// null = son à choisir ; '' = muet ; sinon liste d'ids (les sons composés sont développés).
export function partiesSon(son, composes) {
  if (son === null || son === undefined) return [null];
  if (son === '') return [];
  const table = composes || {};
  return son.split('+').flatMap(s => (Object.prototype.hasOwnProperty.call(table, s) ? table[s] : [s]));
}

export const joindreSon = parties => parties.filter(p => p !== null).join('+');

export const resolu = etat => etat.every(c => !c.parties.includes(null));

export function etatDepuisItem(item, composes) {
  return item.cubes.map(c => ({ g: c.g, parties: partiesSon(c.son, composes) }));
}

export function etatDepuisGraphemes(graphemes, ancien) {
  return graphemes.map((g, i) => (ancien[i] && ancien[i].g === g ? ancien[i] : { g, parties: [null] }));
}

export const sonsDeEtat = etat => etat.map(c => ({ g: c.g, son: joindreSon(c.parties) }));

// « Valider tel quel » n'a de sens que si rien n'a changé et que tous les sons sont résolus.
export function identiqueAItem(etat, item, composes) {
  if (!resolu(etat)) return false;
  const a = etat.map(c => c.g + '=' + joindreSon(c.parties)).join('|');
  const b = item.cubes.map(c => c.g + '=' + (c.son === null ? '?' : joindreSon(partiesSon(c.son, composes)))).join('|');
  return a === b;
}

export function construireCorrection({ mot, etat, statut, auteur, date, raison }) {
  return { mot, cubes: sonsDeEtat(etat), statut, auteur: auteur.trim(), date, raison: raison.trim() };
}

export function peutCorriger({ etat, graphemesOk, auteur, raison }) {
  return graphemesOk && resolu(etat) && auteur.trim() !== '' && raison.trim() !== '';
}
