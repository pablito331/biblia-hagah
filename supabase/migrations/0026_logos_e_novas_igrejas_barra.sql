-- Logos oficiais das denominações famosas já cadastradas e novas igrejas
-- de Barra do Ribeiro informadas por Pablo. Logo só identifica a igreja;
-- marca de cada denominação, sem alteração, recorte ou redesenho.
-- Batista: logo da Convenção Batista Brasileira NÃO aplicada, pois a
-- filiação da Primeira Igreja Batista local à CBB não foi confirmada.

update public.igrejas set logo_url=
  'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/IURD_logo.svg/250px-IURD_logo.svg.png'
where cidade ilike 'Barra do Ribeiro' and nome ilike '%universal%';

update public.igrejas set logo_url=
  'https://images.seeklogo.com/logo-png/66/2/igreja-do-evangelho-quadrangular-logo-png_seeklogo-669346.png'
where cidade ilike 'Barra do Ribeiro'
  and (nome ilike '%quadrangular%' or nome ilike 'IEQ%');

update public.igrejas set logo_url=
  'https://images.seeklogo.com/logo-png/31/1/igreja-internacional-da-graca-de-deus-logo-png_seeklogo-318824.png'
where cidade ilike 'Barra do Ribeiro'
  and (nome ilike '%graça de deus%' or nome ilike 'IIGD%');

update public.igrejas set logo_url=
  'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4f/Igreja_Adventista_Dia.svg/330px-Igreja_Adventista_Dia.svg.png'
where cidade ilike 'Barra do Ribeiro' and nome ilike '%adventista%';

update public.igrejas set logo_url=
  'https://www.ipdaosasco.com/lovable-uploads/baeeae9c-5c06-4584-8e99-570ceed01c1a.png'
where cidade ilike 'Barra do Ribeiro'
  and (nome ilike 'IPDA%' or nome ilike '%deus é amor%');

-- Assembleia de Deus (Matriz e Gideões): símbolo AD usado pelas igrejas.
update public.igrejas set logo_url=
  'https://upload.wikimedia.org/wikipedia/commons/6/61/LogotipoAD.png'
where cidade ilike 'Barra do Ribeiro'
  and (nome ilike '%assembleia de deus%' or nome ilike '%gide%');

-- Novas igrejas de Barra do Ribeiro (idempotente por nome+cidade).
insert into public.igrejas
  (nome,cidade,estado,endereco,denominacao,detalhes,ativa)
select v.nome,'Barra do Ribeiro','RS',v.endereco,v.denominacao,v.detalhes,true
from (values
  ('Ministério Apostólico Mesa do Rei',
   'Rua João Maria Machado Santos, 75 - Cidade Nova', null,
   'Cultos: quartas às 20h e domingos às 19h. Facebook: https://www.facebook.com/people/100091691959771'),
  ('IPAD Ministério Restauração',
   'Rua Marechal Floriano, 375', 'Assembleia de Deus', null),
  ('Igreja Arca da Aliança', null, null,
   'Instagram: @igreja_arcadaaliancars'),
  ('Congregação Cristã no Brasil - Central',
   'Rua das Extremosas, 129', 'Congregação Cristã no Brasil',
   'Cultos: terças às 20h e sábados às 19h30'),
  -- IECLB não confirmado nas fontes públicas consultadas: denominação
  -- fica vazia até confirmação, sem afirmar vínculo luterano.
  ('Igreja El Schadai',
   'Rua Coronel Araújo Ribeiro, 937', null, null),
  ('Assembleia de Deus - Serrinha',
   'Estrada da Serrinha, Rua Pastor Eurico Silva, 6',
   'Assembleia de Deus', null)
) as v(nome,endereco,denominacao,detalhes)
where not exists(
  select 1 from public.igrejas i
  where i.cidade ilike 'Barra do Ribeiro'
    and lower(i.nome)=lower(v.nome)
);

-- Logo AD também na congregação da Serrinha recém-cadastrada.
update public.igrejas set logo_url=
  'https://upload.wikimedia.org/wikipedia/commons/6/61/LogotipoAD.png'
where cidade ilike 'Barra do Ribeiro' and nome ilike '%serrinha%';
