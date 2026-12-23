import { urlFichier } from './urlFichier.js';
import Icone from './Icones.jsx';
import { urlConsigne, consignesActives, choisirVariante } from './consignes.js';
import { cartesPour } from './cartesConsignes.js';
import BandeauCartes from './BandeauCartes.jsx';
import React, { useState, useEffect, useRef } from 'react';
import { classeCube } from '../core/index.js';
import { demarrerJeu, poser, retirer, vider, verifier, aider, suivant, sonsDuMot } from '../jeu/session.js';
import { REGLAGES_PAR_DEFAUT, VALEURS_VITESSE, VALEURS_COPIE } from './route.js';
import PausePalier, { MessageEleve } from './PausePalier.jsx';
import { estFinDePalier, numeroDePalier } from '../core/paliers.js';
import { continuerPalier, passerPalier, arreterApresPalier } from '../jeu/paliers.js';

const NOMS_VITESSE = { 100: 'Normale', 75: 'Lente', 50: 'Très lente' };
import { estPackLettres, packDeSession, construirePlateauLettres, etatPourChaine, etatFinal, positionsGraphemes, syllabesDeCarte, phraseDeCarte, reperesLettres, lettresMuettes, pieceMuette, boutonSyllabesVisible, REGLAGES_SYLLABES, REGLE_COUPURE } from '../jeu/modeA.js';

const CLASSES = { voyelle: 'v', consonne: 'c', muet: 'm', inconnu: 'm' };
const classeDe = son => CLASSES[classeCube(son)];
// Lettre muette grise : sur le plateau seulement si le réglage « muet » vaut « origine » (défaut) ; une fois posée, toujours (les deux réglages).
const classePlateau = (p, muets, reglage) => pieceMuette(p, muets) && reglage !== 'depot' ? 'm' : classeDe(p.son);

// Bouton de commande : icône + texte (commandes « complètes ») ou icône seule (« épurées », pour les non-lecteurs).
// Le nom accessible reste toujours le texte français (aria-label en mode épuré ou quand un libellé plus long est donné).
// Survol d'une icône (commandes épurées) : le texte s'affiche et, si les consignes vocales sont actives, il est dicté (fichier b_<nom>.mp3).
const CLES_BOUTONS = {
  'Écouter': 'b_ecouter', 'Vérifier': 'b_verifier', 'Suivant': 'b_suivant', 'Retirer': 'b_retirer', 'Besoin d’aide ?': 'b_aide',
  'Voir l’image': 'b_image_voir', 'Cacher l’image': 'b_image_cacher', 'Écouter une phrase': 'b_phrase', 'Écouter par syllabes': 'b_syllabes',
  'Voix lente': 'b_lente', 'Retour à l’accueil': 'b_accueil'
};
function Commande({ icone, texte, label, epure, className = '', parle, ...reste }) {
  const cle = epure && parle ? CLES_BOUTONS[texte] : null;
  return (
    <button type="button" className={`${className}${epure ? ' icone-seule' : ''}`.trim()} aria-label={label || (epure ? texte : undefined)}
      onMouseEnter={cle ? () => parle.demarrer(cle) : undefined} onMouseLeave={cle ? parle.annuler : undefined} onBlur={cle ? parle.annuler : undefined} {...reste}>
      <Icone nom={icone} taille={epure ? 34 : 24} />{!epure && <span>{texte}</span>}
      {epure && <span className="info" aria-hidden="true">{texte}</span>}
    </button>
  );
}

