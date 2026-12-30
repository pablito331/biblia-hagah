-- Congregações da Assembleia de Deus em Barra do Ribeiro, dentro da
-- Matriz: Pavão, Mate Doce, Extremosa e Três Vendas.
-- Culto às quintas-feiras às 19h30, sem endereço (não informado).
-- Instagram da central ativo (@adbarradoribeiro) em destaque;
-- Facebook da central inativo sai dos detalhes públicos.

insert into public.igrejas
  (nome, cidade, estado, endereco, denominacao, detalhes, ativa,
   logo_url, igreja_mae_id)
select v.nome, mae.cidade, mae.estado, null, mae.denominacao,
       v.detalhes, true, mae.logo_url, mae.id
from public.igrejas mae
cross join (values
  ('Assembleia de Deus - Extremosa',
   'Congregação no bairro Extremosa. Culto às quintas-feiras às 19h30.'),
  ('Assembleia de Deus - Três Vendas',
   'Congregação no bairro Três Vendas. Culto às quintas-feiras às 19h30.')
) as v(nome, detalhes)
where mae.cidade ilike 'Barra do Ribeiro'
  and mae.nome ilike '%AD Barra (Matriz)%'
  and not exists (
    select 1 from public.igrejas i
    where i.cidade ilike 'Barra do Ribeiro' and i.nome ilike v.nome);

-- Pavão e Mate Doce (criadas na 0029) ganham o horário do culto.
update public.igrejas
set detalhes = 'Congregação no bairro Pavão. Culto às quintas-feiras às 19h30.'
where cidade ilike 'Barra do Ribeiro'
  and nome ilike '%Assembleia de Deus - Pavão%';

update public.igrejas
set detalhes = 'Congregação no bairro Mate Doce. Culto às quintas-feiras às 19h30.'
where cidade ilike 'Barra do Ribeiro'
  and nome ilike '%Assembleia de Deus - Mate Doce%';

-- Central: Instagram ativo entra; Facebook inativo não fica em destaque.
update public.igrejas
set detalhes = btrim(regexp_replace(
      coalesce(detalhes, ''),
      '\s*Facebook:\s*https?://\S+', '', 'gi'))
where cidade ilike 'Barra do Ribeiro'
  and nome ilike '%AD Barra (Matriz)%'
  and coalesce(detalhes, '') ilike '%facebook.com/adbarradoribeiro%';

update public.igrejas
set detalhes = btrim(coalesce(detalhes, '') ||
      ' Instagram: @adbarradoribeiro')
where cidade ilike 'Barra do Ribeiro'
  and nome ilike '%AD Barra (Matriz)%'
  and coalesce(detalhes, '') not ilike '%@adbarradoribeiro%';
