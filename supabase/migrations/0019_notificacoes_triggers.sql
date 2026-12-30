-- Bíblia Hagah — notificações de verdade, geradas por gatilhos no servidor.
-- Reações/comentários na Graça de hoje, versículo do dia e comentários,
-- e postagens de pastores/equipe (avisos e devocionais aprovados).
-- Respeita notificacoes_preferencias: nada vem ligado por padrão.
-- Idempotente.

alter table public.notificacoes_preferencias
  add column if not exists graca boolean not null default false;

create table if not exists public.notificacoes(
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfis(id) on delete cascade,
  ator_id uuid references public.perfis(id) on delete set null,
  tipo text not null,
  titulo text not null,
  texto text not null,
  url text not null default './#comunidade',
  referencia_id uuid,
  chave text not null unique,
  lida_em timestamptz,
  criado_em timestamptz not null default now()
);
create index if not exists notificacoes_perfil_idx
  on public.notificacoes(perfil_id, criado_em desc);
create index if not exists notificacoes_nao_lidas_idx
  on public.notificacoes(perfil_id) where lida_em is null;
alter table public.notificacoes enable row level security;
drop policy if exists notificacoes_leitura on public.notificacoes;
create policy notificacoes_leitura on public.notificacoes
  for select using(perfil_id=auth.uid());
drop policy if exists notificacoes_marcar_lida on public.notificacoes;
create policy notificacoes_marcar_lida on public.notificacoes
  for update using(perfil_id=auth.uid()) with check(perfil_id=auth.uid());
drop policy if exists notificacoes_apagar on public.notificacoes;
create policy notificacoes_apagar on public.notificacoes
  for delete using(perfil_id=auth.uid());
-- Sem política de INSERT: só os gatilhos (security definer) criam.

create or replace function public.notificacao_quer(p_perfil uuid, p_pref text)
returns boolean language sql stable security definer set search_path=public as $$
  select coalesce((
    select case p_pref
      when 'graca' then graca
      when 'comentarios_reagi' then comentarios_reagi
      when 'reacoes_meu_comentario' then reacoes_meu_comentario
      when 'pastores' then pastores
      when 'avisos_devocionais' then avisos_devocionais
      else false end
    from public.notificacoes_preferencias where perfil_id=p_perfil
  ), false)
$$;

create or replace function public.notificacao_nome(p_perfil uuid)
returns text language sql stable security definer set search_path=public as $$
  select coalesce(
    (select nullif(trim(nome),'') from public.perfis
      where id=p_perfil and mostrar_nome),
    'Alguém')
$$;

create or replace function public.criar_notificacao(
  p_perfil uuid, p_ator uuid, p_pref text, p_tipo text,
  p_titulo text, p_texto text, p_url text, p_ref uuid, p_chave text)
returns void language plpgsql security definer set search_path=public as $$
begin
  if p_perfil is null or p_perfil=p_ator then return; end if;
  if not public.notificacao_quer(p_perfil,p_pref) then return; end if;
  insert into public.notificacoes(perfil_id,ator_id,tipo,titulo,texto,url,referencia_id,chave)
  values(p_perfil,p_ator,p_tipo,p_titulo,p_texto,coalesce(p_url,'./#comunidade'),p_ref,p_chave)
  on conflict(chave) do nothing;
end $$;

create or replace function public.reacao_rotulo(p_tipo text)
returns text language sql immutable as $$
  select case p_tipo
    when 'eita_gloria' then '🔥 Eita glória!'
    when 'aleluia' then '🎶 Aleluia!'
    when 'gloria_a_deus' then '🙌 Glória a Deus!'
    when 'tocou_alma' then '🫂 Tocou na alma'
    else '🙏 Amém' end
$$;

