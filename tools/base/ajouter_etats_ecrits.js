// Ajoute l'entrée écrite aux fiches de la base : `etatsEcrit`, un état par lettre lu comme un mot complet (« mais » dit /mɛ/, même si le mot visé est « maison »).
// Usage : node tools/base/ajouter_etats_ecrits.js [--pack <id>] [--ecrire] [--tout]
//  - sans --ecrire : rapport seulement (combien de fichiers audio nouveaux, quels mots à vérifier) ; écrit la liste à générer, ne touche pas aux fiches ;
//  - --ecrire : ajoute `etatsEcrit` aux fiches dont TOUS les fichiers audio sont déjà dans data/base/assets/audio (sinon le jeu jouerait des fichiers absents) ;
//  - --tout (avec --ecrire) : ajoute à toutes les fiches, à n'utiliser qu'une fois l'audio généré ;
//  - --pack <id> : seulement les mots de ce pack de data/base/packs.json (ex. pack-progressif-p1).
// Aucun appel réseau, aucun choix de mot par IA. Génération audio (clé Azure, lancée par JF) : voir les commandes affichées.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chargerLexique } from '../../src/node/chargerLexique.js';
import { chargerCorrections } from '../../src/node/corrections.js';
import { etatsEcritsDeCarte } from '../../src/core/index.js';

const racine = fileURLToPath(new URL('../..', import.meta.url));
const base = path.join(racine, 'data', 'base');
const lire = async f => JSON.parse(await readFile(f, 'utf8'));
const ecrire = (f, d) => writeFile(f, JSON.stringify(d, null, 1) + '\n', 'utf8');
const arg = nom => { const i = process.argv.indexOf(nom); return i >= 0 ? process.argv[i + 1] : null; };

const fiches = await lire(path.join(base, 'fiches.json'));
const idPack = arg('--pack');
let ids = null;
if (idPack) {
  const pack = (await lire(path.join(base, 'packs.json'))).find(p => p.id === idPack);
  if (!pack) { console.error(`Pack « ${idPack} » absent de data/base/packs.json.`); process.exit(2); }
  ids = new Set(pack.mots);
}
const lexique = await chargerLexique(path.join(racine, 'data', 'lexique.json'));
const { corrections } = await chargerCorrections(path.join(racine, 'data', 'corrections.json'));
const present = f => existsSync(path.join(base, 'assets', f.replace(/^audio\//, 'audio/')));

const distincts = new Map(), aVerifier = [], sansSon = [], reportes = [];
let traitees = 0, ajoutees = 0;
for (const f of fiches) {
  if (ids && !ids.has(f.id)) continue;
  const r = etatsEcritsDeCarte(f.mot, lexique, corrections);
  if (!r) { sansSon.push(f.mot); delete f.etatsEcrit; delete f.ecritAVerifier; continue; }
  traitees++;
  r.fichiers.forEach(x => { if (!distincts.has(x.fichier)) distincts.set(x.fichier, x); });
  if (r.aVerifier) aVerifier.push(f.mot);
  const tousLa = r.etatsEcrit.every(e => !e.fichier || present(e.fichier));
  if (process.argv.includes('--ecrire') && (tousLa || process.argv.includes('--tout'))) {
    f.etatsEcrit = r.etatsEcrit;
    if (r.aVerifier) f.ecritAVerifier = true; else delete f.ecritAVerifier;
    ajoutees++;
  } else if (!tousLa) reportes.push(f.mot);
}
const absents = [...distincts.values()].filter(x => !present(`audio/${x.fichier}.mp3`));
const nom = `entree-ecrite${idPack ? '-' + idPack : ''}`;
const dossier = path.join(racine, 'data', 'packs-atelier', nom);
await mkdir(dossier, { recursive: true });
await ecrire(path.join(dossier, 'a-generer.json'), { nom, fichiersDistincts: [...distincts.values()] });
if (process.argv.includes('--ecrire')) await ecrire(path.join(base, 'fiches.json'), fiches);

console.log(`${traitees} mots traités${idPack ? ` (pack ${idPack})` : ''} ; ${distincts.size} fichiers audio distincts pour l'entrée écrite, dont ${absents.length} absents de la base.`);
if (sansSon.length) console.log(`Sans entrée écrite (un état a un son inconnu du moteur) : ${sansSon.join(', ')}`);
console.log(`À vérifier (lecture par règles instable, ou mot dont les sons des lettres ne mènent pas au mot final) : ${aVerifier.length}${aVerifier.length ? ' : ' + aVerifier.join(', ') : ''}`);
if (process.argv.includes('--ecrire')) console.log(`etatsEcrit ajouté à ${ajoutees} fiches ; reportées (audio manquant) : ${reportes.length}${reportes.length ? ' : ' + reportes.join(', ') : ''}.`);
if (absents.length) console.log(`Liste écrite : ${path.join(dossier, 'a-generer.json')}\nSuite (clé Azure, par JF) : python -I essai-tts-ipa/generer-bibliotheque.py pack ${nom}\n  puis copier les .mp3 dans data/base/assets/audio/, relancer avec --ecrire, puis : node tools/base/publier.js`);
