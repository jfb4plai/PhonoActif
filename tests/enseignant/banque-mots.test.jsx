import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BanqueMots from '../../src/enseignant/BanqueMots.jsx';

afterEach(cleanup);
const E = (id, mot) => ({ id, mot, nbSyllabes: 1, cubes: [mot], image: false, phrase: false, audio: `${id}.mp3` });
const CAT = [E('papa', 'papa'), E('chat', 'chat')];
const MOD = [{ id: 'm1', titre: 'Sons simples', mots: ['papa', 'chat', 'inconnu'] }];

describe('Banque de mots', () => {
  it('consultation seule : pas de case à cocher, écoute possible, modèles listés', async () => {
    const joues = [];
    render(<BanqueMots catalogue={CAT} modeles={MOD} jouer={u => joues.push(u)} base="https://x.test/" />);
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    await userEvent.click(screen.getByLabelText('Écouter chat'));
    expect(joues).toEqual(['https://x.test/mots/chat.mp3']);
    expect(screen.getByText('Sons simples')).toBeTruthy();
    expect(screen.getByText('papa · chat')).toBeTruthy(); // mot absent du catalogue ignoré
  });
  it('non connecté : bouton « Se connecter »', async () => {
    let appele = false;
    render(<BanqueMots catalogue={CAT} onSeConnecter={() => { appele = true; }} />);
    await userEvent.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(appele).toBe(true);
  });
});