-- Graça de hoje: reação e comentário avisam quem postou.
create or replace function public.notificar_graca_reacao()
returns trigger language plpgsql security definer set search_path=public as $$
declare dono uuid;
begin
  if tg_op='UPDATE' and old.tipo is not distinct from new.tipo then return new; end if;
  select perfil_id into dono from public.gracas_hoje where id=new.graca_id;
  perform public.criar_notificacao(dono,new.perfil_id,'graca','graca_reacao',
    'Graça de hoje',
    public.notificacao_nome(new.perfil_id)||' reagiu à sua Graça de hoje: '||public.reacao_rotulo(new.tipo),
    './#comunidade',new.graca_id,
    'graca_reacao:'||new.graca_id||':'||new.perfil_id||':'||new.tipo);
  return new;
end $$;
drop trigger if exists gracas_reacoes_notificacao on public.gracas_reacoes;
create trigger gracas_reacoes_notificacao
  after insert or update of tipo on public.gracas_reacoes
  for each row execute function public.notificar_graca_reacao();

create or replace function public.notificar_graca_comentario()
returns trigger language plpgsql security definer set search_path=public as $$
declare dono uuid;
begin
  if new.status_moderacao<>'publicado' then return new; end if;
  if tg_op='UPDATE' and old.status_moderacao='publicado' then return new; end if;
  select perfil_id into dono from public.gracas_hoje where id=new.graca_id;
  perform public.criar_notificacao(dono,new.perfil_id,'graca','graca_comentario',
    'Graça de hoje',
    public.notificacao_nome(new.perfil_id)||' comentou na sua Graça de hoje: “'||left(new.texto,120)||'”',
    './#comunidade',new.graca_id,'graca_comentario:'||new.id);
  return new;
end $$;
drop trigger if exists gracas_comentarios_notificacao on public.gracas_comentarios;
create trigger gracas_comentarios_notificacao
  after insert or update of status_moderacao on public.gracas_comentarios
  for each row execute function public.notificar_graca_comentario();

-- Comentário do versículo: reação avisa o autor do comentário.
create or replace function public.notificar_comentario_reacao()
returns trigger language plpgsql security definer set search_path=public as $$
declare dono uuid;
begin
  if tg_op='UPDATE' and old.tipo is not distinct from new.tipo then return new; end if;
  select perfil_id into dono from public.comentarios_dia where id=new.comentario_id;
  perform public.criar_notificacao(dono,new.perfil_id,'reacoes_meu_comentario','comentario_reacao',
    'Versículo do dia',
    public.notificacao_nome(new.perfil_id)||' reagiu ao seu comentário: '||public.reacao_rotulo(new.tipo),
    './#comunidade',new.comentario_id,
    'comentario_reacao:'||new.comentario_id||':'||new.perfil_id||':'||new.tipo);
  return new;
end $$;
drop trigger if exists curtidas_comentarios_notificacao on public.curtidas_comentarios;
create trigger curtidas_comentarios_notificacao
  after insert or update of tipo on public.curtidas_comentarios
  for each row execute function public.notificar_comentario_reacao();

-- Novo comentário no versículo: avisa quem reagiu e quem já comentou naquele dia.
create or replace function public.notificar_versiculo_comentario()
returns trigger language plpgsql security definer set search_path=public as $$
declare destinatario uuid;
begin
  if new.status_moderacao<>'publicado' then return new; end if;
  if tg_op='UPDATE' and old.status_moderacao='publicado' then return new; end if;
  for destinatario in
    select perfil_id from public.curtidas_dia where data=new.data
    union
    select perfil_id from public.comentarios_dia
      where data=new.data and status_moderacao='publicado'
  loop
    perform public.criar_notificacao(destinatario,new.perfil_id,'comentarios_reagi','versiculo_comentario',
      'Versículo do dia',
      public.notificacao_nome(new.perfil_id)||' comentou no versículo do dia: “'||left(new.texto,120)||'”',
      './#comunidade',new.id,'versiculo_comentario:'||new.id||':'||destinatario);
  end loop;
  return new;
