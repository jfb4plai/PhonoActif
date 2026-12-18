/* Statistiques anonymes par mot (décision de JF 2026-12-18). Option de CLASSE, désactivée par défaut, choisie par un master,
   avec le niveau de la classe. Le serveur ne garde AUCUNE ligne individuelle : seulement des compteurs par mot, niveau, entrée, mois, contexte.
   Aucun identifiant n'est stocké : ni élève, ni classe, ni tâche, ni session, ni date précise (le mois est posé par le serveur).
   Seule exception : phono_stats_debit garde, par tâche et par heure, un nombre d'événements (plafond d'envoi), purgé après 48 h.
   Les tables n'ont aucune politique et ne sont accessibles qu'à service_role (lecture par l'éditeur SQL, via les vues à seuil de 20 essais).
   Types d'erreur : choix de conception, hors corpus RISS (src/core/typesErreurs.js).
   APPLIQUÉE le 2026-12-18 par JF (éditeur SQL du tableau de bord, projet RetroActif). Ajout compatible : sans cette migration, le client
   traite l'absence de `stats_anonymes` comme « désactivé » et n'envoie rien. */

alter table public.phono_classes add column if not exists stats_anonymes boolean not null default false;
alter table public.phono_classes add column if not exists niveau_classe text;
alter table public.phono_classes drop constraint if exists phono_classes_niveau_valeurs;
alter table public.phono_classes add constraint phono_classes_niveau_valeurs
  check (niveau_classe is null or niveau_classe in ('m1-m2', 'm3', 'p1', 'p2', 'p3', 'p4', 'p5-p6', 'specialise', 'autre'));
alter table public.phono_classes drop constraint if exists phono_classes_stats_niveau;
alter table public.phono_classes add constraint phono_classes_stats_niveau check (not stats_anonymes or niveau_classe is not null);

/* Seul un master change ces deux réglages (la politique de modification des classes laisse tout membre agir). Sans identité (éditeur SQL, service_role) : autorisé. */
create function public.phono_classes_garde_stats() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.phono_is_master(new.id) then
    raise exception 'reserve_master';
  end if;
  return new;
end;
$$;
create trigger phono_classes_garde_stats before update on public.phono_classes
  for each row when (old.stats_anonymes is distinct from new.stats_anonymes or old.niveau_classe is distinct from new.niveau_classe)
  execute function public.phono_classes_garde_stats();
revoke all on function public.phono_classes_garde_stats() from public, anon, authenticated;

create table public.phono_stats_essais (
  mois date not null,
  niveau text not null,
  entree text not null check (entree in ('audio', 'ecrite')),
  vitesse int not null check (vitesse in (100, 75, 50)),
  syllabes text not null check (syllabes in ('non', 'toujours', 'aide')),
  mot text not null check (char_length(mot) between 1 and 60),
  tentative int not null check (tentative between 1 and 3),
  juste boolean not null,
  aide text not null check (aide in ('aucune', 'ecoute', 'indice', 'revelation')),
  n bigint not null default 0,
  primary key (mois, niveau, entree, vitesse, syllabes, mot, tentative, juste, aide)
);
create table public.phono_stats_erreurs (
  mois date not null,
  niveau text not null,
  entree text not null check (entree in ('audio', 'ecrite')),
  mot text not null check (char_length(mot) between 1 and 60),
  type text not null check (type in ('accent', 'decoupage', 'homophone', 'visuelle', 'son_voisin', 'muette', 'inversion', 'intrus', 'autre')),
  attendu text not null check (char_length(attendu) between 1 and 12),
  pose text not null check (char_length(pose) between 1 and 12),
  n bigint not null default 0,
  primary key (mois, niveau, entree, mot, type, attendu, pose)
);
create table public.phono_stats_debit (
  task_id uuid not null references public.phono_tasks(id) on delete cascade,
  heure timestamptz not null,
  n int not null default 0,
  primary key (task_id, heure)
);
alter table public.phono_stats_essais enable row level security;
alter table public.phono_stats_erreurs enable row level security;
alter table public.phono_stats_debit enable row level security;
revoke all on table public.phono_stats_essais, public.phono_stats_erreurs, public.phono_stats_debit from anon, authenticated, public;
grant select, insert, update, delete on public.phono_stats_essais, public.phono_stats_erreurs, public.phono_stats_debit to service_role;