export default function Jeu({ pack, tache, code, stockage, deps, base = '/', onFin, onAccueil, onSignalement }) {
  const lettres = estPackLettres(pack); // mode A : l'élève pose des lettres, l'app lit la chaîne posée
  const ecrite = lettres && tache.entree === 'ecrite'; // entrée écrite (JF 2026-12-17) : image + mot visibles, l'élève copie ; chaque dépôt est lu comme un mot complet, le mot entier est dit à la fin
  const copieSec = ecrite && VALEURS_COPIE.includes(tache.copie) ? tache.copie : 0; // secondes de visibilité du mot par lettre ; 0 = le mot reste visible
  const [etat, setEtat] = useState(() => demarrerJeu({
    pack: lettres ? packDeSession(pack) : pack, code, jeton: tache.jeton || null, cle: tache.cle || null, rng: deps.rng, maintenant: deps.maintenant,
    reglages: { ...REGLAGES_PAR_DEFAUT, modeMot: tache.modeMot, habillage: tache.habillage, nbIntrus: tache.nbIntrus, exigerAccents: tache.exigerAccents, vitesse: tache.vitesse, syllabes: tache.syllabes, statsAnonymes: tache.statsAnonymes === true, entree: ecrite ? 'ecrite' : 'audio', copie: copieSec, ...(lettres ? { construirePlateau: construirePlateauLettres, parLettres: true, digraphes: tache.digraphes || [] } : {}) }
  }));
  const [message, setMessage] = useState(null);
  const [imagesAbsentes, setImagesAbsentes] = useState({});
  const [motVu, setMotVu] = useState(true); // entrée écrite : le mot modèle est-il affiché (copie différée : il se cache après `copieSec` s par lettre)
  const [reVoir, setReVoir] = useState(0); // relance l'affichage du mot (« Revoir le mot »)
  const revoirs = useRef(0); // nombre de « Revoir le mot » sur la carte courante, enregistré dans les essais (mesure d'usage, sans pénalité)

  const carte = etat.cartes[etat.index];
  const modeAvec = etat.reglages.modeMot === 'avec';
  const enCours = etat.statut === 'en_cours';
  const epure = tache.commandes === 'epure';

  const [sonAbsent, setSonAbsent] = useState(false);
  const [syllabeActive, setSyllabeActive] = useState(null); // index de la syllabe lue pendant « Écouter par syllabes » (césures visibles seulement alors)
  const [cesures, setCesures] = useState(false); // césures laissées à l'écran après l'écoute, jusqu'au bouton « Masquer les césures »
  const [aEcoute, setAEcoute] = useState(false); // guidage par étapes : « Écouter » reste agrandi tant que l'élève n'a pas écouté le mot (remis à faux après une erreur)
  const [imageOuverte, setImageOuverte] = useState(false); // mesure d'usage : l'élève a ouvert l'image au moins une fois sur cette carte (reste vrai s'il la recache)
  const [imageVue, setImageVue] = useState(false); // mode A : l'image existe mais reste cachée tant que l'élève n'appuie pas sur « Voir l'image » (décision de JF 2026-11-14)
  useEffect(() => { setSyllabeActive(null); setCesures(false); setImageVue(false); setImageOuverte(false); setAEcoute(false); revoirs.current = 0; setReVoir(0); }, [carte.id]);
  // Copie différée (hors corpus RISS pour la durée) : le mot reste visible copieSec secondes par lettre, puis se cache ; « Revoir le mot » le ré-affiche pour la même durée.
  useEffect(() => {
    setMotVu(true);
    if (!ecrite || copieSec === 0) return undefined;
    const minuterie = setTimeout(() => setMotVu(false), copieSec * 1000 * carte.cubes.length);
    return () => clearTimeout(minuterie);
  }, [carte.id, reVoir, ecrite, copieSec]); // eslint-disable-line react-hooks/exhaustive-deps
  const signalerSons = r => {
    const manquants = r && r.manquants ? r.manquants : [];
    manquants.forEach(id => onSignalement('son', id));
    if (manquants.length > 0) setSonAbsent(true);
  };
  // Vitesse de la voix (mots entiers et sons isolés, pas l'écoute par syllabes) : départ = réglage de la tâche ; boutons chez l'élève sauf si l'enseignant a verrouillé.
  const [vitesse, setVitesse] = useState(VALEURS_VITESSE.includes(tache.vitesse) ? tache.vitesse : 100);
  const [vitesseOuverte, setVitesseOuverte] = useState(false); // panneau de réglage de la voix, replié par défaut
  const optsVitesse = vitesse === 100 ? [] : [{ vitesse: vitesse / 100 }]; // rien d'ajouté à vitesse normale : appels identiques à avant
  const jouer = ids => {
    if (ids.length === 0) return;
    setSonAbsent(false);
    Promise.resolve(deps.jouerSons(ids, ...optsVitesse)).then(signalerSons).catch(() => {});
  };
  // Le mot entier est préféré : enchaîner des sons isolés donne « che-a ». Sans fichier du mot, on retombe sur les sons.
  const jouerEtat = e => {
    if (!e || !e.fichier || !deps.jouerFichier) { setSonAbsent(true); return; }
    setSonAbsent(false);
    Promise.resolve(deps.jouerFichier(urlFichier(base, pack, e.fichier), ...optsVitesse)).then(signalerSons).catch(() => {});
  };
  // Entrée complémentaire : le mot syllabe par syllabe (espace de 500 ms, dernière syllabe à 75 %)
  const jouerSyllabes = c => {
    const syl = syllabesDeCarte(c);
    if (!syl || !deps.jouerSerie) { setSonAbsent(true); return; }
    setSonAbsent(false);
    const urls = syl.map(s => urlFichier(base, pack, s.fichier));
    const surligner = !!reperesLettres(c);
    if (surligner) setCesures(true);
    Promise.resolve(deps.jouerSerie(urls, { ...REGLAGES_SYLLABES, onDebut: i => setSyllabeActive(i === null || !surligner ? null : i) })).then(signalerSons).catch(() => {}).finally(() => setSyllabeActive(null));
  };
  // Phrase audio qui contient le mot (aide pour les mots sans image) : le texte n'est pas affiché, seulement lu
  const jouerPhrase = c => {
    const f = phraseDeCarte(c);
    if (!f || !deps.jouerFichier) { setSonAbsent(true); return; }
    setSonAbsent(false);
    Promise.resolve(deps.jouerFichier(urlFichier(base, pack, f))).then(signalerSons).catch(() => {});
  };
  const jouerMot = c => {
    if (lettres) { jouerEtat(etatFinal(c)); return; }
    if (!c.audio_mot || !deps.jouerFichier) { jouer(sonsDuMot(c)); return; }
    setSonAbsent(false);
    Promise.resolve(deps.jouerFichier(urlFichier(base, pack, c.audio_mot), ...optsVitesse)).then(signalerSons).catch(() => {});
  };
  // Consignes vocales (P1 à P3) : courts fichiers partagés (public/consignes/). Un fichier absent ne signale rien : l'élève n'a pas à le savoir.
  const voix = consignesActives(tache);
  const geste = useRef(0); // compte les gestes de l'élève : une consigne qui se termine après un geste ne relance pas le mot
  const derniereVariante = useRef({}); // dernière variante jouée par consigne (juste, faux) : on ne répète pas deux fois la même
  const varianteDe = base => { const id = choisirVariante(base, derniereVariante.current[base], deps.rng); derniereVariante.current[base] = id; return id; };
  const jouerConsigne = id => (voix && deps.jouerFichier
    ? Promise.resolve(deps.jouerFichier(urlConsigne(base, id))).catch(() => {})
    : Promise.resolve());
  // Cartes de consignes : la dernière consigne donnée, montrée en photos (avec ou sans la voix). Elle part dès que l'élève touche aux lettres.
  const [consigne, setConsigne] = useState(null);
  const cartes = tache.cartes ? cartesPour(consigne, { ecrite }) : [];
  const dire = id => { setConsigne(id); return jouerConsigne(id); };
  // Survol d'une icône : la consigne du bouton est dictée après 0,4 s de survol (pas en passant), et coupée si la souris part.
  const minuteur = useRef(null);
  const parle = useRef({ demarrer: id => { geste.current++; clearTimeout(minuteur.current); if (voix) minuteur.current = setTimeout(() => jouerConsigne(id), 400); }, annuler: () => clearTimeout(minuteur.current) }).current;
  parle.demarrer = id => { geste.current++; clearTimeout(minuteur.current); if (voix) minuteur.current = setTimeout(() => jouerConsigne(id), 400); };
  // À l'arrivée d'une carte : consigne de départ (première carte seulement), puis, en commandes épurées, lecture du mot.
  // Le navigateur peut bloquer le son : le bouton haut-parleur sur l'image reste là.
  useEffect(() => {
    setConsigne(enCours && etat.index === 0 ? 'debut' : null);
    if (!enCours) return;
    const g = geste.current;
    // Silence de 1,5 s entre la consigne et le mot : sinon le mot semble faire partie de la phrase.
    if (voix && etat.index === 0) jouerConsigne('debut').then(() => new Promise(r => setTimeout(r, 1500))).then(() => { if (epure && !ecrite && geste.current === g) jouerMot(carte); });
    else if (epure && !ecrite) jouerMot(carte); // entrée écrite : le mot n'est jamais dit tout seul (décision de JF 2026-12-17)
  }, [carte.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const lettresPosees = e => [...e.poses.map(id => e.plateau.find(p => p.id === id).g).join('')];
  // Mode A : le suivi reste en graphèmes-sons (liaisons), calculé à partir des lettres posées.
  const enregistrer = (avant, apres) => apres.essais.slice(avant.essais.length).forEach(l => stockage.ajouter(
    lettres ? { ...l, positions: positionsGraphemes(avant.cartes[avant.index], lettresPosees(avant), avant.reglages.exigerAccents), image: etatImage, entree: ecrite ? 'ecrite' : 'audio', ...(ecrite ? { revoirs: revoirs.current } : {}) } : l));

  const surPiece = piece => {
    const apres = poser(etat, piece.id);
    if (apres === etat) return;
    geste.current++;
    setEtat(apres); setMessage(null); setConsigne(null);
    if (lettres) {
      // Mode A : lecture de ce qui est posé. Chaîne hors du mot (lettre en trop, ordre autre) : lecture en direct, non construite.
      const chaine = apres.poses.map(id => apres.plateau.find(x => x.id === id).g).join('');
      // Entrée écrite : états « lus comme un mot complet » ; une carte sans eux ne dit rien au dépôt (le mot entier est dit à la fin).
      if (!ecrite) jouerEtat(etatPourChaine(carte, chaine));
      else if (carte.etatsEcrit) jouerEtat(etatPourChaine({ etats: carte.etatsEcrit }, chaine));
    }
    // Mode graphèmes : aucun son au dépôt (les sons isolés enchaînés donnent « che-a »).
  };
  const surVerifier = () => {
    const { etat: apres, resultat } = verifier(etat);
    enregistrer(etat, apres);
    geste.current++;
    setEtat(apres); setMessage({ type: resultat });
    if (resultat === 'faux') setAEcoute(false);
    if (resultat === 'juste' && ecrite) {
      // Entrée écrite : le mot est dit quand il est juste, puis la consigne (« Bravo ») ; sans fichier du mot, la consigne seule.
      const fin = etatFinal(carte);
      const dit = fin && fin.fichier && deps.jouerFichier ? Promise.resolve(deps.jouerFichier(urlFichier(base, pack, fin.fichier), ...optsVitesse)).then(signalerSons).catch(() => {}) : Promise.resolve();
      dit.then(() => dire(varianteDe('juste')));
    } else if (resultat === 'juste') dire(varianteDe('juste'));
    else if (resultat === 'faux') {
      // Après l'erreur : consigne (« Presque ! … »), pause, puis le mot est rejoué pour que l'élève compare. Un geste de l'élève entre-temps annule le rejeu.
      const g0 = geste.current;
      dire(voix ? varianteDe('faux') : 'faux').then(() => (voix ? new Promise(res => setTimeout(res, 700)) : null)).then(() => { if (voix && geste.current === g0) jouerMot(carte); });
    } else dire(resultat);
  };
  const surAide = () => {
    const { etat: apres, sons } = aider(etat);
    enregistrer(etat, apres);
    setEtat(apres); setMessage({ type: apres.aide });
    geste.current++;
    if (apres.aide === 'ecoute') jouerMot(carte); else if (apres.aide === 'revelation') dire('revelation'); else jouer(sons);
  };
  // « Réécouter » redit la consigne, puis redonne le mot qui la suivait (au départ en commandes épurées, et après une erreur).
  const reecouter = () => {
    const g = ++geste.current;
    const pause = consigne === 'debut' ? (epure && !ecrite ? 1500 : 0) : /^faux/.test(consigne) ? 700 : 0;
    jouerConsigne(consigne).then(() => (pause ? new Promise(r => setTimeout(r, pause)) : null)).then(() => { if (pause && geste.current === g) jouerMot(carte); });
  };
  const retirerUne = () => { setEtat(retirer(etat)); setConsigne(null); };
  const toutEffacer = () => { setEtat(vider(etat)); setConsigne(null); };
  const paliers = pack.paliers || null; // pack progressif : limites de palier calculées au démarrage (null = jeu ordinaire)
  const [pause, setPause] = useState(false); // fin de palier : l'élève attend, l'adulte choisit
  const surSuivant = () => {
    if (paliers && estFinDePalier(paliers, etat.index)) { geste.current++; setMessage(null); setPause(true); setVitesseOuverte(true); return; }
    const apres = suivant(etat);
    setEtat(apres); setMessage(null);
    geste.current++;
    if (apres.statut === 'fini') { jouerConsigne('fin'); onFin(apres); }
  };
  const choixPalier = transition => () => {
    const apres = transition(etat, paliers);
    geste.current++;
    setPause(false); setVitesseOuverte(false); setEtat(apres); setMessage(null);
    if (apres.statut === 'fini') { jouerConsigne('fin'); onFin(apres); }
  };

  const fichierImage = modeAvec && !ecrite ? carte.image_avec_mot : carte.image_sans_mot; // entrée écrite : image sans mot, le mot s'affiche à part (il peut se cacher)
  const sansImage = !fichierImage; // pack sans image (mode A) : le mot s'affiche ou se dit, selon le réglage
  const urlImage = urlFichier(base, pack, String(fichierImage)); // sous-dossier images/ autorisé
  const imageDisponible = !sansImage && !imagesAbsentes[carte.id];
  const imageCachee = lettres && imageDisponible && !ecrite && !imageVue && !(epure && etat.statut === 'juste'); // entrée écrite : l'image est toujours montrée avec le mot // commandes épurées : l'image apparaît en récompense quand le mot est juste ; image non montrée : le fichier n'est pas chargé tant que le bouton n'est pas pressé
  const imageAbsente = !imageDisponible || imageCachee;
  const etatImage = !(lettres && imageDisponible) ? 'sans' : imageOuverte ? 'vue' : 'non_vue'; // enregistré dans chaque essai (mesure d'usage de « Voir l'image »)
  const muets = lettres ? lettresMuettes(carte) : null; // mode lettres : quelle lettre est muette (t de chat)
  const reperes = reperesLettres(carte); // null si le manifeste n'a pas le nombre de cubes par syllabe : pas de surlignage
  const posees = etat.poses.map(id => etat.plateau.find(p => p.id === id));

  const toutesCases = posees.reduce((n, p) => n + [...p.g].length, 0) >= carte.cubes.length; // toutes les cases sont remplies
  const suivantPret = etat.statut === 'juste' || etat.statut === 'revelation';
  // Guidage par étapes (décision de JF 2026-11-23) : un seul bouton agrandi à la fois.
  // Suivant après un mot juste (ou révélé) ; Vérifier quand toutes les cases sont remplies ; Écouter tant que le mot n'a pas été écouté ;
  // Besoin d'aide après deux erreurs, si l'aide n'a pas encore servi.
  const verrous = etat.verrous || 0;
  const guide = suivantPret ? 'suivant'
    : !enCours ? null
      : toutesCases ? 'verifier'
        : (!aEcoute && !ecrite) ? 'ecouter'
          : (etat.tentative >= 3 && etat.aide === 'aucune' ? 'aide' : null);
  const g = nom => (guide === nom ? ' guide' : '');
  const retirerPossible = enCours && etat.poses.length > verrous; // les pièces verrouillées (cadenas) ne se retirent pas
  const ecouter = () => { jouerMot(carte); setAEcoute(true); };
  const feteDeCarte = [...String(carte.id)].reduce((n, c) => n + c.charCodeAt(0), 0) % 4; // 4 fêtes, la même pour un même mot
  const classeZone = etat.statut === 'juste' ? ` zone-juste fete-${feteDeCarte}` : (message && message.type === 'faux' ? ' zone-faux' : '');
  const quitter = () => { let ok = true; try { ok = window.confirm('Quitter la liste de mots ?'); } catch (e) { ok = true; } if (ok) onAccueil(); };
  const aideSyllabes = lettres && boutonSyllabesVisible(carte, tache.syllabes || 'toujours', etat);
  const btnImage = lettres && !ecrite && imageDisponible && <Commande parle={parle} icone="oeil" texte={imageVue ? 'Cacher l’image' : 'Voir l’image'} epure={epure} aria-pressed={imageVue} onClick={() => { if (!imageVue) setImageOuverte(true); setImageVue(v => !v); }} />;
  const btnPhrase = lettres && phraseDeCarte(carte) && <Commande parle={parle} icone="bulle" texte="Écouter une phrase" label="Écouter le mot dans une phrase" epure={epure} onClick={() => jouerPhrase(carte)} />;
  const btnSyllabes = aideSyllabes && <Commande parle={parle} icone="syllabes" texte="Écouter par syllabes" label="Écouter le mot par syllabes" epure={epure} onClick={() => jouerSyllabes(carte)} />;

  const imageIA = cartes.length > 0 || (!imageAbsente && /\bIA\b/.test(carte.licence || '')); // les photos de consignes sont générées par IA
  if (pause) {
    // Pause de fin de palier : l'élève ne voit aucune commande ; la zone de l'adulte est visible même en commandes épurées ou voix verrouillée.
    const n = numeroDePalier(paliers, etat.index);
    return (
      <main className={`jeu${epure ? ' jeu-epure' : ''}`}>
        <MessageEleve />
        <div className="reglage-adulte">
          {!tache.vitesseVerrou && (
            <>
              <button type="button" className="discret" aria-expanded={vitesseOuverte} aria-controls="panneau-vitesse" onClick={() => setVitesseOuverte(o => !o)}>
                Vitesse de la voix : {NOMS_VITESSE[vitesse] || 'Normale'}
              </button>
              {vitesseOuverte && (
                <div id="panneau-vitesse" className="vitesse" role="group" aria-label="Vitesse de la voix">
                  {[[100, 'Normale'], [75, 'Lente'], [50, 'Très lente']].map(([v, nom]) => (
                    <button key={v} type="button" aria-pressed={vitesse === v} className={vitesse === v ? 'principal' : ''} onClick={() => setVitesse(v)}>{nom}</button>
                  ))}
                </div>
              )}
            </>
          )}
          <PausePalier palierTermine={paliers[n]} palierSuivant={paliers[n + 1]} existeApres={!!paliers[n + 2]}
            onContinuer={choixPalier(continuerPalier)} onPasser={choixPalier(passerPalier)} onArreter={choixPalier(arreterApresPalier)} />
        </div>
      </main>
    );
  }

  return (
    <main className={`jeu${epure ? ' jeu-epure' : ''}${tache.casse === 'majuscules' ? ' jeu-maj' : ''}`}>
      {epure
        ? (
          <div className="barre-haut">
            <Commande parle={parle} icone="maison" texte="Retour à l’accueil" epure className="discret" onClick={quitter} />
            <div className="points" role="img" aria-label={`Carte ${etat.index + 1} sur ${etat.cartes.length}`}>
              {etat.cartes.slice(0, 30).map((c, k) => <span key={c.id} className={`point${k < etat.index ? ' fait' : ''}${k === etat.index ? ' courant' : ''}`} />)}
            </div>
          </div>
        )
        : <p className="compteur">Carte {etat.index + 1} sur {etat.cartes.length}</p>}
      <div className={`carte-jeu${cartes.length > 0 && imageAbsente && !(modeAvec && !ecrite) ? ' avec-cartes' : ''}`}>
        {tache.cartes && <BandeauCartes key={String(consigne)} cartes={cartes} base={base} onReecouter={voix ? reecouter : null} aCote={!imageAbsente || (modeAvec && !ecrite)} />}
        {imageAbsente
          ? (modeAvec && !ecrite ? <p className="image-absente mot-affiche">{carte.mot}</p> : <p className="image-absente">{sansImage || imageCachee ? (epure || ecrite ? '' : 'Écouter le mot, puis le construire.') : 'Image absente'}</p>)
          : <img src={urlImage} alt={ecrite ? 'Image du mot à copier' : modeAvec ? carte.mot : 'Image du mot à écrire'}
              onError={() => { setImagesAbsentes(m => ({ ...m, [carte.id]: true })); onSignalement('image', carte.id); }} />}
        {epure && <Commande parle={parle} icone="hautparleur" texte="Écouter" epure className={`principal ecouter-image${g('ecouter')}`} onClick={ecouter} />}
      </div>

      {ecrite && (
        <div className="modele-mot" role="group" aria-label="Mot à copier">
          {motVu || !enCours
            ? <p className="mot-modele" lang="fr">{carte.mot}</p>
            : <p className="mot-modele cache">Le mot est caché.</p>}
          {copieSec > 0 && enCours && <Commande parle={parle} icone="oeil" texte="Revoir le mot" epure={epure} onClick={() => { revoirs.current += 1; setReVoir(n => n + 1); }} />}
        </div>
      )}

      <div className={`zone${classeZone}`} role="group" aria-label="Mot à construire">
        {(() => {
          // Une pièce posée occupe autant de cases que de lettres (un bloc « ch » = 2) ; les cases restantes sont vides.
          const elements = [];
          let i = 0;
          posees.forEach((p, k) => {
            const n = [...p.g].length;
            const r = (syllabeActive === null && !cesures) || !reperes ? null : reperes[i];
            const s = r ? r.syl : null;
            const coupure = r !== null && i > 0 && reperes[i - 1].syl !== s; // trait de césure entre deux syllabes
            const actif = r !== null && syllabeActive !== null && s === syllabeActive ? ' syl-active' : '';
            const derniere = k === posees.length - 1;
            elements.push(
              <React.Fragment key={p.id}>{coupure ? <span key={`cesure-${i}`} className="cesure" aria-hidden="true" /> : null}
                <button type="button" className={`cube ${(muets ? pieceMuette({ ...p, debut: i }, muets) : r && r.muet) ? 'm' : classeDe(p.son)}${actif}${k < verrous ? ' verrou' : ''}`}
                  aria-label={k < verrous ? `${p.g} : juste, verrouillé` : `Retirer ${p.g}`}
                  disabled={!enCours || !derniere || k < verrous} onClick={() => { retirerUne(); setMessage(null); }}>
                  {p.g}{k < verrous && <span className="cadenas"><Icone nom="cadenas" taille={16} /></span>}
                </button>
              </React.Fragment>);
            i += n;
          });
          for (; i < carte.cubes.length; i++) {
            const r = (syllabeActive === null && !cesures) || !reperes ? null : reperes[i];
            const coupure = r !== null && i > 0 && reperes[i - 1].syl !== r.syl;
            const actif = r !== null && syllabeActive !== null && r.syl === syllabeActive ? ' syl-active' : '';
            elements.push(<React.Fragment key={`vide-${i}`}>{coupure ? <span key={`cesure-${i}`} className="cesure" aria-hidden="true" /> : null}<span className={`vide${actif}`} aria-hidden="true" /></React.Fragment>);
          }
          return elements;
        })()}
        {/* Fête de réussite : confettis qui montent et retombent (1,6 s, une seule fois), lettres qui sautent en vague (fete.css). Décoratif, coupé si l'élève réduit les animations. */}
        {etat.statut === 'juste' && (
          <span className={`confettis fete-${feteDeCarte}`} aria-hidden="true">
            {Array.from({ length: 16 }, (_, k) => <i key={k} style={{ '--x': `${(k - 7.5) * 6.5}%`, '--d': `${(k % 5) * 0.06}s`, '--h': `${50 + (k * 37) % 40}px`, '--r': `${(k % 2 ? 1 : -1) * (120 + k * 25)}deg` }} className={`conf conf${k % 4}`} />)}
          </span>
        )}
      </div>

      {/* Retour d'état juste sous les cases : visible sans défiler (audit 2026-11-21). */}
      <div className="retour" aria-live="polite">
        {message && message.type === 'incomplet' && <p>Poser tous les cubes avant de vérifier.</p>}
        {message && message.type === 'juste' && <p className="bravo"><span aria-hidden="true">✓ </span>Bravo !</p>}
        {message && message.type === 'faux' && <p><span aria-hidden="true">✗ </span>Pas tout à fait. Essayer encore.</p>}
        {etat.statut === 'revelation' && <p>Voici le mot : <strong>{carte.mot}</strong></p>}
        {etat.indice && enCours && <p>Commencer par : <strong>{etat.indice.g}</strong></p>}
      </div>

      {(syllabeActive !== null || cesures) && reperes && <p className="regle-coupure" style={{ fontSize: '0.9rem', margin: '0.25rem 0' }}>{REGLE_COUPURE}</p>}

      <div className="plateau">
        {/* Chaque pièce garde sa place : une pièce posée laisse un emplacement vide, les autres ne glissent pas (audit 2026-11-21). */}
        {etat.plateau.map(p => (etat.poses.includes(p.id)
          ? <span key={p.id} className="cube cube-place" data-g={p.g} aria-hidden="true" />
          : <button key={p.id} type="button" className={`cube ${classePlateau(p, muets, tache.muet)}`} disabled={!enCours} onClick={() => surPiece(p)}>{p.g}</button>))}
      </div>

      {epure ? (
        <>
          <div className="actions actions-principales actions-epure" role="group" aria-label="Actions principales">
            <Commande parle={parle} icone="retour" texte="Retirer" epure disabled={!retirerPossible} onClick={retirerUne} />
            {suivantPret
              ? <Commande parle={parle} icone="fleche" texte="Suivant" epure className={`principal${g('suivant')}`} onClick={surSuivant} />
              : <Commande parle={parle} icone="coche" texte="Vérifier" epure className={`principal${toutesCases ? '' : ' attente'}${g('verifier')}`} disabled={!enCours} onClick={surVerifier} />}
          </div>
          <div className="actions actions-aides" role="group" aria-label="Aides">
            <Commande parle={parle} icone="ampoule" texte="Besoin d’aide ?" epure className={g('aide').trim()} disabled={!enCours} onClick={surAide} />
            {btnImage}{btnPhrase}{btnSyllabes}
            {lettres && cesures && <button type="button" onClick={() => setCesures(false)}>Masquer les césures</button>}
            {!tache.vitesseVerrou && <Commande parle={parle} icone="tortue" texte="Voix lente" epure aria-pressed={vitesse !== 100} className={vitesse !== 100 ? 'principal' : ''} onClick={() => setVitesse(v => (v === 100 ? 75 : 100))} />}
            {sonAbsent && <span role="status" className="son-absent">Pas de son pour le moment.</span>}
          </div>
        </>
      ) : (
        <>
          <div className="actions actions-principales" role="group" aria-label="Actions principales">
            <Commande parle={parle} icone="hautparleur" texte="Écouter" className={g('ecouter').trim()} onClick={ecouter} />
            <Commande parle={parle} icone="coche" texte="Vérifier" className={`principal${toutesCases ? '' : ' attente'}${g('verifier')}`} disabled={!enCours} onClick={surVerifier} />
            <Commande parle={parle} icone="fleche" texte="Suivant" className={`principal${g('suivant')}`} disabled={!suivantPret} onClick={surSuivant} />
          </div>

          <div className="actions actions-aides" role="group" aria-label="Aides et corrections">
            <Commande parle={parle} icone="retour" texte="Retirer" disabled={!retirerPossible} onClick={retirerUne} />
            <Commande parle={parle} icone="poubelle" texte="Tout effacer" disabled={!retirerPossible} onClick={toutEffacer} />
            <Commande parle={parle} icone="ampoule" texte="Besoin d’aide ?" className={g('aide').trim()} disabled={!enCours} onClick={surAide} />
            {btnImage}{btnPhrase}{btnSyllabes}
            {lettres && cesures && <button type="button" onClick={() => setCesures(false)}>Masquer les césures</button>}
            {sonAbsent && <span role="status" className="son-absent">Pas de son pour le moment.</span>}
          </div>

          {ecrite && <p className="aide aide-prononciation">Entrée écrite : à chaque lettre posée, la voix lit les lettres posées comme un mot complet. Elle peut dire autre chose que le mot final (« mai » se dit « mè », comme dans « maison »). Le mot entier est dit quand il est juste. « Écouter », « par syllabes » et « une phrase » disent le vrai mot.</p>}

          {lettres && (tache.syllabes || 'toujours') !== 'non' && (
            aideSyllabes
              ? <p className="aide aide-syllabes">Écouter par syllabes : la voix dit une syllabe après l’autre, la syllabe dite est entourée.</p>
              : (Array.isArray(carte.syllabes) && carte.syllabes.length === 1 ? <p className="aide aide-syllabes">Ce mot n’a qu’une syllabe : pas d’écoute par syllabes.</p> : null)
          )}
        </>
      )}

      {imageIA || lettres
        ? <p className="mention-ia" style={{ fontSize: '0.9rem', margin: '0.5rem 0' }}>
            {imageIA ? 'Image créée par une IA. ' : ''}{lettres ? 'Voix de synthèse (Microsoft Azure).' : ''}
          </p> : null}

      {!epure && <p><button type="button" className="discret" onClick={onAccueil}>Retour à l’accueil</button></p>}

      {/* Réglage pour l'adulte, hors de la zone de travail : replié, séparé par un filet (décision de JF 2026-11-22). */}
      {!epure && !tache.vitesseVerrou && (
        <div className="reglage-adulte">
          <button type="button" className="discret" aria-expanded={vitesseOuverte} aria-controls="panneau-vitesse" onClick={() => setVitesseOuverte(o => !o)}>
            Vitesse de la voix : {NOMS_VITESSE[vitesse] || 'Normale'}
          </button>
          {vitesseOuverte && (
            <div id="panneau-vitesse" className="vitesse" role="group" aria-label="Vitesse de la voix">
              {[[100, 'Normale'], [75, 'Lente'], [50, 'Très lente']].map(([v, nom]) => (
                <button key={v} type="button" aria-pressed={vitesse === v} className={vitesse === v ? 'principal' : ''} onClick={() => setVitesse(v)}>{nom}</button>
              ))}
            </div>
          )}
        </div>
      )}
    </main>
  );
}
