# Statistiques anonymes par mot : plan d'implémentation

> **Pour les agents d'exécution :** SOUS-COMPÉTENCE REQUISE : superpowers:subagent-driven-development ou superpowers:executing-plans. Les étapes utilisent des cases `- [ ]`.

**Objectif :** compter, de façon anonyme et par mot, les réussites et les erreurs (classées par type) des classes dont l'enseignant a coché une option, pour orienter les développements de PhonoActif.

**Architecture :** un second flux, séparé du suivi par code élève. Le client classe chaque erreur (fonction pure) et envoie des événements sans identifiant au serveur. Le serveur incrémente des compteurs (aucune ligne individuelle), selon le réglage et le niveau déclarés au niveau de la classe.

**Tech Stack :** React 18 + Vite 5, Supabase (RPC `security definer`), tests `node --test` (cœur, sync, SQL via PGlite) et `vitest` (écrans).

**Spec :** décisions de JF du 2026-12-18 (conversation), reprises ci-dessous. Pas de spec séparée. Fil conducteur : `memory/phonoactif-stats-session-prompt.md`.

## Décisions de JF (2026-12-18)
- Collecte anonyme par mot. Niveau = paramètre important : liste m1-m2, m3, p1, p2, p3, p4, p5-p6, specialise, autre.
- Opt-in par l'enseignant, réglage de **classe** (onglet « Gérer la classe »), avec l'objectif de la collecte expliqué sous la case.
- Seulement les tâches enregistrées (jeton) : le lien rapide n'envoie rien.
- Classification des erreurs en 9 types (voir Tâche 1). Compteurs par mot × niveau × entrée × mois ; seuil d'affichage : 20 essais.
- RGPD : à analyser par JF (DPO) ; le plan produit des brouillons, pas des décisions.

## Points que j'ai dû trancher (à confirmer par JF)
1. **Une erreur par essai raté** : seule la première position fausse (gauche à droite) est classée. Raison : en mode lettres, une lettre en trop décale toutes les positions suivantes, qui seraient comptées fausses à tort (`positionsGraphemes`, `src/jeu/modeA.js:117`). C'est aussi la logique de `prefixeJuste`.
2. **Ordre de priorité inversé par rapport à ma liste du 2026-12-18** : `accent`, `decoupage`, `homophone`, `visuelle`, `son_voisin`, `muette`, `inversion`, `intrus`, `autre`. Raison : la lettre confondue (« d » pour « b », « s » pour « z ») est presque toujours absente du mot ; avec `intrus` en premier, les types 3 à 5 ne se déclencheraient presque jamais. On cherche d'abord un lien avec la lettre attendue, et `intrus` devient le type « sans lien trouvé ».
3. **Plafond d'envoi** : 2000 événements par heure et par tâche (même esprit que les 3000 essais par tâche existants).
4. **Rien ne part pour une classe sans opt-in** : chaque ligne d'essai porte `stats: true|false` au moment du jeu ; le serveur revérifie.

## Contraintes globales
- Tables préfixées `phono_` ; grants explicites ; RLS activé (`CLAUDE.md`). Avant `create table` : `grep -rIn "create table" --include=*.sql --exclude-dir=node_modules .` depuis la racine du workspace.
- Aucune clé dans le frontend. Aucun `console.log` de données d'élève.
- Aucun identifiant dans le flux anonyme : pas de code, clé, session, id, date, carte, classe. La seule donnée de temps est le mois, posé par le serveur.
- Les migrations sont **écrites et testées, jamais appliquées** sans accord de JF (éditeur SQL du tableau de bord).
- Le client reste compatible avec un serveur sans la migration (absence de réglage = désactivé).
- La typologie d'erreurs est un **choix de conception, hors corpus RISS** : à écrire ainsi dans l'app.
- Guidage de champ obligatoire : label, placeholder concret, aide sous le champ (`CLAUDE.md`).
- `npx vite build` doit passer avant tout push. Pas de commit ni de push sans accord de JF. L'arbre de travail contient déjà la feature « entrée écrite » non commitée (`session.js`, `Jeu.jsx`, `envoi.js` partagés) : ajouter les fichiers un par un, jamais `git add -A`.
- Base de tests actuelle : `npm test` et `npm run test:ui` passent, sauf 2 échecs préexistants dans `tests/enseignant/banque-mots.test.jsx`.

