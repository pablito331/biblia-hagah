-- Redes sociais das igrejas de Barra do Ribeiro: restaura o Instagram
-- da Betel (@betelbarradoribeiro), que sumiu dos detalhes na limpeza
-- profissional, e confere as redes já conhecidas das demais igrejas.
-- Só acrescenta o que falta (idempotente), sem telefone/email e sem
-- nota interna. Igreja sem rede conhecida (IIGD) fica como está.

update public.igrejas
set detalhes = ltrim(coalesce(detalhes, '') || ' Instagram: @betelbarradoribeiro.')
where cidade ilike 'Barra do Ribeiro' and nome ilike '%betel%'
  and coalesce(detalhes, '') not ilike '%betelbarradoribeiro%';

update public.igrejas
set detalhes = ltrim(coalesce(detalhes, '') || ' Facebook: https://www.facebook.com/IgrejaBetelBarra')
where cidade ilike 'Barra do Ribeiro' and nome ilike '%betel%'
  and coalesce(detalhes, '') not ilike '%IgrejaBetelBarra%';

update public.igrejas
set detalhes = ltrim(coalesce(detalhes, '') || ' Instagram: @universalbarradoribeirooficial.')
where cidade ilike 'Barra do Ribeiro' and nome ilike '%universal%'
  and coalesce(detalhes, '') not ilike '%universalbarradoribeirooficial%';

update public.igrejas
set detalhes = ltrim(coalesce(detalhes, '') || ' Instagram: @andreia.fioravante.')
where cidade ilike 'Barra do Ribeiro'
  and (nome ilike '%quadrangular%' or nome ilike 'IEQ%')
  and coalesce(detalhes, '') not ilike '%andreia.fioravante%';

update public.igrejas
set detalhes = ltrim(coalesce(detalhes, '') || ' Instagram: @adgideoesbarradoribeiro.')
where cidade ilike 'Barra do Ribeiro' and nome ilike '%gide%'
  and coalesce(detalhes, '') not ilike '%adgideoesbarradoribeiro%';

update public.igrejas
set detalhes = ltrim(coalesce(detalhes, '') || ' Facebook: https://www.facebook.com/adbarradoribeiro')
where cidade ilike 'Barra do Ribeiro' and nome ilike '%AD Barra (Matriz)%'
  and coalesce(detalhes, '') not ilike '%facebook.com/adbarradoribeiro%';

update public.igrejas
set detalhes = ltrim(coalesce(detalhes, '') || ' Facebook: https://www.facebook.com/agape.barra.do.ribeiro')
where cidade ilike 'Barra do Ribeiro' and nome ilike '%gape%'
  and coalesce(detalhes, '') not ilike '%agape.barra.do.ribeiro%';
