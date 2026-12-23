# Modifier les réglages d'une tâche (approuvé par JF le 2026-12-23)

## Besoin
Une tâche enregistrée ne pouvait pas être modifiée : pour ajouter les cartes de consignes, il fallait en recréer une et redistribuer les QR-codes.

## Décision
- Bouton « Modifier les réglages » sur chaque tâche non révoquée. Il rouvre l'écran des réglages de la création, prérempli.
- Modifiables : tout ce que propose cet écran (primaire : entrée, cartes de consignes, mot écrit, habillage, cubes en trop, accents, syllabes, voix ; maternelle : vitesse, page de félicitation).
- Non modifiables : les mots, le niveau, et en maternelle la façon de répondre et la longueur de la série.
- Le lien, le jeton et les QR-codes ne changent pas. L'élève reçoit les nouveaux réglages à la prochaine ouverture.
- Seules les colonnes réellement changées sont envoyées.
- L'écran signale que mot écrit, cubes en trop, accents et entrée changent la difficulté : les résultats d'avant et d'après ne se comparent pas directement.

## Approches
1. Modifier les réglages seulement (retenue).
2. Modifier aussi les mots : mélangerait deux exercices dans les résultats d'une même tâche.
3. « Dupliquer la tâche » : nouveaux QR-codes à redistribuer.

## Serveur
Aucune migration : la politique « phono taches modification » et le droit `update` existent depuis la migration initiale.
