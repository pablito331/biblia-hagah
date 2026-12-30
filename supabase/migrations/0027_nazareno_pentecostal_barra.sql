-- Igreja Nazareno Pentecostal de Barra do Ribeiro.
-- Sem telefone público nos detalhes.
insert into public.igrejas
  (nome,cidade,estado,endereco,denominacao,detalhes,ativa)
select 'Igreja Nazareno Pentecostal','Barra do Ribeiro','RS',
  'Avenida Carlos Augusto Evangelista Py, 3305','Nazareno Pentecostal',
  'Cultos: quintas e domingos das 20h às 21h. Facebook: https://www.facebook.com/IgrejaNazarenoPentecostal',
  true
where not exists(
  select 1 from public.igrejas
  where cidade ilike 'Barra do Ribeiro'
    and nome ilike '%nazareno%pentecostal%'
);

update public.igrejas
set endereco='Avenida Carlos Augusto Evangelista Py, 3305',
    denominacao=coalesce(nullif(denominacao,''),'Nazareno Pentecostal'),
    detalhes=case
      when coalesce(detalhes,'') ilike '%IgrejaNazarenoPentecostal%'
        then detalhes
      else ltrim(coalesce(detalhes,'') ||
        ' Cultos: quintas e domingos das 20h às 21h. Facebook: https://www.facebook.com/IgrejaNazarenoPentecostal')
    end,
    ativa=true
where cidade ilike 'Barra do Ribeiro'
  and nome ilike '%nazareno%pentecostal%';
