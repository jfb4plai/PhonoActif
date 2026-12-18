# Entrée écrite dans les tâches enregistrées : plan d'implémentation

> **Pour les agents d'exécution :** SOUS-COMPÉTENCE REQUISE : superpowers:subagent-driven-development ou superpowers:executing-plans. Les étapes utilisent des cases `- [ ]`.

**Objectif :** permettre à l'enseignant de choisir, dans une tâche enregistrée (primaire), l'entrée « J'entends le mot » ou « Je copie le mot » et la durée de visibilité du mot, comme le lien rapide le permet déjà.

**Architecture :** deux colonnes sur `phono_tasks` (`entree`, `copie`), renvoyées par `phono_lire_tache`, lues par `chargerTache`, posées à la création de la tâche. Le serveur fait foi pour une tâche en ligne (l'adresse ne peut pas l'écraser). Un drapeau `ecrit` du catalogue permet d'avertir quand des mots n'ont pas leurs états de lecture écrite.

**Tech Stack :** React 18 + Vite 5, Supabase (RPC), tests `node --test`, `vitest`, PGlite.

**Spec :** décisions de JF du 2026-12-18 (conversation) et fil conducteur `memory/phonoactif-session-prompt.md` (feature « entrée écrite », section « Pas fait »). Complète `2026-12-18-stats-anonymes.md` : sans ce plan, `entree = 'ecrite'` n'arrive jamais dans les statistiques, qui ne viennent que des tâches enregistrées.

## Décisions de JF (2026-12-18)
- Plan séparé du plan des statistiques anonymes.
- Primaire seulement : la maternelle (exercice « première lettre ») n'a pas ce choix (`optionVisible`, `src/app/niveau.js:21`).
- Mots sans états écrits : **avertissement, sans blocage**.
- Valeurs de visibilité reprises de l'accueil : `VALEURS_COPIE = [0, 5, 3, 2]` (0 = toujours visible ; secondes par lettre), `src/app/route.js:9`. Choix de conception, hors corpus RISS.

## Contraintes globales
- Textes de libellé et d'aide : exactement ceux de l'accueil (`src/app/Accueil.jsx:130-150`), à partager et non à recopier.
- Guidage de champ : label, placeholder concret, aide sous le champ (`CLAUDE.md`). Aucun mot « pack » visible dans l'écran de classe (test `tests/enseignant/listes-ui.test.jsx`).
- Migration **écrite et testée, jamais appliquée** sans accord de JF (éditeur SQL, projet RetroActif). Pas de commentaire `--` dans le SQL (test existant). Ajout compatible : sans la migration, tout reste en audio et créer une tâche audio fonctionne comme avant.
- Aucun `console.log` de données d'élève. `npx vite build` avant tout push. Pas de commit ni de push sans accord de JF ; ajouter les fichiers un par un (l'arbre contient du travail non commité).
- Branche de travail : `stats-anonymes` ou une branche dédiée à créer avant la première modification.

