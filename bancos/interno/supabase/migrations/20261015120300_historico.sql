-- =====================================================================
-- AstraBytes interno — 004 · Histórico de versões 
--
-- Cada coleção é gravada inteira. Se um bug ou um navegador desatualizado
-- regravar uma coleção vazia, o dado some. Este arquivo guarda a versão
-- ANTERIOR a cada gravação, por 30 dias, para dar para voltar.
--
-- Coleções de alta frequência (mensagens, avisos, log) ficam de fora para
-- não inchar o banco.
-- =====================================================================
create table if not exists public.app_state_versoes (
  id          bigint generated always as identity primary key,
  org_id      uuid not null,
  collection  text not null,
  data        jsonb not null,
  rev         bigint not null,
  gravado_em  timestamptz not null,
  gravado_por uuid,
  guardado_em timestamptz not null default now()
);
create index if not exists app_state_versoes_busca
  on public.app_state_versoes (org_id, collection, guardado_em desc);

alter table public.app_state_versoes enable row level security;
alter table public.app_state_versoes force row level security;
revoke all on public.app_state_versoes from anon, authenticated;
grant select on public.app_state_versoes to authenticated;

drop policy if exists versoes_admin on public.app_state_versoes;
create policy versoes_admin on public.app_state_versoes
  for select to authenticated
  using (org_id = public.minha_org() and public.sou_admin());

create or replace function public.guardar_versao()
returns trigger language plpgsql security definer
set search_path = ''
as $$
begin
  if old.collection in ('neo:falas', 'neo:notificacoes', 'neo:auditoria', 'neo:chat_msgs',
                        'neo:chat_visto', 'neo:sessoes', 'neo:emails', 'neo:rascunhos_fluxo') then
    return null;
  end if;
  -- Uma versão a cada 10 min por coleção basta (o app grava a cada 350 ms de digitação).
  if exists (
    select 1 from public.app_state_versoes v
    where v.org_id = old.org_id and v.collection = old.collection
      and v.guardado_em > now() - interval '10 minutes'
  ) and jsonb_array_length(case when jsonb_typeof(new.data) = 'array' then new.data else '[]'::jsonb end)
        >= jsonb_array_length(case when jsonb_typeof(old.data) = 'array' then old.data else '[]'::jsonb end) / 2
  then
    return null;   -- já tem versão recente e não foi uma "queda" grande de registros
  end if;
  insert into public.app_state_versoes (org_id, collection, data, rev, gravado_em, gravado_por)
  values (old.org_id, old.collection, old.data, old.rev, old.updated_at, old.updated_by);
  return null;
end $$;

drop trigger if exists app_state_versao on public.app_state;
create trigger app_state_versao
  after update on public.app_state
  for each row when (old.data is distinct from new.data)
  execute function public.guardar_versao();

-- Limpeza: apaga versões com mais de 30 dias.
create or replace function public.limpar_versoes()
returns integer language sql security definer
set search_path = ''
as $$
  with apagadas as (
    delete from public.app_state_versoes where guardado_em < now() - interval '30 days' returning 1
  ) select count(*)::int from apagadas
$$;
revoke all on function public.limpar_versoes() from public, anon, authenticated;

-- Agendar a limpeza (Database → Extensions → ligue "pg_cron" antes):
--   select cron.schedule('limpar-versoes', '17 3 * * *', 'select public.limpar_versoes()');
--
-- Para voltar uma coleção (ex.: neo:clientes) à última versão guardada:
--   update public.app_state s
--      set data = v.data, rev = s.rev + 1
--     from (select data from public.app_state_versoes
--            where collection = 'neo:clientes' order by guardado_em desc limit 1) v
--    where s.collection = 'neo:clientes';
