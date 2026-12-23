# Cartes de consignes : plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sur l'écran élève, montrer en cartes photo la consigne que la voix donne, quand l'enseignant active « Cartes de consignes ».

**Architecture:** Une table consigne -> cartes (`src/app/cartesConsignes.js`), un bandeau (`src/app/BandeauCartes.jsx`), et `Jeu.jsx` qui retient la dernière consigne. Le réglage `cartes` suit le chemin de `entree` : adresse, tâche enregistrée, serveur.

**Tech Stack:** React 18, Vite 5, node:test (logique), Vitest (interface), Supabase (PGlite pour les tests SQL).

**Spec:** `docs/superpowers/specs/2026-12-23-cartes-consignes-design.md`

## Global Constraints

- Libellé exact : « Cartes de consignes ». Désactivé par défaut. Les anciens liens et tâches ne changent pas.
- Adresse : `cartes=1` seulement quand c'est activé. Colonne : `phono_tasks.cartes_consignes boolean not null default false`. Objet tâche : `cartes: true`.
- Maternelle : option masquée, jamais envoyée.
- Images dans `public/cartes/`, 480 px, originaux de `tla-consignes/` intacts.
- Aucune affirmation de recherche dans l'app.
- Migration appliquée par JF avant la mise en ligne du code. Aucun `push` sans accord ; `npx vite build` avant tout push.
- Commits : fichiers nommés un par un (`git add <chemins>`). `.gitignore`, `data/base/fiches.json` et les fichiers non suivis existants ne sont pas à nous. Commit seulement avec l'accord de JF.
- Base mesurée le 2026-12-23 : node 572/573 (0 échec), vitest 237/237.

## Review Focus

