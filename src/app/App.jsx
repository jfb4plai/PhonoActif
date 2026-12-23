import React, { useCallback, useEffect, useRef, useState } from 'react';
import { lireAdresse, ecrireAdresse, REGLAGES_PAR_DEFAUT } from './route.js';
import { codeValide } from './code.js';
import { chargerPack } from './chargerPack.js';
import { chargerMots } from './chargerMots.js';
import { jouerSons, jouerFichier, jouerSerie } from './audio.js';
import { stockageLocal, exporterJson, exporterCsv, usageImage } from '../jeu/essais.js';
import { chargerTache, envoyerEssais, stockageEnvoyes } from '../sync/envoi.js';
import { envoyerStats } from '../sync/envoiStats.js';
import { configurationSupabase } from '../lib/supabase.js';
import Accueil from './Accueil.jsx';
import Cadre from './Cadre.jsx';
import Landing from './Landing.jsx';
import { ModeEmploi, Donnees, APropos } from './Pages.jsx';
import Jeu from './Jeu.jsx';
import Initiale, { cartesInitiale } from './Initiale.jsx';
import Feuille from './Feuille.jsx';
import { REGLAGES_DU_NIVEAU, niveauDe, modeClasse, CODE_CLASSE } from './niveau.js';
import Bilan from './Bilan.jsx';
import { paliersPourMots } from '../core/paliers.js';

