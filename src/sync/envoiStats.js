import { appeler } from './envoi.js';
import { evenementAnonyme } from '../core/statsAnonymes.js';

/* Envoi des statistiques anonymes (RPC phono_envoyer_stats). Aucun code d'élève, aucune clé : seul le jeton de la tâche
   authentifie l'envoi ; le serveur vérifie que la classe a activé l'option. Les lignes déjà traitées ne reviennent pas (dejaTraites, local).
   « Traitée » = envoyée, ou abandonnée (option retirée, serveur sans la migration, événement inexploitable). */
const PAQUET = 100;

export async function envoyerStats({ lignes, dejaTraites, token, supabase }) {
  const attente = lignes.filter(l => l.stats === true && l.jeton && !dejaTraites.has(l.id));
  const ids = [];
  let envoyes = 0, erreur = null;
  for (let i = 0; i < attente.length && erreur === null; i += PAQUET) {
    const paquet = attente.slice(i, i + PAQUET);
    const evenements = paquet.map(evenementAnonyme).filter(Boolean);
    if (evenements.length === 0) { ids.push(...paquet.map(l => l.id)); continue; }
    const r = await appeler(supabase, 'phono_envoyer_stats', { p_token: token, p_evenements: evenements });
    if (r.reseau || (!r.ok && r.status >= 500)) { erreur = 'reseau'; break; }
    if (!r.ok) {
      const m = r.message || '';
      if (m.includes('limite_atteinte')) { erreur = 'limite'; break; }
      if (m.includes('stats_non_activees') || r.status === 404) { ids.push(...attente.slice(i).map(l => l.id)); break; } // option retirée ou fonction absente : on abandonne le reste
      ids.push(...paquet.map(l => l.id)); erreur = 'refuse'; continue; // paquet refusé : abandonné, le reste est tenté
    }
    ids.push(...paquet.map(l => l.id));
    envoyes += evenements.length;
  }
  return { envoyes, restants: attente.length - ids.length, erreur, ids };
}
