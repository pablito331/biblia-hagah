-- Reações: Amém, Eita glória!, Aleluia!, Glória a Deus!, Eita glória!
-- Uma reação por pessoa em cada versículo/comentário; tocar outra troca.
alter table public.curtidas_dia add column if not exists tipo text not null default 'amem';
alter table public.curtidas_comentarios add column if not exists tipo text not null default 'amem';
alter table public.curtidas_dia drop constraint if exists curtidas_dia_tipo_check;
alter table public.curtidas_dia add constraint curtidas_dia_tipo_check check (tipo in ('amem','aleluia','gloria_a_deus','eita_gloria','tocou_alma'));
alter table public.curtidas_comentarios drop constraint if exists curtidas_comentarios_tipo_check;
alter table public.curtidas_comentarios add constraint curtidas_comentarios_tipo_check check (tipo in ('amem','aleluia','gloria_a_deus','eita_gloria','tocou_alma'));
drop policy if exists curtidas_dia_atualizar on public.curtidas_dia;
create policy curtidas_dia_atualizar on public.curtidas_dia for update using (perfil_id=auth.uid()) with check (perfil_id=auth.uid());
drop policy if exists curtidas_comentarios_atualizar on public.curtidas_comentarios;
create policy curtidas_comentarios_atualizar on public.curtidas_comentarios for update using (perfil_id=auth.uid()) with check (perfil_id=auth.uid());
