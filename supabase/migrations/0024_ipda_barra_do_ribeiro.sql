-- IPDA de Barra do Ribeiro, dados informados por Pablo.
insert into public.igrejas
  (nome,cidade,estado,endereco,denominacao,detalhes,ativa)
select 'IPDA - Igreja Pentecostal Deus é Amor Barra do Ribeiro',
  'Barra do Ribeiro','RS',
  'Rua Professora Isaura Soares Souza, 104 - Centro',
  'Pentecostal Deus é Amor',
  'Facebook: https://www.facebook.com/barradoribeiroipda',true
where not exists(
  select 1 from public.igrejas
  where cidade ilike 'Barra do Ribeiro'
    and (nome ilike '%IPDA%' or nome ilike '%pentecostal%deus%amor%')
);

update public.igrejas
set endereco='Rua Professora Isaura Soares Souza, 104 - Centro',
    denominacao=coalesce(nullif(denominacao,''),'Pentecostal Deus é Amor'),
    detalhes=case
      when coalesce(detalhes,'') ilike '%facebook.com/barradoribeiroipda%'
        then detalhes
      else ltrim(coalesce(detalhes,'') ||
        ' Facebook: https://www.facebook.com/barradoribeiroipda')
    end,
    ativa=true
where cidade ilike 'Barra do Ribeiro'
  and (nome ilike '%IPDA%' or nome ilike '%pentecostal%deus%amor%');
