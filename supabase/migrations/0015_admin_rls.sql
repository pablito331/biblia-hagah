-- Admin dentro do Hagah: reforço RLS por nível. Idempotente.
-- Pastor só própria igreja; equipe aprova/gerencia conforme liberação; admin geral.
drop policy if exists devocionais_leitura on public.devocionais;
create policy devocionais_leitura on public.devocionais for select using(
 eh_admin() or autor_id=auth.uid() or pastor_da(igreja_id)
 or (igreja_id is null and eh_equipe('aprovar'))
 or (status='aprovado' and current_date between valido_de and valido_ate and alcanca(igreja_id,audiencia)));
drop policy if exists avisos_leitura on public.avisos;
create policy avisos_leitura on public.avisos for select using(
 eh_admin() or autor_id=auth.uid() or pastor_da(igreja_id) or eh_equipe('gerenciar')
 or (not pausado and current_date between valido_de and valido_ate and alcanca(igreja_id,audiencia)));
drop policy if exists comentarios_leitura on public.comentarios_dia;
create policy comentarios_leitura on public.comentarios_dia for select using(
 (status_moderacao='publicado' and not removido) or perfil_id=auth.uid()
 or eh_admin() or pastor_da(igreja_id) or eh_equipe('aprovar'));
drop policy if exists comentarios_moderacao on public.comentarios_dia;
create policy comentarios_moderacao on public.comentarios_dia for update
 using(eh_admin() or pastor_da(igreja_id) or eh_equipe('aprovar') or perfil_id=auth.uid())
 with check(eh_admin() or pastor_da(igreja_id) or eh_equipe('aprovar') or perfil_id=auth.uid());
drop policy if exists denuncias_leitura on public.denuncias;
create policy denuncias_leitura on public.denuncias for select using(
 eh_admin() or eh_equipe('aprovar') or denunciante_id=auth.uid()
 or exists(select 1 from public.comentarios_dia c where c.id=comentario_id and pastor_da(c.igreja_id)));
drop policy if exists denuncias_resolver on public.denuncias;
create policy denuncias_resolver on public.denuncias for update
 using(eh_admin() or eh_equipe('aprovar') or exists(select 1 from public.comentarios_dia c where c.id=comentario_id and pastor_da(c.igreja_id)))
 with check(eh_admin() or eh_equipe('aprovar') or exists(select 1 from public.comentarios_dia c where c.id=comentario_id and pastor_da(c.igreja_id)));
drop policy if exists gracas_leitura on public.gracas_hoje;
create policy gracas_leitura on public.gracas_hoje for select using(
 expira_em>now() and (status_moderacao='publicado' or perfil_id=auth.uid()
 or eh_admin() or pastor_da(igreja_id) or eh_equipe('aprovar')));
drop policy if exists gracas_moderar on public.gracas_hoje;
create policy gracas_moderar on public.gracas_hoje for update
 using(perfil_id=auth.uid() or eh_admin() or pastor_da(igreja_id) or eh_equipe('aprovar'))
 with check(perfil_id=auth.uid() or eh_admin() or pastor_da(igreja_id) or eh_equipe('aprovar'));
-- Membros: pastor/admin removem vínculo da própria igreja; dono gere o seu.
drop policy if exists vinculos_dono on public.vinculos_igreja;
create policy vinculos_dono on public.vinculos_igreja for all
 using(perfil_id=auth.uid() or eh_admin() or pastor_da(igreja_id))
 with check(perfil_id=auth.uid() or eh_admin() or pastor_da(igreja_id));
-- Igrejas/papéis/trocas já têm RLS por nível nas migrations anteriores.
