-- Cache do catálogo de vídeos licenciados (YouVersion, português).
-- A Edge Function `videos` grava aqui com service_role e relê por 1 h,
-- para não chamar a YouVersion a cada abertura do app. RLS ligado sem
-- política: ninguém lê/escreve pelo cliente; só o servidor.
-- Conteúdo é só metadado + URL de stream da exibição licenciada —
-- nunca arquivo de vídeo, nunca vai para o Drive.
create table if not exists cache_videos (
  chave text primary key,              -- 'pt'
  dados jsonb not null,                -- { videos: [...] } já normalizado
  buscado_em timestamptz not null default now()
);

alter table cache_videos enable row level security;
