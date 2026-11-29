# Page de félicitation autonome (maternelle) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (exécution native dans la session, JF a dit « construis-le » le 2026-11-29). Cases à cocher = suivi.

**Goal:** après une bonne lettre en maternelle, un écran dédié (image, lettre, étoiles, Bravo, Suivant) remplace la carte ; réglable par l'enseignant.

**Architecture:** réglage `felicitation` ('page' | 'carte', défaut 'page' en maternelle) porté par l'adresse, la tâche enregistrée (colonne `phono_tasks.felicitation`, migration NON appliquée par Claude) et lu dans `Initiale.jsx`. Composant `PageFelicitation.jsx` réutilise les styles de `fete.css`.

**Tech Stack:** React 18, Vitest + Testing Library (tests/app), node:test (tests/core, tests/sql), Supabase.

**Spec:** docs/superpowers/specs/2026-11-29-page-felicitation-maternelle-design.md

## Global Constraints
- Maternelle seulement ; primaire inchangé.
- Aucun nouvel audio ; « Bravo » = variantes `juste*.mp3` existantes (`direBravo`).
- Texte élève à l'infinitif ; police ≥ 16 px ; animations coupées si `prefers-reduced-motion`.
- Migration SQL écrite mais NON appliquée ; sans elle, créer une tâche avec `felicitation=carte` échoue avec un message clair, tout le reste marche.
- `npx vite build` et `node --test "tests/**/*.test.js"` puis `npx vitest run` verts avant push ; pas de `git add .`.

## Review Focus
- Réglage `carte` : comportement actuel strictement inchangé (test).
- Geste de l'élève pendant la lecture : la page s'affiche, la séquence est coupée (test).
- Serveur sans la colonne (avant migration) : lecture de tâche = `page` (test envoi.js).
- Dernière carte : « Suivant » de la page mène au bilan comme avant (test).
- Valeur inconnue dans l'adresse (`felicitation=xyz`) : ignorée = défaut (test route).

### Task 1: Réglage dans l'adresse
**Files:** Modify `src/app/route.js`, `src/app/niveau.js`; Test `tests/app/route.test.js`
**Interfaces:** Produces `VALEURS_FELICITATION = ['page','carte']`, `tache.felicitation`, `pageFelicitation(tache): boolean` (niveau.js ; vrai si maternelle et `felicitation !== 'carte'`).
- [ ] Test : `felicitation=carte` lu ; `xyz` ignoré ; `ecrireAdresse` écrit `felicitation=carte` seulement en maternelle ; `pageFelicitation` défaut vrai en maternelle, faux en primaire.
- [ ] Implémenter dans `tacheDepuisRequete`, `ecrireAdresse`, `niveau.js`. Lien « tableau » (ligne jeton+graine) : ajouter `&felicitation=carte` si carte.
- [ ] Lancer les tests ; commit.

### Task 2: Composant et intégration dans Initiale
**Files:** Create `src/app/PageFelicitation.jsx`; Modify `src/app/Initiale.jsx`, `src/app/fete.css`; Test `tests/app/initiale.test.jsx`
**Interfaces:** Produces `PageFelicitation({ image, alt, lettre, fete, onEcouter, onSuivant })` (focus sur « Suivant », `aria-live="polite"`).
- [ ] Tests : (a) réglage page : après la bonne lettre, la voix joue lettre puis mot, puis un `region` « Bravo » avec image, lettre et bouton « Suivant » apparaît, la carte et les choix disparaissent ; (b) « Suivant » de la page passe à la carte suivante ; (c) `felicitation=carte` : fête sur la carte comme avant ; (d) geste « Écouter » pendant la lecture affiche la page ; (e) dernière carte : « Suivant » mène au bilan.
- [ ] Implémenter : `Initiale.jsx` rend `<PageFelicitation>` quand `statut==='juste' && celebre && pageFelicitation(tache)` ; le bouton « Suivant » de la carte reste désactivé tant que la page n'est pas affichée (réglage page seulement).
- [ ] CSS : grande image, grande lettre, étoiles réutilisées, `prefers-reduced-motion`.
- [ ] Tests ; commit.

### Task 3: Réglage enseignant et tâche enregistrée
**Files:** Modify `src/enseignant/Classe.jsx`, `src/enseignant/api.js`, `src/sync/envoi.js`, `src/app/App.jsx`, `src/app/Accueil.jsx`; Create `supabase/migrations/20261129000000_phono_felicitation.sql`; Test `tests/enseignant/*`, `tests/app/tache-maternelle.test.jsx`, `tests/sql/rpc.test.js`
**Interfaces:** Consumes Task 1. Produces colonne `felicitation text not null default 'page' check in ('page','carte')`, RPC `phono_lire_tache` renvoie `felicitation`, `chargerTache` renvoie `felicitation` ('carte' seulement si reçu).
- [ ] Migration (copie de la fonction de 20261124000000 + clé `felicitation`), NON appliquée ; ajouter `tache.felicitation` à `PAS_DE_TACHE` ; create : envoyer `felicitation: 'carte'` seulement si carte, erreur claire si colonne absente ; lecture : `t.felicitation === 'carte' ? 'carte' : 'page'` ; `resumeTache` : « sans page de félicitation ».
- [ ] UI : select « Page de félicitation » (Classe.jsx étape réglages, maternelle seulement) et dans l'accueil de test, avec texte d'aide (portée et impact).
- [ ] Tests : serveur sans `felicitation` = page ; avec 'carte' = fête sur la carte ; test SQL (pg en mémoire) défaut 'page', 'xyz' refusé, la lecture le rend.
- [ ] Tests ; commit.

### Task 4: Documentation et suivi
**Files:** Modify `src/app/Pages.jsx` (ligne 106 : phrase sur la page), `tools/logigramme_interactif.py` (journal), docs retours ; mémoire.
- [ ] Citer la ligne de code avant d'écrire la phrase ; régénérer le logigramme ; build, tests, push ; migration à appliquer par JF indiquée en première ligne du rapport.
