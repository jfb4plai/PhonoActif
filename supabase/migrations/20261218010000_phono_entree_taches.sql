/* Réglage de tâche « entrée » (décision de JF 2026-12-18) : 'audio' (défaut : la voix dit le mot) ou 'ecrite' (l'élève copie le mot) ; « copie » = secondes de
   visibilité du mot par lettre (0 = toujours visible ; 5, 3 ou 2), seulement avec l'entrée écrite. Réservé au primaire (la maternelle n'a pas ce choix côté interface).
   phono_lire_tache renvoie aussi `entree` et `copie`. Ajout compatible : sans cette migration, le code n'envoie `entree` que pour une tâche écrite,
   lit les tâches avec select('*') et traite l'absence comme « audio » ; créer une tâche écrite échoue alors avec un message clair.
   APPLIQUÉE le 2026-12-18 par JF (éditeur SQL du tableau de bord, projet RetroActif). Table déjà existante : aucun GRANT à ajouter. */
alter table public.phono_tasks add column if not exists entree text not null default 'audio';
alter table public.phono_tasks add column if not exists copie int not null default 0;
alter table public.phono_tasks drop constraint if exists phono_tasks_entree_valeurs;
alter table public.phono_tasks add constraint phono_tasks_entree_valeurs check (entree in ('audio', 'ecrite'));
alter table public.phono_tasks drop constraint if exists phono_tasks_copie_valeurs;
alter table public.phono_tasks add constraint phono_tasks_copie_valeurs check (copie in (0, 5, 3, 2));
alter table public.phono_tasks drop constraint if exists phono_tasks_copie_entree;
alter table public.phono_tasks add constraint phono_tasks_copie_entree check (entree = 'ecrite' or copie = 0);

create or replace function public.phono_lire_tache(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  t public.phono_tasks%rowtype;
  v_stats boolean;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{24}$' then
    raise exception 'tache_inconnue';
  end if;
  select * into t from public.phono_tasks where token = p_token and not revoked;
  if not found then
    raise exception 'tache_inconnue';
  end if;
  select (stats_anonymes and niveau_classe is not null) into v_stats from public.phono_classes where id = t.class_id;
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
    'felicitation', t.felicitation,
    'stats_anonymes', coalesce(v_stats, false),
    'entree', t.entree,
    'copie', t.copie
  );
end;
$$;
