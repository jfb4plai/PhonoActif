# PhonoActif : cartes de consignes (conception courte)

Approuvée par JF le 2026-12-23 (« Cartes sur consignes »). Les points marqués « proposition » ont été ajoutés à l'écriture : à contrôler.

## Intention
Un élève de P1-P2 qui ne lit pas, ou qui perd la consigne en route, peut **voir** la consigne en plus de l'entendre. Images : cartes photo de `tla-consignes/serie-photo/`.

## Approches envisagées
1. **Carte affichée avec la consigne (retenue).** La voix et l'image disent la même chose au même moment. Coût : un réglage de tâche, un bandeau sur l'écran élève, une colonne en base.
2. Photos à la place des icônes des boutons : illisibles à cette taille.
3. Tableau TLA ou cartes imprimées à côté de la tablette : aucun code, mais rien ne suit le déroulement de l'exercice.

## Ce que voit l'élève
```
[écouter]  [poser les lettres]   (réécouter)
           [ image du mot ]
           [ _ _ _ _ ]
```
Une action, une image, dans l'ordre de la phrase dite.

| Consigne dite | Cartes (série `verbes`) |
|---|---|
| debut, entrée audio | 001-écouter, puis « poser les lettres » (à créer) |
| debut, entrée écrite (proposition) | 002-regarder, puis « poser les lettres » |
| faux, faux_3 (proposition) | 044-recommencer ; 002-regarder pour faux_3 |
| faux_2 | 001-écouter |
| incomplet | 028-compléter, puis 042-vérifier |
| revelation | 002-regarder |
| juste*, fin, survols de boutons | aucune carte |

« fin » : l'écran change aussitôt, une carte ne serait pas vue.

## Réglage enseignant
« Cartes de consignes », désactivé par défaut. Disponible dans le lien rapide (`cartes=1`) et dans les tâches enregistrées (colonne `phono_tasks.cartes_consignes boolean default false`). Masqué en maternelle. Texte d'aide sous la case, avec un exemple.

## Propositions de comportement
- Les cartes s'affichent même si la voix est coupée (`consignes=non`) : l'image reste utile sans le son.
- Le bandeau reste jusqu'à ce que l'élève pose ou retire une lettre, change de carte, ou reçoive une autre consigne.
- Les photos sont générées par IA : la mention « Image créée par une IA. » s'affiche avec elles.
- « Réécouter » redit la consigne ; absent si la voix est coupée.
- Chaque image a un texte alternatif égal au verbe.

## Hors périmètre
Écran maternelle « première lettre », boutons, feuille à imprimer, choix des photos par l'enseignant.

## Contraintes
- Seules les cartes utiles sont copiées dans `public/cartes/`, réduites (480 px) ; les originaux ne bougent pas.
- La carte « poser les lettres » est dessinée au style de l'app (habillage « album », consonne bleue, voyelle rose), demande de JF du 2026-12-23 ; source `docs/cartes/poser.svg`. Approuvée par JF le 2026-12-23.
- La migration Supabase est appliquée par JF **avant** la mise en ligne du code.
- Aucune affirmation de recherche dans l'app : choix de conception, hors corpus RISS.
- Aucune carte n'a été testée avec un élève. En ligne, les photos sont publiques.

## Constat à part
En entrée écrite, la voix dit « Écoute le mot. Puis pose les lettres dans l'ordre. » alors que le mot n'est pas dit. Non corrigé ici : cela demande un nouveau texte et un nouveau fichier audio.

## Ajouts de la réalisation (à contrôler)
- (Remplace le bandeau au-dessus de l'image, demande de JF du 2026-12-23) Les cartes sont dans le cadre de l'image, en grand (170 px au plus), avec la phrase écrite en dessous, toujours visible (demande de JF du 2026-12-23). Si le cadre montre aussi l'image du mot ou le mot (entrée « copier », modèle « mot visible », image révélée), elles se rangent à sa gauche (96 px, 72 px sur téléphone). La hauteur du cadre ne change pas.
- Sans la voix, une erreur montre toujours « recommencer » (avec la voix, la carte suit la phrase tirée).
- « Réécouter » redit la consigne, puis le mot quand il devait suivre.
- Une image qui n'a pas chargé est redemandée à la consigne suivante.