## Revue ciblée (cas probables que le cahier ne dit pas)
1. **Opt-in retiré alors que des lignes marquées `stats` attendent sur un appareil.** Le serveur refuse (`stats_non_activees`), n'enregistre rien ; le client abandonne ces lignes. Tests : Tâches 4 et 3.
2. **Serveur sans la migration, ou coupure réseau.** Pas de blocage du jeu ni du suivi nominatif ; les lignes restent en attente. Test : Tâche 3.
3. **Mot atypique** (majuscules, accents, apostrophe, espace, plus de 60 caractères). Normalisé en minuscules, ou écarté côté client sans casser le lot. Test : Tâche 2.
4. **Abandon sans pose** (`pose: null`, révélation sans essai). Compté comme essai raté avec `aide: 'revelation'`, aucune erreur de type. Test : Tâche 2.
5. **Pose de plusieurs lettres** (mode lettres : `ca` pour `ch`). Classée sans exception. Test : Tâche 1.

---

### Tâche 1 : classer une erreur (cœur, fonction pure)

**Fichiers :**
- Créer : `src/core/typesErreurs.js`
- Test : `tests/core/typesErreurs.test.js`

**Interfaces :**
- Consomme : `SON_PAR_DEFAUT` de `src/core/sons.js`. Une position = `{ liaison: 'g=son', pose: string|null, juste: boolean }` (format de `positionsGraphemes`, `src/jeu/modeA.js:117`).
- Produit :
  - `export const TYPES_ERREUR = ['accent','decoupage','homophone','visuelle','son_voisin','muette','inversion','intrus','autre']`
  - `export function premiereErreur(positions): { type: string, attendu: string, pose: string } | null`. `null` si aucune position fausse avec une pose ; `attendu` = graphème de la liaison, `pose` en minuscules.

