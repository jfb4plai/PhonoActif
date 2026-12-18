import React from 'react';
import { ChoixTuiles } from './ChoixNiveau.jsx';
import { VALEURS_COPIE } from './route.js';

/* Choix de l'entrée dans le mot (J'entends / Je copie) et de la durée de visibilité du mot : partagé par l'accueil (lien rapide) et l'assistant de tâche
   de l'espace enseignant, pour que les deux écrans disent la même chose. L'appelant décide quand l'afficher (primaire seulement). */
export default function ChoixEntree({ tache, onTache }) {
  return (
    <>
      <fieldset className="plai-field">
        <legend className="plai-label">Comment l’élève entre dans le mot ?</legend>
        <ChoixTuiles nom="entree" idPrefixe="entree" libelle="Entrée première" valeur={tache.entree === 'ecrite' ? 'ecrite' : 'audio'} onChoisir={v => onTache({ entree: v })}
          options={[
            ['audio', 'J’entends le mot', 'La voix dit le mot. L’élève le retrouve à l’oreille, puis pose les lettres.'],
            ['ecrite', 'Je copie le mot', 'L’élève voit l’image et le mot, et le copie. La voix lit chaque lettre posée comme un mot complet (« mai » se dit « mè » pour « maison »), puis dit le mot entier quand il est juste.']
          ]} />
        <p className="aide">Ce choix change ce que l’élève voit et entend au départ, pas les mots. Avec « Je copie le mot », la voix ne dit rien toute seule ; « Écouter » dit le mot à la demande. Les mots dont les sons des lettres ne mènent pas au mot final (comme « femme ») sont à écouter avant la séance.</p>
      </fieldset>
      {tache.entree === 'ecrite' && (
      <div className="plai-field">
        <label className="plai-label" htmlFor="copie">Mot visible pendant la copie</label>
        <select id="copie" className="plai-input" value={VALEURS_COPIE.includes(tache.copie) ? tache.copie : 0} onChange={e => onTache({ copie: Number(e.target.value) })}>
          <option value={0}>Toujours visible</option>
          <option value={5}>5 secondes par lettre</option>
          <option value={3}>3 secondes par lettre</option>
          <option value={2}>2 secondes par lettre</option>
        </select>
        <p className="aide">Toujours visible : l’élève copie avec le modèle sous les yeux. Avec une durée, le mot se cache ensuite (durée par lettre × nombre de lettres) et l’élève écrit de mémoire ; « Revoir le mot » le montre de nouveau, sans pénalité, et chaque usage est enregistré. Élève lent ou en difficulté : « Toujours visible » ou la durée la plus longue. Ces durées sont un choix de conception, hors corpus RISS.</p>
      </div>
      )}
    </>
  );
}
