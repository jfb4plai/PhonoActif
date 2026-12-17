import { etatsDuMot, etatsEcritsDuMot } from './etats.js';
import { composants } from './sons.js';
import { ipaDeSons, ipaDeCubes } from './ipa.js';
import { syllabesDeSons, cubesParSyllabe } from './syllabes.js';

/* Pack « lettres » (mode A) fabriqué à partir d'un tableau rempli par un enseignant (voir tools/modele_pack_xlsx.py).
   Fonction pure : prend le pack lu et le lexique, rend le manifeste, la liste des fichiers audio à générer, les mots écartés.
   Règles (décidées par JF) : aucun choix de mot par IA ; ManuLemme et les corrections n'interviennent qu'à l'état final ;
   un mot dont la lecture finale n'est pas sûre (absent du lexique, ou code inconnu) est écarté sauf option explicite. */

// L'adresse e-mail d'un enseignant ne doit jamais figurer en clair dans un fichier public (manifeste, index des packs) : on n'y met qu'une empreinte.
// Pseudonymisation, pas anonymat : une personne qui connaît une adresse peut vérifier qu'elle correspond à une empreinte.
export async function empreinteCourriel(courriel) {
  const octets = new TextEncoder().encode('phonoactif|' + String(courriel || '').trim().toLowerCase());
  const h = await globalThis.crypto.subtle.digest('SHA-256', octets);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}

const ipaDe = ipaDeSons;
// Note d'attention (JF, 2026-11-27) : mot dont le e final est muet après consonne + r ou l (arbre, livre, table, tigre, ogre, zèbre, chambre...).
export const eMuetApresGroupe = (mot, cubes) => {
  const dernier = cubes[cubes.length - 1];
  const m = /([^aeiouyàâäéèêëîïôöûùüœ\s'-])([lr])e$/iu.exec(mot);
  return !!dernier && dernier.g === 'e' && dernier.son === '' && !!m && m[1].toLowerCase() !== m[2].toLowerCase(); // « elle », « terre » : consonne doublée, pas un groupe
};
// même nommage que la bibliothèque audio : codes Unicode de l'IPA + vitesse (-30 % au-delà d'un son)
export const nomFichierAudio = (ipa, vitesse) => ipa.split('').map(c => c.codePointAt(0).toString(16)).join('_') + '_' + vitesse;
// Même règle que la bibliothèque de syllabes (tools/liste_syllabes.js) : -30 % de vitesse au-delà d'un son, comptés sur l'IPA sans les diacritiques de nasalité et de liaison.
const nbSonsIpa = ipa => [...ipa.normalize('NFD').replace(/[̃͡]/g, '')].length;
const sansAccent = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
export const identifiantCarte = mot => sansAccent(mot).replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^a-z0-9]/g, '');

// Syllabes d'un mot à partir de ses cubes finaux (graphème, son) : IPA, vitesse, nom du fichier audio et nombre de cubes couverts.
// Utilisé à la fabrication d'un pack et pour ajouter les syllabes à un pack déjà fabriqué (tools/ajouter_syllabes_pack.js).
export function syllabesPourCubes(cubes) {
  // e final muet après consonne + r ou l (arbre, livre, table) : deux syllabes gardées (décision de JF 2026-11-27, anticipée pour les nouveaux mots le 2026-11-29).
  // On découpe comme si le e était un schwa, puis on retire le schwa de l'IPA de la dernière syllabe (la voix lit le mot sans e).
  const n = cubes.length;
  const muetGroupe = n >= 3 && cubes[n - 1].son === '' && /^[lr]$/.test(cubes[n - 2].g) && eMuetApresGroupe(cubes.map(x => x.g).join(''), cubes);
  if (muetGroupe) cubes = cubes.map((x, k) => (k === n - 1 ? { ...x, son: 'schwa' } : x));
  const nbCubes = cubesParSyllabe(cubes);
  return syllabesDeSons(cubes.flatMap(x => composants(x.son))).map((s, i, tout) => {
    let ipa = ipaDe(s);
    if (muetGroupe && i === tout.length - 1) ipa = ipa.replace(/ə$/u, '');
    const vitesse = nbSonsIpa(ipa) > 1 ? -30 : 0;
    return { ipa, vitesse, fichier: nomFichierAudio(ipa, vitesse), ...(nbCubes ? { cubes: nbCubes[i] } : {}) };
  });
}

