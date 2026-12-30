-- Bíblia Hagah — recuperar notificações do que passou antes dos gatilhos
-- (0019/0020, 29/12/2026). Reações/comentários na Graça de hoje, versículo
-- do dia e comentários, e conexões (convite e mútuo).
-- Regras:
--  * Só eventos anteriores aos gatilhos (corte abaixo): o que veio depois
--    já foi gerado pelo gatilho de quem tinha a preferência ligada.
--  * Respeita a preferência ATUAL: só entra para quem tem o tipo ligado.
--    Quem ligar depois recupera na hora (gatilho nas preferências),
--    uma única vez por tipo — apagar a notificação não a ressuscita.
--  * Mesmas chaves dos gatilhos + on conflict do nothing: sem duplicar.
--  * criado_em preserva a data real do evento.
-- Idempotente.

create table if not exists public.notificacoes_backfill(
  perfil_id uuid not null references public.perfis(id) on delete cascade,
  pref text not null,
  feito_em timestamptz not null default now(),
  primary key(perfil_id,pref)
);
alter table public.notificacoes_backfill enable row level security;
-- Sem políticas: só a função security definer mexe.

create or replace function public.backfill_notificacoes(p_perfil uuid, p_pref text)
returns integer language plpgsql security definer set search_path=public as $$
declare
  corte constant timestamptz := '2026-12-30T02:40:00Z';
  total integer := 0;
  n integer;
begin
  if p_perfil is null then return 0; end if;
  if not public.notificacao_quer(p_perfil,p_pref) then return 0; end if;
  if exists(select 1 from public.notificacoes_backfill
            where perfil_id=p_perfil and pref=p_pref) then return 0; end if;
  insert into public.notificacoes_backfill(perfil_id,pref)
  values(p_perfil,p_pref) on conflict do nothing;
  if not found then return 0; end if;

  if p_pref='graca' then
    insert into public.notificacoes(perfil_id,ator_id,tipo,titulo,texto,url,referencia_id,chave,criado_em)
    select g.perfil_id, r.perfil_id, 'graca_reacao', 'Graça de hoje',
      public.notificacao_nome(r.perfil_id)||' reagiu à sua Graça de hoje: '||public.reacao_rotulo(r.tipo),
      './#comunidade', r.graca_id,
      'graca_reacao:'||r.graca_id||':'||r.perfil_id||':'||r.tipo, r.criado_em
    from public.gracas_reacoes r
    join public.gracas_hoje g on g.id=r.graca_id
    where g.perfil_id=p_perfil and r.perfil_id<>p_perfil and r.criado_em<corte
    on conflict(chave) do nothing;
    get diagnostics n=row_count; total:=total+n;

    insert into public.notificacoes(perfil_id,ator_id,tipo,titulo,texto,url,referencia_id,chave,criado_em)
    select g.perfil_id, c.perfil_id, 'graca_comentario', 'Graça de hoje',
      public.notificacao_nome(c.perfil_id)||' comentou na sua Graça de hoje: “'||left(c.texto,120)||'”',
      './#comunidade', c.graca_id, 'graca_comentario:'||c.id, c.criado_em
    from public.gracas_comentarios c
    join public.gracas_hoje g on g.id=c.graca_id
    where g.perfil_id=p_perfil and c.perfil_id<>p_perfil
      and c.status_moderacao='publicado' and c.criado_em<corte
    on conflict(chave) do nothing;
    get diagnostics n=row_count; total:=total+n;

  elsif p_pref='reacoes_meu_comentario' then
    insert into public.notificacoes(perfil_id,ator_id,tipo,titulo,texto,url,referencia_id,chave,criado_em)
    select c.perfil_id, r.perfil_id, 'comentario_reacao', 'Versículo do dia',
      public.notificacao_nome(r.perfil_id)||' reagiu ao seu comentário: '||public.reacao_rotulo(r.tipo),
      './#comunidade', r.comentario_id,
      'comentario_reacao:'||r.comentario_id||':'||r.perfil_id||':'||r.tipo, r.criado_em
    from public.curtidas_comentarios r
    join public.comentarios_dia c on c.id=r.comentario_id
    where c.perfil_id=p_perfil and r.perfil_id<>p_perfil and r.criado_em<corte
    on conflict(chave) do nothing;
    get diagnostics n=row_count; total:=total+n;

  elsif p_pref='comentarios_reagi' then
    -- Comentário novo no versículo em que a pessoa já tinha reagido/comentado.
    insert into public.notificacoes(perfil_id,ator_id,tipo,titulo,texto,url,referencia_id,chave,criado_em)
    select p_perfil, c.perfil_id, 'versiculo_comentario', 'Versículo do dia',
      public.notificacao_nome(c.perfil_id)||' comentou no versículo do dia: “'||left(c.texto,120)||'”',
      './#comunidade', c.id, 'versiculo_comentario:'||c.id||':'||p_perfil, c.criado_em
    from public.comentarios_dia c
    where c.perfil_id<>p_perfil and c.status_moderacao='publicado' and c.criado_em<corte
      and (exists(select 1 from public.curtidas_dia d
                  where d.perfil_id=p_perfil and d.data=c.data and d.criado_em<=c.criado_em)
        or exists(select 1 from public.comentarios_dia a
                  where a.perfil_id=p_perfil and a.data=c.data
                    and a.status_moderacao='publicado' and a.criado_em<c.criado_em))
    on conflict(chave) do nothing;
    get diagnostics n=row_count; total:=total+n;

    -- Reação ao versículo que a pessoa já tinha comentado.
    insert into public.notificacoes(perfil_id,ator_id,tipo,titulo,texto,url,referencia_id,chave,criado_em)
    select p_perfil, d.perfil_id, 'versiculo_reacao', 'Versículo do dia',
      public.notificacao_nome(d.perfil_id)||' reagiu ao versículo do dia: '||public.reacao_rotulo(d.tipo),
      './#comunidade', null,
      'versiculo_reacao:'||d.data||':'||d.perfil_id||':'||d.tipo||':'||p_perfil, d.criado_em
    from public.curtidas_dia d
    where d.perfil_id<>p_perfil and d.criado_em<corte
      and exists(select 1 from public.comentarios_dia a
                 where a.perfil_id=p_perfil and a.data=d.data
                   and a.status_moderacao='publicado' and a.criado_em<=d.criado_em)
    on conflict(chave) do nothing;
    get diagnostics n=row_count; total:=total+n;

  elsif p_pref='conexoes' then
    -- Convite que continua de um lado só.
    insert into public.notificacoes(perfil_id,ator_id,tipo,titulo,texto,url,referencia_id,chave,criado_em)
    select c.seguido_id, c.seguidor_id, 'convite_caminhar', '🤝 Quer caminhar junto',
      public.notificacao_nome(c.seguidor_id)||
        ' conectou com você. Conecte de volta para caminharem juntos.',
      './#comunidade', null,
      'convite:'||c.seguidor_id::text||':'||c.seguido_id::text||':'||
        extract(epoch from c.criado_em)::bigint::text, c.criado_em
    from public.conexoes c
    where c.seguido_id=p_perfil and c.criado_em<corte
      and not exists(select 1 from public.conexoes r
                     where r.seguidor_id=c.seguido_id and r.seguido_id=c.seguidor_id)
    on conflict(chave) do nothing;
    get diagnostics n=row_count; total:=total+n;

    -- Mútuo: o evento é a segunda conexão (a mais recente do par).
    insert into public.notificacoes(perfil_id,ator_id,tipo,titulo,texto,url,referencia_id,chave,criado_em)
    select p_perfil,
      case when c2.seguido_id=p_perfil then c2.seguidor_id else c2.seguido_id end,
      'caminhando_junto', '🤝 Caminhando junto',
      case when c2.seguido_id=p_perfil
        then public.notificacao_nome(c2.seguidor_id)||
             ' conectou de volta. Agora vocês caminham juntos.'
        else 'Você e '||public.notificacao_nome(c2.seguido_id)||
             ' agora caminham juntos.' end,
      './#comunidade', null,
      'mutuo:'||least(c2.seguidor_id::text,c2.seguido_id::text)||':'||
        greatest(c2.seguidor_id::text,c2.seguido_id::text)||
        case when c2.seguido_id=p_perfil then ':a' else ':b' end,
      c2.criado_em
    from public.conexoes c2
    where c2.criado_em<corte
      and (c2.seguidor_id=p_perfil or c2.seguido_id=p_perfil)
      and exists(select 1 from public.conexoes c1
                 where c1.seguidor_id=c2.seguido_id and c1.seguido_id=c2.seguidor_id
                   and (c1.criado_em<c2.criado_em
                     or (c1.criado_em=c2.criado_em and c2.seguidor_id<p_perfil)))
    on conflict(chave) do nothing;
    get diagnostics n=row_count; total:=total+n;
  end if;

  return total;
