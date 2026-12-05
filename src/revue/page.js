import { readFileSync } from 'node:fs';
import { SONS_COMPOSES } from '../core/index.js';

const lire = nom => readFileSync(new URL(nom, import.meta.url), 'utf8');
// logique.js est un module ES : dans la page elle devient du code ordinaire (sans « export »).
const logique = lire('./logique.js').replace(/^export\s+/gm, '');
const interfaceJs = lire('./interface.js');
const protege = js => js.replace(/<\/script/gi, '<\\/script');

const CSS = `
:root { --teal: #0f6e56; --orange: #f97316; --fond: #faf9f7; --texte: #1f2933; --bord: #b8c2cc; }
* { box-sizing: border-box; }
body { font-family: Arial, Helvetica, sans-serif; font-size: 18px; line-height: 1.5; color: var(--texte); background: var(--fond); margin: 0; }
header { background: var(--teal); color: #fff; padding: 12px 16px; }
header h1 { font-size: 24px; margin: 0; }
main { max-width: 900px; margin: 0 auto; padding: 16px; }
section { background: #fff; border: 1px solid var(--bord); border-radius: 10px; padding: 16px; margin-bottom: 16px; }
label { display: block; font-weight: bold; margin: 12px 0 4px; }
input[type=text], textarea, select { font-family: inherit; font-size: 18px; padding: 8px; border: 2px solid var(--bord); border-radius: 6px; width: 100%; background: #fff; color: var(--texte); }
textarea { min-height: 72px; }
.aide { font-size: 16px; color: #3d4852; margin: 4px 0 8px; }
.ligne { display: flex; flex-wrap: wrap; gap: 12px; align-items: end; }
.ligne > div { flex: 1 1 220px; }
.case label { display: inline; font-weight: normal; }
.case input { width: auto; margin-right: 8px; }
#mot { font-size: 36px; margin: 0 0 4px; }
#raisons { margin: 0 0 8px; padding-left: 22px; color: #8a3b00; font-weight: bold; }
.cube { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; border: 2px solid var(--bord); border-radius: 8px; padding: 8px; margin: 8px 0; }
.cube .g { font-size: 24px; font-weight: bold; min-width: 64px; }
.cube select { width: auto; min-width: 190px; }
button { font-family: inherit; font-size: 18px; min-height: 48px; padding: 8px 16px; border-radius: 8px; border: 2px solid var(--teal); background: #fff; color: var(--teal); cursor: pointer; }
button.principal { background: var(--teal); color: #fff; }
button.discret { min-height: 44px; padding: 4px 12px; }
button:disabled { border-color: #9aa5b1; color: #6b7280; background: #eef0f2; cursor: not-allowed; }
button:focus, input:focus, select:focus, textarea:focus { outline: 3px solid var(--orange); outline-offset: 2px; }
.actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 12px; }
#msg, #msgSon, #msgGraphemes, #aideBoutons { margin: 8px 0 0; min-height: 24px; }
#msgGraphemes { color: #a40000; font-weight: bold; }
`;

export function construirePageRevue({ items, sons, dossierSons, extension, date }) {
  const donnees = JSON.stringify({ items, sons, composes: SONS_COMPOSES, dossierSons, extension, date }).replace(/</g, '\\u003c');
  const vide = items.length === 0;
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Revue des sons</title>
<style>${CSS}</style>
</head>
<body>
<header><h1>Revue des sons</h1></header>
<main>
<section aria-label="Réglages de la revue">
  <p id="compteur" aria-live="polite"></p>
  <div class="ligne">
    <div>
      <label for="auteur">Auteur</label>
      <input type="text" id="auteur" placeholder="JF" autocomplete="off">
      <p class="aide">Mon nom ou mes initiales : ils sont inscrits sur chaque correction.</p>
    </div>
    <div>
      <label for="filtre">Raison à revoir</label>
      <select id="filtre"><option value="">Toutes les raisons</option></select>
      <p class="aide">Les mots les plus fréquents en P1 passent en premier.</p>
    </div>
  </div>
  <p class="case"><input type="checkbox" id="masquer" checked><label for="masquer">Masquer les mots déjà décidés</label></p>
</section>
<p id="vide" ${vide ? '' : 'hidden'}>Aucun mot à revoir.</p>
<section id="fiche" aria-label="Mot à revoir" ${vide ? 'hidden' : ''}>
  <h2 id="mot"></h2>
  <ul id="raisons"></ul>
  <label for="graphemes">Graphèmes</label>
  <input type="text" id="graphemes" placeholder="s.o.l.eil" autocomplete="off">
  <p class="aide">Mettre un point entre les graphèmes. Mis bout à bout, ils doivent redonner le mot.</p>
  <p id="msgGraphemes" aria-live="polite"></p>
  <div id="cubes"></div>
  <div class="actions"><button type="button" id="ecouter">Écouter le mot</button></div>
  <p id="msgSon" aria-live="polite"></p>
  <label for="raison">Raison de la correction</label>
  <textarea id="raison" placeholder="« eil » se prononce comme dans « soleil »"></textarea>
  <p class="aide">Obligatoire quand je change un son ou un découpage. Elle sera lue plus tard par moi ou par un collègue.</p>
  <div class="actions">
    <button type="button" id="valider" class="principal">Valider tel quel</button>
    <button type="button" id="corriger" class="principal">Enregistrer ma correction</button>
    <button type="button" id="precedent">Précédent</button>
    <button type="button" id="passer">Passer</button>
  </div>
  <p id="aideBoutons" aria-live="polite"></p>
  <p id="msg" aria-live="polite"></p>
</section>
<section aria-label="Export">
  <div class="actions"><button type="button" id="exporter">Exporter mes corrections</button></div>
  <p class="aide">Le fichier téléchargé se fusionne ensuite avec la commande « importer_corrections ».</p>
  <p id="stockage" class="aide"></p>
</section>
</main>
<script type="application/json" id="donnees">${donnees}</script>
<script>
${protege(logique)}
${protege(interfaceJs)}
</script>
</body>
</html>
`;
}
