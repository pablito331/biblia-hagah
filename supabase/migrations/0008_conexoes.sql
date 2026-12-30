-- Bíblia Hagah — seguir pessoas da Comunidade (pedido do Pablo em
-- 29/12/2026). Só sugere quem já usa o Hagah e liberou "Aparecer em
-- sugestões"; nenhum contato é importado. Idempotente.

create table if not exists public.conexoes (
  seguidor_id uuid not null references public.perfis(id) on delete cascade,
  seguido_id uuid not null references public.perfis(id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (seguidor_id, seguido_id),
  check (seguidor_id <> seguido_id)
);

create index if not exists conexoes_seguido_idx
  on public.conexoes (seguido_id);

alter table public.conexoes enable row level security;

-- Cada pessoa vê as próprias conexões (quem segue e quem a segue);
-- só cria/apaga conexão em que ela é a seguidora. Sem mensagem privada.
drop policy if exists conexoes_leitura on public.conexoes;
create policy conexoes_leitura
  on public.conexoes for select
  using (seguidor_id = auth.uid() or seguido_id = auth.uid());

drop policy if exists conexoes_criar on public.conexoes;
create policy conexoes_criar
  on public.conexoes for insert
  with check (seguidor_id = auth.uid());

drop policy if exists conexoes_apagar on public.conexoes;
create policy conexoes_apagar
  on public.conexoes for delete
  using (seguidor_id = auth.uid());
