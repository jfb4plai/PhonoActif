import React, { useState } from 'react';
import Icone from './Icones.jsx';
import { urlCarte } from './cartesConsignes.js';

// Bandeau des cartes de consignes : la phrase dite, en photos. Une image qui ne charge pas est retirée, sans message à l'élève.
export default function BandeauCartes({ cartes, base = '/', onReecouter }) {
  const [absentes, setAbsentes] = useState({});
  const visibles = cartes.filter(c => !absentes[c.fichier]);
  // Vide, le bandeau garde sa place : sinon l'écran remonte au moment où l'élève pose une lettre.
  if (visibles.length === 0) return <div className="bandeau-cartes" aria-hidden="true" />;
  return (
    <div className="bandeau-cartes" role="group" aria-label="Consigne en images">
      {visibles.map(c => <img key={c.id} src={urlCarte(base, c.fichier)} alt={c.verbe} onError={() => setAbsentes(a => ({ ...a, [c.fichier]: true }))} />)}
      {onReecouter && <button type="button" className="reecouter" aria-label="Réécouter" onClick={onReecouter}><Icone nom="hautparleur" taille={24} /></button>}
    </div>
  );
}
