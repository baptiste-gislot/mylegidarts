-- Migration v16 : la panoplie de chaque joueur, ses récompenses et le mur des légendes.
-- À exécuter dans le SQL Editor de Supabase (idempotente).
-- Facultative : sans elle, l'app fonctionne et masque la panoplie et le mur.

-- Ce qu'il porte : { "title": "fine-lame", "board": "volcan", "impact": null,
-- "entrance": "fumee", "crown": null }. L'app écarte ce qu'elle ne reconnaît
-- pas (lib/rewards.ts).
alter table public.players add column if not exists gear jsonb;
alter table public.players drop constraint if exists players_gear_check;
alter table public.players add constraint players_gear_check
  check (jsonb_typeof(gear) = 'object' and pg_column_size(gear) < 500);

-- Les récompenses qu'on lui a remises : ["title:fine-lame", …]. Elles lui
-- restent, même si de nouveaux trophées rallongent une étagère. Null : son
-- rattrapage n'a pas encore eu lieu.
alter table public.players add column if not exists rewards jsonb;
alter table public.players drop constraint if exists players_rewards_check;
alter table public.players add constraint players_rewards_check
  check (jsonb_typeof(rewards) = 'array' and pg_column_size(rewards) < 4000);

-- Le jour où il a réuni toute la collection : sa plaque sur le mur des légendes.
alter table public.players add column if not exists legend_at timestamptz;

-- ---------- Version de schéma ----------
insert into public.schema_version (id, version) values (1, 16)
on conflict (id) do update set version = greatest(schema_version.version, 16);
