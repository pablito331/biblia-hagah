-- Aplicada no Supabase biblia-hagah em 29/12/2026 (autor = perfil_id; cron de limpeza ativo).
create table if not exists public.gracas_hoje(
 id uuid primary key default gen_random_uuid(),
 perfil_id uuid not null references public.perfis(id) on delete cascade,
 igreja_id uuid references public.igrejas(id) on delete set null,
 tipo text not null check(tipo in ('foto','video','versiculo','estudo')),
 texto text, referencia text, midia_url text, midia_caminho text,
 status_moderacao text not null default 'publicado' check(status_moderacao in ('publicado','revisao','removido')),
 motivo_moderacao text, criado_em timestamptz not null default now(),
 expira_em timestamptz not null default (now()+interval '24 hours'));
create index if not exists gracas_hoje_expira_idx on public.gracas_hoje(expira_em);
alter table public.gracas_hoje enable row level security;
drop policy if exists gracas_leitura on public.gracas_hoje;
create policy gracas_leitura on public.gracas_hoje for select using(
 expira_em>now() and (status_moderacao='publicado' or perfil_id=auth.uid() or eh_admin() or pastor_da(igreja_id)));
drop policy if exists gracas_criar on public.gracas_hoje;
create policy gracas_criar on public.gracas_hoje for insert with check(perfil_id=auth.uid());
drop policy if exists gracas_moderar on public.gracas_hoje;
create policy gracas_moderar on public.gracas_hoje for update using(perfil_id=auth.uid() or eh_admin() or pastor_da(igreja_id))
with check(perfil_id=auth.uid() or eh_admin() or pastor_da(igreja_id));
drop policy if exists gracas_apagar on public.gracas_hoje;
create policy gracas_apagar on public.gracas_hoje for delete using(perfil_id=auth.uid() or eh_admin());
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('gracas-hoje','gracas-hoje',true,15728640,array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime'])
on conflict(id) do update set public=true,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists gracas_storage_leitura on storage.objects;
create policy gracas_storage_leitura on storage.objects for select using(bucket_id='gracas-hoje');
drop policy if exists gracas_storage_criar on storage.objects;
create policy gracas_storage_criar on storage.objects for insert to authenticated
with check(bucket_id='gracas-hoje' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists gracas_storage_apagar on storage.objects;
create policy gracas_storage_apagar on storage.objects for delete to authenticated
using(bucket_id='gracas-hoje' and (storage.foldername(name))[1]=auth.uid()::text);
create or replace function public.limpar_gracas_expiradas() returns void language plpgsql security definer as $$
begin
 delete from storage.objects where bucket_id='gracas-hoje' and name in
  (select midia_caminho from public.gracas_hoje where expira_em<=now() and midia_caminho is not null);
 delete from public.gracas_hoje where expira_em<=now();
end $$;
-- Limpeza automática a cada 15 minutos (pg_cron ativo no projeto).
do $$
begin
 if exists(select 1 from pg_extension where extname='pg_cron') then
  perform cron.unschedule(jobid) from cron.job where jobname='limpar-gracas-hoje';
  perform cron.schedule('limpar-gracas-hoje','*/15 * * * *','select public.limpar_gracas_expiradas()');
 end if;
end $$;
