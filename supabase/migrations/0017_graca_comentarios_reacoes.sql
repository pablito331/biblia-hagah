-- Graça de hoje: comentários e reações (somem junto com a graça em 24h).
create table if not exists public.gracas_comentarios(
 id uuid primary key default gen_random_uuid(),
 graca_id uuid not null references public.gracas_hoje(id) on delete cascade,
 perfil_id uuid not null references public.perfis(id) on delete cascade,
 igreja_id uuid references public.igrejas(id) on delete set null,
 removido boolean not null default false,
 texto text not null check(char_length(texto) between 1 and 1000),
 status_moderacao text not null default 'publicado' check(status_moderacao in ('publicado','revisao','removido')),
 motivo_moderacao text, editado_em timestamptz,
 criado_em timestamptz not null default now());
create index if not exists gracas_comentarios_graca_idx on public.gracas_comentarios(graca_id,criado_em);
alter table public.gracas_comentarios enable row level security;
drop policy if exists gracas_comentarios_leitura on public.gracas_comentarios;
create policy gracas_comentarios_leitura on public.gracas_comentarios for select using(
 status_moderacao='publicado' or perfil_id=auth.uid() or eh_admin());
drop policy if exists gracas_comentarios_criar on public.gracas_comentarios;
create policy gracas_comentarios_criar on public.gracas_comentarios for insert with check(perfil_id=auth.uid());
drop policy if exists gracas_comentarios_editar on public.gracas_comentarios;
create policy gracas_comentarios_editar on public.gracas_comentarios for update
 using(perfil_id=auth.uid() or eh_admin()) with check(perfil_id=auth.uid() or eh_admin());
drop policy if exists gracas_comentarios_apagar on public.gracas_comentarios;
create policy gracas_comentarios_apagar on public.gracas_comentarios for delete
 using(perfil_id=auth.uid() or eh_admin());
drop trigger if exists gracas_comentarios_moderacao on public.gracas_comentarios;
create trigger gracas_comentarios_moderacao before insert or update of texto
 on public.gracas_comentarios for each row execute function public.moderar_comentario_automatico();

create table if not exists public.gracas_reacoes(
 graca_id uuid not null references public.gracas_hoje(id) on delete cascade,
 perfil_id uuid not null references public.perfis(id) on delete cascade,
 tipo text not null default 'amem' check(tipo in ('amem','eita_gloria','aleluia','gloria_a_deus','tocou_alma')),
 criado_em timestamptz not null default now(),
 primary key(graca_id,perfil_id));
alter table public.gracas_reacoes enable row level security;
drop policy if exists gracas_reacoes_leitura on public.gracas_reacoes;
create policy gracas_reacoes_leitura on public.gracas_reacoes for select using(true);
drop policy if exists gracas_reacoes_criar on public.gracas_reacoes;
create policy gracas_reacoes_criar on public.gracas_reacoes for insert with check(perfil_id=auth.uid());
drop policy if exists gracas_reacoes_atualizar on public.gracas_reacoes;
create policy gracas_reacoes_atualizar on public.gracas_reacoes for update
 using(perfil_id=auth.uid()) with check(perfil_id=auth.uid());
drop policy if exists gracas_reacoes_apagar on public.gracas_reacoes;
create policy gracas_reacoes_apagar on public.gracas_reacoes for delete using(perfil_id=auth.uid());
