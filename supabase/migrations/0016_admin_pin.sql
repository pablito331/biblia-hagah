-- PIN Admin individual: hash no servidor, nunca senha compartilhada.
create extension if not exists pgcrypto with schema extensions;
create table if not exists public.admin_pins(
 perfil_id uuid primary key references public.perfis(id) on delete cascade,
 pin_hash text not null,
 recuperacao_hash text,
 tentativas int not null default 0,
 bloqueado_ate timestamptz,
 atualizado_em timestamptz not null default now());
alter table public.admin_pins enable row level security;
revoke all on public.admin_pins from anon,authenticated,public;
create or replace function public.admin_tem_acesso() returns boolean
language sql stable security definer set search_path=public,extensions as $$
 select exists(select 1 from public.papeis where perfil_id=auth.uid() and ativo and papel in ('admin','equipe','pastor')) $$;
create or replace function public.admin_pin_status() returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare r public.admin_pins;
begin
 if not public.admin_tem_acesso() then return jsonb_build_object('acesso',false); end if;
 select * into r from public.admin_pins where perfil_id=auth.uid();
 return jsonb_build_object('acesso',true,'configurado',r.perfil_id is not null,
  'bloqueado_ate',r.bloqueado_ate);
end $$;
create or replace function public.admin_pin_definir(pin text, pin_atual text default null)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare r public.admin_pins; codigo text;
begin
 if not public.admin_tem_acesso() then raise exception 'sem acesso'; end if;
 if pin !~ '^[0-9]{4,8}$' then raise exception 'PIN deve ter 4 a 8 números'; end if;
 select * into r from public.admin_pins where perfil_id=auth.uid();
 if r.perfil_id is not null and (pin_atual is null or r.pin_hash <> crypt(pin_atual,r.pin_hash)) then
  raise exception 'PIN atual incorreto'; end if;
 codigo := upper(substr(md5(gen_random_uuid()::text),1,4)||'-'||substr(md5(gen_random_uuid()::text),1,4)||'-'||substr(md5(gen_random_uuid()::text),1,4));
 insert into public.admin_pins(perfil_id,pin_hash,recuperacao_hash,tentativas,bloqueado_ate,atualizado_em)
 values(auth.uid(),crypt(pin,gen_salt('bf')),crypt(codigo,gen_salt('bf')),0,null,now())
 on conflict(perfil_id) do update set pin_hash=excluded.pin_hash,
  recuperacao_hash=excluded.recuperacao_hash,tentativas=0,bloqueado_ate=null,atualizado_em=now();
 return jsonb_build_object('ok',true,'codigo_recuperacao',codigo);
end $$;
create or replace function public.admin_pin_verificar(pin text) returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare r public.admin_pins;
begin
 if not public.admin_tem_acesso() then return jsonb_build_object('ok',false); end if;
 select * into r from public.admin_pins where perfil_id=auth.uid();
 if r.perfil_id is null then return jsonb_build_object('ok',false,'configurado',false); end if;
 if r.bloqueado_ate is not null and r.bloqueado_ate>now() then
  return jsonb_build_object('ok',false,'bloqueado_ate',r.bloqueado_ate); end if;
 if r.pin_hash=crypt(pin,r.pin_hash) then
  update public.admin_pins set tentativas=0,bloqueado_ate=null where perfil_id=auth.uid();
  return jsonb_build_object('ok',true);
 end if;
 update public.admin_pins set tentativas=tentativas+1,
  bloqueado_ate=case when tentativas+1>=5 then now()+interval '5 minutes' else null end
 where perfil_id=auth.uid();
 return jsonb_build_object('ok',false);
end $$;
create or replace function public.admin_pin_recuperar(codigo text,pin_novo text)
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare r public.admin_pins; novo text;
begin
 if not public.admin_tem_acesso() then raise exception 'sem acesso'; end if;
 if pin_novo !~ '^[0-9]{4,8}$' then raise exception 'PIN deve ter 4 a 8 números'; end if;
 select * into r from public.admin_pins where perfil_id=auth.uid();
 if r.perfil_id is null or r.recuperacao_hash is null or r.recuperacao_hash<>crypt(upper(trim(codigo)),r.recuperacao_hash) then
  raise exception 'código de recuperação incorreto'; end if;
 novo := upper(substr(md5(gen_random_uuid()::text),1,4)||'-'||substr(md5(gen_random_uuid()::text),1,4)||'-'||substr(md5(gen_random_uuid()::text),1,4));
 update public.admin_pins set pin_hash=crypt(pin_novo,gen_salt('bf')),
  recuperacao_hash=crypt(novo,gen_salt('bf')),tentativas=0,bloqueado_ate=null,atualizado_em=now()
 where perfil_id=auth.uid();
 return jsonb_build_object('ok',true,'codigo_recuperacao',novo);
end $$;
-- Admin geral pode apagar PIN de outra pessoa (ela cria outro ao entrar);
-- nunca vê nem define a senha dela.
create or replace function public.admin_pin_redefinir_outro(alvo uuid) returns boolean
language plpgsql security definer set search_path=public,extensions as $$
begin
 if not public.eh_admin() then raise exception 'só admin geral'; end if;
 delete from public.admin_pins where perfil_id=alvo;
 return true;
end $$;
revoke all on function public.admin_pin_status(),public.admin_pin_definir(text,text),
 public.admin_pin_verificar(text),public.admin_pin_recuperar(text,text),
 public.admin_pin_redefinir_outro(uuid) from public,anon;
grant execute on function public.admin_pin_status(),public.admin_pin_definir(text,text),
 public.admin_pin_verificar(text),public.admin_pin_recuperar(text,text),
 public.admin_pin_redefinir_outro(uuid) to authenticated;
