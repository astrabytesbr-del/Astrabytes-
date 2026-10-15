-- =====================================================================
-- AstraBytes interno — 001 · Estrutura
-- Aplicado pelo Supabase CLI: npm run banco:interno (não rode à mão).
--
-- Modelo do app hoje (src/dados/store.js):
--   • login pelo Supabase Auth; o perfil (org, papel, nome) vem de public.users;
--   • os dados de cada org ficam em public.app_state: uma linha por coleção
--     ("neo:chamados", "neo:tarefas"…), com o array inteiro em jsonb e uma
--     revisão (rev) para não perder escrita quando duas pessoas salvam juntas.
-- =====================================================================

-- ---------- organizações ----------
create table if not exists public.orgs (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null,
  criado_em  timestamptz not null default now()
);
comment on table public.orgs is 'Empresas. No interno existe uma só; o org_id já prepara a versão comercial.';

-- ---------- perfis (um por login do Supabase Auth) ----------
create table if not exists public.users (
  id              uuid primary key references auth.users(id) on delete cascade,
  org_id          uuid not null references public.orgs(id) on delete restrict,
  email           text not null,
  nome            text not null default '',
  papel           text not null default 'COLABORADOR'
                  check (papel in ('ADMIN', 'GESTOR', 'COLABORADOR', 'SUPORTE', 'FINANCEIRO')),
  colaborador_id  text,            -- liga o login à pessoa da Equipe no app (ex.: 'c1')
  ativo           boolean not null default true,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),
  unique (org_id, colaborador_id)
);
create index if not exists users_org_idx on public.users (org_id);
comment on table public.users is 'Perfil de quem entra no app: org, papel e a pessoa da Equipe (colaborador_id).';

-- ---------- dados do app (documento por coleção) ----------
create table if not exists public.app_state (
  org_id      uuid not null references public.orgs(id) on delete cascade,
  collection  text not null check (collection ~ '^neo:[a-z0-9_]{1,60}$'),
  data        jsonb not null default '[]'::jsonb,
  rev         bigint not null default 1 check (rev >= 1),
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid(),
  primary key (org_id, collection)
);
comment on table public.app_state is 'Uma linha por coleção do app (prefixo neo:). rev = controle de concorrência otimista.';

-- ---------- carimbos automáticos ----------
-- updated_at e updated_by são do servidor (o navegador não consegue forjar).
create or replace function public.carimbar_app_state()
returns trigger language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;

drop trigger if exists app_state_carimbo on public.app_state;
create trigger app_state_carimbo
  before insert or update on public.app_state
  for each row execute function public.carimbar_app_state();

create or replace function public.carimbar_users()
returns trigger language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end $$;

drop trigger if exists users_carimbo on public.users;
create trigger users_carimbo
  before update on public.users
  for each row execute function public.carimbar_users();
