-- =====================================================================
-- AstraBytes interno — 005 · Primeiro acesso
--
-- ANTES: Authentication → Users → "Add user" → crie o seu login
-- (e-mail + senha, marque "Auto Confirm User").
-- Depois troque o e-mail abaixo e rode.
-- =====================================================================
do $$
declare
  v_org   uuid;
  v_email text := 'SEU-EMAIL@exemplo.com';   -- <<< troque
  v_user  uuid;
begin
  select id into v_user from auth.users where lower(email) = lower(v_email);
  if v_user is null then
    raise exception 'Não achei % em Authentication → Users. Crie o login primeiro.', v_email;
  end if;

  select id into v_org from public.orgs where nome = 'RainByte' limit 1;
  if v_org is null then
    insert into public.orgs (nome) values ('RainByte') returning id into v_org;
  end if;

  insert into public.users (id, org_id, email, nome, papel, colaborador_id)
  values (v_user, v_org, v_email, 'Thalles Soares', 'ADMIN', 'c1')
  on conflict (id) do update
    set org_id = excluded.org_id, papel = 'ADMIN', colaborador_id = 'c1', ativo = true;

  raise notice 'Pronto: % é ADMIN da org % (%).', v_email, 'RainByte', v_org;
end $$;

-- ---------------------------------------------------------------------
-- Para cada pessoa nova da equipe (crie o login no Auth antes):
--   colaborador_id = o id da pessoa em Equipe no app (ex.: 'c7' para o Lucas).
--   papel: ADMIN | GESTOR | COLABORADOR | SUPORTE | FINANCEIRO
--
-- insert into public.users (id, org_id, email, nome, papel, colaborador_id)
-- select au.id, o.id, au.email, 'Lucas', 'SUPORTE', 'c7'
--   from auth.users au, public.orgs o
--  where lower(au.email) = lower('lucas@exemplo.com') and o.nome = 'RainByte';
--
-- Tirar o acesso de alguém (sem apagar o histórico):
--   update public.users set ativo = false where email = 'lucas@exemplo.com';
-- ---------------------------------------------------------------------
