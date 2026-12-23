// Accès aux données de l'espace enseignant. Le client Supabase est injecté (testable sans réseau).
import { codeValide } from '../app/code.js';
import { ecrireAdresse } from '../app/route.js';
import { resumerParLiaison } from '../jeu/essais.js';
import { validerTache, couper } from '../core/liste.js';

const RESERVE = 'Réservé au master de la classe';

function verifier({ error }) {
  if (error) throw new Error(error.message);
}

export function genererJeton() {
  const octets = crypto.getRandomValues(new Uint8Array(12));
  return [...octets].map(o => o.toString(16).padStart(2, '0')).join('');
}

export function genererCodes(prefixe, n, debut = 1) {
  if (!Number.isInteger(n) || n < 1) throw new Error('nombre de codes invalide');
  if (!/^[A-Za-z0-9-]*$/.test(prefixe)) throw new Error('préfixe invalide : lettres, chiffres et tirets seulement');
  const largeur = Math.max(2, String(debut + n - 1).length);
  const codes = Array.from({ length: n }, (_, i) => `${prefixe}${String(debut + i).padStart(largeur, '0')}`);
  if (codes.some(c => !codeValide(c))) throw new Error('code trop long (12 caractères au plus)');
  return codes;
}

export const decouperCodes = texte => (typeof texte === 'string' ? texte.split(/[\s,;]+/).filter(Boolean) : []);

export const lienDeTache = (base, jeton) => ecrireAdresse(base, 'jeu', { jeton });

// Lien personnel d'un élève (audit S1) : la tâche + le code + la clé de l'élève. Sans la clé, le serveur refuse ses résultats.
export const lienEleve = (base, jeton, code, cle) => ecrireAdresse(base, 'jeu', { jeton, codeEleve: code, cle });

export function genererCle() {
  return [...crypto.getRandomValues(new Uint8Array(10))].map(o => o.toString(16).padStart(2, '0')).join('');
}

export async function liensEleves(client, classId, jeton, base) {
  const r = await client.from('phono_students').select('id, code, secret').eq('class_id', classId);
  verifier(r);
  return [...r.data].sort((a, b) => a.code.localeCompare(b.code)).map(e => ({ id: e.id, code: e.code, lien: lienEleve(base, jeton, e.code, e.secret) }));
}

// Change la clé d'un élève : son ancien lien ou QR ne fonctionne plus (à faire si un lien a été perdu ou transmis à quelqu'un d'autre).
export async function nouvelleCleEleve(client, id) {
  verifier(await client.from('phono_students').update({ secret: genererCle() }).eq('id', id));
}

export async function qrDeLien(lien) {
  const QR = await import('qrcode');
  return (QR.default || QR).toDataURL(lien, { margin: 1, width: 256 });
}

export async function creerClasse(client, nom, userId) {
  const n = typeof nom === 'string' ? nom.trim() : '';
  if (n.length < 1 || n.length > 60) throw new Error('Le nom de la classe doit faire de 1 à 60 caractères.');
  const r = await client.from('phono_classes').insert({ name: n, created_by: userId }).select('id, name').single();
  verifier(r);
  return r.data;
}

