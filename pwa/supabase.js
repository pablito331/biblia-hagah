// Cliente leve do Supabase (REST, sem SDK) — PWA e APK (WebView) usam o mesmo.
// Config pública injetada no build a partir de Secrets: SUPABASE_URL e
// SUPABASE_ANON_KEY. A anon key é pública por desenho: quem protege os dados
// é o RLS ligado em todas as tabelas. service_role NUNCA vai no app.
// Sem config ou offline: devolve null e o app segue com o que tem guardado
// (Drive/cache local), sem erro na tela e sem mock.
(function () {
  const cfg = (window.HAGAH_CONFIG && window.HAGAH_CONFIG.supabase) || {};
  const url = (cfg.url || "").replace(/\/$/, "");
  const anon = cfg.anonKey || "";
  const headers = { apikey: anon, Authorization: `Bearer ${anon}` };
  const ativo = Boolean(url && anon);

  async function get(caminho) {
    if (!ativo) return null;
    try {
      const r = await fetch(url + caminho, { headers });
      if (!r.ok) return null;
      return await r.json();
    } catch { return null; }
  }

  window.HagahSupabase = {
    ativo,
    // Ping leve de saúde (também conta como atividade do projeto).
    saude: () => get("/functions/v1/saude"),
    // Versículo do dia: Edge Function com cache diário no servidor;
    // a chave da YouVersion fica só no secret do Supabase.
    versiculoDoDia: () => get("/functions/v1/versiculo-do-dia"),
    igrejas: (cidade) => get(
      "/rest/v1/igrejas?select=id,nome,cidade,estado,endereco,denominacao&ativa=eq.true" +
      (cidade ? `&cidade=ilike.${encodeURIComponent(cidade)}` : "") +
      "&order=cidade.asc,nome.asc"),
    avisos: () => get(
      "/rest/v1/avisos?select=id,titulo,texto,convite,valido_ate,igreja_id,audiencia" +
      "&pausado=eq.false&order=criado_em.desc&limit=20"),
    devocionaisAprovados: () => get(
      "/rest/v1/devocionais?select=id,titulo,texto,autor_nome,livro,capitulo,versiculo,valido_de,valido_ate,igreja_id,audiencia,video_youtube" +
      "&status=eq.aprovado&order=valido_de.asc&limit=50"),
  };

  // Ao abrir: ping de saúde em segundo plano (não trava a tela).
  if (ativo) window.HagahSupabase.saude();
})();
