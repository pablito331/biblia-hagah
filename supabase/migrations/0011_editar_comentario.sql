-- Aplicada no Supabase biblia-hagah em 29/12/2026 (autor = perfil_id).
alter table public.comentarios_dia add column if not exists editado_em timestamptz;
drop policy if exists comentarios_autor_editar on public.comentarios_dia;
create policy comentarios_autor_editar on public.comentarios_dia for update
using (perfil_id=auth.uid()) with check (perfil_id=auth.uid());