export function construirePackLettres({ pack, lexique, corrections = null, inclureAVerifier = false }) {
  if (pack.visibilite === 'prive' && !/^[a-f0-9]{64}$/.test(pack.proprietaireEmpreinte || '')) {
    throw new Error("Pack personnel : calculer d'abord l'empreinte du propriétaire (pack.proprietaireEmpreinte), l'adresse e-mail ne doit pas être publiée en clair.");
  }
  const cartes = [], exclus = [], avertissements = [];
  const distincts = new Map();
  const ids = new Set();
  for (const c of pack.cartes) {
    const etats = etatsDuMot(c.mot, lexique, corrections ? { corrections } : {});
    if (!etats.length) { exclus.push({ mot: c.mot, raison: 'mot vide' }); continue; }
    const dernier = etats.at(-1);
    if (etats.some(e => e.cubes.some(x => x.son === null))) {
      exclus.push({ mot: c.mot, raison: 'code de lecture inconnu du moteur : à faire traiter par JF' });
      continue;
    }
    if (dernier.aVerifier && !inclureAVerifier) {
      exclus.push({ mot: c.mot, raison: 'absent du lexique de lecture (pluriel, forme conjuguée, nom propre, mot rare) : lecture par règles non vérifiée' });
      continue;
    }
    const id = identifiantCarte(c.mot);
    if (!id || ids.has(id)) { exclus.push({ mot: c.mot, raison: 'identifiant déjà utilisé par un autre mot' }); continue; }
    ids.add(id);
    if (dernier.aVerifier) avertissements.push(`« ${c.mot} » : lecture par règles non vérifiée, à écouter avant diffusion.`);
    if (eMuetApresGroupe(c.mot, dernier.cubes)) avertissements.push(`« ${c.mot} » : e final muet après consonne + r ou l (comme arbre, livre, table ; décision de JF 2026-11-27). La voix lit le mot sans e, deux syllabes gardées automatiquement (comme arbre). À écouter : le dernier état et la syllabe finale, qui peuvent demander un audio à générer.`);
    if (dernier.ecartAvecRegles) avertissements.push(`« ${c.mot} » : la lecture finale (lexique) diffère de la lecture par règles : l'élève entendra un changement à la dernière lettre.`);
    const carte = {
      id, mot: c.mot, lettres: [...c.mot], cubes: dernier.cubes.map(x => ({ g: x.g, son: x.son })),
      etats: etats.map(e => {
        const sons = e.cubes.flatMap(x => composants(x.son));
        const ipa = ipaDeCubes(e.cubes, sons);
        const vitesse = sons.length > 1 ? -30 : 0;
        const fichier = ipa ? nomFichierAudio(ipa, vitesse) : null;
        if (fichier && !distincts.has(fichier)) distincts.set(fichier, { ipa, vitesse, fichier });
        return { lettres: e.lettres, fichier: fichier ? `audio/${fichier}.mp3` : null, ecartAvecRegles: e.ecartAvecRegles };
      })
    };
    // Syllabes du mot entier (coupées sur les sons, pas sur les lettres) : servent à l'écoute « par syllabes ».
    // `cubes` = nombre de cubes (graphèmes) de la syllabe : sert à surligner la syllabe à l'écran pendant l'écoute.
    carte.syllabes = syllabesPourCubes(dernier.cubes).map(({ ipa, vitesse, fichier, cubes }) => {
      if (!distincts.has(fichier)) distincts.set(fichier, { ipa, vitesse, fichier });
      return { ipa, fichier: `audio/${fichier}.mp3`, ...(cubes !== undefined ? { cubes } : {}) };
    });
    // Entrée écrite (JF 2026-12-17) : états lus comme des mots complets ; absent si un état n'a pas de son connu (l'option est alors indisponible pour ce mot).
    const ecrit = etatsEcritsDeCarte(c.mot, lexique, corrections);
    if (ecrit) {
      carte.etatsEcrit = ecrit.etatsEcrit;
      ecrit.fichiers.forEach(f => { if (!distincts.has(f.fichier)) distincts.set(f.fichier, f); });
      if (ecrit.aVerifier) carte.ecritAVerifier = true;
    }
    if (c.niveau) carte.niveau = c.niveau;
    if (c.image) { carte.image_sans_mot = c.image; carte.source = c.source; carte.licence = c.licence; }
    if (c.image_mot) carte.image_avec_mot = c.image_mot;
    if (c.phrase) carte.phrase = c.phrase;
    if (dernier.aVerifier) carte.aVerifier = true;
    cartes.push(carte);
  }
  const manifest = {
    nom: pack.nom, mode: 'lettres', titre: pack.titre, visibilite: pack.visibilite,
    ...(pack.visibilite === 'prive' ? { proprietaire: pack.proprietaireEmpreinte } : {}),
    source: 'tableau rempli par un enseignant (modèle xlsx), mots filtrés sans IA', cartes
  };
  const entree = { id: pack.nom, label: pack.visibilite === 'prive' ? `${pack.titre} (personnel)` : pack.titre, visibilite: pack.visibilite, ...(pack.visibilite === 'prive' ? { proprietaire: pack.proprietaireEmpreinte } : {}) };
  return { manifest, fichiersDistincts: [...distincts.values()], exclus, avertissements, entreeIndex: entree };
}

// Un pack privé n'est visible que de son propriétaire (empreinte de l'adresse du compte PLAI, voir empreinteCourriel) ; un pack commun l'est de tous.
export function packsVisibles(packs, empreinte) {
  const moi = typeof empreinte === 'string' ? empreinte : '';
  return (Array.isArray(packs) ? packs : []).filter(p => p && p.id && p.label && (p.visibilite !== 'prive' || (moi !== '' && p.proprietaire === moi)));
}

// États « entrée écrite » d'un mot : un par lettre, lus comme des mots complets (voir etatsEcritsDuMot). Rend null si un état a un son inconnu.
// aVerifier : lecture par règles instable, ou lecture du mot entier qui diffère des règles (mot irrégulier : l'élève entend des sons qui ne mènent pas au mot final).
export function etatsEcritsDeCarte(mot, lexique, corrections = null) {
  const etats = etatsEcritsDuMot(mot, lexique, corrections ? { corrections } : {});
  if (!etats.length || etats.some(e => e.cubes.some(x => x.son === null))) return null;
  const fichiers = [];
  const etatsEcrit = etats.map(e => {
    const sons = e.cubes.flatMap(x => composants(x.son));
    const ipa = ipaDeCubes(e.cubes, sons);
    const vitesse = sons.length > 1 ? -30 : 0;
    const fichier = ipa ? nomFichierAudio(ipa, vitesse) : null;
    if (fichier) fichiers.push({ ipa, vitesse, fichier });
    return { lettres: e.lettres, fichier: fichier ? `audio/${fichier}.mp3` : null };
  });
  return { etatsEcrit, fichiers, aVerifier: etats.some(e => e.aVerifier || e.ecartAvecRegles) };
}