export async function lister(client, userId) {
  const r = await client.from('phono_class_members').select('role, phono_classes(*)').eq('user_id', userId); // (*) : tolère un serveur sans les colonnes des statistiques anonymes
  verifier(r);
  return r.data.filter(m => m.phono_classes).map(m => ({ id: m.phono_classes.id, name: m.phono_classes.name, role: m.role,
    ...('stats_anonymes' in m.phono_classes ? { statsAnonymes: m.phono_classes.stats_anonymes === true, niveauClasse: m.phono_classes.niveau_classe ?? null } : {}) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

// Niveaux de classe proposés pour les statistiques anonymes (décision de JF 2026-12-18) ; mêmes valeurs que la contrainte SQL.
export const NIVEAUX_CLASSE = [['m1-m2', 'M1-M2'], ['m3', 'M3'], ['p1', 'P1'], ['p2', 'P2'], ['p3', 'P3'], ['p4', 'P4'], ['p5-p6', 'P5-P6'], ['specialise', 'Enseignement spécialisé'], ['autre', 'Autre ou classe multiniveau']];

// Option de classe, réservée au master (garde-fou côté serveur : déclencheur phono_classes_garde_stats). Le niveau est obligatoire pour activer.
export async function changerStatsClasse(client, classId, { actif, niveau }) {
  const valide = NIVEAUX_CLASSE.some(n => n[0] === niveau);
  if (actif && !valide) throw new Error('Choisir le niveau de la classe avant d’activer.');
  verifier(await client.from('phono_classes').update({ stats_anonymes: !!actif, niveau_classe: valide ? niveau : null }).eq('id', classId));
}

export async function ajouterEleves(client, classId, codes) {
  const refuses = [], valides = [], vus = new Set();
  const existants = new Set();
  const r = await client.from('phono_students').select('code').eq('class_id', classId);
  verifier(r);
  r.data.forEach(s => existants.add(s.code));
  for (const code of codes) {
    if (!codeValide(code)) refuses.push({ code, raison: 'code invalide' });
    else if (existants.has(code)) refuses.push({ code, raison: 'déjà dans la classe' });
    else if (vus.has(code)) refuses.push({ code, raison: 'doublon dans la liste' });
    else { vus.add(code); valides.push(code); }
  }
  if (valides.length > 0) verifier(await client.from('phono_students').insert(valides.map(code => ({ class_id: classId, code }))));
  return { ajoutes: valides, refuses };
}

// Numéro suivant le plus grand numéro déjà pris par un code « préfixe + chiffres ».
export function prochainDebut(codesExistants, prefixe) {
  let max = 0;
  for (const c of codesExistants) {
    if (c.startsWith(prefixe) && /^\d+$/.test(c.slice(prefixe.length))) max = Math.max(max, Number(c.slice(prefixe.length)));
  }
  return max + 1;
}

export async function creerCodesAuto(client, classId, prefixe, n) {
  const existants = await client.from('phono_students').select('code').eq('class_id', classId);
  verifier(existants);
  const codes = genererCodes(prefixe, n, prochainDebut(existants.data.map(s => s.code), prefixe));
  return ajouterEleves(client, classId, codes);
}

// Colonne absente (migration non appliquée) : message clair au lieu de l'erreur brute.
function verifierReglages(r) {
  if (r.error && /cartes_consignes/.test(String(r.error.message || ''))) throw new Error('Les cartes de consignes ne sont pas encore activées sur le serveur : décocher la case ou prévenir l’administrateur.');
  if (r.error && /felicitation/.test(String(r.error.message || ''))) throw new Error('La page de félicitation n’est pas encore activée sur le serveur : choisir « Non » ou prévenir l’administrateur.');
  if (r.error && /entree|copie/.test(String(r.error.message || ''))) throw new Error('L’entrée « Je copie le mot » n’est pas encore activée sur le serveur : choisir « J’entends le mot » ou prévenir l’administrateur.');
  if (r.error && /niveau|serie_/.test(String(r.error.message || ''))) throw new Error('Le niveau maternelle n’est pas encore activé sur le serveur : prévenir l’administrateur.');
  verifier(r);
}

export async function creerTache(client, classId, tache, userId, base) {
  // Tâche à listes : `mots` = mots des listes choisies (copiés dans la tâche, doublons retirés) ; sinon ancien mode « un pack ».
  const parListes = Array.isArray(tache.mots);
  const mots = parListes ? [...new Set(tache.mots)] : [];
  if (parListes) {
    const { erreurs } = validerTache(mots);
    if (erreurs.length) throw new Error(erreurs[0]);
  } else if (!tache.pack) throw new Error('Choisir un pack.');
  const jeton = genererJeton();
  const noms = parListes ? String(tache.listesNoms || 'Liste').trim() || 'Liste' : '';
  const r = await client.from('phono_tasks').insert({
    // `pack` est renvoyé aux élèves par phono_lire_tache : libellé neutre pour une tâche à listes ; les noms des listes restent dans listes_noms (RGPD)
    class_id: classId, token: jeton, pack: parListes ? 'Liste' : tache.pack, mode_mot: tache.modeMot, habillage: tache.habillage,
    nb_intrus: tache.nbIntrus, exiger_accents: tache.exigerAccents, syllabes: tache.syllabes || 'toujours',
    vitesse: tache.vitesse || 100, vitesse_verrou: !!tache.vitesseVerrou, consignes: ['voix', 'non'].includes(tache.consignes) ? tache.consignes : 'auto', created_by: userId,
    ...(tache.niveau === 'maternelle' && tache.felicitation === 'carte' ? { felicitation: 'carte' } : {}), // « page » = valeur par défaut du serveur : rien n'est envoyé (migration 20261129000000)
    ...(tache.niveau === 'maternelle' ? { niveau: 'maternelle' } : {}), // primaire = valeur par défaut du serveur : rien n'est envoyé, donc rien ne casse avant la migration du niveau
    ...(tache.niveau === 'maternelle' && Number.isInteger(tache.graine) ? { serie_graine: tache.graine, serie_nb: Number.isInteger(tache.nb) ? tache.nb : 8 } : {}), // série du TBI et de la feuille (migration 20261124010000)
    ...(tache.niveau !== 'maternelle' && tache.cartes ? { cartes_consignes: true } : {}), // désactivé = valeur par défaut du serveur : rien n'est envoyé (migration 20261223000000)
    ...(parListes ? { mots, listes_noms: couper(noms, 300) } : {}),
    ...(tache.niveau !== 'maternelle' && tache.entree === 'ecrite' ? { entree: 'ecrite', copie: [5, 3, 2].includes(tache.copie) ? tache.copie : 0 } : {}) // audio = valeur par défaut du serveur : rien n'est envoyé (migration 20261218010000)
  }).select('id').single();
  verifierReglages(r);
  return { id: r.data.id, jeton, lien: lienDeTache(base, jeton), serieGraine: tache.graine, serieNb: tache.nb };
}

// Série de mots d'une tâche de maternelle : graine (même série partout) et nombre de mots. Tirage au hasard, jamais choisi par l'IA.
export const nouvelleGraine = () => Math.floor(Math.random() * 90000000) + 1;
export const NB_SERIE_DEFAUT = 8;

// Liens d'une tâche de maternelle enregistrée : tableau (TBI), feuille des élèves, corrigé. Mêmes mots, même ordre, mêmes lettres (même graine).
export function liensSerie(base, t) {
  if (t.niveau !== 'maternelle' || !Number.isInteger(t.serieGraine)) return null;
  const nb = Number.isInteger(t.serieNb) ? t.serieNb : NB_SERIE_DEFAUT;
  const c = { jeton: t.jeton, graine: t.serieGraine, nb };
  return {
    tbi: ecrireAdresse(base, 'jeu', { ...c, classe: true }),
    feuille: ecrireAdresse(base, 'feuille', c),
    corrige: ecrireAdresse(base, 'feuille', { ...c, corrige: true })
  };
}

// Nouvelle série (autres mots, autre ordre) pour une tâche enregistrée : les anciens liens du tableau et de la feuille montrent alors l'ancienne série.
export async function changerSerie(client, id, graine) {
  verifier(await client.from('phono_tasks').update({ serie_graine: graine }).eq('id', id));
}

export async function listerTaches(client, classId, base) {
  const r = await client.from('phono_tasks')
    .select('*').eq('class_id', classId); // toutes les colonnes : la colonne niveau peut ne pas exister encore (absente = primaire)
  verifier(r);
  return [...r.data].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).map(t => ({
    id: t.id, jeton: t.token, pack: t.pack, modeMot: t.mode_mot, habillage: t.habillage, nbIntrus: t.nb_intrus,
    exigerAccents: t.exiger_accents, syllabes: t.syllabes || 'toujours', vitesse: t.vitesse || 100, vitesseVerrou: !!t.vitesse_verrou, consignes: t.consignes || 'auto', niveau: t.niveau === 'maternelle' ? 'maternelle' : 'primaire', entree: t.entree === 'ecrite' ? 'ecrite' : 'audio', copie: [5, 3, 2].includes(t.copie) ? t.copie : 0, felicitation: t.felicitation === 'carte' ? 'carte' : 'page', cartes: t.cartes_consignes === true, serieGraine: Number.isInteger(t.serie_graine) ? t.serie_graine : null, serieNb: Number.isInteger(t.serie_nb) ? t.serie_nb : null, mots: t.mots || [], listesNoms: t.listes_noms || '', revoked: t.revoked, creee: t.created_at, lien: lienDeTache(base, t.token)
  }));
}

export const resumeTache = t => (t.niveau === 'maternelle'
  ? ['maternelle : première lettre', 'majuscules', ...(t.felicitation === 'carte' ? ['sans page de félicitation'] : []), ...(Number.isInteger(t.serieNb) ? [`série de ${t.serieNb} mots`] : []), ...(t.vitesse && t.vitesse !== 100 ? [`voix à ${t.vitesse} %${t.vitesseVerrou ? ' (verrouillée)' : ''}`] : [])]
  : [
    t.habillage,
    t.modeMot === 'avec' ? 'avec le mot' : 'sans le mot',
    `${t.nbIntrus} cube${t.nbIntrus > 1 ? 's' : ''} en trop`,
    t.exigerAccents ? 'accents exigés' : 'accents non exigés',
    { non: 'sans écoute par syllabes', aide: 'syllabes sur difficulté' }[t.syllabes] || 'syllabes toujours proposées',
    ...(t.vitesse && t.vitesse !== 100 ? [`voix à ${t.vitesse} %${t.vitesseVerrou ? ' (verrouillée)' : ''}`] : []),
    ...(t.entree === 'ecrite' ? ['entrée : copie du mot', ...(t.copie > 0 ? [`mot visible ${t.copie} s par lettre`] : [])] : []),
    ...(t.consignes === 'voix' ? ['consignes vocales'] : t.consignes === 'non' ? ['sans consignes vocales'] : []),
    ...(t.cartes ? ['cartes de consignes'] : [])
  ]).join(' · ');

// Réglages modifiables d'une tâche enregistrée (jamais les mots, le niveau, le jeton ni la série). Clé de l'écran -> colonne.
const COLONNES_REGLAGES = { modeMot: 'mode_mot', habillage: 'habillage', nbIntrus: 'nb_intrus', exigerAccents: 'exiger_accents', syllabes: 'syllabes', vitesse: 'vitesse', vitesseVerrou: 'vitesse_verrou', consignes: 'consignes', cartes: 'cartes_consignes', entree: 'entree', copie: 'copie', felicitation: 'felicitation' };

// Seules les colonnes changées sont envoyées.
export async function modifierTache(client, id, avant, apres) {
  const voulu = apres.entree === 'ecrite' ? apres : { ...apres, copie: 0 }; // la base refuse une durée de copie sans entrée écrite
  const maj = {};
  for (const [cle, colonne] of Object.entries(COLONNES_REGLAGES)) if (voulu[cle] !== avant[cle]) maj[colonne] = voulu[cle];
  if (Object.keys(maj).length === 0) return;
  verifierReglages(await client.from('phono_tasks').update(maj).eq('id', id));
}

export async function revoquerTache(client, id) {
  verifier(await client.from('phono_tasks').update({ revoked: true }).eq('id', id));
}

const enLigneEssai = a => ({ tentative: a.attempt, juste: a.correct, positions: a.positions });

export async function resultats(client, classId) {
  const eleves = await client.from('phono_students').select('id, code').eq('class_id', classId);
  verifier(eleves);
  const essais = await client.from('phono_attempts').select('*').eq('class_id', classId);
  verifier(essais);
  return [...eleves.data].sort((a, b) => a.code.localeCompare(b.code)).map(e => {
    const siens = essais.data.filter(a => a.student_id === e.id);
    const liaisons = resumerParLiaison(siens.map(enLigneEssai));
    const taux = l => (l.essais === 0 ? 0 : (l.essais - l.justesDuPremierCoup) / l.essais);
    const plusRatees = liaisons.filter(l => taux(l) > 0)
      .sort((a, b) => taux(b) - taux(a) || (a.liaison < b.liaison ? -1 : 1)).slice(0, 3);
    const derniereSeance = siens.reduce((m, a) => (m === null || a.played_at > m ? a.played_at : m), null);
    return { id: e.id, code: e.code, essais: siens.length, derniereSeance, liaisons, plusRatees };
  });
}

export async function inviter(client, classId, email) {
  const adresse = typeof email === 'string' ? email.trim() : '';
  if (!adresse) throw new Error('Saisir un e-mail.');
  const { error } = await client.rpc('phono_inviter', { p_class: classId, p_email: adresse });
  if (!error) return;
  if (error.message.includes('reserve_au_master')) throw new Error(RESERVE);
  if (error.message.includes('enseignant_inconnu')) throw new Error('Aucun enseignant PLAI avec cet e-mail : il doit d’abord se connecter une fois.');
  if (error.message.includes('deja_membre')) throw new Error('Cet enseignant est déjà dans la classe.');
  throw new Error(error.message);
}

async function supprimer(client, table, id) {
  const r = await client.from(table).delete().eq('id', id).select('id');
  verifier(r);
  if (r.data.length === 0) throw new Error(RESERVE);
}

export const supprimerEleve = (client, id) => supprimer(client, 'phono_students', id);
export const supprimerClasse = (client, id) => supprimer(client, 'phono_classes', id);