- [ ] **Étape 1 : écrire le test qui échoue.** Un `test()` par type, avec la valeur exacte attendue. Positions construites par un petit assistant `pos(attendu, son, pose)`.
  - `accent` : pose `e` pour `é` (mot « été ») donne `accent`.
  - `decoupage` : pose `c` pour `ch` (mot « chat ») donne `decoupage`.
  - `homophone` : pose `en` pour `an` ; pose `c` pour `s` (mot « cerise », attendu `s=s`) ; pose `s` pour `z` (mot « rose »).
  - `visuelle` : pose `d` pour `b` (mot « bol »), `q` pour `p`, `n` pour `m`, `u` pour `n`.
  - `son_voisin` : pose `p` pour `b` (mot « bol ») ; pose `on` pour `an` (mot « lent »).
  - `muette` : attendu `t=` (son vide), pose `a` (mot « chat ») donne `muette`.
  - `inversion` : mot `ami`, pose `m` pour `a` ; pose `io` pour `oi` (mêmes lettres, autre ordre).
  - `intrus` : mot `sol`, pose `a` pour `o`.
  - `autre` : pose `ca` pour `ch` (mot « chat » : même longueur, `a` appartient au mot, aucun lien).
  - Priorité : mot « sac », pose `c` pour `s` donne `homophone` (et non `inversion`, bien que `c` soit le graphème d'une autre position).
  - Une erreur par essai : positions `[faux, faux]` renvoie la première seulement ; `[juste, juste]` renvoie `null` ; `[{pose:null,juste:false}]` renvoie `null`.
- [ ] **Étape 2 : lancer `node --test tests/core/typesErreurs.test.js`.** Attendu : échec (module absent).
- [ ] **Étape 3 : implémenter `premiereErreur` dans `src/core/typesErreurs.js`.** Normaliser en minuscules. Lettres du mot = lettres des graphèmes attendus de toutes les positions, sans accents. Tables à exporter et à nommer exactement :
  - `SONS_POSSIBLES` : graphème posé vers sons possibles = `SON_PAR_DEFAUT[g]` plus ces ajouts : `c:['k','s']`, `g:['g','j']`, `s:['s','z']`, `t:['t','s']`, `x:['ks','z','s']`, `e:['schwa','e_ferme','e_ouvert']`, `o:['o_ouvert','o_ferme']`, `eu:['eu_ferme','eu_ouvert']`, `y:['i']`.
  - `PAIRES_SON_VOISIN` : `[p,b] [t,d] [k,g] [f,v] [s,z] [ch,j] [e_ferme,e_ouvert] [o_ferme,o_ouvert] [eu_ferme,eu_ouvert] [an,on] [in,un] [in,an] [u,ou] [u,i]` (symétriques).
  - `PAIRES_VISUELLES` : `[b,d] [p,q] [m,n] [u,n]` (symétriques).
  Règles dans l'ordre : `accent` (même lettre de base que l'attendu, accent différent) ; `decoupage` (attendu de plusieurs lettres, pose = préfixe strict ou lettre unique contenue dans l'attendu) ; `homophone` (son attendu ∈ `SONS_POSSIBLES` de la pose) ; `visuelle` ; `son_voisin` (un son possible de la pose forme une paire avec le son attendu) ; `muette` (son attendu vide) ; `inversion` (pose égale au graphème attendu d'une autre position, ou mêmes lettres que l'attendu dans un autre ordre) ; `intrus` (une lettre de la pose absente des lettres du mot, lettres du mot = celles des graphèmes attendus, sans accents) ; sinon `autre`.
- [ ] **Étape 4 : relancer le test.** Attendu : tout passe.

### Tâche 2 : construire l'événement anonyme (cœur, fonction pure)

**Fichiers :**
- Créer : `src/core/statsAnonymes.js`
- Test : `tests/core/statsAnonymes.test.js`

**Interfaces :**
- Consomme : `premiereErreur` (Tâche 1) ; une ligne d'essai stockée (voir Tâche 5) : `{ id, mot, entree, vitesse, syllabes, tentative, juste, aide, positions, stats, jeton, ... }`.
- Produit :
  - `export function evenementAnonyme(ligne): { mot, entree, vitesse, syllabes, tentative, juste, aide, erreur: { type, attendu, pose } | null } | null`. `null` si la ligne est inexploitable (mot vide ou plus de 60 caractères). `mot` : minuscules, NFC. `tentative` plafonné à 3.
  - `export const CLES_EVENEMENT = ['mot','entree','vitesse','syllabes','tentative','juste','aide','erreur']`

- [ ] **Étape 1 : écrire le test qui échoue.**
  - `Object.keys(evenementAnonyme(ligne))` égale exactement `CLES_EVENEMENT` : **aucun identifiant** (`id`, `session`, `code`, `cle`, `jeton`, `carte`, `pack`, `date` absents), même si la ligne les contient tous.
  - Mot `Pomme` donne `pomme` ; mot de 61 caractères donne `null` ; mot `L'eau` accepté (apostrophe conservée).
  - Essai juste : `erreur` vaut `null`. Essai faux : `erreur` = résultat de `premiereErreur`.
  - Abandon : `positions` avec `pose: null` et `aide: 'revelation'` donne `erreur: null`, `juste: false`.
  - `entree` absente donne `'audio'` ; `tentative: 5` donne `3`.
- [ ] **Étape 2 : lancer le test.** Attendu : échec.
- [ ] **Étape 3 : implémenter `evenementAnonyme` dans `src/core/statsAnonymes.js`.**
- [ ] **Étape 4 : relancer le test.** Attendu : tout passe.

### Tâche 3 : envoi client des événements

**Fichiers :**
- Créer : `src/sync/envoiStats.js`
- Modifier : `src/sync/envoi.js` (exporter `appeler`), `src/app/App.jsx` (`envoyerEnAttente`, vers la ligne 130)
- Test : `tests/sync/envoiStats.test.js` (même style que `tests/sync/envoi.test.js`)

**Interfaces :**
- Consomme : `appeler(supabase, fonction, corps)` de `src/sync/envoi.js` ; `evenementAnonyme` (Tâche 2) ; `stockageEnvoyes({ cle })` existant, avec la clé `'phonoactif-stats-traitees-v1'`.
- Produit : `export async function envoyerStats({ lignes, dejaTraites, token, supabase }): Promise<{ envoyes: number, restants: number, erreur: string|null, ids: string[] }>`. Appelle la RPC `phono_envoyer_stats` avec `{ p_token, p_evenements }`, par paquets de 100. Erreurs : `reseau`, `limite` (`limite_atteinte`), `refuse`. Le message `stats_non_activees`, ou une fonction absente (HTTP 404), compte les lignes comme **traitées** (`ids` les contient, elles ne reviennent pas).

- [ ] **Étape 1 : écrire le test qui échoue** (faux `fetch` injecté via `supabase.fetch`).
  - Corps envoyé : `p_evenements` = tableau d'événements, `p_token` présent, **aucun** `p_code`, `p_cle`, `id` ni `session` dans le corps sérialisé (chercher les sous-chaînes).
  - Seules les lignes avec `stats === true` partent. Une ligne sans `jeton` ne part pas.
  - Réponse `stats_non_activees` : `ids` contient les lignes, `erreur` vaut `null`.
  - Réponse 404 : même comportement. Réseau coupé : `erreur: 'reseau'`, `ids` vide, lignes conservées. `limite_atteinte` : `erreur: 'limite'`, lignes conservées.
  - Un événement `null` (mot inexploitable) est écarté sans faire échouer le lot ; sa ligne compte comme traitée.
- [ ] **Étape 2 : lancer le test.** Attendu : échec.
- [ ] **Étape 3 : implémenter `envoyerStats`**, puis l'appeler dans `envoyerEnAttente` de `src/app/App.jsx` après l'envoi nominatif : lignes groupées par `jeton`, `dejaTraites` = second `stockageEnvoyes`. Le jeu et l'envoi nominatif ne doivent jamais attendre ni échouer à cause de ce flux.
- [ ] **Étape 4 : relancer** `node --test tests/sync/envoiStats.test.js tests/sync/envoi.test.js`. Attendu : tout passe (le test existant sur la liste blanche `versServeur` reste vert : les nouveaux champs ne fuient pas dans le flux nominatif).

### Tâche 4 : migration SQL (écrite, testée, non appliquée)

**Fichiers :**
- Créer : `supabase/migrations/20261218000000_phono_stats_anonymes.sql`
- Test : `tests/sql/stats.test.js` (même banc que `tests/sql/rpc.test.js`)

**Interfaces :**
- Produit (SQL) :
  - `phono_classes.stats_anonymes boolean not null default false` et `phono_classes.niveau_classe text` (valeurs : `m1-m2, m3, p1, p2, p3, p4, p5-p6, specialise, autre`) ; contrainte : `not stats_anonymes or niveau_classe is not null`.
  - Déclencheur `before update` : seul un master peut modifier ces deux colonnes (`phono_is_master(id)`), les autres membres obtiennent une exception.
  - `phono_stats_essais(mois date, niveau text, entree text, vitesse int, syllabes text, mot text, tentative int, juste boolean, aide text, n bigint)` : clé primaire sur toutes les colonnes sauf `n`.
  - `phono_stats_erreurs(mois date, niveau text, entree text, mot text, type text, attendu text, pose text, n bigint)` : même principe.
  - `phono_stats_debit(task_id uuid, heure timestamptz, n int)`, purgée au-delà de 48 h à chaque appel.
  - `phono_envoyer_stats(p_token text, p_evenements jsonb) returns jsonb` (`security definer`) : valide chaque événement avec les mêmes énumérations que la Tâche 2 (types, `entree ∈ {audio,ecrite}`, `vitesse ∈ {100,75,50}`, `syllabes ∈ {non,toujours,aide}`, `tentative 1..3`, `aide ∈ {aucune,ecoute,indice,revelation}`, `mot` ≤ 60, `attendu`/`pose` ≤ 12) ; au plus 200 événements par appel ; plafond 2000 par heure et par tâche (`limite_atteinte`) ; refuse (`stats_non_activees`) si la classe n'a pas activé l'option ; `mois` et `niveau` viennent du serveur (jamais du client) ; incrémente par `insert … on conflict do update`. Retourne `{ recus }`.
  - `phono_lire_tache` : recopie de la dernière définition (`20261129000000_phono_felicitation.sql`) plus `'stats_anonymes'` (booléen de la classe).
  - Vues `phono_stats_essais_vue` et `phono_stats_erreurs_vue` : agrègent mois et contextes par mot × niveau × entrée, et **ne montrent que les groupes d'au moins 20 essais**.
- Droits : les trois tables et les vues en RLS activé, **sans politique**, `revoke all` pour `anon`/`authenticated`, `grant select, insert, update, delete` à `service_role` seulement. `revoke all … from public` puis `grant execute` de `phono_envoyer_stats` à `anon, authenticated, service_role` (comme `phono_envoyer_essais`, `20261114000000_phono_limites_envoi.sql:127`). L'en-tête du fichier porte « NON APPLIQUÉE : accord de JF requis » comme les migrations précédentes.

- [ ] **Étape 1 : vérifier l'absence de conflit de noms** (commande de la section Contraintes globales).
- [ ] **Étape 2 : écrire le test qui échoue.**
  - Classe sans opt-in : `phono_envoyer_stats` lève `stats_non_activees`, aucune ligne dans les tables.
  - Classe avec opt-in et niveau `p2` : deux appels identiques donnent `n = 2` sur une seule ligne ; `niveau` stocké = `p2`, `mois` = premier jour du mois courant.
  - Activer l'option sans niveau est refusé (contrainte). Un membre `invite` ne peut pas modifier `stats_anonymes` ; un master le peut.
  - Un événement avec un champ hors énumération fait échouer **tout** l'appel (`charge_invalide`) sans rien écrire.
  - 201 événements : `charge_invalide`. Plafond horaire dépassé : `limite_atteinte`.
  - `anon` ne peut pas faire `select` sur les trois tables ; `phono_lire_tache` renvoie `stats_anonymes`.
  - Les vues masquent un groupe de 19 essais et montrent un groupe de 20.
  - Aucune colonne des deux tables ne porte `id`, `student`, `session`, `class`, `task` ni `date` précise (lecture de `information_schema.columns`).
- [ ] **Étape 3 : lancer `node --test tests/sql/stats.test.js`.** Attendu : échec.
- [ ] **Étape 4 : écrire la migration.**
- [ ] **Étape 5 : relancer** `node --test tests/sql/`. Attendu : tout passe, anciens tests SQL compris.

### Tâche 5 : brancher le réglage de la tâche au jeu

**Fichiers :**
- Modifier : `src/sync/envoi.js` (`chargerTache`), `src/app/App.jsx` (`setTache`, vers la ligne 123), `src/app/Jeu.jsx` (objet `reglages`, ligne 45), `src/jeu/session.js` (`ligneEssai`, ligne 36)
- Test : `tests/sync/envoi.test.js`, `tests/jeu/session.test.js`

**Interfaces :**
- Consomme : `phono_lire_tache` renvoyant `stats_anonymes`.
- Produit : `chargerTache` renvoie `statsAnonymes: boolean` (`false` si absent) ; `reglages.statsAnonymes`, `reglages.vitesse`, `reglages.syllabes` ; chaque ligne d'essai porte `vitesse`, `syllabes`, `stats` (`reglages.statsAnonymes === true`).

- [ ] **Étape 1 : écrire les tests qui échouent.** `chargerTache` : `stats_anonymes: true` donne `statsAnonymes: true`, champ absent donne `false`. `ligneEssai` : une ligne produite avec `statsAnonymes: true` porte `stats: true`, `vitesse` et `syllabes` ; avec le réglage absent, `stats: false`. Le test existant de `versServeur` doit rester vert (champs non envoyés au flux nominatif).
- [ ] **Étape 2 : lancer** `node --test tests/sync/envoi.test.js tests/jeu/session.test.js`. Attendu : échec.
- [ ] **Étape 3 : implémenter.** Avant d'ajouter `vitesse` et `syllabes` aux `reglages` de `Jeu.jsx`, `grep -rn "reglages.vitesse\|reglages.syllabes" src` pour confirmer qu'aucun autre lecteur n'en change le comportement.
- [ ] **Étape 4 : relancer ces tests et `npm test`.** Attendu : vert, hors échecs préexistants.

### Tâche 6 : réglage de classe côté enseignant

**Fichiers :**
- Modifier : `src/enseignant/api.js` (`lister`, nouvelle fonction), `src/enseignant/Classe.jsx` (onglet `classe`, ligne 484)
- Test : `tests/enseignant/api.test.js`, `tests/enseignant/ecrans.test.jsx` (`fauxClient` : ajouter les deux colonnes si besoin)

**Interfaces :**
- Produit :
  - `export const NIVEAUX_CLASSE: [valeur, libellé][]` : `m1-m2 « M1-M2 »`, `m3 « M3 »`, `p1…p4`, `p5-p6 « P5-P6 »`, `specialise « Enseignement spécialisé »`, `autre « Autre ou classe multiniveau »`.
  - `export async function changerStatsClasse(client, classId, { actif, niveau }): Promise<void>` : refuse (`Error`) si `actif` sans niveau valide.
  - `lister` renvoie aussi `statsAnonymes` et `niveauClasse` (lecture avec `phono_classes(*)` : absence des colonnes = `false` et `null`).

- [ ] **Étape 1 : écrire les tests qui échouent.** `changerStatsClasse` : appelle `update` sur `phono_classes` avec `stats_anonymes` et `niveau_classe` ; lève une erreur si `actif` sans niveau ; désactiver n'exige pas de niveau. Écran : la case est visible seulement pour le master ; cocher sans niveau affiche « Choisir le niveau de la classe avant d'activer. » et n'appelle pas le client ; cocher avec `p2` appelle `changerStatsClasse`.
- [ ] **Étape 2 : lancer** `node --test tests/enseignant/api.test.js` et `npx vitest run tests/enseignant/ecrans.test.jsx`. Attendu : échec.
- [ ] **Étape 3 : implémenter.** Dans le panneau `classe`, nouvelle section « Statistiques anonymes (facultatif) » :
  - Label de la case : « Contribuer aux statistiques anonymes de PhonoActif ».
  - Label du select : « Niveau de la classe » ; placeholder : « Choisir un niveau, par exemple P2 ».
  - Aide sous la case : « Les erreurs et réussites de ta classe sont comptées par mot et par type d'erreur, sans code élève, sans nom, sans classe, sans date précise. Elles servent à repérer les mots difficiles et les confusions fréquentes, pour améliorer les packs et les aides. Tu peux décocher à tout moment ; ce qui a déjà été envoyé ne peut plus être retiré, car rien ne le relie à ta classe. »
  - Aide sous le niveau : « Le niveau permet de comparer des classes comparables. Choisis « Autre » si ta classe mélange plusieurs niveaux. »
  - Un `<details>` « Ce qui est compté, ce qui ne l'est pas » : compté = mot, entrée (audio ou écrite), vitesse, syllabes, numéro de tentative (1 à 3), juste ou faux, aide demandée, type de la première erreur avec la lettre attendue et la lettre posée, niveau, mois ; pas compté = code, nom, classe, session, date précise, tout lien avec un élève. Mention : « Types d'erreur : choix de conception, hors corpus RISS. »
  - Police 16 px minimum, comme le reste de l'onglet.
- [ ] **Étape 4 : relancer les tests.** Attendu : vert, hors les 2 échecs préexistants de `banque-mots.test.jsx`.

### Tâche 7 : information publique et brouillons de conformité

**Fichiers :**
- Modifier : `src/app/Pages.jsx` (page « Gestion des données », vers la ligne 165), `docs/information-representants-legaux-brouillon.md`
- Créer : `docs/aipd-legere-stats-anonymes-brouillon.md`
- Test : `tests/app/pages.test.jsx`

- [ ] **Étape 1 : écrire le test qui échoue.** La page « Gestion des données » contient une section « Statistiques anonymes » qui dit : option désactivée par défaut, choisie par l'enseignant, sans identifiant, hors lien rapide. La ligne « pas de mesure d'audience » reste, précisée : « aucune mesure de visites ».
- [ ] **Étape 2 : lancer** `npx vitest run tests/app/pages.test.jsx`. Attendu : échec.
- [ ] **Étape 3 : modifier `Pages.jsx`.** Section courte, FALC : ce qui est compté, ce qui ne l'est pas, qui décide, ce qui est irréversible une fois envoyé.
- [ ] **Étape 4 : rédiger les brouillons** (cases `[À DÉCIDER]`, jamais de décision à la place de JF) : un paragraphe pour le courrier aux représentants ; une AIPD légère : finalité, données, critères d'anonymisation (individualisation, recoupement, inférence), risque résiduel d'une cellule à 1 essai, zone grise de la transmission (adresse IP et heure traversent le serveur), durée, personnes concernées (mineurs), mesures. Section « Registre » (D8) : lignes à ajouter.
- [ ] **Étape 5 : relancer le test.** Attendu : vert.

### Tâche 8 : vérification finale

- [ ] **Étape 1 :** `npm test`, `npm run test:sql`, `npm run test:ui`. Attendu : vert, hors les 2 échecs préexistants.
- [ ] **Étape 2 :** `npx vite build`. Attendu : sans erreur.
- [ ] **Étape 3 :** vérifier à l'écran (`.claude/launch.json`, entrée `phonoactif-mac`) : onglet « Gérer la classe » avec un faux client ; page « Gestion des données ». Le test de génération IA ne s'applique pas (aucune route `/api`).
- [ ] **Étape 4 (JF) :** consulter dans le tableau de bord Supabase la durée de conservation des journaux d'API (adresse IP) et la reporter dans l'AIPD.
- [ ] **Étape 5 (JF) :** décider de l'application de la migration, puis des commits. Ordre conseillé : d'abord l'entrée écrite (fichiers partagés), ensuite cette feature.

## Hors périmètre (YAGNI)
Tableau de bord de lecture pour les enseignants ; statistiques du lien rapide ; script de rapport (lecture par l'éditeur SQL, via les vues) ; reclassement automatique d'anciennes données.