end $$;
drop trigger if exists comentarios_dia_notificacao on public.comentarios_dia;
create trigger comentarios_dia_notificacao
  after insert or update of status_moderacao on public.comentarios_dia
  for each row execute function public.notificar_versiculo_comentario();

-- Reação ao versículo: avisa quem comentou naquele dia.
create or replace function public.notificar_versiculo_reacao()
returns trigger language plpgsql security definer set search_path=public as $$
declare destinatario uuid;
begin
  if tg_op='UPDATE' and old.tipo is not distinct from new.tipo then return new; end if;
  for destinatario in
    select distinct perfil_id from public.comentarios_dia
      where data=new.data and status_moderacao='publicado'
  loop
    perform public.criar_notificacao(destinatario,new.perfil_id,'comentarios_reagi','versiculo_reacao',
      'Versículo do dia',
      public.notificacao_nome(new.perfil_id)||' reagiu ao versículo do dia: '||public.reacao_rotulo(new.tipo),
      './#comunidade',null,
      'versiculo_reacao:'||new.data||':'||new.perfil_id||':'||new.tipo||':'||destinatario);
  end loop;
  return new;
end $$;
drop trigger if exists curtidas_dia_notificacao on public.curtidas_dia;
create trigger curtidas_dia_notificacao
  after insert or update of tipo on public.curtidas_dia
  for each row execute function public.notificar_versiculo_reacao();

-- Postagens de pastores/equipe: avisos publicados e devocionais aprovados,
-- só para quem a audiência alcança.
create or replace function public.notificar_postagem(
  p_autor uuid, p_igreja uuid, p_audiencia text, p_tipo text,
  p_titulo text, p_texto text, p_ref uuid, p_chave text)
returns void language plpgsql security definer set search_path=public as $$
declare destinatario uuid; pref text;
begin
  pref := case when exists(
      select 1 from public.papeis
      where perfil_id=p_autor and papel='pastor' and ativo
        and (p_igreja is null or igreja_id=p_igreja))
    then 'pastores' else 'avisos_devocionais' end;
  for destinatario in
    select p.id from public.perfis p
    where p_igreja is null or p_audiencia in ('todos','geral')
       or exists(select 1 from public.vinculos_igreja v
                 where v.perfil_id=p.id and v.igreja_id=p_igreja
                   and (p_audiencia='membros_seguidores' or v.tipo='membro'))
  loop
    perform public.criar_notificacao(destinatario,p_autor,pref,p_tipo,
      p_titulo,p_texto,'./#comunidade',p_ref,p_chave||':'||destinatario);
  end loop;
end $$;

create or replace function public.notificar_aviso()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.pausado then return new; end if;
  if tg_op='UPDATE' and not old.pausado then return new; end if;
  perform public.notificar_postagem(new.autor_id,new.igreja_id,new.audiencia::text,
    'aviso','Novo aviso',coalesce(nullif(new.titulo,''),left(new.texto,120)),
    new.id,'aviso:'||new.id);
  return new;
end $$;
drop trigger if exists avisos_notificacao on public.avisos;
create trigger avisos_notificacao
  after insert or update of pausado on public.avisos
  for each row execute function public.notificar_aviso();

create or replace function public.notificar_devocional()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.status<>'aprovado' then return new; end if;
  if tg_op='UPDATE' and old.status='aprovado' then return new; end if;
  perform public.notificar_postagem(new.autor_id,new.igreja_id,new.audiencia::text,
    'devocional','Devocional novo',
    coalesce(nullif(new.titulo,''),'Devocional')||
      case when coalesce(new.autor_nome,'')<>'' then ' · '||new.autor_nome else '' end,
    new.id,'devocional:'||new.id);
  return new;
end $$;
drop trigger if exists devocionais_notificacao on public.devocionais;
create trigger devocionais_notificacao
  after insert or update of status on public.devocionais
  for each row execute function public.notificar_devocional();
