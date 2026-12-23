import React from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../../src/app/App.jsx';
import { fauxClient } from './fauxClient.js';

afterEach(cleanup);

const USER = { id: 'u-master', email: 'jf@ecole.be' };
const tache = (plus = {}) => ({ id: 't1', class_id: 'c1', token: 'a'.repeat(24), pack: 'Liste', mode_mot: 'sans', habillage: 'album', nb_intrus: 3, exiger_accents: false, syllabes: 'toujours', vitesse: 100, vitesse_verrou: false, consignes: 'auto', mots: ['chat'], listes_noms: 'Ma liste', revoked: false, created_at: '2026-12-23T10:00:00Z', ...plus });

async function ouvrirTaches(t) {
  const client = fauxClient({ tables: { phono_classes: [{ id: 'c1', name: '3P A' }], phono_class_members: [{ class_id: 'c1', user_id: USER.id, role: 'master' }], phono_tasks: [t] } });
  client.auth = { getSession: async () => ({ data: { session: { user: USER } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signOut: vi.fn(async () => {}) };
  render(<App deps={{ hash: '#/enseignant', enseignant: { client, base: 'https://x.test/', packs: [], catalogue: [], modeles: [] } }} />);
  await userEvent.click(await screen.findByRole('button', { name: '3P A' }));
  await userEvent.click(await screen.findByRole('tab', { name: 'Tâches' }));
  return client;
}
const modifier = async () => userEvent.click(await screen.findByRole('button', { name: 'Modifier les réglages' }));
const enregistrer = () => userEvent.click(screen.getByRole('button', { name: 'Enregistrer les réglages' }));

describe('modifier les réglages d’une tâche', () => {
  it('prérempli ; enregistre le changement sans toucher au lien ni aux mots', async () => {
    const client = await ouvrirTaches(tache());
    await modifier();
    expect(screen.getByLabelText('Nombre de cubes en trop').value).toBe('3');
    expect(screen.queryByRole('button', { name: 'Suivant →' })).toBeNull();
    await userEvent.click(screen.getByLabelText(/Cartes de consignes/));
    await enregistrer();
    await waitFor(() => expect(client.tables.phono_tasks[0].cartes_consignes).toBe(true));
    expect(client.tables.phono_tasks[0]).toEqual({ ...tache(), cartes_consignes: true });
    expect(await screen.findByText(/· cartes de consignes/)).toBeTruthy();
  });

  it('décocher les cartes les retire ; annuler ne change rien', async () => {
    const client = await ouvrirTaches(tache({ cartes_consignes: true }));
    await modifier();
    await userEvent.click(screen.getByLabelText(/Cartes de consignes/));
    await userEvent.click(screen.getByRole('button', { name: /Annuler/ }));
    expect(client.tables.phono_tasks[0].cartes_consignes).toBe(true);
    await modifier();
    expect(screen.getByLabelText(/Cartes de consignes/)).toBeChecked();
    await userEvent.click(screen.getByLabelText(/Cartes de consignes/));
    await enregistrer();
    await waitFor(() => expect(client.tables.phono_tasks[0].cartes_consignes).toBe(false));
  });

  it('avertit que la difficulté change la comparaison des résultats', async () => {
    await ouvrirTaches(tache());
    await modifier();
    expect(screen.getByText(/ne se comparent pas directement/)).toBeTruthy();
  });

  it('maternelle : vitesse et félicitation seulement', async () => {
    const client = await ouvrirTaches(tache({ niveau: 'maternelle', serie_graine: 5, serie_nb: 8 }));
    await modifier();
    expect(screen.queryByLabelText('Nombre de mots de la série')).toBeNull();
    expect(screen.queryByRole('group', { name: /Comment les enfants répondent/ })).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText('Page de félicitation'), 'carte');
    await enregistrer();
    await waitFor(() => expect(client.tables.phono_tasks[0].felicitation).toBe('carte'));
    expect(client.tables.phono_tasks[0].serie_graine).toBe(5);
  });

  it('tâche révoquée : pas de bouton', async () => {
    await ouvrirTaches(tache({ revoked: true }));
    await screen.findByText(/révoquée/);
    expect(screen.queryByRole('button', { name: 'Modifier les réglages' })).toBeNull();
  });

  it('retour à « J’entends le mot » : la durée de copie est remise à zéro (contrainte de la base)', async () => {
    const client = await ouvrirTaches(tache({ entree: 'ecrite', copie: 3 }));
    await modifier();
    await userEvent.click(screen.getByRole('radio', { name: /J’entends le mot/ }));
    await enregistrer();
    await waitFor(() => expect(client.tables.phono_tasks[0].entree).toBe('audio'));
    expect(client.tables.phono_tasks[0].copie).toBe(0);
  });
});
