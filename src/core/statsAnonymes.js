import { premiereErreur } from './typesErreurs.js';

/* Événement du flux anonyme (statistiques par mot, décision de JF 2026-12-18) : AUCUN identifiant.
   Ni id, ni code, ni clé, ni jeton (le jeton ne sert qu'à l'authentification de l'envoi), ni session, ni carte, ni pack, ni date.
   Le mois et le niveau de la classe sont posés par le serveur. */
export const CLES_EVENEMENT = ['mot', 'entree', 'vitesse', 'syllabes', 'tentative', 'juste', 'aide', 'erreur'];
const MOT_MAX = 60;

export function evenementAnonyme(ligne) {
  const mot = typeof ligne.mot === 'string' ? ligne.mot.normalize('NFC').trim().toLowerCase() : '';
  if (mot.length < 1 || mot.length > MOT_MAX) return null;
  return {
    mot,
    entree: ligne.entree === 'ecrite' ? 'ecrite' : 'audio',
    vitesse: [100, 75, 50].includes(ligne.vitesse) ? ligne.vitesse : 100,
    syllabes: ['non', 'toujours', 'aide'].includes(ligne.syllabes) ? ligne.syllabes : 'toujours',
    tentative: Math.min(3, Math.max(1, Number.isInteger(ligne.tentative) ? ligne.tentative : 1)),
    juste: ligne.juste === true,
    aide: ['aucune', 'ecoute', 'indice', 'revelation'].includes(ligne.aide) ? ligne.aide : 'aucune',
    erreur: ligne.juste === true || !Array.isArray(ligne.positions) ? null : premiereErreur(ligne.positions)
  };
}