- Une image manque ou ne charge pas : pas d'icône cassée, le jeu continue (tâche 3).
- `consignes=non` avec `cartes=1` : cartes visibles, aucun son, pas de « Réécouter » (tâche 3).
- Serveur sans la colonne, ou tâche ancienne : cartes coupées, création sans l'option inchangée (tâche 2).
- Tâche de maternelle avec l'option restée cochée : rien envoyé, rien dans le lien (tâche 2).
- Petit écran : le bandeau ne doit pas pousser les lettres sous le pli (tâche 4, à l'œil).

---

### Task 1: Cartes et table des consignes

**Files:**
- Create: `public/cartes/{ecouter,regarder,poser,recommencer,completer,verifier}.jpg`, `src/app/cartesConsignes.js`, `tests/app/cartes-consignes.test.js`

**Interfaces:**
- Produces: `CARTES: { [id]: { fichier: string, verbe: string } }` ; `cartesPour(consigne: string|null, { ecrite: boolean }): Array<{ id, fichier, verbe }>` ; `urlCarte(base, fichier): string`.

- [ ] **Step 1: Créer la carte « poser les lettres » avec JF** — méthode TLA : un enfant de la série pose une lettre mobile dans une case ; contrôler la cohérence (mains, cases, lettres lisibles) ; montrer la planche ; attendre « J'approuve ». Image retenue dans `tla-consignes/serie-photo/verbes/`, puis `python3 -I index.py && python3 -I tag.py`. Les tâches 2 et 3 n'attendent pas cette image.
- [ ] **Step 2: Écrire le test**

```js
const ids = (c, o) => cartesPour(c, o).map(x => x.id);
test('table', () => {
  assert.deepEqual(ids('debut', { ecrite: false }), ['ecouter', 'poser']);
  assert.deepEqual(ids('debut', { ecrite: true }), ['regarder', 'poser']);
  assert.deepEqual(ids('faux', {}), ['recommencer']);
  assert.deepEqual(ids('faux_2', {}), ['ecouter']);
  assert.deepEqual(ids('faux_3', {}), ['regarder']);
  assert.deepEqual(ids('incomplet', {}), ['completer', 'verifier']);
  assert.deepEqual(ids('revelation', {}), ['regarder']);
  for (const c of ['juste', 'juste_2', 'fin', 'b_aide', 'inconnue', null]) assert.deepEqual(ids(c, {}), []);
});
test('chaque carte a son image', () => {
  for (const c of Object.values(CARTES)) assert.ok(existsSync(new URL(`../../public/cartes/${c.fichier}`, import.meta.url)), c.fichier);
});
```

- [ ] **Step 3:** `node --test tests/app/cartes-consignes.test.js` — attendu : échec (module absent).
- [ ] **Step 4:** Écrire `cartesConsignes.js` (verbes : « Écouter », « Regarder », « Poser les lettres », « Recommencer », « Compléter », « Vérifier » ; `urlCarte` sur le modèle de `urlConsigne`).
- [ ] **Step 5:** Copier et réduire depuis `../tla-consignes/serie-photo/verbes/` : `sips -s format jpeg -Z 480 <source> --out public/cartes/<nom>.jpg` avec 001, 002, 042, 044 (recommencer), 028 (completer), et la carte du step 1.
- [ ] **Step 6:** Rejouer le test — attendu : 2 réussis.

### Task 2: Réglage « cartes » (adresse, tâche, serveur, formulaires)

**Files:**
- Modify: `src/app/route.js`, `src/app/niveau.js` (`MASQUEES_MATERNELLE`), `src/app/Accueil.jsx` (après « Consignes vocales »), `src/app/App.jsx:125`, `src/sync/envoi.js` (`chargerTache`), `src/enseignant/api.js` (`creerTache`, `listerTaches`, `resumeTache`), `src/enseignant/Classe.jsx` (`PAS_DE_TACHE`, après `ens-consignes`)
- Create: `supabase/migrations/20261223000000_phono_cartes_consignes.sql`
- Test: `tests/app/route.test.js`, `tests/enseignant/cartes-api.test.js`, `tests/sql/cartes.test.js`, `tests/sync/envoi.test.js`

**Interfaces:**
- Produces: `tache.cartes === true` sur l'écran élève, quelle que soit l'origine ; `optionVisible(tache, 'cartes')`.

- [ ] **Step 1: Tests**
  - route : `ecrireAdresse(base, 'jeu', { ...TACHE, cartes: true })` contient `cartes=1` et `lireAdresse` rend `cartes: true` ; sans `cartes`, ou avec `niveau: 'maternelle'`, l'adresse ne contient pas `cartes` ; `cartes=0` et `cartes=x` ignorés.
  - api (modèle `entree-api.test.js`) : `cartes: true` envoie `cartes_consignes: true` ; absent, `false` ou maternelle n'envoient pas la clé ; `listerTaches` rend `cartes: false` sans colonne ; `resumeTache` contient « cartes de consignes » ; erreur serveur `column "cartes_consignes" … does not exist` -> message contenant « Les cartes de consignes ne sont pas encore activées sur le serveur ».
  - SQL (modèle `entree.test.js`) : tâche sans réglage -> `phono_lire_tache(...).cartes_consignes === false` ; insérée à `true` -> `true` ; les clés `entree`, `copie`, `consignes`, `stats_anonymes` sont toujours là.
  - envoi : réponse avec `cartes_consignes: true` -> `cartes: true` ; absente -> pas de clé `cartes`.
- [ ] **Step 2:** `npm test && npm run test:sql` — attendu : les nouveaux tests échouent.
- [ ] **Step 3: Migration** — en-tête « NON APPLIQUÉE : accord de JF requis ; à appliquer avant le push », `add column if not exists`, puis `create or replace function public.phono_lire_tache` recopiée de `20261218010000_phono_entree_taches.sql` avec `'cartes_consignes', t.cartes_consignes` en plus. Pas de GRANT (table existante).
- [ ] **Step 4: Code** — suivre `entree` dans chaque fichier. `App.jsx` : `cartes: t.cartes === true` (le serveur fait foi). Formulaires : case à cocher (`id="cartes"` et `id="ens-cartes"`), visible seulement en primaire, avec ce texte d'aide : « Pour les élèves qui ne lisent pas encore, ou qui perdent la consigne : des photos montrent l'action à faire, au moment où la consigne est donnée. Exemple : au départ, « écouter » puis « poser les lettres ». Sans la voix, les photos s'affichent quand même. Ces cartes n'ont pas encore été essayées avec des élèves. »
- [ ] **Step 5:** `npm test && npm run test:sql && npx vitest run` — attendu : 0 échec.

### Task 3: Bandeau sur l'écran élève

**Files:**
- Create: `src/app/BandeauCartes.jsx`, `tests/app/cartes-ecran.test.jsx` (modèle : `tests/app/consignes.test.jsx`)
- Modify: `src/app/Jeu.jsx`, `src/app/jeu.css`, `src/app/Pages.jsx` (mode d'emploi)

**Interfaces:**
- Consumes: `cartesPour`, `urlCarte` (tâche 1) ; `tache.cartes` (tâche 2).
- Produces: `<BandeauCartes cartes={[…]} base={base} onReecouter={fn|null} />` ; région `role="group"` nommée « Consigne en images » ; `alt` = verbe ; bouton « Réécouter » absent si `onReecouter` est nul ; rien du tout si `cartes` est vide.

- [ ] **Step 1: Tests** (les `alt` du groupe, dans l'ordre)
  - `&cartes=1` : départ -> « Écouter », « Poser les lettres » ; une lettre posée -> groupe absent.
  - Vérifier sans rien poser -> « Compléter », « Vérifier ».
  - Mot faux -> les cartes correspondent à la variante `faux*` réellement jouée (`rng: () => 0.5`).
  - `&entree=ecrite&cartes=1` : départ -> « Regarder », « Poser les lettres ».
  - Sans `cartes` : jamais de groupe.
  - `&cartes=1&consignes=non` : cartes présentes, pas de « Réécouter », aucune URL `/consignes/`.
  - `&cartes=1&consignes=voix` : « Réécouter » rejoue `/consignes/debut.mp3`.
  - `fireEvent.error` sur une image : elle disparaît, les autres restent, les lettres restent cliquables.
- [ ] **Step 2:** `npx vitest run tests/app/cartes-ecran.test.jsx` — attendu : échec.
- [ ] **Step 3: Code** — dans `Jeu`, un état `consigne` : posé à `'debut'` à la première carte, et à chaque `jouerConsigne` de `faux*`, `incomplet`, `revelation` (indépendamment de la voix ; appeler `varianteDe` une seule fois). Remis à `null` quand une lettre est posée ou retirée, « Tout effacer », changement de carte. Bandeau placé au-dessus de `.carte-jeu`. Quand il montre des cartes, la mention devient « Image créée par une IA. » (déjà affichée sinon selon l'image du mot ; jamais en double).
- [ ] **Step 4: Style** — images carrées, 88 px (64 px sous 600 px de large), en ligne, sans texte ; bouton « Réécouter » avec l'icône haut-parleur, 44 px minimum.
- [ ] **Step 5:** Ajouter au mode d'emploi (`Pages.jsx`) deux phrases sur le réglage, mêmes faits que l'aide de la tâche 2.
- [ ] **Step 6:** `npm test && npx vitest run && npx vite build` — attendu : 0 échec, build réussi.

### Task 4: Contrôle à l'écran

- [ ] **Step 1:** Lancer `phonoactif-mac` (`preview_start`), ouvrir un pack en `#/jeu?…&cartes=1&consignes=voix`.
- [ ] **Step 2:** Vérifier les quatre moments (départ, incomplet, faux, aide jusqu'à la révélation), en commandes complètes et épurées, à 1280 px, 768 px et 375 px : lettres visibles sans défiler à 768 px ; console sans erreur. Montrer les captures à JF.
- [ ] **Step 3:** Noter dans `memory/phonoactif-session-prompt.md` : réglage, migration à appliquer, rien poussé, rien essayé avec des élèves.
