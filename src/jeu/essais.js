/* Journal des essais. LigneEssai et PositionEssai sont produites par session.js (verifier / aider).
   Stockage : sur l'appareil seulement (rien n'est envoyé nulle part). Aucune durée n'est enregistrée. */

const CLE_PAR_DEFAUT = 'phonoactif-essais-v1';

export function stockageMemoire() {
  let lignes = [];
  return {
    ajouter: l => { lignes.push(l); },
    lire: () => lignes.slice(),
    vider: () => { lignes = []; },
    persistant: false
  };
}

// Stockage du navigateur ; s'il est refusé, plein ou illisible, on continue en mémoire (persistant passe à false).
export function stockageLocal(options = {}) {
  const cle = options.cle || CLE_PAR_DEFAUT;
  let storage;
  try { storage = 'storage' in options ? options.storage : globalThis.localStorage; } catch (e) { storage = undefined; }
  let lignes = [];
  let persistant = !!storage;
  if (storage) {
    let brut = null;
    try { brut = storage.getItem(cle); } catch (e) { persistant = false; }
    if (brut) {
      try { const donnees = JSON.parse(brut); if (Array.isArray(donnees)) lignes = donnees; } catch (e) { lignes = []; }
    }
  }
  const ecrire = () => {
    if (!storage) return;
    try { storage.setItem(cle, JSON.stringify(lignes)); } catch (e) { persistant = false; }
  };
  return {
    ajouter: l => { lignes.push(l); ecrire(); },
    lire: () => lignes.slice(),
    vider: () => {
      lignes = [];
      if (!storage) return;
      try { storage.removeItem(cle); } catch (e) { persistant = false; }
    },
    get persistant() { return persistant; }
  };
}

export const exporterJson = lignes => JSON.stringify(lignes.map(({ cle, ...reste }) => reste), null, 1); // la clé personnelle de l’élève n’est jamais exportée

const champ = v => (/[;"\r\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));

export function exporterCsv(lignes) {
  const entete = 'date;code;pack;carte;mot;mode;tentative;juste;aide;positions;image;entree';
  const corps = lignes.map(l => [
    l.date, l.code, l.pack, l.carte, l.mot, l.modeMot, l.tentative, l.juste ? 'oui' : 'non', l.aide,
    l.positions.map(p => `${p.liaison}:${p.pose === null ? '' : p.pose}:${p.juste ? 'ok' : 'ko'}`).join('|'),
    l.image || '',
    l.entree || 'audio'
  ].map(champ).join(';'));
  return '\uFEFF' + [entete, ...corps].join('\r\n');
}

/* Par liaison graphème=son : essais du premier coup (tentative 1), réussites du premier coup,
   reprises (positions des tentatives suivantes) et graphèmes posés à la place (confusions). Comparaison exacte des chaînes. */
export function resumerParLiaison(lignes) {
  const parLiaison = new Map();
  const de = liaison => {
    if (!parLiaison.has(liaison)) parLiaison.set(liaison, { liaison, essais: 0, justesDuPremierCoup: 0, reprises: 0, confusions: {} });
    return parLiaison.get(liaison);
  };
  for (const l of lignes) {
    for (const p of l.positions) {
      const r = de(p.liaison);
      if (l.tentative === 1) { r.essais += 1; if (p.juste) r.justesDuPremierCoup += 1; } else r.reprises += 1;
      if (!p.juste && p.pose !== null) r.confusions[p.pose] = (r.confusions[p.pose] || 0) + 1;
    }
  }
  return [...parLiaison.values()].sort((a, b) => (a.liaison < b.liaison ? -1 : a.liaison > b.liaison ? 1 : 0));
}

/* Usage du bouton « Voir l'image » (mesure du 2026-11-23, avant tout réglage d'affichage). Chaque essai du mode lettres porte `image` :
   'sans' (pas de bouton image sur la carte), 'non_vue' (image proposée, pas ouverte), 'vue' (ouverte au moins une fois sur cette carte, au moment de l'essai).
   Résultat par carte jouée (session + carte) où l'image était proposée : ouverte avant le premier essai, ouverte après une erreur, jamais ouverte.
   Les essais sans champ `image` (anciens) sont ignorés. */
export function usageImage(lignes) {
  const parCarte = new Map();
  for (const l of lignes) {
    if (l.image !== 'non_vue' && l.image !== 'vue') continue;
    const cle = `${l.session}|${l.carte}`;
    if (!parCarte.has(cle)) parCarte.set(cle, []);
    parCarte.get(cle).push(l);
  }
  const r = { cartes: parCarte.size, avantPremierEssai: 0, apresErreur: 0, jamais: 0 };
  for (const essais of parCarte.values()) {
    essais.sort((a, b) => a.tentative - b.tentative);
    if (essais[0].image === 'vue') r.avantPremierEssai++;
    else if (essais.some(e => e.image === 'vue')) r.apresErreur++;
    else r.jamais++;
  }
  return r;
}
