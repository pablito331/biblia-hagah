// Bíblia Hagah PWA — aba Comunidade (JS puro, sem framework).
// Uso: HagahComunidade(elemento)
// - Versículo do dia: window.HagahSupabase.versiculoDoDia() quando existir
//   (Edge Function; a chave da YouVersion fica só no servidor). Sem dado
//   real, a tela mostra só "Em breve." — nenhum versículo inventado.
// - Curtir / comentar / compartilhar no cartão do versículo do dia.
//   Sempre guardado no aparelho (localStorage); com Supabase configurado
//   (window.HAGAH_CONFIG.supabase {url, anonKey}, injetado no deploy),
//   tenta também o REST nas tabelas curtidas_dia e
//   comentarios_dia — se o RLS recusar, fica só local,
//   sem erro na tela. Nenhuma chave mora neste arquivo.
// - Igrejas por cidade: input filtra a lista do Supabase (tabela igrejas,
//   via HagahSupabase.igrejas ou REST direto com a mesma config).
// - Sem mensagem privada: interação é só no cartão público do dia.
(function () {
  "use strict";

  var CHAVE_LOCAL = "hagah-comunidade-v1";

  function estilos() {
    if (document.getElementById("hagah-comunidade-css")) return;
    var s = document.createElement("style");
    s.id = "hagah-comunidade-css";
    s.textContent =
      ".hc-cartao{border:1px solid color-mix(in srgb,var(--texto,#26241d) 16%,transparent);" +
      "border-radius:16px;padding:16px;margin-bottom:14px}" +
      ".hc-cartao h3{margin:0 0 10px;font-size:17px}" +
      ".hc-versiculo{font-size:19px;line-height:1.55;margin:0 0 6px}" +
      ".hc-ref{font-weight:600;opacity:.8;margin:0 0 12px}" +
      ".hc-acoes{display:flex;gap:8px;flex-wrap:wrap}" +
      ".hc-botao{background:transparent;color:var(--texto,#26241d);border:1px solid " +
      "color-mix(in srgb,var(--texto,#26241d) 30%,transparent);border-radius:999px;" +
      "padding:8px 16px;font:inherit;cursor:pointer}" +
      ".hc-botao[aria-pressed='true']{background:var(--verde,#556b2f);color:#fff;border-color:transparent}" +
      ".hc-acao{background:var(--verde,#556b2f);color:#fff;border:0;border-radius:999px;" +
      "padding:9px 18px;font:inherit;cursor:pointer}" +
      ".hc-comentarios{margin-top:12px}" +
      ".hc-comentario{padding:8px 0;border-top:1px solid color-mix(in srgb,var(--texto,#26241d) 12%,transparent)}" +
      ".hc-comentario .quem{font-size:13px;opacity:.72}" +
      ".hc-campo{font:inherit;color:var(--texto,#26241d);background:var(--cartao,#fffdf7);" +
      "border:1px solid color-mix(in srgb,var(--texto,#26241d) 28%,transparent);border-radius:10px;" +
      "padding:9px 11px;width:100%}" +
      ".hc-linha{display:flex;gap:8px;margin:10px 0}.hc-linha .hc-campo{flex:1}" +
      ".hc-meta{font-size:13px;opacity:.72}" +
      ".hc-igreja{padding:10px 0;border-bottom:1px solid color-mix(in srgb,var(--texto,#26241d) 12%,transparent)}" +
      ".hc-igreja b{display:block}";
    document.head.appendChild(s);
  }

  function el(tag, classe, texto) {
    var e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto != null) e.textContent = texto;
    return e;
  }
  function semAcento(t) {
    return String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }
  function hoje() {
    return new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  }
  // Referência pode vir como passage_id ("JHN.3.16"): mostra em português.
  var nomesLivros = null;
  function referenciaPT(ref) {
    var m = String(ref || "").match(/^([1-3]?[A-Z]{2,3})\.(\d+)\.(\d+)(?:-(\d+))?$/);
    if (!m) return String(ref || "");
    var nome = (nomesLivros && nomesLivros[m[1]]) || m[1];
    return nome + " " + m[2] + ":" + m[3] + (m[4] ? "-" + m[4] : "");
  }

  // ---- Estado local (curtidas e comentários deste aparelho) ----
  function lerLocal() {
    try {
      var bruto = JSON.parse(localStorage.getItem(CHAVE_LOCAL) || "{}");
      return {
        curtidas: bruto.curtidas || {},
        comentarios: bruto.comentarios || {}
      };
    } catch (e) { return { curtidas: {}, comentarios: {} }; }
  }
  function gravarLocal(estado) {
    try { localStorage.setItem(CHAVE_LOCAL, JSON.stringify(estado)); } catch (e) { /* sem espaço: segue */ }
  }

  // ---- Supabase REST (só com config injetada; anon key pública + RLS) ----
  function configSupabase() {
    var cfg = (window.HAGAH_CONFIG && window.HAGAH_CONFIG.supabase) || {};
    var url = String(cfg.url || "").replace(/\/$/, "");
    var anon = cfg.anonKey || "";
    return url && anon ? { url: url, anon: anon } : null;
  }
  function rest(metodo, caminho, corpo) {
    var cfg = configSupabase();
    if (!cfg) return Promise.resolve(null);
    var sessao = null;
    try { sessao = JSON.parse(localStorage.getItem("hagah_sessao") || "null"); } catch (e) {}
    return fetch(cfg.url + caminho, {
      method: metodo,
      headers: {
        apikey: cfg.anon,
        Authorization: "Bearer " + ((sessao && sessao.token) || cfg.anon),
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: corpo ? JSON.stringify(corpo) : undefined
    }).then(function (r) {
      if (!r.ok) return null;
      return metodo === "GET" ? r.json().catch(function () { return null; }) : true;
    }).catch(function () { return null; });
  }

  // Normaliza as formas que a Edge Function pode devolver.
  function normalizarVersiculo(dados) {
    if (!dados || typeof dados !== "object") return null;
    var v = dados.versiculo || dados.verse || dados.data || dados;
    if (Array.isArray(v)) v = v[0] || {};
    var texto = v.texto || v.text || v.conteudo || null;
    if (!texto) return null;
    var ref = v.referencia || v.reference || v.ref || null;
    if (!ref && v.livro) {
      ref = v.livro + (v.capitulo ? " " + v.capitulo : "") +
        (v.versiculo ? ":" + v.versiculo : "");
    }
    return {
      texto: String(texto),
      referencia: ref ? referenciaPT(ref) : "",
      imagem: (v.imagem || v.image || v.imagem_url) || null,
      data: v.data || dados.data || hoje()
    };
  }

  function HagahComunidade(raiz) {
    if (!raiz) return;
    estilos();
    if (!nomesLivros) {
      fetch("dados/livros.json").then(function (r) { return r.json(); })
        .then(function (livros) {
          nomesLivros = {};
          livros.forEach(function (l) { nomesLivros[l.codigo] = l.nome; });
        }).catch(function () { nomesLivros = {}; });
    }
    raiz.innerHTML = "";
    var estado = lerLocal();

    // ---------- Versículo do dia ----------
    var cartao = el("div", "hc-cartao");
    cartao.appendChild(el("h3", null, "Versículo do dia"));
    var corpoVersiculo = el("div");
    corpoVersiculo.appendChild(el("p", "hc-meta", "Carregando…"));
    cartao.appendChild(corpoVersiculo);
    raiz.appendChild(cartao);

    function desenharVersiculo(v) {
      corpoVersiculo.innerHTML = "";
      if (!v) { corpoVersiculo.appendChild(el("p", null, "Em breve.")); return; }
      var chave = (v.data || hoje()) + "|" + (v.referencia || v.texto.slice(0, 60));

      if (v.imagem && /^https?:\/\//.test(String(v.imagem))) {
        var img = document.createElement("img");
        img.src = String(v.imagem); img.alt = "";
        img.style.cssText = "width:100%;border-radius:12px;margin-bottom:10px";
        corpoVersiculo.appendChild(img);
      }
      corpoVersiculo.appendChild(el("p", "hc-versiculo", v.texto));
      if (v.referencia) corpoVersiculo.appendChild(el("p", "hc-ref", v.referencia));

      var status = el("p", "hc-meta", "");
      var acoes = el("div", "hc-acoes");

      // Curtir
      var btnCurtir = el("button", "hc-botao", "Curtir");
      btnCurtir.type = "button";
      function pintarCurtida() {
        var curtiu = Boolean(estado.curtidas[chave]);
        btnCurtir.setAttribute("aria-pressed", curtiu ? "true" : "false");
        btnCurtir.textContent = curtiu ? "♥ Curtido" : "♡ Curtir";
      }
      pintarCurtida();
      btnCurtir.addEventListener("click", function () {
        if (estado.curtidas[chave]) delete estado.curtidas[chave];
        else estado.curtidas[chave] = true;
        gravarLocal(estado);
        pintarCurtida();
        var s1 = null; try { s1 = JSON.parse(localStorage.getItem("hagah_sessao") || "null"); } catch (e) {}
        if (s1 && s1.id) {
          if (estado.curtidas[chave]) {
            rest("POST", "/rest/v1/curtidas_dia",
              { perfil_id: s1.id, data: v.data || hoje() });
          } else {
            rest("DELETE", "/rest/v1/curtidas_dia?perfil_id=eq." +
              encodeURIComponent(s1.id) + "&data=eq." + encodeURIComponent(v.data || hoje()));
          }
        }
      });

      // Compartilhar
      var btnCompartilhar = el("button", "hc-botao", "Compartilhar");
      btnCompartilhar.type = "button";
      btnCompartilhar.addEventListener("click", function () {
        if (window.HagahCompartilhar && HagahCompartilhar.versiculo) {
          HagahCompartilhar.versiculo(v.texto, v.referencia || "");
          return;
        }
        var texto = v.referencia ? v.texto + " — " + v.referencia : v.texto;
        if (navigator.share) {
          navigator.share({ title: "Bíblia Hagah", text: texto }).catch(function () { /* cancelou */ });
        } else if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(texto).then(function () {
            status.textContent = "Copiado.";
          }).catch(function () { status.textContent = texto; });
        } else {
          status.textContent = texto;
        }
      });

      // Comentar (abre/fecha a área)
      var btnComentar = el("button", "hc-botao", "Comentar");
      btnComentar.type = "button";
      btnComentar.setAttribute("aria-expanded", "false");
      acoes.appendChild(btnCurtir);
      acoes.appendChild(btnComentar);
      acoes.appendChild(btnCompartilhar);
      corpoVersiculo.appendChild(acoes);
      corpoVersiculo.appendChild(status);

      var areaComentarios = el("div", "hc-comentarios");
      areaComentarios.hidden = true;
      var lista = el("div");
      areaComentarios.appendChild(lista);

      function desenharComentarios(remotos) {
        lista.innerHTML = "";
        var locais = estado.comentarios[chave] || [];
        var todos = [];
        (remotos || []).forEach(function (c) {
          if (c && c.texto) todos.push({ texto: c.texto, quem: c.autor_nome || null });
        });
        locais.forEach(function (c) {
          // Não duplica o que já voltou do servidor com o mesmo texto.
          if (!todos.some(function (t) { return t.texto === c.texto; })) {
            todos.push({ texto: c.texto, quem: null });
          }
        });
        if (!todos.length) {
          lista.appendChild(el("p", "hc-meta", "Nenhum comentário ainda."));
          return;
        }
        todos.forEach(function (c) {
          var div = el("div", "hc-comentario");
          if (c.quem) div.appendChild(el("div", "quem", String(c.quem)));
          div.appendChild(el("div", null, String(c.texto)));
          lista.appendChild(div);
        });
      }
      desenharComentarios(null);

      var linha = el("div", "hc-linha");
      var campo = el("input", "hc-campo");
      campo.type = "text";
      campo.placeholder = "Escreva um comentário";
      campo.setAttribute("aria-label", "Escreva um comentário");
      campo.maxLength = 500;
      var btnEnviar = el("button", "hc-acao", "Enviar");
      btnEnviar.type = "button";
      linha.appendChild(campo); linha.appendChild(btnEnviar);
      areaComentarios.appendChild(linha);
      corpoVersiculo.appendChild(areaComentarios);

      function enviarComentario() {
        var texto = campo.value.trim();
        if (!texto) return;
        if (!estado.comentarios[chave]) estado.comentarios[chave] = [];
        estado.comentarios[chave].push({ texto: texto, em: new Date().toISOString() });
        gravarLocal(estado);
        campo.value = "";
        desenharComentarios(null);
        var s2 = null; try { s2 = JSON.parse(localStorage.getItem("hagah_sessao") || "null"); } catch (e) {}
        (s2 && s2.id ? rest("POST", "/rest/v1/comentarios_dia",
          { perfil_id: s2.id, data: v.data || hoje(), texto: texto })
          : Promise.resolve(null))
          .then(function (ok) {
            status.textContent = ok ? "Comentário enviado." : "Guardado neste aparelho.";
          });
      }
      btnEnviar.addEventListener("click", enviarComentario);
      campo.addEventListener("keydown", function (e) {
        if (e.key === "Enter") enviarComentario();
      });

      btnComentar.addEventListener("click", function () {
        areaComentarios.hidden = !areaComentarios.hidden;
        btnComentar.setAttribute("aria-expanded", areaComentarios.hidden ? "false" : "true");
        if (!areaComentarios.hidden) {
          campo.focus();
          // Comentários públicos do dia, quando o Supabase estiver ligado.
          rest("GET", "/rest/v1/comentarios_dia" +
            "?select=texto,perfil_id,criado_em&removido=eq.false" +
            "&data=eq." + encodeURIComponent(v.data || hoje()) +
            "&order=criado_em.asc&limit=100")
            .then(function (remotos) {
              if (Array.isArray(remotos)) desenharComentarios(remotos);
            });
        }
      });
    }

    if (window.HagahSupabase && typeof window.HagahSupabase.versiculoDoDia === "function") {
      window.HagahSupabase.versiculoDoDia()
        .then(function (dados) { desenharVersiculo(normalizarVersiculo(dados)); })
        .catch(function () { desenharVersiculo(null); });
    } else {
      desenharVersiculo(null);
    }

    // ---------- Igrejas por cidade ----------
    var cartaoIgrejas = el("div", "hc-cartao");
    cartaoIgrejas.appendChild(el("h3", null, "Igrejas"));
    var linhaCidade = el("div", "hc-linha");
    var campoCidade = el("input", "hc-campo");
    campoCidade.type = "search";
    campoCidade.placeholder = "Sua cidade";
    campoCidade.setAttribute("aria-label", "Sua cidade");
    var btnBuscar = el("button", "hc-acao", "Buscar");
    btnBuscar.type = "button";
    linhaCidade.appendChild(campoCidade); linhaCidade.appendChild(btnBuscar);
    cartaoIgrejas.appendChild(linhaCidade);
    var listaIgrejas = el("div");
    listaIgrejas.appendChild(el("p", "hc-meta", "Carregando…"));
    cartaoIgrejas.appendChild(listaIgrejas);
    raiz.appendChild(cartaoIgrejas);

    var todasIgrejas = null; // null = ainda não buscou; [] = buscou e não há

    function desenharIgrejas() {
      listaIgrejas.innerHTML = "";
      if (todasIgrejas === null) {
        listaIgrejas.appendChild(el("p", "hc-meta", "Carregando…"));
        return;
      }
      var q = semAcento(campoCidade.value.trim());
      var filtradas = q
        ? todasIgrejas.filter(function (i) {
            return semAcento(i.cidade).indexOf(q) >= 0;
          })
        : todasIgrejas;
      if (!filtradas.length) {
        listaIgrejas.appendChild(el("p", null,
          todasIgrejas.length ? "Nenhuma igreja nessa cidade ainda." : "Em breve."));
        return;
      }
      filtradas.forEach(function (i) {
        var div = el("div", "hc-igreja");
        div.appendChild(el("b", null, String(i.nome || "")));
        var metas = [];
        var local = [i.cidade, i.estado || i.uf].filter(Boolean).join("/");
        if (local) metas.push(local);
        if (i.denominacao) metas.push(String(i.denominacao));
        if (i.endereco) metas.push(String(i.endereco));
        if (metas.length) div.appendChild(el("div", "hc-meta", metas.join(" · ")));
        listaIgrejas.appendChild(div);
      });
    }

    function buscarIgrejas() {
      var promessa;
      if (window.HagahSupabase && typeof window.HagahSupabase.igrejas === "function") {
        promessa = window.HagahSupabase.igrejas();
      } else {
        promessa = rest("GET", "/rest/v1/igrejas" +
          "?select=id,nome,cidade,estado,endereco,denominacao&ativa=eq.true" +
          "&order=cidade.asc,nome.asc");
      }
      Promise.resolve(promessa)
        .then(function (dados) {
          todasIgrejas = Array.isArray(dados) ? dados : [];
          desenharIgrejas();
        })
        .catch(function () { todasIgrejas = []; desenharIgrejas(); });
    }
    campoCidade.addEventListener("input", desenharIgrejas);
    campoCidade.addEventListener("keydown", function (e) {
      if (e.key === "Enter") desenharIgrejas();
    });
    btnBuscar.addEventListener("click", desenharIgrejas);
    buscarIgrejas();
  }

  HagahComunidade.render = HagahComunidade;
  window.HagahComunidade = HagahComunidade;
})();
