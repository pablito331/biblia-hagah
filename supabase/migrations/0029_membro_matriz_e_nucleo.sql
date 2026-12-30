-- Membro da matriz e do núcleo ao mesmo tempo.
-- vinculos_igreja já permite vários vínculos "membro" por pessoa
-- (chave perfil_id+igreja_id); quem forçava uma só era o app, que
-- rebaixava a anterior para "seguidor" — corrigido no PWA.
-- perfis.igreja_id continua só como igreja principal (compatibilidade).
--
-- Audiência: aviso/devocional da matriz alcança também quem é membro
-- (ou seguidor, conforme a audiência) de uma congregação dela.
-- Quem é membro das duas recebe uma vez só (chave da notificação).

-- Congregações da Assembleia de Deus em Barra do Ribeiro que faltavam:
-- Pavão e Mate Doce, dentro da Matriz. Sem endereço inventado —
-- só nome e bairro, como o Pablo informou.
insert into public.igrejas
  (nome, cidade, estado, endereco, denominacao, detalhes, ativa,
   logo_url, igreja_mae_id)
select 'Assembleia de Deus - Pavão', mae.cidade, mae.estado, null,
       mae.denominacao, 'Congregação no bairro Pavão.', true,
       mae.logo_url, mae.id
from public.igrejas mae
where mae.cidade ilike 'Barra do Ribeiro'
  and mae.nome ilike '%AD Barra (Matriz)%'
  and not exists (
    select 1 from public.igrejas i
    where i.cidade ilike 'Barra do Ribeiro'
      and i.nome ilike '%Assembleia de Deus - Pavão%');

insert into public.igrejas
  (nome, cidade, estado, endereco, denominacao, detalhes, ativa,
   logo_url, igreja_mae_id)
select 'Assembleia de Deus - Mate Doce', mae.cidade, mae.estado, null,
       mae.denominacao, 'Congregação no bairro Mate Doce.', true,
       mae.logo_url, mae.id
from public.igrejas mae
where mae.cidade ilike 'Barra do Ribeiro'
  and mae.nome ilike '%AD Barra (Matriz)%'
  and not exists (
    select 1 from public.igrejas i
    where i.cidade ilike 'Barra do Ribeiro'
      and i.nome ilike '%Assembleia de Deus - Mate Doce%');

-- Notificação de postagem: audiência alcança todas as igrejas da
-- pessoa, e o núcleo recebe o que é da matriz.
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
                 left join public.igrejas i on i.id = v.igreja_id
                 where v.perfil_id=p.id
                   and (v.igreja_id=p_igreja or i.igreja_mae_id=p_igreja)
                   and (p_audiencia='membros_seguidores' or v.tipo='membro'))
  loop
    perform public.criar_notificacao(destinatario,p_autor,pref,p_tipo,
      p_titulo,p_texto,'./#comunidade',p_ref,p_chave||':'||destinatario);
  end loop;
end $$;

-- RLS: mesma regra na função alcanca(igreja, audiência) usada pelas
-- políticas de avisos/devocionais. Recria com a assinatura exata que
-- já existe no banco (o tipo da audiência pode ser enum).
do $$
declare
  assinatura text;
begin
  select pg_get_function_identity_arguments(p.oid) into assinatura
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'alcanca'
  limit 1;
  if assinatura is null then
    return;
  end if;
  execute format($f$
    create or replace function public.alcanca(%s)
    returns boolean language sql stable security definer
    set search_path=public as $body$
      select $1 is null
        or $2::text in ('todos','geral')
        or exists (
          select 1 from public.vinculos_igreja v
          left join public.igrejas i on i.id = v.igreja_id
          where v.perfil_id = auth.uid()
            and (v.igreja_id = $1 or i.igreja_mae_id = $1)
            and ($2::text = 'membros_seguidores' or v.tipo = 'membro'))
        or exists (select 1 from public.perfis pf
                   where pf.id = auth.uid() and pf.igreja_id = $1)
    $body$
  $f$, assinatura);
end $$;
