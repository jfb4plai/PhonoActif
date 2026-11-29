import React from 'react';

const ETOILE = <polygon points="50,6 62,38 96,38 68,58 79,92 50,72 21,92 32,58 4,38 38,38" fill="#f5b700" stroke="#b07d00" strokeWidth="4" strokeLinejoin="round" />;

/* Page de félicitation (maternelle, exercice « première lettre », décision de JF 2026-11-29) : écran dédié affiché APRÈS le son de la lettre et le mot dits.
   L'enfant n'a rien d'animé à regarder pendant qu'il écoute ; ici : image du mot, lettre trouvée, étoiles, « Bravo ». Les boutons (Écouter, Suivant) viennent de l'appelant.
   Styles : fete.css (même fête que sur la carte : confettis, étoiles, « Bravo » qui surgit, coupés si l'élève réduit les animations). */
export default function PageFelicitation({ image, lettre, fete, onImageErreur, children }) {
  return (
    <section className="page-felicitation" aria-label="Félicitations" aria-live="polite">
      <span className={`confettis confettis-grands fete-${fete}`} aria-hidden="true">
        {Array.from({ length: 48 }, (_, k) => <i key={k} style={{ '--x': `${(k % 24 - 11.5) * 4}%`, '--d': `${(k % 7) * 0.05 + (k >= 24 ? 0.5 : 0)}s`, '--h': `${130 + (k * 37) % 150}px`, '--r': `${(k % 2 ? 1 : -1) * (120 + k * 25)}deg` }} className={`conf conf${k % 4}`} />)}
      </span>
      <div className="felicitation-trouvaille">
        <img src={image} alt="Image du mot trouvé" onError={onImageErreur} />
        <span className="felicitation-lettre cube v choisie" lang="fr" aria-label={`Lettre ${lettre}`}>{lettre}</span>
      </div>
      <p className="bravo bravo-grand">
        <svg className="etoile-grande etoile-g" viewBox="0 0 100 100" width="96" height="96" aria-hidden="true">{ETOILE}</svg>
        <span>Bravo !</span>
        <svg className="etoile-grande etoile-d" viewBox="0 0 100 100" width="96" height="96" aria-hidden="true">{ETOILE}</svg>
      </p>
      <div className="actions actions-principales actions-epure" role="group" aria-label="Actions">{children}</div>
    </section>
  );
}
