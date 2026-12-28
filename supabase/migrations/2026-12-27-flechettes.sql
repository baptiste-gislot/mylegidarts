-- Migration v14 : les fléchettes de chaque joueur (forme, couleur, fût, modèle rare).
-- À exécuter dans le SQL Editor de Supabase (idempotente).
-- Facultative : sans elle, l'app fonctionne et masque le réglage.

-- { "shape": "poire", "color": "#3fa7ff", "barrel": "noir", "rare": null }
-- L'app écarte ce qu'elle ne reconnaît pas (lib/dartSkins.ts).
alter table public.players add column if not exists dart jsonb;
alter table public.players drop constraint if exists players_dart_check;
alter table public.players add constraint players_dart_check
  check (jsonb_typeof(dart) = 'object' and pg_column_size(dart) < 500);

-- ---------- Version de schéma ----------
insert into public.schema_version (id, version) values (1, 14)
on conflict (id) do update set version = greatest(schema_version.version, 14);
