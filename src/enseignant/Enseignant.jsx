import React, { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { configurationSupabase } from '../lib/supabase.js';
import { creerClasse, lister, supprimerClasse, resultats, listerTaches } from './api.js';
import { lectureDuMot } from '../core/transparence.js';
import Connexion from './Connexion.jsx';
import Classe from './Classe.jsx';
import BanqueMots from './BanqueMots.jsx';
import './enseignant.css';

// deps : client (Supabase injecté pour les tests), base, catalogue, modeles, jouer, fetch
export default function Enseignant({ deps = {} }) {
  const [client] = useState(() => {
    if (deps.client) return deps.client;
    const c = deps.supabase !== undefined ? deps.supabase : configurationSupabase(import.meta.env);
    return c ? createClient(c.url, c.anonKey) : null;
  });
  const base = deps.base ?? (typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '/');
  const [utilisateur, setUtilisateur] = useState(null);
  const [pret, setPret] = useState(false);
  // « espace » = connexion ou classes ; « banque » = Banque de mots, consultable sans connexion.
  const [vue, setVue] = useState('espace');
  const [classes, setClasses] = useState([]);
  const [aSupprimer, setASupprimer] = useState(null); // { classe, nbEleves, nbEssais, nbTaches } : avertissement en attente de confirmation
  const [courante, setCourante] = useState(null);
  const [nom, setNom] = useState('');
  const [message, setMessage] = useState('');
  // Catalogue des mots et modèles de listes (public/mots/) : fournis par les tests, sinon lus ; un échec donne des listes vides et un message.
  const [catalogue, setCatalogue] = useState(deps.catalogue || null);
  const [modeles, setModeles] = useState(deps.modeles || null);
  useEffect(() => {
    if (deps.catalogue && deps.modeles) return undefined;
    let actif = true;
    const racine = base.replace(/\/+$/, '') + '/';
    const lire = fichier => (deps.fetch || fetch)(`${racine}mots/${fichier}`).then(r => (r.ok ? r.json() : Promise.reject(new Error('http')))).then(l => (Array.isArray(l) ? l : []));
    // fiches.json (cubes complets, lettres muettes comprises) sert à calculer la lecture régulière ou non ; s'il manque, le catalogue reste utilisable sans ce filtre.
    Promise.all([lire('catalogue.json'), lire('modeles.json'), lire('fiches.json').catch(() => [])])
      .then(([c, m, f]) => {
        const parId = new Map(f.map(x => [x.id, x]));
        if (actif) { setCatalogue(c.map(e => (parId.has(e.id) ? { ...e, lecture: lectureDuMot(parId.get(e.id).cubes) } : e))); setModeles(m); }
      })
      .catch(() => { if (actif) { setCatalogue([]); setModeles([]); setMessage("Les mots n'ont pas pu être chargés."); } });
    return () => { actif = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const jouer = deps.jouer || (url => { try { return new Audio(url).play(); } catch (e) { return undefined; } });

  useEffect(() => {
    if (!client) return undefined;
    let actif = true;
    client.auth.getSession().then(({ data }) => { if (actif) { setUtilisateur(data.session ? data.session.user : null); setPret(true); } });
    const { data } = client.auth.onAuthStateChange((_evt, session) => setUtilisateur(session ? session.user : null));
    return () => { actif = false; data.subscription.unsubscribe(); };
  }, [client]);

  const charger = async () => {
    try { setClasses(await lister(client, utilisateur.id)); } catch (e) { setMessage(e.message); }
  };
  useEffect(() => { if (client && utilisateur) charger(); }, [client, utilisateur]); // eslint-disable-line react-hooks/exhaustive-deps

  // Choix entre l'espace (connexion ou classes) et la Banque de mots, visible connecté ou non.
  const choixVue = (
    <div className="ens-onglets" aria-label="Espace enseignant">
      <button type="button" className={vue === 'espace' ? 'ens-onglet actif' : 'ens-onglet'} aria-pressed={vue === 'espace'} onClick={() => setVue('espace')}>{utilisateur ? 'Mes classes' : 'Connexion'}</button>
      <button type="button" className={vue === 'banque' ? 'ens-onglet actif' : 'ens-onglet'} aria-pressed={vue === 'banque'} onClick={() => setVue('banque')}>Banque de mots</button>
    </div>
  );
  if (vue === 'banque') {
    if (catalogue === null || modeles === null) return <main className="ens">{choixVue}<p>Chargement…</p></main>;
    return <main className="ens">{choixVue}<BanqueMots catalogue={catalogue} modeles={modeles} jouer={jouer} base={base} connecte={!!utilisateur} onSeConnecter={client ? () => setVue('espace') : undefined} /></main>;
  }
  if (!client) return <main className="ens">{choixVue}<p>Espace enseignant indisponible : service non configuré.</p></main>;
  if (!pret || catalogue === null || modeles === null) return <main className="ens"><p>Chargement…</p></main>;
  if (!utilisateur) return <main className="ens">{choixVue}<Connexion auth={client.auth} redirection={base} /></main>;

  async function ajouterClasse() {
    setMessage('');
    try {
      const c = await creerClasse(client, nom, utilisateur.id);
      setNom(''); await charger();
      setCourante({ id: c.id, name: c.name, role: 'master' });
    } catch (e) { setMessage(e.message); }
  }

  // Suppression depuis la liste : d'abord un avertissement chiffré (codes, essais, tâches), puis une confirmation explicite
  async function demanderSuppression(c) {
    setMessage('');
    try {
      const lignes = await resultats(client, c.id);
      const taches = await listerTaches(client, c.id, base);
      setASupprimer({ classe: c, nbEleves: lignes.length, nbEssais: lignes.reduce((t, l) => t + l.essais, 0), nbTaches: taches.length });
    } catch (e) { setMessage(e.message); }
  }
  async function confirmerSuppression() {
    const c = aSupprimer.classe;
    try {
      await supprimerClasse(client, c.id);
      setASupprimer(null); await charger();
      setMessage(`La classe « ${c.name} » est supprimée.`);
    } catch (e) { setMessage(e.message); }
  }

  async function supprimer() {
    if (!window.confirm(`Supprimer la classe « ${courante.name} », ses élèves et leurs résultats ? Cette action est définitive.`)) return;
    try { await supprimerClasse(client, courante.id); setCourante(null); await charger(); } catch (e) { setMessage(e.message); }
  }

  return (
    <main className="ens">
      <p>
        {utilisateur.email} <button type="button" onClick={() => client.auth.signOut()}>Se déconnecter</button>
      </p>
      {!courante && choixVue}
      {courante ? (
        <Classe client={client} userId={utilisateur.id} classe={courante} base={base} catalogue={catalogue} modeles={modeles} jouer={jouer}
          onRetour={() => setCourante(null)} onSupprimer={supprimer} />
      ) : (
        <section className="ens-carte">
          <h1>Mes classes</h1>
          {message && <p role="status" className="ens-message">{message}</p>}
          <ul>
            {classes.map(c => (
              <li key={c.id}>
                <button type="button" onClick={() => setCourante(c)}>{c.name}</button> {c.role === 'master' ? '' : '(invité)'}
                {c.role === 'master' && <button type="button" className="danger" aria-label={`Supprimer la classe ${c.name}`} onClick={() => demanderSuppression(c)}>Supprimer</button>}
              </li>
            ))}
          </ul>
          {aSupprimer && (
            <div role="alertdialog" aria-labelledby="ens-supp-titre" className="ens-alerte">
              <h2 id="ens-supp-titre">Supprimer la classe « {aSupprimer.classe.name} » ?</h2>
              <p><strong>Cette action est définitive : rien ne pourra être récupéré.</strong> Seront supprimés :</p>
              <ul>
                <li>{aSupprimer.nbEleves} code{aSupprimer.nbEleves > 1 ? 's' : ''} d’élève</li>
                <li>{aSupprimer.nbEssais} essai{aSupprimer.nbEssais > 1 ? 's' : ''} enregistré{aSupprimer.nbEssais > 1 ? 's' : ''}</li>
                <li>{aSupprimer.nbTaches} tâche{aSupprimer.nbTaches > 1 ? 's' : ''}, dont les liens et QR-codes déjà remis aux élèves cesseront de fonctionner</li>
              </ul>
              <p>Les enseignants invités dans cette classe perdront aussi l’accès. Si vous voulez garder les résultats, ouvrez la classe et notez-les avant de supprimer.</p>
              <button type="button" className="danger" onClick={confirmerSuppression}>Oui, supprimer définitivement la classe</button>
              <button type="button" onClick={() => setASupprimer(null)}>Annuler</button>
            </div>
          )}
          {classes.length === 0 ? <p>Aucune classe pour l’instant.</p> : <p className="aide">Cliquer sur le nom d’une classe pour l’ouvrir : élèves, tâches, résultats.</p>}
          <label htmlFor="ens-nom">Nom de la classe</label>
          <input id="ens-nom" value={nom} placeholder="3P A, école de Fléron" onChange={e => setNom(e.target.value)} />
          <p className="aide">Visible seulement par les enseignants de la classe. Ne pas y mettre de nom d’élève.</p>
          <button type="button" onClick={ajouterClasse}>Créer la classe</button>
        </section>
      )}
    </main>
  );
}
