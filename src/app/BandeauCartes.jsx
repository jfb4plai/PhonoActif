import React, { useState } from 'react';
import Icone from './Icones.jsx';
import { urlCarte } from './cartesConsignes.js';

// Cartes de consignes, dans le cadre de l'image : la phrase dite, en images. « aCote » : le cadre montre déjà l'image ou le mot. Une image qui ne charge pas est retirée, sans message à l'élève.
export default function BandeauCartes({ cartes, base = '/', onReecouter, aCote }) {
  const [absentes, setAbsentes] = useState({});
  const visibles = cartes.filter(c => !absentes[c.fichier]);
  if (visibles.length === 0) return null;
  return (
    <div className={`bandeau-cartes${aCote ? ' cartes-a-cote' : ''}`} role="group" aria-label="Consigne en images">
      {visibles.map(c => <img key={c.id} src={urlCarte(base, c.fichier)} alt={c.verbe} onError={() => setAbsentes(a => ({ ...a, [c.fichier]: true }))} />)}
      {onReecouter && <button type="button" className="reecouter" aria-label="Réécouter" onClick={onReecouter}><Icone nom="hautparleur" taille={24} /></button>}
    </div>
  );
}
