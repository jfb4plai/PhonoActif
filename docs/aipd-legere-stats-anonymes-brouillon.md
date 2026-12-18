# PhonoActif : analyse d'impact légère, statistiques anonymes (BROUILLON du 2026-12-18)

Statut : brouillon rédigé par Claude pour Jean-François Beguin (DPO du Pôle). Je ne suis pas juriste. Chaque `[À DÉCIDER]` reste à trancher par JF. Rien n'est appliqué en production : la migration `supabase/migrations/20261218000000_phono_stats_anonymes.sql` attend l'accord de JF.

## 1. Traitement décrit
- **Finalité** : repérer les mots difficiles et les confusions fréquentes pour améliorer les listes de mots, les aides et les règles de lecture de PhonoActif. Aucune décision à propos d'un élève, aucune note.
- **Qui active** : l'enseignant responsable (master) de la classe, avec le niveau de la classe. Désactivé par défaut. Seules les tâches enregistrées participent (pas le lien rapide).
- **Données envoyées** (par essai) : mot, entrée (audio ou écrite), vitesse, syllabes, tentative (1 à 3), juste ou faux, aide demandée, type de la première erreur avec lettre attendue et lettre posée.
- **Posées par le serveur** : niveau de la classe, mois.
- **Jamais envoyées** : code, nom, clé, classe, tâche, séance, identifiant d'essai, date précise.
- **Conservé** : compteurs seulement (`phono_stats_essais`, `phono_stats_erreurs`), aucune ligne individuelle. Une table `phono_stats_debit` garde, par tâche et par heure, un nombre d'événements (plafond d'envoi), purgée après 48 h.
- **Lecture** : service_role uniquement (éditeur SQL), via des vues qui masquent tout groupe de moins de 20 essais.

## 2. Anonymisation : trois critères (avis 05/2014 du groupe de travail « article 29 »)
| Critère | Appréciation | Reste à faire |
|---|---|---|
| Individualisation (isoler une personne) | Aucun identifiant ; compteurs agrégés par mot, niveau, entrée, mois, contexte. Une cellule à 1 essai (mot rare, niveau rare) ne se rattache à aucune personne identifiable sans autre information. | `[À DÉCIDER]` : le seuil de 20 s'applique à la lecture, pas au stockage ; le juger suffisant. |
| Recoupement (relier deux jeux de données) | Aucune clé commune avec le suivi par code élève. | Ne jamais joindre ces compteurs au suivi nominatif ; ne jamais ajouter de marqueur « élève DYS » ou « PIA ». |
| Inférence (déduire une information sur une personne) | Les confusions (b/d) pourraient suggérer une difficulté pour un enfant donné, mais seulement agrégées et sans lien avec un enfant. | `[À DÉCIDER]` : accepter ce risque résiduel. |

## 3. Zone grise : la transmission
Pendant l'envoi, l'adresse IP et l'heure de la requête traversent le serveur de la base (Supabase, Irlande). La fonction `phono_envoyer_stats` ne les écrit nulle part, mais les journaux d'API de Supabase peuvent les conserver. **À vérifier par JF** dans le tableau de bord : durée de conservation des journaux d'API. `[À DÉCIDER]` : la mentionner dans l'information, et choisir entre « traitement bref d'une donnée personnelle » (le RGPD s'applique à l'envoi) et « aucune donnée personnelle » (si les journaux sont purgés vite et inaccessibles).

Autres points : un envoi qui échoue puis recommence peut compter deux fois (aucun identifiant pour dédoublonner, par choix) ; l'opt-in retiré n'efface pas ce qui a déjà été compté.

## 4. Personnes concernées et risques
- Mineurs, dont des élèves à besoins spécifiques (public du Pôle). Risque pour eux : quasi nul si le résultat est réellement anonyme ; il tient à un défaut d'anonymisation, d'où les trois critères ci-dessus.
- Pas de décision automatisée, pas de profilage, pas de transfert hors Union européenne connu pour la base `[à vérifier : région de Vercel pour le site, voir D4]`.

## 5. Mesures
Désactivé par défaut ; opt-in du master avec explication de la finalité ; seuil de lecture de 20 essais ; droits d'accès limités à service_role ; aucun identifiant dans le flux (tests automatiques : `tests/core/statsAnonymes.test.js`, `tests/sync/envoiStats.test.js`, `tests/sql/stats.test.js`) ; page « Gestion des données » mise à jour ; types d'erreur étiquetés « hors corpus RISS ».

## 6. Registre de traitement (D8) : lignes à ajouter
| Champ | Contenu proposé |
|---|---|
| Traitement | Statistiques anonymes d'usage par mot |
| Finalité | Amélioration de l'outil |
| Catégories de données | Compteurs de réussites et d'erreurs, niveau de classe, mois ; aucune donnée personnelle conservée `[À DÉCIDER]` |
| Base légale | `[À DÉCIDER : mission d'intérêt public (art. 6.1.e) si l'envoi est jugé traiter une donnée personnelle]` |
| Durée | Compteurs : sans limite ; table de plafond : 48 h |
| Destinataires | Aucun hors équipe PhonoActif ; sous-traitant : Supabase |
