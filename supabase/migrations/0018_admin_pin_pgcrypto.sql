-- Correção PIN Admin (29/12/2026): no Supabase o pgcrypto fica no
-- schema extensions; as funções da 0016 só enxergavam public, então
-- admin_pin_status abria a tela, mas crypt()/gen_salt() falhavam ao
-- criar/verificar/recuperar o PIN. Idempotente.
create extension if not exists pgcrypto with schema extensions;
alter function public.admin_pin_definir(text,text)
  set search_path=public,extensions;
alter function public.admin_pin_verificar(text)
  set search_path=public,extensions;
alter function public.admin_pin_recuperar(text,text)
  set search_path=public,extensions;
