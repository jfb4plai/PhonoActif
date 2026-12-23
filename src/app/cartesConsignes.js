/* Cartes de consignes : les photos (série « verbes » de tla-consignes) qui montrent ce que la voix dit. Une action, une image, dans l'ordre de la phrase. */
export const CARTES = {
  ecouter: { fichier: 'ecouter.jpg', verbe: 'Écouter' },
  regarder: { fichier: 'regarder.jpg', verbe: 'Regarder' },
  poser: { fichier: 'poser.jpg', verbe: 'Poser les lettres' },
  recommencer: { fichier: 'recommencer.jpg', verbe: 'Recommencer' },
  completer: { fichier: 'completer.jpg', verbe: 'Compléter' },
  verifier: { fichier: 'verifier.jpg', verbe: 'Vérifier' }
};

// Consigne (nom du fichier audio) -> cartes. « juste » et « fin » n'en ont pas : ce ne sont pas des actions à faire.
const PAR_CONSIGNE = {
  debut: ['ecouter', 'poser'],
  faux: ['recommencer'],
  faux_2: ['ecouter'],
  faux_3: ['regarder'],
  incomplet: ['completer', 'verifier'],
  revelation: ['regarder']
};

export function cartesPour(consigne, { ecrite = false } = {}) {
  if (!Object.hasOwn(PAR_CONSIGNE, consigne)) return [];
  const noms = consigne === 'debut' && ecrite ? ['regarder', 'poser'] : PAR_CONSIGNE[consigne]; // entrée écrite : le mot n'est pas dit, il se regarde
  return noms.map(id => ({ id, ...CARTES[id] }));
}

export function urlCarte(base, fichier) {
  return `${String(base).replace(/\/+$/, '')}/cartes/${encodeURIComponent(fichier)}`;
}
