-- Filiais/congregações dentro da igreja mãe (mesma cidade).
-- Na lista da cidade aparece só a mãe; as congregações ficam dentro
-- da página dela. igreja_mae_id nulo = igreja mãe/independente.
alter table public.igrejas
  add column if not exists igreja_mae_id uuid
    references public.igrejas(id) on delete set null;

create index if not exists igrejas_mae_idx
  on public.igrejas (igreja_mae_id)
  where igreja_mae_id is not null;

-- Uma igreja não pode ser mãe de si mesma, a mãe não pode ser filial
-- de outra (um nível só) e mãe e filial ficam na mesma cidade.
create or replace function public.igrejas_validar_mae()
returns trigger
language plpgsql
as $$
declare
  mae record;
begin
  if new.igreja_mae_id is null then
    return new;
  end if;
  if new.igreja_mae_id = new.id then
    raise exception 'Uma igreja não pode ser filial dela mesma.';
  end if;
  select id, cidade, estado, igreja_mae_id into mae
    from public.igrejas where id = new.igreja_mae_id;
  if not found then
    raise exception 'Igreja mãe não encontrada.';
  end if;
  if mae.igreja_mae_id is not null then
    raise exception 'A igreja mãe não pode ser filial de outra.';
  end if;
  if lower(coalesce(mae.cidade, '')) <> lower(coalesce(new.cidade, ''))
     or lower(coalesce(mae.estado, '')) <> lower(coalesce(new.estado, '')) then
    raise exception 'Filial e igreja mãe precisam ficar na mesma cidade.';
  end if;
  if exists (select 1 from public.igrejas where igreja_mae_id = new.id) then
    raise exception 'Esta igreja já tem congregações; ela não pode virar filial.';
  end if;
  return new;
end;
$$;

drop trigger if exists igrejas_validar_mae on public.igrejas;
create trigger igrejas_validar_mae
  before insert or update of igreja_mae_id, cidade, estado
  on public.igrejas
  for each row execute function public.igrejas_validar_mae();

-- AD Serrinha é congregação da AD Barra (Matriz), na mesma cidade.
update public.igrejas filial
set igreja_mae_id = mae.id
from public.igrejas mae
where filial.cidade ilike 'Barra do Ribeiro'
  and filial.nome ilike '%Assembleia de Deus - Serrinha%'
  and mae.cidade ilike 'Barra do Ribeiro'
  and mae.nome ilike '%AD Barra (Matriz)%'
  and filial.igreja_mae_id is distinct from mae.id;
