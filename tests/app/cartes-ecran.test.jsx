import { readFileSync } from 'node:fs';
import React from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, waitFor, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { stockageMemoire } from '../../src/jeu/essais.js';
import App from '../../src/app/App.jsx';
import { cartesPour } from '../../src/app/cartesConsignes.js';

afterEach(cleanup);

const MANIFEST = {
  nom: 'essai-a', mode: 'lettres',
  cartes: [{
    id: 'chat', mot: 'chat', lettres: ['c', 'h', 'a', 't'],
    cubes: [{ g: 'ch', son: 'ch' }, { g: 'a', son: 'a' }, { g: 't', son: '' }],
    etats: ['c', 'ch', 'cha', 'chat'].map(l => ({ lettres: l, fichier: `audio/${l}.mp3` }))
  }]
};

function monter(plusHash, manquants = []) {
  const jouerFichier = vi.fn(async url => ({ manquants: manquants.includes(url) ? [url] : [] }));
  const deps = { fetch: async () => ({ ok: true, status: 200, json: async () => MANIFEST }), stockage: stockageMemoire(), jouerSons: vi.fn(async () => ({ manquants: [] })), jouerFichier,
    jouerSerie: vi.fn(async () => ({ manquants: [] })), rng: () => 0.5, maintenant: () => '2026-11-21T10:00:00.000Z', hash: `#/jeu?pack=essai-a&mode=sans&intrus=0&digraphes=0${plusHash}`, base: '/' };
  const user = userEvent.setup();
  render(<App deps={deps} />);
  return { user, jouerFichier };
}
async function commencer(user) {
  await user.type(screen.getByLabelText(/Code de l.élève/), 'E07');
  await user.click(screen.getByRole('button', { name: 'Commencer' }));
  await screen.findByRole('group', { name: 'Mot à construire' });
}
const lettre = (user, l) => user.click(screen.getAllByRole('button', { name: l }).find(b => !b.disabled && b.className.includes('cube')));
const urls = f => f.mock.calls.map(c => c[0]);

const groupe = () => screen.queryByRole('group', { name: 'Consigne en images' });
const images = () => (groupe() ? within(groupe()).queryAllByRole('img').map(i => i.getAttribute('alt')) : []);
const verifier = user => user.click(screen.getByRole('button', { name: 'Vérifier' }));

