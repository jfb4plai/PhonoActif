# Page de félicitation autonome (maternelle) — design court

Date : 2026-11-29. Statut : en attente d'approbation de JF. Rien n'est construit.

## Intention
Remarque de Virginie (2026-11-27) : l'enfant n'a pas assez de temps pour mobiliser son écoute entre la félicitation et la lettre/le mot. Ordre déjà corrigé (lettre, mot, puis fête et Bravo, Initiale.jsx:85-91). JF confirme (2026-11-29) qu'une page de félicitation séparée est utile en maternelle : l'enfant n'a plus rien d'animé à regarder pendant qu'il écoute, et le « Suivant » ne se trouve qu'une fois la fête terminée.

## Objectifs
- Après une bonne lettre : la voix dit la lettre, pause, le mot, pause (inchangé), puis un écran dédié remplace la carte.
- Contenu de l'écran (choix de JF) : image du mot en grand, lettre trouvée en grand, étoiles, « Bravo ! » dit à voix haute (variantes juste*.mp3 existantes), un seul gros bouton « Suivant ».
- Réglage enseignant « page de félicitation » : actif par défaut en maternelle, coupable (retour à la fête sur la carte actuelle).
- Maternelle seulement (exercice « première lettre »). Le primaire n'est pas touché.

## Hors périmètre / à éviter
- Pas de nouvel audio, pas de nouvelle consigne vocale.
- Pas d'écran qui se ferme tout seul : l'enfant (ou l'enseignant au TBI) touche « Suivant ».
- Pas de score, pas de comparaison entre élèves.
- Pas de modification du comportement en cas d'erreur (« Pas celle-là. Essayer encore. »).

## Approches considérées (JF a choisi A)
- **A (retenue)** écran dédié + réglage enseignant.
- B écran dédié toujours actif : plus simple, non désactivable.
- C fête gardée sur la carte, « Suivant » verrouillé jusqu'à la fin du Bravo : peu de code, mais ce n'est pas une page.

## Conception (mes choix, à corriger)
1. `Initiale.jsx` : quand `statut === 'juste'` et `celebre`, et réglage actif, afficher `<PageFelicitation>` à la place de la carte, des choix et de la zone « retour ». Le bouton « Écouter » y rejoue le mot ; « Suivant » appelle `surSuivant`. Le bouton « Suivant » de la carte reste désactivé tant que la page n'est pas affichée (aujourd'hui il est actif dès la lettre juste, ligne 173) : l'enfant ne peut plus sauter la séquence sonore.
2. Un geste de l'élève pendant la lecture (lettre, mot) coupe la séquence comme aujourd'hui et affiche la page (comportement actuel du bouton « Écouter » : `setCelebre(true)`).
3. Composant nouveau `src/app/PageFelicitation.jsx`, styles dans `fete.css` (réutilise confettis et étoiles existants ; coupés si `prefers-reduced-motion`, comme aujourd'hui). Texte « Bravo ! » ≥ 16 px, contraste vérifié, `aria-live="polite"`, focus placé sur « Suivant ».
4. Réglage : valeurs `page` | `carte`, défaut `page` en maternelle (`niveau.js`). Lien/QR : paramètre `felicitation=carte` pour couper (absent = page), lu dans `route.js` et écrit par `ecrireAdresse`. Tâche enregistrée : colonne `felicitation` de `phono_tasks` (migration SQL ajoutée, **non appliquée par moi**, à valider et exécuter par JF), avec le même repli que `niveau` avant migration. Sélecteur dans `Classe.jsx` (visible en maternelle seulement) et dans l'accueil de test.
5. Documentation : une phrase dans `Pages.jsx` et le mode d'emploi, avec la ligne de code source citée avant écriture.
6. Tests : composant (affichage image + lettre + Bravo + Suivant), séquence (lettre, mot, page), geste qui coupe, réglage `carte` = comportement actuel, route (param), api (colonne). Puis build.

## Laissé au constructeur
Taille exacte de l'image et de la lettre selon l'écran TBI ou tablette ; disposition en paysage/portrait.

## Non vérifié et à tester
Jamais essayé avec des enfants. Test prévu avec Virginie après mise en ligne (écoute réelle, durée de la séquence, lisibilité au TBI).
