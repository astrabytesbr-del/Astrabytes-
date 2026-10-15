-- =====================================================================
-- AstraBytes interno — 003 · Realtime
-- O app assina mudanças em app_state (filtro org_id) para sincronizar
-- as outras abas e pessoas. O Realtime respeita o RLS do arquivo 002.
-- =====================================================================
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'app_state'
  ) then
    alter publication supabase_realtime add table public.app_state;
  end if;
end $$;