describe('cartes de consignes à l’écran', () => {
  it('au départ : écouter puis poser ; une lettre posée les retire ; la mention IA les accompagne', async () => {
    const { user } = monter('&cartes=1');
    await commencer(user);
    await waitFor(() => expect(images()).toEqual(['Écouter', 'Poser les lettres']));
    expect(screen.getAllByText(/Image créée par une IA\./)).toHaveLength(1);
    await lettre(user, 'c');
    expect(groupe()).toBeNull();
    expect(screen.queryByText(/Image créée par une IA\./)).toBeNull();
  });

  it('les cartes sont dans le cadre, avec la consigne écrite ; rien n’est ajouté au-dessus', async () => {
    const { user } = monter('&cartes=1');
    await commencer(user);
    const cadre = document.querySelector('.carte-jeu');
    expect(cadre.contains(groupe())).toBe(true);
    // La phrase écrite reste visible, sous les cartes.
    expect(cadre.classList.contains('avec-cartes')).toBe(true);
    expect(cadre.querySelector('.bandeau-cartes ~ .image-absente').textContent).toContain('Écouter le mot');
    const css = readFileSync('src/app/jeu.css', 'utf8');
    expect(css).not.toMatch(/image-absente[^{}]*\{[^}]*(display:\s*none|visibility:\s*hidden)/);
    expect(css).toMatch(/\.carte-jeu\.avec-cartes\s*\{[^}]*flex-direction:\s*column/);
    await lettre(user, 'c');
    expect(document.querySelector('.bandeau-cartes')).toBeNull();
    expect(cadre.querySelector('.image-absente').textContent).toContain('Écouter le mot');
  });

  it('sans réglage : aucune place réservée', async () => {
    const { user } = monter('');
    await commencer(user);
    expect(document.querySelector('.bandeau-cartes')).toBeNull();
  });

  it('vérifier sans rien poser : compléter puis vérifier', async () => {
    const { user } = monter('&cartes=1');
    await commencer(user);
    await verifier(user);
    expect(images()).toEqual(['Compléter', 'Vérifier']);
  });

  it('mot faux : les cartes sont celles de la phrase réellement dite', async () => {
    const { user, jouerFichier } = monter('&cartes=1&consignes=voix');
    await commencer(user);
    for (const l of ['c', 'a', 'h', 't']) await lettre(user, l);
    await verifier(user);
    const dite = urls(jouerFichier).map(u => /consignes\/(faux(_\d)?)\.mp3/.exec(u)).filter(Boolean).at(-1)[1];
    expect(images()).toEqual(cartesPour(dite, {}).map(c => c.verbe));
    expect(images().length).toBeGreaterThan(0);
  });

  it('après les aides, mot révélé : regarder', async () => {
    const { user } = monter('&cartes=1');
    await commencer(user);
    for (let i = 0; i < 5 && !screen.queryByText(/Voici le mot/); i++) await user.click(screen.getByRole('button', { name: 'Besoin d’aide ?' }));
    expect(images()).toEqual(['Regarder']);
  });

  it('entrée écrite : regarder puis poser', async () => {
    const { user } = monter('&entree=ecrite&cartes=1');
    await commencer(user);
    await waitFor(() => expect(images()).toEqual(['Regarder', 'Poser les lettres']));
  });

  it('sans réglage : jamais de cartes', async () => {
    const { user } = monter('');
    await commencer(user);
    await verifier(user);
    expect(groupe()).toBeNull();
  });

  it('voix coupée : les cartes restent, sans « Réécouter » ni son de consigne', async () => {
    const { user, jouerFichier } = monter('&cartes=1&consignes=non');
    await commencer(user);
    await verifier(user);
    expect(images()).toEqual(['Compléter', 'Vérifier']);
    expect(screen.queryByRole('button', { name: 'Réécouter' })).toBeNull();
    expect(urls(jouerFichier).some(u => u.includes('/consignes/'))).toBe(false);
  });

  it('voix coupée : après une erreur, toujours la même carte', async () => {
    const { user } = monter('&cartes=1&consignes=non');
    await commencer(user);
    for (const l of ['c', 'a', 'h', 't']) await lettre(user, l);
    await verifier(user);
    expect(images()).toEqual(['Recommencer']); // rng 0.5 tirerait « faux_2 » avec la voix
  });

  it('« Réécouter » après une erreur : la phrase est redite, puis le mot suit toujours', async () => {
    const { user, jouerFichier } = monter('&cartes=1&consignes=voix');
    await commencer(user);
    for (const l of ['c', 'a', 'h', 't']) await lettre(user, l);
    await verifier(user);
    const avant = urls(jouerFichier).length;
    await user.click(screen.getByRole('button', { name: 'Réécouter' }));
    await waitFor(() => {
      const apres = urls(jouerFichier).slice(avant);
      expect(apres[0]).toMatch(/consignes\/faux/);
      expect(apres.at(-1)).toBe('/packs/essai-a/audio/chat.mp3');
    }, { timeout: 3000 });
  });

  it('une image qui n’a pas chargé est redemandée à la consigne suivante', async () => {
    const { user } = monter('&cartes=1');
    await commencer(user);
    await verifier(user);
    fireEvent.error(within(groupe()).getByRole('img', { name: 'Compléter' }));
    expect(images()).toEqual(['Vérifier']);
    await lettre(user, 'c');
    await verifier(user);
    expect(images()).toEqual(['Compléter', 'Vérifier']);
  });

  it('voix active : « Réécouter » redit la consigne montrée', async () => {
    const { user, jouerFichier } = monter('&cartes=1&consignes=voix');
    await commencer(user);
    await waitFor(() => expect(urls(jouerFichier)).toContain('/consignes/debut.mp3'));
    const avant = urls(jouerFichier).length;
    await user.click(screen.getByRole('button', { name: 'Réécouter' }));
    expect(urls(jouerFichier).slice(avant)).toEqual(['/consignes/debut.mp3']);
  });

  it('une image qui ne charge pas disparaît, les autres et les lettres restent', async () => {
    const { user } = monter('&cartes=1');
    await commencer(user);
    fireEvent.error(within(groupe()).getByRole('img', { name: 'Écouter' }));
    expect(images()).toEqual(['Poser les lettres']);
    await lettre(user, 'c');
    expect(screen.getByRole('button', { name: 'Retirer c' })).toBeEnabled();
  });
});
