/* Réglage de tâche « felicitation » : 'page' (défaut : écran de félicitation après le son de la lettre et le mot, maternelle) ou 'carte' (la fête reste sur la carte).
   Décision de JF 2026-11-29. phono_lire_tache renvoie aussi `felicitation`. Ajout compatible : sans cette migration, le code n'envoie `felicitation` que pour 'carte',
   lit les tâches avec select('*') et traite l'absence comme « page » ; créer une tâche avec « carte » échoue alors avec un message clair.
   NON APPLIQUÉE : accord de JF requis avant exécution (éditeur SQL du tableau de bord, projet RetroActif). Table déjà existante : aucun GRANT à ajouter. */
alter table public.phono_tasks add column if not exists felicitation text not null default 'page';
alter table public.phono_tasks drop constraint if exists phono_tasks_felicitation_valeurs;
alter table public.phono_tasks add constraint phono_tasks_felicitation_valeurs check (felicitation in ('page', 'carte'));

create or replace function public.phono_lire_tache(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  t public.phono_tasks%rowtype;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{24}$' then
    raise exception 'tache_inconnue';
  end if;
  select * into t from public.phono_tasks where token = p_token and not revoked;
  if not found then
    raise exception 'tache_inconnue';
  end if;
  return jsonb_build_object(
    'pack', t.pack,
    'mode_mot', t.mode_mot,
    'habillage', t.habillage,
    'nb_intrus', t.nb_intrus,
    'exiger_accents', t.exiger_accents,
    'syllabes', t.syllabes,
    'vitesse', t.vitesse,
    'vitesse_verrou', t.vitesse_verrou,
    'mots', to_jsonb(t.mots),
    'consignes', t.consignes,
    'niveau', t.niveau,
    'felicitation', t.felicitation
  );
end;
$$;