create function public.phono_envoyer_stats(p_token text, p_evenements jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t public.phono_tasks%rowtype;
  v_actif boolean;
  v_niveau text;
  e jsonb;
  err jsonb;
  v_mois date := date_trunc('month', now())::date;
  v_heure timestamptz := date_trunc('hour', now());
  v_n int;
  v_deja int;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{24}$' then
    raise exception 'tache_inconnue';
  end if;
  select * into t from public.phono_tasks where token = p_token and not revoked;
  if not found then
    raise exception 'tache_inconnue';
  end if;
  select stats_anonymes, niveau_classe into v_actif, v_niveau from public.phono_classes where id = t.class_id;
  if not coalesce(v_actif, false) or v_niveau is null then
    raise exception 'stats_non_activees';
  end if;
  if p_evenements is null or jsonb_typeof(p_evenements) is distinct from 'array' or jsonb_array_length(p_evenements) not between 1 and 200 then
    raise exception 'charge_invalide';
  end if;
  v_n := jsonb_array_length(p_evenements);

  for e in select value from jsonb_array_elements(p_evenements) loop
    if jsonb_typeof(e) is distinct from 'object'
       or jsonb_typeof(e -> 'mot') is distinct from 'string' or char_length(e ->> 'mot') not between 1 and 60
       or (e ->> 'entree') is null or (e ->> 'entree') not in ('audio', 'ecrite')
       or jsonb_typeof(e -> 'vitesse') is distinct from 'number' or (e ->> 'vitesse') not in ('100', '75', '50')
       or (e ->> 'syllabes') is null or (e ->> 'syllabes') not in ('non', 'toujours', 'aide')
       or jsonb_typeof(e -> 'tentative') is distinct from 'number' or (e ->> 'tentative') not in ('1', '2', '3')
       or jsonb_typeof(e -> 'juste') is distinct from 'boolean'
       or (e ->> 'aide') is null or (e ->> 'aide') not in ('aucune', 'ecoute', 'indice', 'revelation') then
      raise exception 'charge_invalide';
    end if;
    err := e -> 'erreur';
    if jsonb_typeof(err) = 'object' then
      if (err ->> 'type') is null or (err ->> 'type') not in ('accent', 'decoupage', 'homophone', 'visuelle', 'son_voisin', 'muette', 'inversion', 'intrus', 'autre')
         or jsonb_typeof(err -> 'attendu') is distinct from 'string' or char_length(err ->> 'attendu') not between 1 and 12
         or jsonb_typeof(err -> 'pose') is distinct from 'string' or char_length(err ->> 'pose') not between 1 and 12 then
        raise exception 'charge_invalide';
      end if;
    elsif coalesce(jsonb_typeof(err), 'null') <> 'null' then
      raise exception 'charge_invalide';
    end if;
  end loop;

  /* Plafond d'envoi : 2000 événements par heure et par tâche. */
  delete from public.phono_stats_debit where heure < now() - interval '48 hours';
  select coalesce(sum(n), 0) into v_deja from public.phono_stats_debit where task_id = t.id and heure = v_heure;
  if v_deja + v_n > 2000 then
    raise exception 'limite_atteinte';
  end if;
  insert into public.phono_stats_debit (task_id, heure, n) values (t.id, v_heure, v_n)
    on conflict (task_id, heure) do update set n = public.phono_stats_debit.n + excluded.n;

  for e in select value from jsonb_array_elements(p_evenements) loop
    insert into public.phono_stats_essais (mois, niveau, entree, vitesse, syllabes, mot, tentative, juste, aide, n)
    values (v_mois, v_niveau, e ->> 'entree', (e ->> 'vitesse')::int, e ->> 'syllabes', e ->> 'mot', (e ->> 'tentative')::int, (e ->> 'juste')::boolean, e ->> 'aide', 1)
    on conflict (mois, niveau, entree, vitesse, syllabes, mot, tentative, juste, aide) do update set n = public.phono_stats_essais.n + 1;
    err := e -> 'erreur';
    if jsonb_typeof(err) = 'object' then
      insert into public.phono_stats_erreurs (mois, niveau, entree, mot, type, attendu, pose, n)
      values (v_mois, v_niveau, e ->> 'entree', e ->> 'mot', err ->> 'type', err ->> 'attendu', err ->> 'pose', 1)
      on conflict (mois, niveau, entree, mot, type, attendu, pose) do update set n = public.phono_stats_erreurs.n + 1;
    end if;
  end loop;

  return jsonb_build_object('recus', v_n);
end;
$$;
revoke all on function public.phono_envoyer_stats(text, jsonb) from public;
grant execute on function public.phono_envoyer_stats(text, jsonb) to anon, authenticated, service_role;

/* Lecture : seuls les groupes (niveau, entrée, mot) d'au moins 20 essais sont visibles ; les contextes (mois, vitesse, syllabes) sont regroupés. */
create view public.phono_stats_essais_vue as
  select niveau, entree, mot, sum(n)::bigint as essais, (sum(n) filter (where juste))::bigint as justes, (sum(n) filter (where aide <> 'aucune'))::bigint as avec_aide
  from public.phono_stats_essais group by niveau, entree, mot having sum(n) >= 20;
create view public.phono_stats_erreurs_vue as
  select e.niveau, e.entree, e.mot, e.type, e.attendu, e.pose, sum(e.n)::bigint as n
  from public.phono_stats_erreurs e
  join public.phono_stats_essais_vue v on v.niveau = e.niveau and v.entree = e.entree and v.mot = e.mot
  group by e.niveau, e.entree, e.mot, e.type, e.attendu, e.pose;
revoke all on public.phono_stats_essais_vue, public.phono_stats_erreurs_vue from anon, authenticated, public;
grant select on public.phono_stats_essais_vue, public.phono_stats_erreurs_vue to service_role;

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
    'stats_anonymes', coalesce(v_stats, false)
  );
end;
$$;
