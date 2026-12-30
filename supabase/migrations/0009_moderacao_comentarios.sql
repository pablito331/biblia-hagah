-- Bíblia Hagah — moderação automática de comentários (29/12/2026).
-- Palavrão/ofensa/spam/link suspeito: comentário fica segurado para
-- revisão (não aparece), nunca apagado silenciosamente. Pastor modera
-- a própria igreja; admin modera geral. Toda ação fica registrada.
-- Idempotente.

alter table public.comentarios_dia
  add column if not exists igreja_id uuid references public.igrejas(id),
  add column if not exists status_moderacao text not null default 'publicado'
    check (status_moderacao in ('publicado','revisao','removido')),
  add column if not exists motivo_moderacao text,
  add column if not exists moderado_por uuid references public.perfis(id),
  add column if not exists moderado_em timestamptz;

update public.comentarios_dia c
set igreja_id = p.igreja_id
from public.perfis p
where p.id = c.perfil_id and c.igreja_id is null;

create table if not exists public.moderacao_registro (
  id uuid primary key default gen_random_uuid(),
  comentario_id uuid not null references public.comentarios_dia(id),
  acao text not null,
  motivo text,
  ator_id uuid references public.perfis(id),
  criado_em timestamptz not null default now()
);
alter table public.moderacao_registro enable row level security;

create or replace function public.moderar_comentario_automatico()
returns trigger language plpgsql security definer as $$
declare
  t text;
  motivo text := null;
begin
  select igreja_id into new.igreja_id from public.perfis where id = new.perfil_id;
  -- Normaliza: minúsculas, sem acento, símbolos viram espaço.
  t := lower(translate(coalesce(new.texto,''),
    'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'));
  t := regexp_replace(t, '[^a-z0-9 ]', ' ', 'g');
  t := regexp_replace(t, '\s+', ' ', 'g');

  if t ~ '\m(porra|caralho|merda|puta|puto|foda|fodase|buceta|piroca|corno|vagabunda|vagabundo|arrombado|desgracado|filho da puta|vai se foder|cala a boca|idiota|imbecil|otario|babaca|escroto|nojento|lixo humano)\M' then
    motivo := 'linguagem ofensiva';
  elsif new.texto ~* '(https?://|www\.|[a-z0-9-]+\.(com|net|org|xyz|top|click|link|site|online)\b|bit\.ly|tinyurl|wa\.me|t\.me/)' then
    motivo := 'link suspeito';
  elsif t ~ '\m(pix|ganhe dinheiro|dinheiro facil|renda extra|aposta|bet|casino|emprestimo aprovado|clique aqui|chama no whatsapp|whatsapp)\M'
     or new.texto ~ '(\+?55[\s-]?)?\(?\d{2}\)?[\s-]?\d{4,5}[\s-]?\d{4}' then
    motivo := 'possível spam';
  elsif new.texto ~ '(.)\1{7,}' then
    motivo := 'possível spam';
  end if;

  if motivo is not null and (tg_op = 'INSERT' or new.texto is distinct from old.texto) then
    new.status_moderacao := 'revisao';
    new.motivo_moderacao := motivo;
    new.removido := false;
  end if;
  return new;
end $$;

drop trigger if exists comentarios_moderacao_automatica on public.comentarios_dia;
create trigger comentarios_moderacao_automatica
  before insert or update of texto on public.comentarios_dia
  for each row execute function public.moderar_comentario_automatico();

-- Leitura: publicado para todos; segurado/removido só autor, pastor da
-- igreja do autor e admin.
drop policy if exists comentarios_leitura on public.comentarios_dia;
create policy comentarios_leitura on public.comentarios_dia for select using (
  (status_moderacao = 'publicado' and not removido)
  or perfil_id = auth.uid() or eh_admin() or pastor_da(igreja_id));

-- Moderar (aprovar/remover): admin geral, pastor só a própria igreja.
-- Autor pode recolher o próprio (soft delete registrado no cliente).
drop policy if exists comentarios_moderacao on public.comentarios_dia;
create policy comentarios_moderacao on public.comentarios_dia for update
  using (eh_admin() or pastor_da(igreja_id) or perfil_id = auth.uid())
  with check (eh_admin() or pastor_da(igreja_id) or perfil_id = auth.uid());

-- Nada some de verdade: exclusão física só admin.
drop policy if exists comentarios_excluir on public.comentarios_dia;
create policy comentarios_excluir on public.comentarios_dia for delete
  using (eh_admin());

-- Registro de moderação: admin/pastor da igreja leem e registram.
drop policy if exists moderacao_registro_leitura on public.moderacao_registro;
create policy moderacao_registro_leitura on public.moderacao_registro for select using (
  eh_admin() or exists (select 1 from public.comentarios_dia c
    where c.id = comentario_id and pastor_da(c.igreja_id)));
drop policy if exists moderacao_registro_criar on public.moderacao_registro;
create policy moderacao_registro_criar on public.moderacao_registro for insert with check (
  ator_id = auth.uid() and (eh_admin()
    or exists (select 1 from public.comentarios_dia c
      where c.id = comentario_id and (c.perfil_id = auth.uid() or pastor_da(c.igreja_id)))));

-- Denúncias: pastor da igreja do comentário também lê/resolve.
drop policy if exists denuncias_leitura on public.denuncias;
create policy denuncias_leitura on public.denuncias for select using (
  eh_admin() or denunciante_id = auth.uid()
  or exists (select 1 from public.comentarios_dia c
    where c.id = comentario_id and pastor_da(c.igreja_id)));
drop policy if exists denuncias_resolver on public.denuncias;
create policy denuncias_resolver on public.denuncias for update using (
  eh_admin() or exists (select 1 from public.comentarios_dia c
    where c.id = comentario_id and pastor_da(c.igreja_id)))
  with check (
  eh_admin() or exists (select 1 from public.comentarios_dia c
    where c.id = comentario_id and pastor_da(c.igreja_id)));
