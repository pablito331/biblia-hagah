-- Aplicada no Supabase biblia-hagah em 29/12/2026 (chaves em perfil_id).
create or replace view public.conexoes_contagens as
select p.id as perfil_id,
 (select count(*) from public.conexoes c where c.seguido_id=p.id) as caminham_com_ela,
 (select count(*) from public.conexoes c where c.seguido_id=p.id) as dummy,
 (select count(*) from public.conexoes c where c.seguidor_id=p.id) as caminha_com_quantos
from public.perfis p;
grant select on public.conexoes_contagens to anon, authenticated;
create table if not exists public.notificacoes_preferencias(
 perfil_id uuid primary key references public.perfis(id) on delete cascade,
 comentarios_reagi boolean not null default false,
 reacoes_meu_comentario boolean not null default false,
 pastores boolean not null default false,
 avisos_devocionais boolean not null default false,
 push boolean not null default false, atualizado_em timestamptz not null default now());
alter table public.notificacoes_preferencias enable row level security;
drop policy if exists notif_pref_propria on public.notificacoes_preferencias;
create policy notif_pref_propria on public.notificacoes_preferencias for all
using(perfil_id=auth.uid()) with check(perfil_id=auth.uid());
create table if not exists public.push_inscricoes(
 id uuid primary key default gen_random_uuid(),
 perfil_id uuid not null references public.perfis(id) on delete cascade,
 endpoint text not null unique, chaves jsonb not null default '{}',
 plataforma text, criado_em timestamptz not null default now());
alter table public.push_inscricoes enable row level security;
drop policy if exists push_propria on public.push_inscricoes;
create policy push_propria on public.push_inscricoes for all
using(perfil_id=auth.uid()) with check(perfil_id=auth.uid());
