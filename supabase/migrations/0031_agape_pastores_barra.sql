-- Igreja Comunidade Ágape Amor de Deus (Barra do Ribeiro): pastores
-- atuais nos detalhes públicos, com títulos simples.
-- Preserva endereço, culto de sexta às 20h e o Facebook já cadastrado;
-- sem telefone/email e sem nota interna na tela.

update public.igrejas
set detalhes = 'Pastora: Eva Regina Chagas Sampaio. '
  || 'Pastor local: Elton Roloff. '
  || 'Culto às sextas-feiras às 20h. '
  || 'Facebook: https://www.facebook.com/agape.barra.do.ribeiro'
where cidade ilike 'Barra do Ribeiro'
  and nome ilike '%comunidade%gape%';
