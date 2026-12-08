import React, { useMemo } from 'react';
import Catalogue from './Catalogue.jsx';

/* Banque de mots : consultation du catalogue et des modèles de listes, sans connexion ni choix.
   Sert à voir ce qu'on pourra composer avant de créer une classe. La composition reste dans « Composer une liste » (classe ouverte).
   Props : catalogue, modeles ([{ id, titre, mots }]), jouer(url), base, connecte, onSeConnecter(). */
export default function BanqueMots({ catalogue, modeles = [], jouer, base = '/', connecte = false, onSeConnecter }) {
  const racine = String(base).replace(/\/+$/, '') + '/';
  const parId = useMemo(() => new Map(catalogue.map(e => [e.id, e])), [catalogue]);
  return (
    <section className="ens-carte ens-banque">
      <h1>Banque de mots</h1>
      <p>Tous les mots disponibles pour composer les listes de vos élèves. Chaque mot s’écoute. Rien n’est enregistré ici : la page sert à voir ce que vous pourrez construire.</p>
      <p className="aide">
        Pour composer une liste : {connecte ? 'revenir à « Mes classes », ouvrir une classe, onglet « Tâches », puis « Composer une liste ».' : 'se connecter, créer ou ouvrir une classe, puis « Composer une liste ».'}
        {!connecte && onSeConnecter && <> <button type="button" onClick={onSeConnecter}>Se connecter</button></>}
      </p>

      <h2>Chercher dans les mots</h2>
      {catalogue.length === 0
        ? <p className="ens-message">Les mots n’ont pas pu être chargés.</p>
        : <Catalogue catalogue={catalogue} onEcouter={e => jouer && jouer(`${racine}mots/${e.audio}`)} />}

      {modeles.length > 0 && (
        <>
          <h2>Modèles de listes</h2>
          <p className="aide">Des listes prêtes, à utiliser telles quelles ou à copier puis modifier depuis une classe. Elles montrent aussi le genre de liste qu’on peut composer.</p>
          {modeles.map(m => {
            const mots = (m.mots || []).map(id => parId.get(id)).filter(Boolean);
            return (
              <details key={m.id} className="ens-banque-modele">
                <summary><strong>{m.titre}</strong> <span className="aide">({mots.length} mot{mots.length > 1 ? 's' : ''})</span></summary>
                <p>{mots.map(e => e.mot).join(' · ')}</p>
              </details>
            );
          })}
        </>
      )}

      <h2>Un mot manque ?</h2>
      <p className="aide">Pour fabriquer des cartes avec vos propres mots et images : <a href={`${racine}modeles/modele-pack-plai.xlsx`} download>télécharger le modèle de cartes (Excel)</a>, le remplir, puis l’envoyer à JF avec vos images. Les mots n’entrent dans la banque qu’après sa validation.</p>
    </section>
  );
}
