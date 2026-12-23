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

describe('cartes de consignes (assistant de tâche)', () => {
  it('étape 2 primaire : case décochée par défaut ; cochée, la tâche est créée avec les cartes', async () => {
    const client = await ouvrirAssistant();
    await versReglages('Liste complète');
    const boite = screen.getByLabelText(/Cartes de consignes/);
    expect(boite).not.toBeChecked();
    expect(boite.closest('details')).toBeNull(); // visible sans ouvrir un volet
    await userEvent.click(boite);
    await userEvent.click(screen.getByRole('button', { name: 'Suivant →' }));
    await userEvent.click(screen.getByRole('button', { name: /^Créer la tâche/ }));
    await waitFor(() => expect(client.tables.phono_tasks).toHaveLength(1));
    expect(client.tables.phono_tasks[0].cartes_consignes).toBe(true);
  });

  it('maternelle : pas de case', async () => {
    await ouvrirAssistant();
    await userEvent.click(await screen.findByRole('radio', { name: /Maternelle/ }));
    await versReglages('Liste maternelle');
    expect(screen.queryByLabelText(/Cartes de consignes/)).toBeNull();
  });

  it('lien rapide : la case est visible sans ouvrir un volet', async () => {
    render(<App deps={{ hash: '#/lien?pack=p1-20-images&mode=sans&habillage=album' }} />);
    const boite = await screen.findByLabelText(/Cartes de consignes/);
    expect(boite.closest('details')).toBeNull();
  });
});