end $$;

-- Quem ligar a preferência depois recupera o passado na hora.
create or replace function public.notificacoes_preferencias_backfill()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.graca and (tg_op='INSERT' or not old.graca) then
    perform public.backfill_notificacoes(new.perfil_id,'graca'); end if;
  if new.reacoes_meu_comentario and (tg_op='INSERT' or not old.reacoes_meu_comentario) then
    perform public.backfill_notificacoes(new.perfil_id,'reacoes_meu_comentario'); end if;
  if new.comentarios_reagi and (tg_op='INSERT' or not old.comentarios_reagi) then
    perform public.backfill_notificacoes(new.perfil_id,'comentarios_reagi'); end if;
  if new.conexoes and (tg_op='INSERT' or not old.conexoes) then
    perform public.backfill_notificacoes(new.perfil_id,'conexoes'); end if;
  return new;
end $$;
drop trigger if exists notificacoes_preferencias_backfill on public.notificacoes_preferencias;
create trigger notificacoes_preferencias_backfill
  after insert or update on public.notificacoes_preferencias
  for each row execute function public.notificacoes_preferencias_backfill();

-- Quem já tem a preferência ligada recupera agora.
do $$
declare r record;
begin
  for r in select perfil_id, graca, reacoes_meu_comentario, comentarios_reagi, conexoes
           from public.notificacoes_preferencias
  loop
    if r.graca then perform public.backfill_notificacoes(r.perfil_id,'graca'); end if;
    if r.reacoes_meu_comentario then
      perform public.backfill_notificacoes(r.perfil_id,'reacoes_meu_comentario'); end if;
    if r.comentarios_reagi then
      perform public.backfill_notificacoes(r.perfil_id,'comentarios_reagi'); end if;
    if r.conexoes then perform public.backfill_notificacoes(r.perfil_id,'conexoes'); end if;
  end loop;
end $$;