## Revue ciblée
1. **Adresse forgée** : un lien de tâche auquel on ajoute `&entree=ecrite` alors que le serveur dit audio doit rester en audio. Test : Tâche 2.
2. **Serveur sans la migration** : créer une tâche « copie » échoue avec un message clair ; créer une tâche audio reste inchangé. Test : Tâche 3.
3. **Liste sans états écrits** (178 fiches sur 271 n'en ont pas) : avertissement visible, jeu sans plantage. Tests : Tâches 4 et 5.
4. **Durée sans copie** : `copie > 0` avec `entree = 'audio'` est impossible (contrainte SQL et interface). Tests : Tâches 1 et 4.
5. **Changement de niveau** (maternelle puis primaire) : `entree` et `copie` repartent à `audio` et `0`. Test : Tâche 4.

---

### Tâche 1 : migration SQL (écrite, testée, non appliquée)

**Fichiers :**
- Créer : `supabase/migrations/20261218010000_phono_entree_taches.sql`, `tests/sql/entree.test.js`
- Modifier : `tests/sql/rpc.test.js` (assertion de `phono_lire_tache`, ligne 35)

**Interfaces :**
- Produit (SQL) : `phono_tasks.entree text not null default 'audio' check (entree in ('audio','ecrite'))` ; `phono_tasks.copie int not null default 0 check (copie in (0,5,3,2))` ; contrainte `entree = 'ecrite' or copie = 0` ; `phono_lire_tache` renvoie en plus `'entree'` et `'copie'` (recopie de la définition de `20261218000000_phono_stats_anonymes.sql`, qui contient déjà `stats_anonymes`). En-tête « NON APPLIQUÉE : accord de JF requis » comme les migrations précédentes. Table existante : aucun GRANT à ajouter.

- [ ] **Étape 1 : écrire les tests qui échouent** (`tests/sql/entree.test.js`, même banc que `tests/sql/stats.test.js`) : une tâche sans réglage lit `entree: 'audio', copie: 0` ; une tâche `entree = 'ecrite', copie = 3` se lit telle quelle ; `entree = 'audio', copie = 3` est refusé (contrainte) ; `copie = 4` est refusé ; `entree = 'x'` est refusé. Mettre à jour l'assertion de `rpc.test.js` : ajouter `entree: 'audio', copie: 0`.
- [ ] **Étape 2 :** `node --test tests/sql/entree.test.js`. Attendu : échec.
- [ ] **Étape 3 :** écrire la migration.
- [ ] **Étape 4 :** `node --test tests/sql/`. Attendu : tout passe, anciens tests compris.

### Tâche 2 : lecture côté élève (le serveur fait foi)

**Fichiers :**
- Modifier : `src/sync/envoi.js` (`chargerTache`), `src/app/App.jsx` (`setTache`, vers la ligne 123)
- Test : `tests/sync/envoi.test.js`, `tests/app/en-ligne.test.jsx`

**Interfaces :**
- Consomme : `phono_lire_tache` renvoyant `entree` et `copie`.
- Produit : `chargerTache` renvoie `entree: 'ecrite'` et `copie: 0|5|3|2` seulement pour une tâche écrite (champs absents sinon, comme `felicitation`) ; `App.jsx` applique toujours `entree: t.entree || 'audio'` et `copie: t.copie || 0` à une tâche en ligne.

- [ ] **Étape 1 : écrire les tests qui échouent.** `chargerTache` : `{ entree: 'ecrite', copie: 3 }` donne `entree: 'ecrite', copie: 3` ; `entree` absent, `'x'` ou `copie: 4` : champs absents (copie invalide avec écrite : `0`). Test d'écran (`en-ligne.test.jsx`) : lien de tâche `#/jeu?t=<jeton>&e=E07&k=<clé>&entree=ecrite` avec un serveur qui renvoie audio : la carte s'affiche en audio (pas de mot modèle visible) ; avec un serveur qui renvoie `entree: 'ecrite'` : mot modèle affiché. Test statistiques : une tâche écrite avec `stats_anonymes: true` envoie `entree: 'ecrite'` dans `p_evenements`.
- [ ] **Étape 2 :** `node --test tests/sync/envoi.test.js` puis `npx vitest run tests/app/en-ligne.test.jsx`. Attendu : échec.
- [ ] **Étape 3 :** implémenter.
- [ ] **Étape 4 :** relancer ces deux commandes. Attendu : tout passe.

### Tâche 3 : création et liste des tâches (`api.js`)

**Fichiers :**
- Modifier : `src/enseignant/api.js` (`creerTache`, `listerTaches`, `resumeTache`)
- Test : `tests/enseignant/api.test.js`

**Interfaces :**
- Produit : `creerTache` envoie `entree` et `copie` seulement si `tache.entree === 'ecrite'` ; une erreur du serveur citant `entree|copie` devient « L’entrée « Je copie le mot » n’est pas encore activée sur le serveur : choisir « J’entends le mot » ou prévenir l’administrateur. » ; `listerTaches` renvoie `entree` (`'audio'` si absent) et `copie` (`0` si absent) ; `resumeTache` ajoute `entrée : copie du mot` puis `mot visible N s par lettre` (N > 0) pour une tâche primaire écrite, rien pour l'audio.

- [ ] **Étape 1 : écrire les tests qui échouent** (faux client) : insertion avec et sans `entree` (les clés absentes quand audio) ; erreur simulée sur `entree` donne le message ci-dessus ; `listerTaches` sur une ligne sans colonne donne `entree: 'audio', copie: 0` ; résumés exacts pour audio, écrite sans durée, écrite à 3 s.
- [ ] **Étape 2 :** `node --test tests/enseignant/api.test.js`. Attendu : échec.
- [ ] **Étape 3 :** implémenter.
- [ ] **Étape 4 :** relancer. Attendu : tout passe.

### Tâche 4 : choix dans l'assistant « Nouvelle tâche »

**Fichiers :**
- Créer : `src/app/entree.js` (`OPTIONS_ENTREE`, `OPTIONS_COPIE` : libellés et aides repris de l'accueil)
- Modifier : `src/app/Accueil.jsx` (consommer `entree.js` au lieu des textes locaux), `src/enseignant/Classe.jsx` (étape 2, branche primaire ; `PAS_DE_TACHE` ligne 24 : `entree: 'audio', copie: 0`)
- Test : `tests/enseignant/ecrans.test.jsx`, `tests/app/pages.test.jsx` (l'accueil reste identique)

**Interfaces :**
- Produit : `OPTIONS_ENTREE: [valeur, libellé, aide][]` (`audio`, `ecrite`) ; `OPTIONS_COPIE: [valeur, libellé][]` (`0, 5, 3, 2`) ; dans l'étape 2, un groupe « Comment l'élève entre dans le mot ? » (tuiles ou liste, comme l'accueil) placé **avant** « Cartes avec ou sans le mot écrit », puis, si `ecrite`, « Mot visible pendant la copie ». L'aide de « avec ou sans le mot écrit » précise que ce réglage porte sur la face de la carte, pas sur l'entrée.

- [ ] **Étape 1 : écrire les tests qui échouent.** Étape 2 primaire : le groupe d'entrée est visible, « Toujours visible » est choisi par défaut, la durée n'apparaît qu'après « Je copie le mot » ; créer la tâche appelle l'insertion avec `entree: 'ecrite', copie: 3` ; en maternelle le groupe est absent ; passer de maternelle à primaire remet `audio` et `0` ; les textes de l'accueil sont inchangés (test existant).
- [ ] **Étape 2 :** `npx vitest run tests/enseignant tests/app/pages.test.jsx`. Attendu : échec.
- [ ] **Étape 3 :** implémenter, puis vérifier qu'aucun mot « pack » ne devient visible.
- [ ] **Étape 4 :** relancer. Attendu : tout passe.

### Tâche 5 : avertissement « mots sans lecture écrite »

**Fichiers :**
- Modifier : `tools/base/publier.js` (`entreeCatalogue`, ligne 14), `src/enseignant/Classe.jsx` (étape 2), régénérer `public/mots/catalogue.json` avec `node tools/base/publier.js`
- Test : `tests/tools/` (test existant de `entreeCatalogue`, ou nouveau fichier du même dossier), `tests/enseignant/ecrans.test.jsx`

**Interfaces :**
- Produit : chaque entrée du catalogue porte `ecrit: boolean` (`f.etatsEcrit` non vide) et `ecritAVerifier: boolean` (`f.ecritAVerifier === true`) ; dans l'étape 2, quand « Je copie le mot » est choisi, un message `role="status"` : « N mot(s) de cette tâche n'ont pas encore de lecture pour la copie : la voix ne dira rien quand l'élève pose une lettre. Le mot entier sera dit à la fin. » (N > 0 seulement) et, si besoin, « N mot(s) à vérifier : la lecture de leurs lettres est moins sûre. » Aucun blocage de la création.

- [ ] **Étape 1 : écrire les tests qui échouent.** `entreeCatalogue` : fiche avec `etatsEcrit` donne `ecrit: true`, sans donne `false`, `ecritAVerifier` suit le drapeau. Écran : liste de 3 mots dont 1 sans lecture écrite donne le message avec « 1 mot » ; liste complète : aucun message ; entrée audio : aucun message ; création toujours possible.
- [ ] **Étape 2 :** lancer les deux fichiers. Attendu : échec.
- [ ] **Étape 3 :** implémenter, puis `node tools/base/publier.js` (attendu : `catalogue.json` régénéré, 93 entrées sur 271 avec `ecrit: true`).
- [ ] **Étape 4 :** relancer les tests. Attendu : tout passe.

### Tâche 6 : information et vérification finale

**Fichiers :**
- Modifier : `src/app/Pages.jsx` (mode d'emploi, étape de création de tâche : une phrase sur l'entrée « Je copie le mot »)
- Test : `tests/app/pages.test.jsx`

- [ ] **Étape 1 :** écrire le test (la page mode d'emploi mentionne le choix d'entrée dans la création d'une tâche), le voir échouer, ajouter la phrase, le voir passer.
- [ ] **Étape 2 :** `npm test`, `npm run test:sql`, `npm run test:ui`. Attendu : tout vert.
- [ ] **Étape 3 :** `npx vite build`. Attendu : sans erreur.
- [ ] **Étape 4 :** vérifier à l'écran (`phonoactif-mac`) la page mode d'emploi ; l'assistant de tâche est couvert par les tests (connexion requise).
- [ ] **Étape 5 (JF) :** décider de l'application de la migration `20261218010000_phono_entree_taches.sql`, puis des commits (ordre conseillé : entrée écrite, statistiques anonymes, ce plan).

## Hors périmètre
Maternelle ; génération des 7 fichiers audio manquants (étapes 1 et 2 de « Prochaines étapes » du fil conducteur) ; affichage « à vérifier » détaillé par mot côté enseignant ; modification de l'entrée d'une tâche déjà créée.
