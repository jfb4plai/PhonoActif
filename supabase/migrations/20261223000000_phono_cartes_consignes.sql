/* Réglage de tâche « cartes de consignes » (2026-12-23) : true = l'écran élève montre en photos la consigne donnée. Désactivé par défaut.
   phono_lire_tache renvoie aussi `cartes_consignes`. Ajout compatible : sans cette migration, le code n'envoie la colonne que si la case est cochée
   et traite son absence comme « non » ; créer une tâche avec cartes échoue alors avec un message clair.
   APPLIQUÉE le 2026-12-23 par JF (éditeur SQL du tableau de bord, projet RetroActif). Table existante : aucun GRANT à ajouter. */
alter table public.phono_tasks add column if not exists cartes_consignes boolean not null default false;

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
    'copie', t.copie,
    'cartes_consignes', t.cartes_consignes
  );
end;
$$;
