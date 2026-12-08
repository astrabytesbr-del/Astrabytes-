-- =====================================================================
-- AstraBytes interno — arquivos (anexos da Base de conhecimento, etc.)
-- Bucket privado "arquivos". Cada org só mexe na própria pasta:
--   <org_id>/conhecimento/<id>-<nome>
-- O app manda o arquivo pelo WhatsApp/e-mail baixando com o login
-- (download) ou gera link temporário (signed URL) — nunca público.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit)
values ('arquivos', 'arquivos', false, 52428800)          -- 50 MB por arquivo
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

-- A primeira parte do caminho é a org de quem está logado.
drop policy if exists arquivos_ver on storage.objects;
create policy arquivos_ver on storage.objects
  for select to authenticated
  using (bucket_id = 'arquivos' and (storage.foldername(name))[1] = public.minha_org()::text);

drop policy if exists arquivos_enviar on storage.objects;
create policy arquivos_enviar on storage.objects
  for insert to authenticated
  with check (bucket_id = 'arquivos' and (storage.foldername(name))[1] = public.minha_org()::text);

drop policy if exists arquivos_trocar on storage.objects;
create policy arquivos_trocar on storage.objects
  for update to authenticated
  using (bucket_id = 'arquivos' and (storage.foldername(name))[1] = public.minha_org()::text)
  with check (bucket_id = 'arquivos' and (storage.foldername(name))[1] = public.minha_org()::text);

-- Apagar arquivo: só admin da org (o app não apaga; limpeza é manual).
drop policy if exists arquivos_apagar on storage.objects;
create policy arquivos_apagar on storage.objects
  for delete to authenticated
  using (bucket_id = 'arquivos' and (storage.foldername(name))[1] = public.minha_org()::text and public.sou_admin());
