-- Aplicada no Supabase biblia-hagah em 29/12/2026 (chave = perfil_id).
create table if not exists public.perfil_contatos(
 perfil_id uuid primary key references public.perfis(id) on delete cascade,
 whatsapp text, instagram text, facebook text, youtube text,
 audiencia text not null default 'ninguem' check(audiencia in ('ninguem','caminham_junto','mesma_igreja','publico')),
 atualizado_em timestamptz not null default now());
alter table public.perfil_contatos enable row level security;
drop policy if exists contatos_leitura on public.perfil_contatos;
create policy contatos_leitura on public.perfil_contatos for select using(
 perfil_id=auth.uid() or audiencia='publico'
 or (audiencia='caminham_junto' and exists(select 1 from public.conexoes c where c.seguidor_id=auth.uid() and c.seguido_id=perfil_id))
 or (audiencia='mesma_igreja' and exists(select 1 from public.perfis eu join public.perfis outro on outro.id=perfil_id where eu.id=auth.uid() and eu.igreja_id is not null and eu.igreja_id=outro.igreja_id)));
drop policy if exists contatos_proprio on public.perfil_contatos;
create policy contatos_proprio on public.perfil_contatos for all using(perfil_id=auth.uid()) with check(perfil_id=auth.uid());
