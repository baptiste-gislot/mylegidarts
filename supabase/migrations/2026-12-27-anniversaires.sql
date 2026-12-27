-- Migration v13 : anniversaire des joueurs (jour et mois, jamais l'année).
-- À exécuter dans le SQL Editor de Supabase (idempotente).
-- Facultative : sans elle, l'app fonctionne et masque le réglage.

-- « MM-JJ », pour trier et comparer sans fuseau horaire ni année.
alter table public.players add column if not exists birthday text;
alter table public.players drop constraint if exists players_birthday_check;
alter table public.players add constraint players_birthday_check
  check (birthday ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$');

-- ---------- Version de schéma ----------
insert into public.schema_version (id, version) values (1, 13)
on conflict (id) do update set version = 13;
