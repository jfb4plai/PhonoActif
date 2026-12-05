/* Interface de la page de revue (DOM). Les fonctions de logique.js sont copiées juste avant ce script. */
(function () {
  'use strict';
  var D = JSON.parse(document.getElementById('donnees').textContent);
  var CLE = 'phonoactif-revue-v1';
  var $ = function (id) { return document.getElementById(id); };
  var stockageOk = true;
  function lireStockage(cle) { try { return window.localStorage.getItem(cle); } catch (e) { stockageOk = false; return null; } }
  function ecrireStockage(cle, valeur) { try { window.localStorage.setItem(cle, valeur); } catch (e) { stockageOk = false; } }

  var memo = { decisions: {}, brouillons: {}, auteur: '' };
  try { var brut = lireStockage(CLE); if (brut) { var lu = JSON.parse(brut); memo.decisions = lu.decisions || {}; memo.brouillons = lu.brouillons || {}; memo.auteur = lu.auteur || ''; } } catch (e) { /* mémoire illisible : on repart de zéro */ }
  function sauver() {
    ecrireStockage(CLE, JSON.stringify(memo));
    $('stockage').textContent = stockageOk
      ? 'Mes décisions et mon brouillon sont conservés dans ce navigateur.'
      : 'Attention : ce navigateur refuse la sauvegarde automatique. Exporter souvent mes corrections.';
  }

  var items = D.items, liste = [], pos = 0, item = null, etat = [], grOk = true, jeton = 0;

  function aujourdhui() { return new Date().toISOString().slice(0, 10); }
  function categorie(r) { return r.split(' : ')[0]; }

  function remplirFiltre() {
    var vus = {}, sel = $('filtre');
    items.forEach(function (i) { i.raisons.forEach(function (r) { vus[categorie(r)] = true; }); });
    Object.keys(vus).forEach(function (c) { var o = document.createElement('option'); o.value = c; o.textContent = c; sel.appendChild(o); });
  }

  function filtrer() {
    var f = $('filtre').value, masquer = $('masquer').checked;
    liste = items.filter(function (i) {
      var okFiltre = !f || i.raisons.some(function (r) { return categorie(r) === f; });
      return okFiltre && !(masquer && memo.decisions[i.mot]);
    });
    if (pos >= liste.length) pos = Math.max(0, liste.length - 1);
  }

  function composantsDe(cubes) {
    var ids = [];
    cubes.forEach(function (c) { c.parties.forEach(function (p) { if (p !== null) ids.push(p); }); });
    return ids;
  }

  function jouer(ids) {
    var mon = ++jeton, msg = $('msgSon');
    msg.textContent = '';
    return ids.reduce(function (suite, id) {
      return suite.then(function () {
        if (mon !== jeton) return null;
        return new Promise(function (fini) {
          var a = new Audio(D.dossierSons + encodeURIComponent(id) + D.extension);
          a.onended = fini;
          a.onerror = function () { msg.textContent += ' Son absent : ' + id + '.'; fini(); };
          var p = a.play();
          if (p && p.catch) p.catch(function () { msg.textContent += ' Lecture impossible : ' + id + '.'; fini(); });
        });
      });
    }, Promise.resolve());
  }

  function sauverBrouillon() {
    memo.brouillons[item.mot] = { etat: etat, graphemes: $('graphemes').value, raison: $('raison').value };
    sauver();
  }

  function option(valeur, texte, select) { var o = document.createElement('option'); o.value = valeur; o.textContent = texte; select.appendChild(o); }

  function creerSelect(ci, pi) {
    var cube = etat[ci], s = document.createElement('select');
    s.setAttribute('aria-label', 'Son ' + (pi + 1) + ' du graphème ' + cube.g);
    option('__', '— choisir —', s);
    if (pi === 0) option('', 'muet (pas de son)', s);
    D.sons.forEach(function (id) { option(id, id, s); });
    s.value = cube.parties.length === 0 ? '' : (cube.parties[pi] === null ? '__' : cube.parties[pi]);
    s.onchange = function () {
      var v = s.value;
      if (pi === 0 && v === '') cube.parties = [];
      else if (cube.parties.length === 0) cube.parties = [v === '__' ? null : v];
      else cube.parties[pi] = v === '__' ? null : v;
      sauverBrouillon(); rendreCubes(); majBoutons();
    };
    return s;
  }

  function bouton(texte, action, etiquette) {
    var b = document.createElement('button');
    b.type = 'button'; b.textContent = texte; b.className = 'discret';
    if (etiquette) b.setAttribute('aria-label', etiquette);
    b.onclick = action;
    return b;
  }

  function rendreCubes() {
    var zone = $('cubes');
    zone.textContent = '';
    etat.forEach(function (cube, ci) {
      var d = document.createElement('div'); d.className = 'cube';
      var g = document.createElement('span'); g.className = 'g'; g.textContent = cube.g === ' ' ? '␣' : cube.g;
      d.appendChild(g);
      var n = Math.max(1, cube.parties.length);
      for (var pi = 0; pi < n; pi++) d.appendChild(creerSelect(ci, pi));
      d.appendChild(bouton('▶', function () { jouer(composantsDe([cube])); }, 'Écouter le graphème ' + cube.g));
      if (cube.parties.length >= 1 && cube.parties.length < 3) d.appendChild(bouton('+ son', function () { cube.parties.push(null); sauverBrouillon(); rendreCubes(); majBoutons(); }, 'Ajouter un son au graphème ' + cube.g));
      if (cube.parties.length > 1) d.appendChild(bouton('− son', function () { cube.parties.pop(); sauverBrouillon(); rendreCubes(); majBoutons(); }, 'Retirer un son au graphème ' + cube.g));
      zone.appendChild(d);
    });
  }

  function majBoutons() {
    var auteur = $('auteur').value, raison = $('raison').value;
    var tel = identiqueAItem(etat, item, D.composes) && grOk;
    var peutValider = tel && auteur.trim() !== '';
    var peutCorr = !tel && peutCorriger({ etat: etat, graphemesOk: grOk, auteur: auteur, raison: raison });
    $('valider').disabled = !peutValider;
    $('corriger').disabled = !peutCorr;
    var m = '';
    if (auteur.trim() === '') m = 'Renseigner l’auteur pour pouvoir enregistrer.';
    else if (!grOk) m = 'Corriger les graphèmes : ils doivent redonner le mot.';
    else if (!resolu(etat)) m = 'Choisir un son pour chaque graphème.';
    else if (tel) m = 'Rien n’a changé : valider tel quel, ou changer un son.';
    else if (!peutCorr) m = 'Écrire la raison de la correction.';
    else m = 'Prêt : enregistrer ma correction.';
    $('aideBoutons').textContent = m;
  }

  function afficher() {
    var fiche = $('fiche');
    if (items.length === 0) { fiche.hidden = true; $('vide').hidden = false; return; }
    $('vide').hidden = true;
    if (liste.length === 0) {
      fiche.hidden = true;
      $('compteur').textContent = 'Tous les mots de ce filtre sont décidés (' + Object.keys(memo.decisions).length + ' sur ' + items.length + ').';
      return;
    }
    fiche.hidden = false;
    item = liste[pos];
    $('mot').textContent = item.mot;
    var ul = $('raisons'); ul.textContent = '';
    item.raisons.forEach(function (r) { var li = document.createElement('li'); li.textContent = r; ul.appendChild(li); });
    var b = memo.brouillons[item.mot];
    if (b) { etat = b.etat; $('graphemes').value = b.graphemes; $('raison').value = b.raison; }
    else { etat = etatDepuisItem(item, D.composes); $('graphemes').value = ecrireGraphemes(item.cubes); $('raison').value = ''; }
    grOk = lireGraphemes(item.mot, $('graphemes').value).ok;
    $('msgGraphemes').textContent = '';
    $('msgSon').textContent = '';
    $('msg').textContent = '';
    $('compteur').textContent = 'Mot ' + (pos + 1) + ' sur ' + liste.length + ' · décidés : ' + Object.keys(memo.decisions).length + ' sur ' + items.length;
    rendreCubes();
    majBoutons();
  }

  function decider(statut) {
    var c = construireCorrection({ mot: item.mot, etat: etat, statut: statut, auteur: $('auteur').value, date: aujourdhui(), raison: $('raison').value });
    memo.decisions[item.mot] = c;
    delete memo.brouillons[item.mot];
    sauver();
    var mot = item.mot;
    filtrer(); afficher();
    $('msg').textContent = 'Enregistré : ' + mot + ' (' + (statut === 'valide' ? 'validé tel quel' : 'corrigé') + ').';
  }

  function exporter() {
    var corrections = Object.keys(memo.decisions).map(function (m) { return memo.decisions[m]; });
    if (corrections.length === 0) { $('msg').textContent = 'Rien à exporter : aucune décision enregistrée.'; return; }
    var blob = new Blob([JSON.stringify(corrections, null, 1)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'corrections-' + aujourdhui() + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    $('msg').textContent = corrections.length + ' correction(s) exportée(s) dans ' + a.download + '.';
  }

  $('auteur').value = memo.auteur;
  $('auteur').oninput = function () { memo.auteur = $('auteur').value; sauver(); if (item) majBoutons(); };
  $('filtre').onchange = function () { pos = 0; filtrer(); afficher(); };
  $('masquer').onchange = function () { pos = 0; filtrer(); afficher(); };
  $('graphemes').oninput = function () {
    var r = lireGraphemes(item.mot, $('graphemes').value);
    grOk = r.ok; $('msgGraphemes').textContent = r.message;
    if (r.ok) { etat = etatDepuisGraphemes(r.graphemes, etat); rendreCubes(); }
    sauverBrouillon(); majBoutons();
  };
  $('raison').oninput = function () { sauverBrouillon(); majBoutons(); };
  $('ecouter').onclick = function () { jouer(composantsDe(etat)); };
  $('valider').onclick = function () { decider('valide'); };
  $('corriger').onclick = function () { decider('corrige'); };
  $('passer').onclick = function () { if (pos < liste.length - 1) pos++; afficher(); };
  $('precedent').onclick = function () { if (pos > 0) pos--; afficher(); };
  $('exporter').onclick = exporter;

  remplirFiltre();
  filtrer();
  sauver();
  afficher();
})();
