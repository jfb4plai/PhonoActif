// Son -> IPA envoyé à la synthèse vocale (balise phoneme, alphabet ipa). Valeurs validées à l'oreille avec Charline le 2026-11-12.
const T = '\u0303'; // tilde combinant des nasales
export const SON_VERS_IPA = {
  a: 'a', an: 'ɑ' + T, b: 'b', ch: 'ʃ', d: 'd', e_ferme: 'e', e_ouvert: 'ɛ', schwa: 'ə', eu_ferme: 'ø', eu_ouvert: 'œ', f: 'f',
  g: '\u0261', gn: 'ɲ', i: 'i', in: 'ɛ' + T, j: 'ʒ', k: 'k', ks: 'ks', l: 'l', m: 'm', n: 'n', o_ferme: 'o', o_ouvert: 'ɔ',
  oi: 'wa', on: 'ɔ' + T, ou: 'u', p: 'p', r: 'ʁ', s: 's', t: 't', u: 'y', ui: 'ɥi', un: 'œ' + T, v: 'v', w: 'w', z: 'z', yod: 'j'
};

// Règle voix (Virginie, lot 3, 2026-11-28) : Charline rend un o ouvert pour /ko/, /so/, /to/ écrits avec o fermé ; écrits avec ɔ, elle le perd.
// Portée testée : chaîne de DEUX sons exactement (k, s ou t + o ouvert). f, v, ʒ, ʁ, m, p gardent ɔ ; tor, kor, pol aussi (les deux écritures sont bonnes).
const O_OUVERT_ECRIT_O = new Set(['k', 's', 't']);
export function ipaDeSons(sons) {
  if (sons.length === 2 && sons[1] === 'o_ouvert' && O_OUVERT_ECRIT_O.has(sons[0])) return SON_VERS_IPA[sons[0]] + 'o';
  return sons.map(s => SON_VERS_IPA[s]).join('');
}

// Lettre w ou groupe wh joué SEUL (premier état de wapiti, western, whisky) : le /w/ seul s'entendait « ou » (écoute de JF, 2026-11-30).
// Décision de JF : /wœ/ (« eu » ouvert, candidat B2), comme dans TracActif. Le groupe « ou » de oui et jouet (son w) garde /w/ : il se prononce « ou ».
// Dans une suite de sons (kiwi, wapiti entier), le /w/ reste /w/. Wagon : le lexique donne v, rien à faire ici.
export const IPA_W_LETTRE_SEUL = 'wœ';
export function ipaDeCubes(cubes, sons) {
  if (cubes.length === 1 && /^w/i.test(cubes[0].g) && cubes[0].son === 'w') return IPA_W_LETTRE_SEUL;
  return ipaDeSons(sons);
}
