-- Bíblia Hagah — curtir comentário da Comunidade + colunas de permissão
-- (pedido do Pablo em 29/12/2026: foto no comentário e curtidas).
-- Idempotente: pode rodar mais de uma vez.

-- Colunas de permissão item a item (mesmas da 0006, caso ainda não rodou).
alter table public.perfis
  add column if not exists mostrar_foto boolean not null default false,
  add column if not exists anotacoes_publicas boolean not null default false,
  add column if not exists aparecer_sugestoes boolean not null default false,
  add column if not exists compartilhar_versiculos boolean not null default false,
  add column if not exists compartilhar_comentarios boolean not null default false;

-- Curtidas em comentários públicos do versículo do dia.
create table if not exists public.curtidas_comentarios (
  comentario_id uuid not null references public.comentarios_dia(id) on delete cascade,
  perfil_id uuid not null references public.perfis(id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (comentario_id, perfil_id)
);

create index if not exists curtidas_comentarios_comentario_idx
  on public.curtidas_comentarios (comentario_id);

alter table public.curtidas_comentarios enable row level security;

-- Leitura pública (contagem e quem curtiu, igual às curtidas do dia);
-- cada pessoa só cria/apaga a própria curtida.
drop policy if exists curtidas_comentarios_leitura on public.curtidas_comentarios;
create policy curtidas_comentarios_leitura
  on public.curtidas_comentarios for select using (true);

drop policy if exists curtidas_comentarios_criar on public.curtidas_comentarios;
create policy curtidas_comentarios_criar
  on public.curtidas_comentarios for insert
  with check (perfil_id = auth.uid());

drop policy if exists curtidas_comentarios_apagar on public.curtidas_comentarios;
create policy curtidas_comentarios_apagar
  on public.curtidas_comentarios for delete
  using (perfil_id = auth.uid());
