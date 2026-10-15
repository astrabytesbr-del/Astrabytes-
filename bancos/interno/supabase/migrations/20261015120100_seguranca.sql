-- =====================================================================
-- AstraBytes interno — 002 · Segurança (RLS)
--
-- Regra: cada login só enxerga e grava a própria org. Quem não tem
-- linha em public.users (ou está inativo) não vê nada — mesmo que
-- consiga criar uma conta no Auth.
--
-- Limite do modelo atual (documento por coleção): papéis e permissões
-- finas (Suporte não vê Financeiro etc.) são aplicados pelo APP, não
-- pelo banco. Qualquer login ativo da org pode, pela API, ler e gravar
-- as coleções da org. Para a equipe interna atrás do Cloudflare Access
-- isso é aceitável; para a versão comercial, o banco precisa de tabelas
-- relacionais com RLS por papel.
-- =====================================================================

-- ---------- quem sou eu (sem recursão de RLS) ----------
create or replace function public.minha_org()
returns uuid language sql stable security definer
set search_path = ''
as $$
  select u.org_id from public.users u
  where u.id = auth.uid() and u.ativo
$$;

create or replace function public.sou_admin()
returns boolean language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.users u
    where u.id = auth.uid() and u.ativo and u.papel = 'ADMIN'
  )
$$;

revoke all on function public.minha_org() from public, anon;
revoke all on function public.sou_admin() from public, anon;
grant execute on function public.minha_org() to authenticated;
grant execute on function public.sou_admin() to authenticated;

-- ---------- liga o RLS ----------
alter table public.orgs      enable row level security;
alter table public.users     enable row level security;
alter table public.app_state enable row level security;
alter table public.orgs      force row level security;
alter table public.users     force row level security;
alter table public.app_state force row level security;

-- anon (sem login) não toca em nada
revoke all on public.orgs, public.users, public.app_state from anon;
grant select on public.orgs to authenticated;
grant select, update on public.users to authenticated;
grant select, insert, update, delete on public.app_state to authenticated;

-- ---------- orgs ----------
drop policy if exists orgs_ver on public.orgs;
create policy orgs_ver on public.orgs
  for select to authenticated
  using (id = public.minha_org());

-- ---------- users ----------
drop policy if exists users_ver on public.users;
create policy users_ver on public.users
  for select to authenticated
  using (id = auth.uid() or org_id = public.minha_org());

-- Cada um edita o próprio perfil; o admin edita os da org.
drop policy if exists users_editar on public.users;
create policy users_editar on public.users
  for update to authenticated
  using (id = auth.uid() or (public.sou_admin() and org_id = public.minha_org()))
  with check (org_id = public.minha_org());

-- Quem não é admin não troca o próprio papel, org, pessoa nem se reativa.
create or replace function public.travar_campos_do_perfil()
returns trigger language plpgsql security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then return new; end if;          -- SQL Editor / service_role
  if not public.sou_admin() then
    if new.papel is distinct from old.papel
       or new.org_id is distinct from old.org_id
       or new.colaborador_id is distinct from old.colaborador_id
       or new.ativo is distinct from old.ativo
       or new.email is distinct from old.email then
      raise exception 'Só o administrador muda papel, org, pessoa, e-mail ou status do acesso.'
        using errcode = '42501';
    end if;
  elsif new.id = auth.uid() and (new.papel <> 'ADMIN' or not new.ativo) then
    -- Admin não se rebaixa nem se desativa sozinho (evita a org ficar sem admin).
    raise exception 'Peça a outro administrador para mudar o seu próprio papel ou status.'
      using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists users_travar on public.users;
create trigger users_travar
  before update on public.users
  for each row execute function public.travar_campos_do_perfil();

-- Criar e remover acessos: pelo painel do Supabase / SQL (arquivo 005).

-- ---------- app_state ----------
drop policy if exists app_state_ver on public.app_state;
create policy app_state_ver on public.app_state
  for select to authenticated
  using (org_id = public.minha_org());

drop policy if exists app_state_criar on public.app_state;
create policy app_state_criar on public.app_state
  for insert to authenticated
  with check (org_id = public.minha_org());

drop policy if exists app_state_gravar on public.app_state;
create policy app_state_gravar on public.app_state
  for update to authenticated
  using (org_id = public.minha_org())
  with check (org_id = public.minha_org());

-- O app nunca apaga linhas de coleção; só o admin, se precisar limpar.
drop policy if exists app_state_apagar on public.app_state;
create policy app_state_apagar on public.app_state
  for delete to authenticated
  using (org_id = public.minha_org() and public.sou_admin());
