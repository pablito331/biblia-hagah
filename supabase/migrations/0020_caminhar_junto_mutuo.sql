-- Bíblia Hagah — Caminhar junto só conta quando é mútuo (29/12/2026).
-- Conectar de um lado só não conta: perfil mostra um número só,
-- "Caminhando com X pessoas". Notificação de convite e de mútuo.
-- Idempotente.

alter table public.notificacoes_preferencias
  add column if not exists conexoes boolean not null default false;

create or replace function public.notificacao_quer(p_perfil uuid, p_pref text)
returns boolean language sql stable security definer set search_path=public as $$
  select coalesce((
    select case p_pref
      when 'conexoes' then conexoes
      when 'graca' then graca
      when 'comentarios_reagi' then comentarios_reagi
      when 'reacoes_meu_comentario' then reacoes_meu_comentario
      when 'pastores' then pastores
      when 'avisos_devocionais' then avisos_devocionais
      else false end
    from public.notificacoes_preferencias where perfil_id=p_perfil
  ), false)
$$;

-- Contagem única: só conexões recíprocas. Colunas antigas ficam como
-- compatibilidade, mas agora também contam só o mútuo.
drop view if exists public.conexoes_contagens;
create view public.conexoes_contagens as
select p.id as perfil_id,
  (select count(*) from public.conexoes c
    where c.seguidor_id=p.id
      and exists (select 1 from public.conexoes r
                  where r.seguidor_id=c.seguido_id
                    and r.seguido_id=p.id)) as caminhando_com,
  (select count(*) from public.conexoes c
    where c.seguidor_id=p.id
      and exists (select 1 from public.conexoes r
                  where r.seguidor_id=c.seguido_id
                    and r.seguido_id=p.id)) as caminham_com_ela,
  (select count(*) from public.conexoes c
    where c.seguidor_id=p.id
      and exists (select 1 from public.conexoes r
                  where r.seguidor_id=c.seguido_id
                    and r.seguido_id=p.id)) as caminha_com_quantos
from public.perfis p;
grant select on public.conexoes_contagens to anon, authenticated;

-- Convite (um lado só) e mútuo (os dois conectaram).
create or replace function public.conexao_notificar()
returns trigger language plpgsql security definer set search_path=public as $$
declare
  v_mutuo boolean;
  v_chave text;
begin
  select exists (
    select 1 from public.conexoes
    where seguidor_id=new.seguido_id and seguido_id=new.seguidor_id
  ) into v_mutuo;
  if v_mutuo then
    v_chave := 'mutuo:' || least(new.seguidor_id::text,new.seguido_id::text)
               || ':' || greatest(new.seguidor_id::text,new.seguido_id::text);
    perform public.criar_notificacao(
      new.seguido_id, new.seguidor_id, 'conexoes', 'caminhando_junto',
      '🤝 Caminhando junto',
      public.notificacao_nome(new.seguidor_id) ||
        ' conectou de volta. Agora vocês caminham juntos.',
      './#comunidade', null, v_chave || ':a');
    perform public.criar_notificacao(
      new.seguidor_id, new.seguido_id, 'conexoes', 'caminhando_junto',
      '🤝 Caminhando junto',
      'Você e ' || public.notificacao_nome(new.seguido_id) ||
        ' agora caminham juntos.',
      './#comunidade', null, v_chave || ':b');
  else
    perform public.criar_notificacao(
      new.seguido_id, new.seguidor_id, 'conexoes', 'convite_caminhar',
      '🤝 Quer caminhar junto',
      public.notificacao_nome(new.seguidor_id) ||
        ' conectou com você. Conecte de volta para caminharem juntos.',
      './#comunidade', null,
      'convite:' || new.seguidor_id::text || ':' || new.seguido_id::text
        || ':' || extract(epoch from new.criado_em)::bigint::text);
  end if;
  return new;
end $$;

drop trigger if exists conexoes_notificar on public.conexoes;
create trigger conexoes_notificar
  after insert on public.conexoes
  for each row execute function public.conexao_notificar();
