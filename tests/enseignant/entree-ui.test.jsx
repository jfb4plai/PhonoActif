import React from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../../src/app/App.jsx';
import { fauxClient } from './fauxClient.js';

afterEach(cleanup);

const USER = { id: 'u-master', email: 'jf@ecole.be' };
function avecAuth(client, { session = null } = {}) {
  let ecouteur = null;
  client.auth = {
    getSession: async () => ({ data: { session } }),
    onAuthStateChange: cb => { ecouteur = cb; return { data: { subscription: { unsubscribe() {} } } }; },
    signInWithPassword: async () => { ecouteur && ecouteur('SIGNED_IN', { user: USER }); return { error: null }; },
    resetPasswordForEmail: vi.fn(async () => ({ error: null })), signOut: vi.fn(async () => {})
  };
  return client;
}
const mot = (id, cubes, plus = {}) => ({ id, mot: id, ipa: id, nbSyllabes: 1, cubes, sons: cubes, image: true, phrase: true, syllabes: false, audio: `audio/${id}.mp3`, packs: [], ...plus });
const CATALOGUE = [mot('chat', ['ch', 'a', 't'], { ecrit: true }), mot('lune', ['l', 'u', 'n', 'e'], { ecrit: true }), mot('femme', ['f', 'e', 'mm', 'e'], { ecrit: false, ecritAVerifier: false }), mot('papa', ['p', 'a', 'p', 'a'], { ecrit: true, ecritAVerifier: true })];
const MODELES = [
  { id: 'complet', titre: 'Liste complète', mots: ['chat', 'lune'] },
  { id: 'incomplet', titre: 'Liste avec un mot sans lecture', mots: ['chat', 'femme'] },
  { id: 'averifier', titre: 'Liste avec un mot à vérifier', mots: ['chat', 'papa'] },
  { id: 'mat', titre: 'Liste maternelle', niveau: 'maternelle', mots: ['chat'] }
];
const classeTables = { phono_classes: [{ id: 'c1', name: '3P A' }], phono_class_members: [{ class_id: 'c1', user_id: USER.id, role: 'master' }] };

async function ouvrirAssistant() {
  const client = avecAuth(fauxClient({ tables: classeTables }), { session: { user: USER } });
  render(<App deps={{ hash: '#/enseignant', enseignant: { client, base: 'https://x.test/', packs: [], catalogue: CATALOGUE, modeles: MODELES } }} />);
  await userEvent.click(await screen.findByRole('button', { name: '3P A' }));
  await userEvent.click(await screen.findByRole('tab', { name: 'Tâches' }));
  await userEvent.click(await screen.findByRole('button', { name: '+ Nouvelle tâche' }));
  return client;
}
const versReglages = async titre => {
  await userEvent.click(await screen.findByLabelText(new RegExp(titre)));
  await userEvent.click(screen.getByRole('button', { name: 'Suivant →' }));
};

describe('entrée dans le mot (assistant de tâche)', () => {
  it('étape 2 primaire : audio par défaut, durée visible seulement avec « Je copie le mot », valeurs enregistrées', async () => {
    const client = await ouvrirAssistant();
    await versReglages('Liste complète');
    expect(screen.getByRole('radio', { name: /J’entends le mot/ })).toBeChecked();
    expect(screen.queryByLabelText('Mot visible pendant la copie')).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: /Je copie le mot/ }));
    const duree = screen.getByLabelText('Mot visible pendant la copie');
    expect(duree.value).toBe('0');
    await userEvent.selectOptions(duree, '3');
    await userEvent.click(screen.getByRole('button', { name: 'Suivant →' }));
    expect(screen.getAllByText(/entrée : copie du mot · mot visible 3 s par lettre/).length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: /^Créer la tâche/ }));
    await waitFor(() => expect(client.tables.phono_tasks).toHaveLength(1));
    expect(client.tables.phono_tasks[0]).toMatchObject({ entree: 'ecrite', copie: 3 });
  });

  it('audio laissé par défaut : aucune colonne entrée envoyée', async () => {
    const client = await ouvrirAssistant();
    await versReglages('Liste complète');
    await userEvent.click(screen.getByRole('button', { name: 'Suivant →' }));
    await userEvent.click(screen.getByRole('button', { name: /^Créer la tâche/ }));
    await waitFor(() => expect(client.tables.phono_tasks).toHaveLength(1));
    expect('entree' in client.tables.phono_tasks[0]).toBe(false);
  });

  it('maternelle : pas de choix d’entrée', async () => {
    await ouvrirAssistant();
    await userEvent.click(await screen.findByRole('radio', { name: /Maternelle/ }));
    await versReglages('Liste maternelle');
    expect(screen.queryByText('Comment l’élève entre dans le mot ?')).toBeNull();
  });

  it('changer de niveau remet l’entrée à audio et la durée à 0', async () => {
    await ouvrirAssistant();
    await versReglages('Liste complète');
    await userEvent.click(screen.getByRole('radio', { name: /Je copie le mot/ }));
    await userEvent.click(screen.getByRole('button', { name: '← Retour' }));
    await userEvent.click(await screen.findByRole('radio', { name: /Maternelle/ }));
    await userEvent.click(screen.getByRole('radio', { name: /Primaire/ }));
    await versReglages('Liste complète');
    expect(screen.getByRole('radio', { name: /J’entends le mot/ })).toBeChecked();
  });

  it('avertissement : mots sans lecture écrite et mots à vérifier, seulement avec « Je copie le mot », sans blocage', async () => {
    const client = await ouvrirAssistant();
    await versReglages('Liste avec un mot sans lecture');
    expect(screen.queryByText(/pas encore de lecture pour la copie/)).toBeNull(); // audio : rien à signaler
    await userEvent.click(screen.getByRole('radio', { name: /Je copie le mot/ }));
    expect(screen.getByText(/1 mot de cette tâche n’a pas encore de lecture pour la copie/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Suivant →' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Suivant →' }));
    await userEvent.click(screen.getByRole('button', { name: /^Créer la tâche/ }));
    await waitFor(() => expect(client.tables.phono_tasks).toHaveLength(1));
  });

  it('liste complète : aucun avertissement ; mot à vérifier : message dédié', async () => {
    await ouvrirAssistant();
    await versReglages('Liste complète');
    await userEvent.click(screen.getByRole('radio', { name: /Je copie le mot/ }));
    expect(screen.queryByText(/pas encore de lecture pour la copie|à vérifier/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: '← Retour' }));
    await userEvent.click(await screen.findByLabelText(/Liste complète/)); // décoche
    await versReglages('Liste avec un mot à vérifier');
    await userEvent.click(screen.getByRole('radio', { name: /Je copie le mot/ }));
    expect(screen.getByText(/1 mot à vérifier/)).toBeInTheDocument();
  });
});
