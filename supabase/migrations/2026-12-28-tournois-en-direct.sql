-- Migration v15 : les tournois se mettent à jour en direct d'un appareil à l'autre.
-- À exécuter dans le SQL Editor de Supabase (idempotente).
-- Facultative : sans elle, un forfait ou une mort subite saisis ailleurs
-- n'apparaissent qu'au retour sur la page.

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tournaments'
  ) then
    alter publication supabase_realtime add table public.tournaments;
  end if;
end $$;

-- ---------- Version de schéma ----------
insert into public.schema_version (id, version) values (1, 15)
on conflict (id) do update set version = greatest(schema_version.version, 15);
