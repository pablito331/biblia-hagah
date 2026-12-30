-- IEPC de Barra do Ribeiro, dados informados por Pablo.
-- A sigla não é expandida porque o nome completo não foi confirmado.
insert into public.igrejas
  (nome,cidade,estado,endereco,denominacao,detalhes,ativa)
select 'IEPC Barra do Ribeiro','Barra do Ribeiro','RS',null,null,
  'Cultos: sextas e sábados às 20h. Pastora: Maria Virginia Machado. Facebook: https://www.facebook.com/profile.php?id=61588073200978',
  true
where not exists(
  select 1 from public.igrejas
  where cidade ilike 'Barra do Ribeiro' and nome ilike '%IEPC%'
);

update public.igrejas
set detalhes=case
      when coalesce(detalhes,'') ilike '%61588073200978%' then detalhes
      else ltrim(coalesce(detalhes,'') ||
        ' Cultos: sextas e sábados às 20h. Pastora: Maria Virginia Machado. Facebook: https://www.facebook.com/profile.php?id=61588073200978')
    end,
    ativa=true
where cidade ilike 'Barra do Ribeiro' and nome ilike '%IEPC%';
