-- Bíblia Hagah — criar a linha em perfis quando o usuário nasce no Auth
-- (Google ou email). Sem isto, o usuário existe no Auth mas a Comunidade
-- e os papéis não o enxergam. Só o id: nome/foto não sobem por padrão.
create or replace function public.criar_perfil_novo_usuario()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.perfis (id) values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists ao_criar_usuario_criar_perfil on auth.users;
create trigger ao_criar_usuario_criar_perfil
  after insert on auth.users
  for each row execute function public.criar_perfil_novo_usuario();

-- Quem já entrou antes do gatilho também ganha a linha.
insert into public.perfis (id)
select id from auth.users
on conflict (id) do nothing;