function telecharger(nom, texte, type) {
  const url = URL.createObjectURL(new Blob([texte], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = nom;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

const TEXTES_ENVOI = {
  ok: 'Résultats envoyés',
  reseau: 'Pas de connexion : l’envoi se fera plus tard.',
  code_inconnu: 'Ce code n’est pas dans la classe : demander à l’enseignant.',
  tache_inconnue: 'Cette tâche n’existe plus.',
  limite: 'Trop de résultats envoyés en peu de temps : l’envoi reprendra plus tard.',
  refuse: 'L’envoi a été refusé : prévenir l’enseignant.'
};

// deps : injection pour les tests (fetch, stockage, stockageEnvoyes, supabase, jouerSons, rng, maintenant, hash, base)
const Enseignant = React.lazy(() => import('../enseignant/Enseignant.jsx'));

// Trace de fin de jeu d'un pack à paliers : arrêt, paliers passés, et nombre de cartes réellement jouées (null = toutes).
function finDePalier(apres, pack) {
  const sautes = (apres && apres.paliersSautes) || [];
  const arret = (apres && apres.arret) || null;
  let vues = null;
  if (apres && pack.paliers && (arret || sautes.length)) {
    const taille = id => { const q = pack.paliers.find(x => x.id === id); return q && q.fin < apres.index ? q.fin - q.debut + 1 : 0; };
    vues = apres.index + 1 - sautes.reduce((n, id) => n + taille(id), 0);
  }
  return { arret, paliersSautes: sautes, vues };
}

export default function App({ deps = {} }) {
  const [hash, setHash] = useState(() => deps.hash ?? window.location.hash);
  useEffect(() => {
    if (deps.hash !== undefined) return undefined; // tests : adresse imposée
    const surChangement = () => { setHash(window.location.hash); try { window.scrollTo(0, 0); } catch (e) { /* hors navigateur */ } };
    window.addEventListener('hashchange', surChangement);
    return () => window.removeEventListener('hashchange', surChangement);
  }, [deps.hash]);
  const base = deps.base ?? (import.meta.env && import.meta.env.BASE_URL) ?? '/';
  const ecran = lireAdresse(hash).ecran;
  if (ecran === 'accueil') return <Landing base={base} />;
  if (ecran === 'mode_emploi') return <ModeEmploi base={base} />;
  if (ecran === 'donnees') return <Donnees base={base} />;
  if (ecran === 'apropos') return <APropos base={base} />;
  if (ecran === 'enseignant') {
    return (
      <Cadre base={base} actif="enseignant">
        <React.Suspense fallback={<p className="plai-container">Chargement…</p>}>
          <Enseignant deps={deps.enseignant || {}} />
        </React.Suspense>
      </Cadre>
    );
  }
  if (ecran === 'feuille') return <Feuille key={hash} base={base} deps={deps} tache={lireAdresse(hash).tache} />;
  return <AppEleve key={hash} deps={deps} hash={hash} partie={ecran === 'lien' ? 'lien' : 'eleve'} />;
}

function AppEleve({ deps, hash, partie }) {
  const base = deps.base ?? (import.meta.env && import.meta.env.BASE_URL) ?? '/';
  const adresse = useRef(lireAdresse(hash)).current;
  const stockage = useRef(deps.stockage || stockageLocal()).current;
  const envoyes = useRef(deps.stockageEnvoyes || stockageEnvoyes()).current;
  const statsTraitees = useRef(deps.stockageStats || stockageEnvoyes({ cle: 'phonoactif-stats-traitees-v1' })).current;
  const config = useRef(deps.supabase !== undefined ? deps.supabase : configurationSupabase(import.meta.env)).current;
  const jouer = deps.jouerSons || ((ids, o) => jouerSons(ids, { base: `${base}sons/`, ...o }));

  const jeton = adresse.tache && adresse.tache.jeton;
  const enLigne = !!jeton;

  // Lien de maternelle : les valeurs de départ du niveau s'appliquent d'abord, ce que le lien précise les remplace.
  const [tache, setTache] = useState({ ...REGLAGES_PAR_DEFAUT, pack: '', ...(adresse.tache && adresse.tache.niveau === 'maternelle' ? REGLAGES_DU_NIVEAU.maternelle : {}), ...adresse.tache });
  const [etatTache, setEtatTache] = useState(enLigne ? (config ? 'chargement' : 'hors_service') : 'non');
  const [code, setCode] = useState((adresse.tache && (adresse.tache.codeEleve || adresse.tache.codePropose)) || ''); // lien personnel ou parcours test : code déjà rempli
  const [vue, setVue] = useState('accueil');
  const [pack, setPack] = useState(null);
  const [cleJeu, setCleJeu] = useState(0);
  const [erreur, setErreur] = useState('');
  const [avertissementsPack, setAvertissementsPack] = useState([]);
  const [signalements, setSignalements] = useState({});
  const [messageEnvoi, setMessageEnvoi] = useState('');
  const [, rafraichir] = useState(0);
  // Modèles de listes publiés (mots/modeles.json, fabriqué par tools/base/publier.js) : l'écran d'accueil propose une liste plutôt qu'un nom à taper.
  const [packsListe, setPacksListe] = useState([]);
  const [finPalier, setFinPalier] = useState({ arret: null, paliersSautes: [], vues: null }); // trace de fin de jeu d'un pack à paliers (affichée au bilan)
  useEffect(() => {
    if (enLigne) return undefined;
    let actif = true;
    (deps.fetch || fetch)(`${base.replace(/\/+$/, '')}/mots/modeles.json`)
      .then(r => (r.ok ? r.json() : []))
      .then(l => { if (actif && Array.isArray(l)) setPacksListe(l.filter(p => p && p.id && (p.titre || p.label) && p.visibilite !== 'prive').map(p => ({ id: p.id, label: p.titre || p.label, mots: p.mots, ...(p.niveau ? { niveau: p.niveau } : {}), ...(Array.isArray(p.paliers) ? { paliers: p.paliers } : {}) }))); })
      .catch(() => {});
    return () => { actif = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!enLigne || !config) return undefined;
    let actif = true;
    chargerTache(jeton, config)
      .then(t => {
        if (!actif) return;
        // Tâche de maternelle : les valeurs de départ du niveau (majuscules, commandes épurées) s'appliquent après celles du serveur.
        setTache(x => ({ ...x, pack: t.pack, modeMot: t.modeMot, habillage: t.habillage, nbIntrus: t.nbIntrus, exigerAccents: t.exigerAccents, syllabes: t.syllabes, vitesse: t.vitesse, vitesseVerrou: t.vitesseVerrou, mots: t.mots, consignes: t.consignes, ...(t.felicitation ? { felicitation: t.felicitation } : {}), statsAnonymes: t.statsAnonymes === true, entree: t.entree === 'ecrite' ? 'ecrite' : 'audio', copie: t.copie || 0, cartes: t.cartes === true, // tâche en ligne : le serveur fait foi, l'adresse ne change ni l'entrée ni la durée
          ...(t.niveau === 'maternelle' ? { ...REGLAGES_DU_NIVEAU.maternelle, classe: !!(adresse.tache && adresse.tache.classe === true && !adresse.tache.cle && !adresse.tache.codeEleve), niveau: 'maternelle' } : {}) })); // tâche enregistrée : codes d'élèves, sauf lien « tableau » (classe=1 explicite, sans code personnel)
        setEtatTache('ok');
      })
      .catch(e => { if (actif) setEtatTache(e.message === 'tâche inconnue' ? 'inconnue' : e.message === 'réseau' ? 'reseau' : 'hors_service'); });
    return () => { actif = false; };
  }, [enLigne, jeton, config]);

  // Envoie ce qui attend, groupé par (jeton, code) : chaque ligne porte le jeton et le code avec lesquels elle a été jouée.
  const envoyerEnAttente = useCallback(async () => {
    const resume = { envoyes: 0, restants: 0, erreur: null };
    if (!config) return resume;
    const dejaEnvoyes = envoyes.lire();
    const groupes = new Map();
    for (const l of stockage.lire()) {
      if (!l.jeton || !l.cle || dejaEnvoyes.has(l.id)) continue; // sans clé personnelle, rien ne part : les résultats restent sur l'appareil
      const cle = `${l.jeton}|${l.code}|${l.cle}`;
      if (!groupes.has(cle)) groupes.set(cle, []);
      groupes.get(cle).push(l);
    }
    for (const lignes of groupes.values()) {
      const r = await envoyerEssais({ lignes, dejaEnvoyes, token: lignes[0].jeton, code: lignes[0].code, cle: lignes[0].cle, supabase: config });
      envoyes.ajouter(r.ids);
      r.ids.forEach(i => dejaEnvoyes.add(i));
      resume.envoyes += r.envoyes; resume.restants += r.restants;
      if (r.erreur && !resume.erreur) resume.erreur = r.erreur;
    }
    // Statistiques anonymes (option de classe) : flux séparé, sans code ni clé ; jamais bloquant, jamais compté dans le résumé du suivi.
    try {
      const traitees = statsTraitees.lire();
      const parJeton = new Map();
      for (const l of stockage.lire()) {
        if (l.stats !== true || !l.jeton || traitees.has(l.id)) continue;
        if (!parJeton.has(l.jeton)) parJeton.set(l.jeton, []);
        parJeton.get(l.jeton).push(l);
      }
      for (const [token, lignes] of parJeton) {
        const r = await envoyerStats({ lignes, dejaTraites: traitees, token, supabase: config });
        statsTraitees.ajouter(r.ids);
        r.ids.forEach(i => traitees.add(i));
      }
    } catch (e) { /* les statistiques n'empêchent jamais le jeu ni le suivi */ }
    rafraichir(n => n + 1);
    return resume;
  }, [config, envoyes, statsTraitees, stockage]);

  // Envoi silencieux à l'ouverture et au retour du réseau
  useEffect(() => {
    if (!config) return undefined;
    envoyerEnAttente();
    const surRetour = () => { envoyerEnAttente(); };
    window.addEventListener('online', surRetour);
    return () => window.removeEventListener('online', surRetour);
  }, [config, envoyerEnAttente]);

  const surEnvoiManuel = async () => {
    const r = await envoyerEnAttente();
    setMessageEnvoi(TEXTES_ENVOI[r.erreur || 'ok']);
  };

  const signaler = (type, detail) => setSignalements(s => (s[`${type}:${detail}`] ? s : {
    ...s, [`${type}:${detail}`]: type === 'son' ? `Son sans fichier ou lecture refusée : ${detail}` : `Image introuvable : ${detail}`
  }));
  const avertissements = [...new Set([...avertissementsPack, ...Object.values(signalements)])];

  const classe = modeClasse(tache); // maternelle au TBI : pas de code d'élève, essais gardés sur l'appareil sous le code « CLASSE »
  const carteUnique = adresse.ecran === 'carte' && adresse.tache && adresse.tache.pack === tache.pack;
  const origine = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : base;
  const lien = tache.pack ? ecrireAdresse(origine, carteUnique ? 'carte' : 'jeu', { ...tache, jeton: undefined }, adresse.carte) : '';
  const dejaEnvoyes = envoyes.lire();
  const enAttente = stockage.lire().filter(l => l.jeton && l.cle && !dejaEnvoyes.has(l.id)).length;

  async function lireModeles() {
    try {
      const r = await (deps.fetch || fetch)(`${base.replace(/\/+$/, '')}/mots/modeles.json`);
      const l = r.ok ? await r.json() : [];
      return Array.isArray(l) ? l.filter(p => p && p.id && Array.isArray(p.mots)) : [];
    } catch (e) { return []; }
  }

  async function commencer() {
    if ((!classe && !codeValide(code)) || !tache.pack) return;
    if (enLigne && etatTache !== 'ok') return;
    setErreur('');
    try {
      // Tâche à listes (mots copiés dans la tâche par l'enseignant) : chargement par identifiant ; sinon ancien pack.
      // Modèle publié (lien rapide) : ses mots sont chargés par identifiant. Sinon, dossier de pack (ancien format, conservé pour de futurs packs et pour les tests du moteur).
      const modele = packsListe.find(p => p.id === tache.pack && Array.isArray(p.mots) && p.mots.length > 0);
      const { pack: charge, avertissements: av } = Array.isArray(tache.mots) && tache.mots.length > 0
        ? await chargerMots(tache.mots, { base, fetch: deps.fetch })
        : modele ? await chargerMots(modele.mots, { base, fetch: deps.fetch })
        : await chargerPack(tache.pack, { base, fetch: deps.fetch });
      // Pack progressif : limites de palier calculées sur les cartes réellement chargées (jamais sur la liste demandée) ; carte unique : null.
      // Tâche d'enseignant en ligne : la liste des modèles n'est pas chargée à l'accueil, on la lit ici (une erreur de lecture = jeu sans pause).
      let modeles = packsListe;
      if (!carteUnique && enLigne && modeles.length === 0) modeles = await lireModeles();
      let utilise = { ...charge, paliers: carteUnique ? null : paliersPourMots(charge.cartes.map(c => c.id), modeles) };
      if (carteUnique) {
        const cartes = charge.cartes.filter(c => c.id === adresse.carte);
        if (cartes.length === 0) { setErreur('Cette carte n’existe pas dans ce pack.'); return; }
        utilise = { ...utilise, cartes, paliers: null };
      }
      // Maternelle : seuls les mots dont la première lettre est une voyelle seule et qui ont une image servent à l'exercice.
      if (niveauDe(tache) === 'maternelle') {
        utilise = { ...utilise, cartes: cartesInitiale(utilise), paliers: null };
        if (utilise.cartes.length === 0) { setErreur('Aucun mot de cette liste ne commence par une voyelle avec une image : choisir une liste de maternelle.'); return; }
      }
      setAvertissementsPack(av);
      setPack(utilise);
      setFinPalier({ arret: null, paliersSautes: [], vues: null });
      setCleJeu(k => k + 1);
      setVue('jeu');
    } catch (e) {
      setErreur(e.message);
    }
  }

  const surTache = patch => setTache(t => ({ ...t, ...patch }));
  // Changer de niveau remplace les valeurs de départ et efface la liste choisie (une liste est propre à un niveau).
  // Maternelle : une série (graine) est tirée dès le choix du niveau, pour que le lien du TBI et la feuille à imprimer montrent la même chose.
  const surNiveau = niveau => setTache(t => ({ ...t, ...REGLAGES_DU_NIVEAU[niveau], niveau, pack: '', mots: undefined, graine: niveau === 'maternelle' ? Math.floor((deps.rng || Math.random)() * 1e6) : undefined }));

  return (
    <div className="app" data-habillage={tache.habillage}>
      {vue === 'accueil' && (
        <Accueil base={base} partie={partie} tache={tache} code={code} onCode={setCode} onTache={surTache} onNiveau={surNiveau} onCommencer={commencer} erreur={erreur}
          avertissements={avertissements} persistant={stockage.persistant} lien={lien} nbEssais={stockage.lire().length} usageImage={usageImage(stockage.lire())}
          packsListe={packsListe} enLigne={enLigne} lienPersonnel={!!tache.cle} etatTache={etatTache} peutEnvoyer={!!config} enAttente={enAttente} onEnvoyerAttente={surEnvoiManuel} messageEnvoi={messageEnvoi}
          onExportJson={() => telecharger('essais.json', exporterJson(stockage.lire()), 'application/json')}
          onExportCsv={() => telecharger('essais.csv', exporterCsv(stockage.lire()), 'text/csv;charset=utf-8')} />
      )}
      {vue === 'jeu' && pack && niveauDe(tache) === 'maternelle' && (
        <Initiale key={cleJeu} pack={pack} tache={tache} code={classe ? CODE_CLASSE : code} stockage={stockage} base={base}
          deps={{ jouerFichier: deps.jouerFichier || ((u, o) => jouerFichier(u, o)), rng: deps.rng, maintenant: deps.maintenant, nouvelId: deps.nouvelId }}
          onFin={apres => { setFinPalier({ ...finDePalier(apres, pack), vues: apres.nbCartes ?? null }); setVue('bilan'); }} onAccueil={() => setVue('accueil')} onSignalement={signaler} />
      )}
      {vue === 'jeu' && pack && niveauDe(tache) !== 'maternelle' && (
        <Jeu key={cleJeu} pack={pack} tache={tache} code={code} stockage={stockage} base={base}
          deps={{ jouerSons: jouer, jouerFichier: deps.jouerFichier || ((u, o) => jouerFichier(u, o)), jouerSerie: deps.jouerSerie || ((urls, o) => jouerSerie(urls, o)), rng: deps.rng, maintenant: deps.maintenant }}
          onFin={apres => { setFinPalier(finDePalier(apres, pack)); setVue('bilan'); }} onAccueil={() => setVue('accueil')} onSignalement={signaler} />
      )}
      {vue === 'bilan' && pack && (
        <Bilan titre={niveauDe(tache) === 'maternelle' ? 'Bravo, c’est fini !' : undefined} nbCartes={finPalier.vues ?? pack.cartes.length} arret={finPalier.arret} paliersSautes={finPalier.paliersSautes} peutEnvoyer={enLigne && !!config && !classe} onEnvoyer={surEnvoiManuel} messageEnvoi={messageEnvoi}
          onRejouer={() => { setMessageEnvoi(''); setFinPalier({ arret: null, paliersSautes: [], vues: null }); setCleJeu(k => k + 1); setVue('jeu'); }} onAccueil={() => setVue('accueil')} />
      )}
    </div>
  );
}
