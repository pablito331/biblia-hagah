-- Logo das igrejas, Facebook da Universal de Barra do Ribeiro,
-- cadastro da Primeira Igreja Batista e limpeza de repetições.
-- Nenhum email público entra aqui; email de igreja, quando houver,
-- continua só no schema interno não exposto.

alter table public.igrejas add column if not exists logo_url text;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('igrejas-logos','igrejas-logos',true,2097152,
  array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,
  file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists igrejas_logos_leitura on storage.objects;
create policy igrejas_logos_leitura on storage.objects
  for select using(bucket_id='igrejas-logos');

drop policy if exists igrejas_logos_criar on storage.objects;
create policy igrejas_logos_criar on storage.objects
  for insert to authenticated
  with check(bucket_id='igrejas-logos' and (
    public.eh_admin() or public.eh_equipe('gerenciar') or
    ((storage.foldername(name))[1] ~
      '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
     and public.pastor_da(((storage.foldername(name))[1])::uuid))
  ));

drop policy if exists igrejas_logos_atualizar on storage.objects;
create policy igrejas_logos_atualizar on storage.objects
  for update to authenticated
  using(bucket_id='igrejas-logos' and (
    public.eh_admin() or public.eh_equipe('gerenciar') or
    ((storage.foldername(name))[1] ~
      '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
     and public.pastor_da(((storage.foldername(name))[1])::uuid))
  ))
  with check(bucket_id='igrejas-logos' and (
    public.eh_admin() or public.eh_equipe('gerenciar') or
    ((storage.foldername(name))[1] ~
      '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
     and public.pastor_da(((storage.foldername(name))[1])::uuid))
  ));

drop policy if exists igrejas_logos_apagar on storage.objects;
create policy igrejas_logos_apagar on storage.objects
  for delete to authenticated
  using(bucket_id='igrejas-logos' and (
    public.eh_admin() or public.eh_equipe('gerenciar') or
    ((storage.foldername(name))[1] ~
      '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
     and public.pastor_da(((storage.foldername(name))[1])::uuid))
  ));

-- Facebook informado por Pablo para a Universal de Barra do Ribeiro.
update public.igrejas
set detalhes = ltrim(coalesce(detalhes,'') ||
  ' Facebook: https://www.facebook.com/universalbarradoribeirors')
where cidade ilike 'Barra do Ribeiro' and nome ilike '%universal%'
  and coalesce(detalhes,'') not ilike '%facebook.com/universalbarradoribeirors%';

-- Primeira Igreja Batista de Barra do Ribeiro (perfil informado por Pablo).
insert into public.igrejas
  (nome,cidade,estado,endereco,denominacao,detalhes,ativa)
select 'Primeira Igreja Batista Barra do Ribeiro','Barra do Ribeiro','RS',
  'Rua Lauro Guimarães, 455 - Três Vendas','Batista',
  'Facebook: https://www.facebook.com/profile.php?id=61558815594689',true
where not exists(
  select 1 from public.igrejas
  where cidade ilike 'Barra do Ribeiro'
    and nome ilike '%primeira%igreja%batista%'
);

update public.igrejas
set endereco='Rua Lauro Guimarães, 455 - Três Vendas',
    denominacao=coalesce(nullif(denominacao,''),'Batista'),
    detalhes=case
      when coalesce(detalhes,'') ilike '%61558815594689%' then detalhes
      else ltrim(coalesce(detalhes,'') ||
        ' Facebook: https://www.facebook.com/profile.php?id=61558815594689')
    end,
    ativa=true
where cidade ilike 'Barra do Ribeiro'
  and nome ilike '%primeira%igreja%batista%';

-- Endereço não precisa repetir cidade/UF, que já têm campos próprios.
-- O CEP, quando existe, é preservado.
update public.igrejas
set endereco=regexp_replace(endereco,
  '\s*[-,]\s*Barra do Ribeiro\s*[-/]\s*RS\s*,\s*([0-9]{5}-[0-9]{3})\s*$',
  ' - CEP \1','i')
where cidade ilike 'Barra do Ribeiro' and endereco is not null;

update public.igrejas
set endereco=regexp_replace(endereco,
  '\s*[-,]\s*Barra do Ribeiro\s*[-/]?\s*RS\s*$','','i')
where cidade ilike 'Barra do Ribeiro' and endereco is not null;

-- Remove frases exatamente repetidas dos detalhes, preservando a
-- primeira ocorrência e qualquer informação única.
do $$
declare
  r record;
  partes text[];
  limpas text[];
  parte text;
  chave text;
begin
  for r in select id,detalhes from public.igrejas
           where detalhes is not null and btrim(detalhes)<>''
  loop
    partes:=regexp_split_to_array(btrim(r.detalhes),'\.\s+');
    limpas:='{}';
    foreach parte in array partes loop
      parte:=btrim(regexp_replace(parte,'\s+',' ','g'));
      parte:=regexp_replace(parte,'\.$','');
      if parte='' then continue; end if;
      chave:=lower(parte);
      if length(parte)>12 and chave=any(
        select lower(x) from unnest(limpas) as x
      ) then
        continue;
      end if;
      limpas:=array_append(limpas,parte);
    end loop;
    update public.igrejas
    set detalhes=array_to_string(limpas,'. ') ||
      case when array_length(limpas,1)>0
        and limpas[array_length(limpas,1)] !~ 'https?://'
        then '.' else '' end
    where id=r.id;
  end loop;
end $$;

-- Adventista de Barra do Ribeiro: só o Facebook informado.
-- Sem endereço e sem horários: os da capa de 2023 são incertos
-- e não entram na tela pública.
insert into public.igrejas
  (nome,cidade,estado,endereco,denominacao,detalhes,ativa)
select 'Igreja Adventista do Sétimo Dia - Barra do Ribeiro',
  'Barra do Ribeiro','RS',null,'Adventista do Sétimo Dia',
  'Facebook: https://www.facebook.com/adventistacentro',true
where not exists(
  select 1 from public.igrejas
  where cidade ilike 'Barra do Ribeiro' and nome ilike '%adventista%'
);

update public.igrejas
set denominacao=coalesce(nullif(denominacao,''),'Adventista do Sétimo Dia'),
    detalhes=case
      when coalesce(detalhes,'') ilike '%facebook.com/adventistacentro%'
        then detalhes
      else ltrim(coalesce(detalhes,'') ||
        ' Facebook: https://www.facebook.com/adventistacentro')
    end,
    ativa=true
where cidade ilike 'Barra do Ribeiro' and nome ilike '%adventista%';
