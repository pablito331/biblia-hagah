-- Bíblia Hagah — permissões do que fica público, item a item,
-- tudo desligado por padrão (pedido do Pablo em 29/12/2026).
-- O app já guarda no mapa leve (mapa_personalizacao.permissoes);
-- estas colunas deixam a consulta direta e auditável.
alter table public.perfis
  add column if not exists mostrar_foto boolean not null default false,
  add column if not exists anotacoes_publicas boolean not null default false,
  add column if not exists aparecer_sugestoes boolean not null default false,
  add column if not exists compartilhar_versiculos boolean not null default false,
  add column if not exists compartilhar_comentarios boolean not null default false;
-- mostrar_nome/mostrar_cidade/mostrar_igreja já existem desde o 0001,
-- também default false.
