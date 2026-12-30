// Cliente leve do Supabase (REST, sem SDK) — PWA e APK (WebView) usam o mesmo.
// Config pública injetada no deploy: window.HAGAH_CONFIG.supabase
// {url, anonKey}. A anon key é pública por desenho: quem protege os dados
// é o RLS ligado em todas as tabelas. service_role NUNCA vai no app.
// Sessão da pessoa: localStorage "hagah_sessao" {id, email, token},
// gravada pelo Perfil (app.js). Com sessão, o REST vai com o token dela
// (auth.uid() nas políticas); sem sessão, vai só com a anon key e o RLS
// entrega apenas o público. Sem config ou offline: devolve null/erro e
// a tela mostra "Em breve." — sem mock e sem erro inventado.
(function () {
  "use strict";

  function config() {
    var cfg = (window.HAGAH_CONFIG && window.HAGAH_CONFIG.supabase) || {};
    var url = String(cfg.url || "").replace(/\/$/, "");
    var anon = cfg.anonKey || "";
    return url && anon ? { url: url, anon: anon } : null;
  }

  function sessao() {
    try {
      var s = JSON.parse(localStorage.getItem("hagah_sessao") || "null");
      return s && s.token ? s : null;
    } catch (e) { return null; }
  }

  // REST genérico. Resolve sempre (nunca rejeita) com
  // {ok, status, dados, total} — total vem do Content-Range quando a
  // chamada pede count=exact no Prefer. Sem config: ok=false, status=0.
  function rest(metodo, caminho, corpo, opcoes) {
    var cfg = config();
    if (!cfg) return Promise.resolve({ ok: false, status: 0, dados: null, total: null });
    opcoes = opcoes || {};
    var s = opcoes.autenticado === false ? null : sessao();
    var headers = {
      apikey: cfg.anon,
      Authorization: "Bearer " + ((s && s.token) || cfg.anon),
      "Content-Type": "application/json"
    };
    if (opcoes.prefer) headers.Prefer = opcoes.prefer;
    else if (metodo !== "GET") headers.Prefer = "return=minimal";
    return fetch(cfg.url + caminho, {
      method: metodo,
      headers: headers,
      body: corpo != null ? JSON.stringify(corpo) : undefined
    }).then(function (r) {
      var faixa = r.headers && r.headers.get ? r.headers.get("content-range") : null;
      var total = faixa && faixa.indexOf("/") >= 0
        ? Number(faixa.split("/")[1]) : null;
      if (Number.isNaN(total)) total = null;
      return r.text().then(function (texto) {
        var dados = null;
        if (texto) { try { dados = JSON.parse(texto); } catch (e) { dados = null; } }
        return { ok: r.ok, status: r.status, dados: dados, total: total };
      });
    }).catch(function () {
      return { ok: false, status: 0, dados: null, total: null };
    });
  }

  function get(caminho) {
    return rest("GET", caminho).then(function (r) { return r.ok ? r.dados : null; });
  }

  var api = {
    config: config,
    sessao: sessao,
    rest: rest,
    get: get,
    // Ping leve de saúde (também conta como atividade do projeto).
    saude: function () { return get("/functions/v1/saude"); },
    // Versículo do dia: Edge Function com cache diário no servidor;
    // a chave da YouVersion fica só no secret do Supabase.
    versiculoDoDia: function () { return get("/functions/v1/versiculo-do-dia"); },
    igrejas: function (cidade) {
      return get("/rest/v1/igrejas?select=id,nome,cidade,estado,endereco,denominacao,detalhes,logo_url,igreja_mae_id" +
        "&ativa=eq.true" +
        (cidade ? "&cidade=ilike." + encodeURIComponent(cidade) : "") +
        "&order=cidade.asc,nome.asc");
    },
    avisos: function () {
      return get("/rest/v1/avisos?select=id,titulo,texto,convite,valido_de,valido_ate," +
        "igreja_id,audiencia,autor_id,criado_em" +
        "&pausado=eq.false&order=criado_em.desc&limit=50");
    },
    devocionaisAprovados: function () {
      return get("/rest/v1/devocionais?select=id,titulo,texto,autor_nome,livro,capitulo," +
        "versiculo,valido_de,valido_ate,igreja_id,audiencia,video_youtube" +
        "&status=eq.aprovado&order=valido_de.asc&limit=50");
    }
  };
  Object.defineProperty(api, "ativo", {
    enumerable: true,
    get: function () { return Boolean(config()); }
  });
  window.HagahSupabase = api;

  // Ao abrir: ping de saúde em segundo plano (não trava a tela).
  if (api.ativo) api.saude();
})();
