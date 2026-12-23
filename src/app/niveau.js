/* Niveau choisi en premier (décision de JF 2026-11-24) : il règle les valeurs de départ et décide quelles options sont proposées.
   « maternelle » (M1 à M3) : exercice « première lettre » ; l'app fixe seule les réglages qui n'ont pas de sens à cet âge.
   « primaire » (P1 et plus) : construction du mot, toutes les options. */

// Valeurs imposées au changement de niveau (elles remplacent les réglages en cours).
export const REGLAGES_DU_NIVEAU = {
  // classe : mode classe (TBI, sans code d'élève). Défaut de la maternelle (JF 2026-11-24 : la plupart des classes de maternelle n'ont pas de tablettes individuelles).
  maternelle: { casse: 'majuscules', commandes: 'epure', entree: 'audio', copie: 0, modeMot: 'sans', habillage: 'album', nbIntrus: 0, digraphes: [], consignes: undefined, classe: true, nb: 8 },
  primaire: { casse: 'minuscules', commandes: 'complet', entree: 'audio', copie: 0, modeMot: 'sans', habillage: 'album', nbIntrus: 3, digraphes: [2, 3, 4], consignes: undefined, classe: false, nb: undefined }
};

// Options qui n'ont pas de sens en maternelle : pas de mot à construire, donc ni cubes en trop, ni accents, ni blocs, ni lettre muette, ni syllabes.
const MASQUEES_MATERNELLE = new Set(['mode', 'habillage', 'intrus', 'accents', 'blocs', 'muet', 'syllabes', 'commandes', 'consignes', 'cartes', 'entree', 'copie']);

export const niveauDe = tache => (tache && tache.niveau === 'maternelle' ? 'maternelle' : 'primaire');
// Mode classe : seulement en maternelle, et jamais avec un lien personnel d'élève (code + clé). Une tâche enregistrée peut avoir un lien « tableau » (jeton + classe=1) : mêmes mots, sans code, rien n'est envoyé.
export const modeClasse = tache => niveauDe(tache) === 'maternelle' && tache.classe === true && !tache.cle && !tache.codeEleve;
// Page de félicitation : maternelle seulement, sauf réglage « carte » (fête sur la carte comme avant). JF 2026-11-29.
export const pageFelicitation = tache => niveauDe(tache) === 'maternelle' && !(tache && tache.felicitation === 'carte');
export const CODE_CLASSE = 'CLASSE';
export const optionVisible = (tache, option) => !(niveauDe(tache) === 'maternelle' && MASQUEES_MATERNELLE.has(option));

// Listes proposées : une liste porte son niveau (« maternelle ») ; sans niveau, elle est du primaire.
export const listesDuNiveau = (listes, tache) => (listes || []).filter(l => ((l && l.niveau) === 'maternelle' ? 'maternelle' : 'primaire') === niveauDe(tache));
