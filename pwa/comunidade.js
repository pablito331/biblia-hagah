// Bíblia Hagah PWA — aba Comunidade, igual ao Space, sem mock e sem
// mensagem privada: tudo é público no cartão do versículo do dia.
//
// - Versículo do dia: Edge Function versiculo-do-dia (cache diário no
//   servidor; a chave da YouVersion nunca vem para o cliente).
// - Amém/comentar/compartilhar: tabelas curtidas_dia/comentarios_dia,
//   com a sessão do Perfil (localStorage hagah_sessao {id,email,token}).
//   Quem disse amém/comentou aparece com nome/cidade/igreja só se a pessoa
//   liberou no perfil (mostrar_nome/mostrar_cidade/mostrar_igreja);
//   primeiro os da própria igreja (perfis.igreja_id), o resto só no
//   "Ver todos". Antes da primeira interação, o aviso prévio do Space.
// - Avisos: tabela avisos, filtrados por audiência (vinculos_igreja) e
//   validade; fechar guarda só neste aparelho. Sem aviso vigente, some.
// - Igrejas: tela própria fora da Comunidade (lupa no topo / item na
//   navegação), busca por nome/cidade/denominação/pastor; logado escolhe
//   a minha igreja e segue outras (vinculos_igreja membro/seguidor).
// - Enviar devocional: só dentro da aba Admin (admin.js), nunca aqui.
// - Sem config/sem dado: "Em breve." seco. Nada é inventado e nada fica
//   guardado local fingindo que foi publicado.
(function () {
  "use strict";

  var geracao = 0;
  var livrosCache = null; // Promise<[{codigo,nome,capitulos}]>

  // ---------- utilidades ----------
  function el(tag, classe, texto) {
    var e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto != null) e.textContent = texto;
    return e;
  }
  function botao(texto, classe, aoClicar) {
    var b = el("button", classe || "secundario", texto);
    b.type = "button";
    if (aoClicar) b.addEventListener("click", aoClicar);
    return b;
  }
  function semAcento(t) {
    return String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }
  function hojeISO() {
    return new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  }
  function dataCurta(iso) {
    var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[3] + "/" + m[2] : "";
  }
  function httpUrl(u) {
    return typeof u === "string" && /^https?:\/\//.test(u) ? u : null;
  }
  function lerJSON(chave, padrao) {
    try {
      var v = JSON.parse(localStorage.getItem(chave) || "null");
      return v == null ? padrao : v;
    } catch (e) { return padrao; }
  }
  function gravarJSON(chave, valor) {
    try { localStorage.setItem(chave, JSON.stringify(valor)); } catch (e) { /* sem espaço: segue */ }
  }

  function estilos() {
    if (document.getElementById("hagah-comunidade-css")) return;
    var s = document.createElement("style");
    s.id = "hagah-comunidade-css";
    s.textContent =
      ".hc-versiculo{font-family:var(--fonte-leitura,Georgia,serif);font-size:22px;line-height:1.45;margin:10px 0 6px}" +
      ".hc-acoes{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}" +
      ".hc-reacoes{display:flex;flex-wrap:wrap;gap:6px;flex:1 1 100%}" +
      ".hc-reacoes button{flex:1 1 auto;min-height:40px;padding:7px 10px;white-space:normal}" +
      ".hc-reacoes button.ativo{background:transparent!important;border-color:var(--verde);color:inherit;font-weight:800;box-shadow:inset 0 -3px 0 var(--verde)}" +
      ".hc-acoes button,.hc-acoes>a{flex:1 1 120px;min-height:44px}" +
      ".hc-acoes button[aria-pressed='true']{border-color:var(--verde);color:var(--verde);font-weight:700}" +
      ".hc-pessoas{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 0;padding:0;list-style:none}" +
      ".hc-pessoa{display:flex;align-items:center;gap:8px;border:1px solid var(--borda);border-radius:999px;padding:4px 12px 4px 4px;max-width:100%}" +
      ".hc-avatar{width:28px;height:28px;border-radius:50%;object-fit:cover;flex:none}" +
      ".hc-iniciais{width:28px;height:28px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:var(--fundo);border:1px solid var(--borda);font-size:11px;font-weight:700;color:var(--verde)}" +
      ".hc-comentarios{margin:8px 0 0;padding:0;list-style:none;display:grid;gap:8px}" +
      ".hc-comentario{display:flex;gap:10px;align-items:flex-start;text-align:left;border:1px solid var(--borda);border-radius:12px;padding:10px 12px}" +
      ".hc-comentario .hc-avatar,.hc-comentario .hc-iniciais{width:36px;height:36px}" +
      ".hc-quem{font-weight:700;font-size:14px}" +
      ".hc-detalhe{font-size:12px;color:var(--muted)}" +
      ".hc-texto{white-space:pre-wrap;margin-top:2px}" +
      ".hc-curtir-comentario{background:transparent;color:var(--muted);padding:6px 2px;font-weight:600;min-height:36px}" +
      ".hc-curtir-comentario[aria-pressed='true']{color:var(--verde)}" +
      ".hc-expandir{background:transparent;color:var(--verde);padding:8px 2px;font-weight:600;text-align:left}" +
      ".hc-aviso-publico{border:1px solid var(--verde);border-radius:12px;padding:12px;margin-top:12px}" +
      ".hc-igreja{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid var(--borda)}" +
      ".hc-igreja .hc-nome{flex:1 1 180px;min-width:0;text-align:left}" +
      ".hc-igreja .hc-nome .hc-expandir{display:block;width:100%;text-align:left;padding-left:0;padding-right:0}" +
      ".hc-igreja-card{flex-direction:column;align-items:stretch;gap:10px;padding:14px 0}" +
      ".hc-igreja-clicavel{cursor:pointer}" +
      ".hc-igreja-card .hc-nome{flex:none;width:100%}" +
      ".hc-igreja-card .selo{align-self:flex-start}" +
      ".hc-igreja-acoes{display:flex;flex-wrap:wrap;gap:8px;width:100%}" +
      ".hc-igreja-acoes>button,.hc-igreja-acoes>a{flex:1 1 140px;min-height:44px;text-align:center}" +
      ".hc-igreja-topo{display:flex;align-items:flex-start;gap:12px;width:100%;min-width:0}" +
      ".hc-igreja-topo .hc-nome{flex:1 1 auto;min-width:0}" +
      ".hc-igreja-logo{width:56px;height:56px;border-radius:16px;flex:none;object-fit:contain;background:#fff;padding:3px;box-sizing:border-box;border:1px solid var(--borda)}" +
      ".hc-igreja-logo-iniciais{display:flex;align-items:center;justify-content:center;font-weight:800;color:var(--verde);font-size:17px;letter-spacing:.5px}" +
      ".hc-igreja-logo-grande{width:72px;height:72px;border-radius:20px;font-size:21px}" +
      ".hc-form{display:grid;gap:12px;margin-top:12px}" +
      ".hc-form .hc-tres{display:grid;grid-template-columns:1fr 76px 76px;gap:8px}" +
      ".hc-form .hc-dois{display:grid;grid-template-columns:1fr 1fr;gap:8px}" +
      ".hc-alvo{font-family:var(--fonte-leitura,Georgia,serif);border:1px solid var(--borda);border-radius:12px;padding:10px 12px}" +
      ".hc-fechar{background:transparent;color:var(--muted);padding:4px 8px;font-size:16px}" +
      ".hc-como-chegar{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:8px 14px;border:1px solid var(--borda);border-radius:12px;color:var(--texto);text-decoration:none;font-weight:600;white-space:nowrap}";
    document.head.appendChild(s);
  }

  // ---------- acesso ao Supabase ----------
  function rest(metodo, caminho, corpo, opcoes) {
    if (window.HagahSupabase && typeof window.HagahSupabase.rest === "function") {
      return window.HagahSupabase.rest(metodo, caminho, corpo, opcoes);
    }
    return Promise.resolve({ ok: false, status: 0, dados: null, total: null });
  }
  function getLista(caminho) {
    return rest("GET", caminho).then(function (r) {
      return r.ok && Array.isArray(r.dados) ? r.dados : null;
    });
  }

  // ---------- badge do sino ----------
  // Contagem leve (count=exact, sem baixar a lista) ao abrir, ao voltar
  // para o app e a cada 30s com o app visível. Marcar como lida e abrir
  // o modal também atualizam na hora, sem esperar o próximo ciclo.
  var badgeTotal = null;
  var badgeSessaoId = "";
  var badgeBusca = 0;
  var badgeUltimaBusca = 0;
  var badgeTimer = null;
  var badgePintadoEm = 0;
  function pintarBadgeNotificacoes(total) {
    badgeTotal = Math.max(0, Number(total) || 0);
    badgePintadoEm = Date.now();
    var btn = document.getElementById("btn-notificacoes");
    if (!btn) return;
    var badge = document.getElementById("badge-notificacoes");
    if (!badge) {
      badge = el("span", "badge-notificacoes");
      badge.id = "badge-notificacoes";
      badge.setAttribute("aria-hidden", "true");
      btn.appendChild(badge);
    }
    badge.textContent = badgeTotal > 99 ? "99+" : String(badgeTotal);
    badge.hidden = badgeTotal <= 0;
    if (badgeTotal > 0) badge.removeAttribute("hidden");
    btn.appendChild(badge); // sempre por último, acima do sino
    // Estilo inline também: se o CSS vier de cache antigo, o número
    // continua visível no PC e no celular.
    btn.style.position = "relative";
    btn.style.overflow = "visible";
    badge.style.cssText = badgeTotal <= 0 ? "display:none!important" :
      "display:flex!important;align-items:center;justify-content:center;" +
      "position:absolute!important;top:-7px;right:-9px;z-index:999!important;" +
      "min-width:20px;height:20px;padding:0 5px;border-radius:999px;" +
      "background:#c62828!important;color:#fff!important;border:2px solid #fff;" +
      "font-size:11px;font-weight:800;line-height:1;text-align:center;pointer-events:none;" +
      "visibility:visible!important;opacity:1!important";
    var rotulo = badgeTotal <= 0 ? "Notificações"
      : "Notificações, " + badgeTotal + (badgeTotal === 1 ? " não lida" : " não lidas");
    btn.setAttribute("aria-label", rotulo);
    btn.title = rotulo;
  }
  function atualizarBadgeNotificacoes(forcar) {
    var sessao = lerJSON("hagah_sessao", null);
    if (!sessao || !sessao.id || !sessao.token) {
      badgeSessaoId = "";
      pintarBadgeNotificacoes(0);
      return Promise.resolve(0);
    }
    var agora = Date.now();
    if (!forcar && sessao.id === badgeSessaoId && agora - badgeUltimaBusca < 2000)
      return Promise.resolve(badgeTotal || 0);
    badgeSessaoId = sessao.id;
    badgeUltimaBusca = agora;
    var busca = ++badgeBusca;
    var pintadoAoComecar = badgePintadoEm;
    return rest("GET", "/rest/v1/notificacoes?select=id&perfil_id=eq." +
      encodeURIComponent(sessao.id) + "&lida_em=is.null&limit=100").then(function (r) {
        if (busca !== badgeBusca) return badgeTotal || 0;
        var atual = lerJSON("hagah_sessao", null);
        if (!atual || atual.id !== sessao.id) {
          badgeSessaoId = "";
          pintarBadgeNotificacoes(0);
          return 0;
        }
        if (!r.ok) return badgeTotal || 0;
        // O modal pode ter pintado a contagem real enquanto esta busca
        // estava no ar; uma resposta antiga não apaga o número.
        if (badgePintadoEm > pintadoAoComecar) return badgeTotal || 0;
        var total = Array.isArray(r.dados) ? r.dados.length : 0;
        pintarBadgeNotificacoes(total);
        return total;
      });
  }
  function iniciarBadgeNotificacoes() {
    atualizarBadgeNotificacoes(true);
    if (badgeTimer) return;
    badgeTimer = setInterval(function () {
      if (!document.hidden) atualizarBadgeNotificacoes(true);
    }, 15000);
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) atualizarBadgeNotificacoes(true);
    });
    window.addEventListener("focus", function () {
      atualizarBadgeNotificacoes(true);
    });
    window.addEventListener("online", function () {
      atualizarBadgeNotificacoes(true);
    });
  }
  function carregarLivros() {
    if (!livrosCache) {
      livrosCache = fetch("dados/livros.json")
        .then(function (r) { return r.ok ? r.json() : []; })
        .catch(function () { return []; });
    }
    return livrosCache;
  }

  // ---------- contexto da tela ----------
  function novoContexto(raiz, gen) {
    var sessao = lerJSON("hagah_sessao", null);
    if (!sessao || !sessao.id || !sessao.token) sessao = null;
    return {
      raiz: raiz,
      vivo: function () { return gen === geracao; },
      sessao: sessao,
      logado: Boolean(sessao),
      livros: [],
      igrejas: null,          // null = ainda não buscou; [] = buscou, não há
      igrejaPorId: {},
      meuPerfil: null,
      vinculos: {},           // igreja_id -> "membro" | "seguidor"
      minhasIgrejasIds: [],   // todas onde é membro (matriz + núcleo)
      minhaIgrejaId: null,    // principal (perfis.igreja_id), compat.
      papeis: [],
      perfilGarantido: null,  // Promise, uma vez por tela
      redesenharListas: null, // callback do cartão do dia (troca de igreja)
      redesenharAvisos: null
    };
  }
  function nomeIgreja(ctx, id) {
    var i = id && ctx.igrejaPorId[id];
    return i ? i.nome : "";
  }
  function atualizarMinhaIgreja(ctx) {
    // Membro de várias ao mesmo tempo: matriz no domingo, núcleo na
    // semana. Nenhuma rebaixa a outra.
    ctx.minhasIgrejasIds = Object.keys(ctx.vinculos).filter(function (id) {
      return ctx.vinculos[id] === "membro";
    });
    var principal = ctx.meuPerfil && ctx.meuPerfil.igreja_id;
    ctx.minhaIgrejaId =
      (principal && ctx.minhasIgrejasIds.indexOf(principal) >= 0)
        ? principal
        : (ctx.minhasIgrejasIds[0] || principal || null);
  }
  // É uma das minhas igrejas? Vale a própria, a mãe de um núcleo meu
  // e o núcleo da minha matriz.
  function ehMinhaIgreja(ctx, igrejaId) {
    if (!igrejaId) return false;
    if (ctx.minhasIgrejasIds.indexOf(igrejaId) >= 0) return true;
    var igreja = ctx.igrejaPorId[igrejaId];
    if (igreja && igreja.igreja_mae_id &&
        ctx.minhasIgrejasIds.indexOf(igreja.igreja_mae_id) >= 0) return true;
    return ctx.minhasIgrejasIds.some(function (id) {
      var minha = ctx.igrejaPorId[id];
      return minha && minha.igreja_mae_id === igrejaId;
    });
  }
  // A linha em perfis pode ainda não existir (conta nova): cria a própria
  // antes de curtir/comentar/vincular, senão a chave estrangeira recusa.
  function garantirPerfil(ctx) {
    if (!ctx.logado) return Promise.resolve(false);
    if (!ctx.perfilGarantido) {
      ctx.perfilGarantido = rest("POST", "/rest/v1/perfis?on_conflict=id",
        { id: ctx.sessao.id },
        { prefer: "resolution=ignore-duplicates,return=minimal" })
        .then(function (r) { return r.ok; });
    }
    return ctx.perfilGarantido;
  }

  // Permissões item a item do Perfil (tudo desligado por padrão):
  // colunas mostrar_* + mapa leve mapa_personalizacao.permissoes.
  function permissao(p, chave) {
    if (!p) return false;
    if (p[chave] === true) return true;
    var perm = ((p.mapa_personalizacao || {}).permissoes) || {};
    return perm[chave] === true;
  }
  // Pessoa pública: nome/foto/cidade/igreja só aparecem se liberados.
  function pessoa(ctx, perfilId, perfisPorId) {
    var p = perfisPorId[perfilId] || null;
    var souEu = Boolean(ctx.logado && perfilId === ctx.sessao.id);
    // Para os outros, nome/foto só com permissão. Na própria tela, a pessoa
    // sempre se reconhece: usa nome/foto da sessão mesmo se ainda não
    // liberou a exibição pública ou se foto_url ainda não sincronizou.
    var nome = souEu
      ? String(ctx.sessao.nome || (p && p.nome) || "")
      : (p && p.mostrar_nome ? String(p.nome || "") : "");
    var permLocais = lerJSON("hagah_permissoes", {}) || {};
    var fotoLiberada = permissao(p, "mostrar_foto") ||
      (souEu && permLocais.mostrar_foto === true);
    var foto = souEu
      ? httpUrl(ctx.sessao.foto) || httpUrl(p && p.foto_url)
      : (fotoLiberada ? httpUrl(p && p.foto_url) : null);
    return {
      id: perfilId,
      nome: nome,
      nomeOculto: Boolean(p && !p.mostrar_nome && p.nome),
      cidade: p && p.mostrar_cidade ? String(p.cidade || "") : "",
      igreja: p && p.mostrar_igreja ? nomeIgreja(ctx, p.igreja_id) : "",
      foto: foto,
      anotacoesPublicas: permissao(p, "anotacoes_publicas"),
      aparecerSugestoes: permissao(p, "aparecer_sugestoes"),
      compartilharVersiculos: permissao(p, "compartilhar_versiculos"),
      compartilharComentarios: permissao(p, "compartilhar_comentarios"),
      minhaIgreja: Boolean(p && ehMinhaIgreja(ctx, p.igreja_id)),
      souEu: Boolean(ctx.logado && perfilId === ctx.sessao.id)
    };
  }
  function nomeExibido(p) {
    if (p.souEu) return p.nome ? p.nome + " (você)" : "Você";
    if (p.nome) return p.nome;
    return p.nomeOculto ? "Nome não liberado" : "Sem nome no perfil";
  }
  function detalheExibido(p) {
    return [p.cidade, p.igreja].filter(Boolean).join(" · ");
  }
  function avatar(p) {
    var iniciais = (p.nome || "").trim().split(/\s+/).slice(0, 2)
      .map(function (parte) { return parte[0] || ""; }).join("").toUpperCase();
    if (p.foto) {
      var img = el("img", "hc-avatar");
      // Foto do Google bloqueia sem isto (era o defeito da foto sumida).
      img.setAttribute("referrerpolicy", "no-referrer");
      img.referrerPolicy = "no-referrer";
      img.decoding = "async";
      img.alt = "";
      img.onerror = function () {
        var s = el("span", "hc-iniciais", iniciais || "👤");
        if (img.parentNode) img.parentNode.replaceChild(s, img);
      };
      img.src = /googleusercontent\.com/.test(p.foto) && p.foto.indexOf("=") < 0
        ? p.foto + "=s96-c" : p.foto;
      return img;
    }
    return el("span", "hc-iniciais", iniciais || "👤");
  }

  // ---------- versículo do dia ----------
  function referenciaPT(ctx, ref) {
    var m = String(ref || "").match(/^([1-3]?[A-Z]{2,3})\.(\d+)\.(\d+)(?:-(\d+))?$/);
    if (!m) return String(ref || "");
    var livro = ctx.livros.filter(function (l) { return l.codigo === m[1]; })[0];
    return (livro ? livro.nome : m[1]) + " " + m[2] + ":" + m[3] + (m[4] ? "-" + m[4] : "");
  }
  function normalizarVersiculo(dados) {
    if (!dados || typeof dados !== "object") return null;
    var texto = dados.texto || dados.text || "";
    if (!String(texto).trim()) return null;
    return {
      texto: String(texto),
      referencia: dados.referencia || dados.reference || "",
      traducao: dados.traducao || "NVI",
      imagem: httpUrl(dados.imagem_url || dados.image_url || dados.imagem),
      video: dados.video && httpUrl(dados.video.url)
        ? { url: dados.video.url, titulo: dados.video.titulo || "Vídeo relacionado" }
        : null,
      data: /^\d{4}-\d{2}-\d{2}$/.test(dados.data || "") ? dados.data : hojeISO()
    };
  }

  function cartaoVersiculo(ctx, secao) {
    secao.innerHTML = "";
    var cartao = el("div", "card");
    cartao.appendChild(el("h2", null, "Versículo do dia"));
    var corpo = el("div");
    corpo.appendChild(el("p", "muted", "Carregando…"));
    cartao.appendChild(corpo);
    secao.appendChild(cartao);

    var promessa = window.HagahSupabase && typeof window.HagahSupabase.versiculoDoDia === "function"
      ? window.HagahSupabase.versiculoDoDia()
      : Promise.resolve(null);
    return Promise.resolve(promessa).catch(function () { return null; })
      .then(function (dados) {
        if (!ctx.vivo()) return;
        var v = normalizarVersiculo(dados);
        corpo.innerHTML = "";
        if (!v) { corpo.appendChild(el("p", null, "Em breve.")); return; }
        desenharVersiculo(ctx, corpo, v);
      });
  }

  function desenharVersiculo(ctx, corpo, v) {
    if (v.imagem) {
      var img = el("img", "capa");
      img.src = v.imagem;
      img.alt = "";
      corpo.appendChild(img);
    }
    corpo.appendChild(el("p", "hc-versiculo", v.texto));
    var ref = referenciaPT(ctx, v.referencia);
    corpo.appendChild(el("p", "muted", ref ? ref + " · " + v.traducao : v.traducao));
    if (v.video) {
      var linhaVideo = el("p");
      var link = el("a", null, "▶ " + v.video.titulo + " (vídeo relacionado)");
      link.href = v.video.url;
      link.target = "_blank";
      link.rel = "noopener";
      linhaVideo.appendChild(link);
      corpo.appendChild(linhaVideo);
    }

    var status = el("p", "muted", "");
    status.setAttribute("role", "status");

    var REACOES = [["amem","🙏 Amém"],["aleluia","🎶 Aleluia!"],["gloria_a_deus","🙌 Glória a Deus!"],["eita_gloria","🔥 Eita glória!"],["tocou_alma","🫂 Tocou na alma"]];
    var rotuloReacao = function (t) { var r = REACOES.find(function(x){return x[0]===t;}); return r ? r[1] : "🙏 Amém"; };
    var acoes = el("div", "hc-acoes");
    var btnCurtir = botao("🙏 Amém", "secundario");
    btnCurtir.setAttribute("aria-pressed", "false");
    var areaReacoes = el("div", "hc-reacoes");
    var botoesReacao = {};
    REACOES.forEach(function (r) {
      var b = botao(r[1], "secundario", function () { reagirVersiculo(r[0]); });
      botoesReacao[r[0]] = b; areaReacoes.appendChild(b);
    });
    var btnComentar = botao("💬 Comentar", "secundario");
    btnComentar.setAttribute("aria-expanded", "false");
    var btnCompartilhar = botao("Compartilhar", "secundario");
    acoes.appendChild(areaReacoes);
    acoes.appendChild(btnComentar);
    acoes.appendChild(btnCompartilhar);
    corpo.appendChild(acoes);

    var areaAviso = el("div");
    corpo.appendChild(areaAviso);
    var areaListas = el("div");
    areaListas.appendChild(el("p", "muted", "Carregando…"));
    corpo.appendChild(areaListas);

    // Formulário de comentário: só aparece (e só abre o teclado) no toque.
    var form = el("form", "hc-form");
    form.hidden = true;
    var campo = el("textarea");
    campo.rows = 3;
    campo.maxLength = 1000;
    campo.placeholder = "O que este versículo falou comigo hoje…";
    campo.setAttribute("aria-label", "Meu comentário público no versículo do dia");
    form.appendChild(campo);
    form.appendChild(el("p", "muted",
      "Seu comentário aparece público na Comunidade. Nome, cidade e igreja " +
      "só aparecem se você liberou no perfil."));
    var linhaForm = el("div", "linha");
    var btnPublicar = el("button", null, "Publicar comentário");
    btnPublicar.type = "submit";
    var btnCancelar = botao("Cancelar", "secundario", function () {
      form.hidden = true;
      btnComentar.setAttribute("aria-expanded", "false");
    });
    linhaForm.appendChild(btnPublicar);
    linhaForm.appendChild(btnCancelar);
    form.appendChild(linhaForm);
    corpo.appendChild(form);
    corpo.appendChild(status);

    var estado = {
      curtidas: [], comentarios: [], perfisPorId: {},
      curtidasComentarios: {}, // comentario_id -> {total, eu}
      totalCurtidas: 0, totalComentarios: 0, curtido: false, minhaReacao: null, reacoes: {},
      verTodasCurtidas: false, verTodosComentarios: false, carregou: false
    };

    function ordenar(itens) {
      // Própria igreja (e o que a própria pessoa fez) primeiro.
      return itens.slice().sort(function (a, b) {
        var pa = (a.pessoa.minhaIgreja || a.pessoa.souEu) ? 0 : 1;
        var pb = (b.pessoa.minhaIgreja || b.pessoa.souEu) ? 0 : 1;
        if (pa !== pb) return pa - pb;
        return String(a.criado_em || "").localeCompare(String(b.criado_em || ""));
      });
    }
    function visiveis(itens, verTodos) {
      return verTodos ? itens
        : itens.filter(function (i) { return i.pessoa.minhaIgreja || i.pessoa.souEu; });
    }

    function desenharListas() {
      areaListas.innerHTML = "";
      if (!estado.carregou) {
        areaListas.appendChild(el("p", "muted", "Carregando…"));
        return;
      }
      REACOES.forEach(function (r) {
        var b = botoesReacao[r[0]], n = estado.reacoes[r[0]] || 0;
        b.textContent = r[1] + (n ? " (" + n + ")" : "");
        b.classList.toggle("ativo", estado.minhaReacao === r[0]);
        b.setAttribute("aria-pressed", estado.minhaReacao === r[0] ? "true" : "false");
      });
      btnComentar.textContent = "💬 Comentar" +
        (estado.totalComentarios ? " (" + estado.totalComentarios + ")" : "");

      // Quem disse amém
      if (estado.totalCurtidas > 0) {
        var bloco = el("div");
        var titulo = el("p", null,
          estado.totalCurtidas === 1 ? "1 reação"
            : estado.totalCurtidas + " reações");
        if (ctx.minhaIgrejaId && !estado.verTodasCurtidas &&
            visiveis(estado.curtidas, false).length) {
          titulo.appendChild(el("span", "muted", " · da sua igreja primeiro"));
        }
        bloco.appendChild(titulo);
        var lista = el("ul", "hc-pessoas");
        visiveis(estado.curtidas, estado.verTodasCurtidas).forEach(function (c) {
          var li = el("li", "hc-pessoa");
          li.appendChild(avatar(c.pessoa));
          var textos = el("span");
          textos.appendChild(el("span", "hc-quem", nomeExibido(c.pessoa)));
          textos.appendChild(el("span", "hc-detalhe", " · " + rotuloReacao(c.tipo)));
          var detalhe = detalheExibido(c.pessoa);
          if (detalhe) textos.appendChild(el("span", "hc-detalhe", " · " + detalhe));
          li.appendChild(textos);
          lista.appendChild(li);
        });
        bloco.appendChild(lista);
        var ocultas = estado.curtidas.length - visiveis(estado.curtidas, false).length;
        if (!estado.verTodasCurtidas && ocultas > 0) {
          bloco.appendChild(botao("Ver todos (" + estado.totalCurtidas + ")", "hc-expandir",
            function () { estado.verTodasCurtidas = true; desenharListas(); }));
        } else if (estado.verTodasCurtidas && ocultas > 0) {
          bloco.appendChild(botao("Mostrar só a minha igreja", "hc-expandir",
            function () { estado.verTodasCurtidas = false; desenharListas(); }));
        }
        areaListas.appendChild(bloco);
      }

      // Comentários públicos
      if (estado.totalComentarios > 0) {
        var blocoC = el("div");
        var tituloC = el("p", null,
          estado.totalComentarios === 1 ? "1 comentário"
            : estado.totalComentarios + " comentários");
        if (ctx.minhaIgrejaId && !estado.verTodosComentarios &&
            visiveis(estado.comentarios, false).length) {
          tituloC.appendChild(el("span", "muted", " · da sua igreja primeiro"));
        }
        blocoC.appendChild(tituloC);
        var listaC = el("ul", "hc-comentarios");
        visiveis(estado.comentarios, estado.verTodosComentarios).forEach(function (c) {
          var li = el("li", "hc-comentario");
          li.appendChild(avatar(c.pessoa));
          var textos = el("span");
          textos.style.flex = "1";
          textos.style.minWidth = "0";
          textos.appendChild(el("span", "hc-quem", nomeExibido(c.pessoa)));
          var detalhe = detalheExibido(c.pessoa);
          if (detalhe) textos.appendChild(el("div", "hc-detalhe", detalhe));
          textos.appendChild(el("div", "hc-texto", c.texto + (c.editado_em ? "  (editado)" : "")));
          var cc = estado.curtidasComentarios[c.id] || { total: 0, eu: false, minha: null, contagens: {} };
          var linhaReacoes = el("div", "hc-reacoes");
          REACOES.forEach(function (r) {
            var n = (cc.contagens || {})[r[0]] || 0;
            var btnCC = botao(r[1] + (n ? " (" + n + ")" : ""), "hc-curtir-comentario",
              function () { alternarCurtidaComentario(c.id, btnCC, r[0]); });
            if (cc.minha === r[0]) btnCC.classList.add("ativo");
            btnCC.setAttribute("aria-pressed", cc.minha === r[0] ? "true" : "false");
            linhaReacoes.appendChild(btnCC);
          });
          textos.appendChild(linhaReacoes);
          li.appendChild(textos);
          if (c.pessoa.compartilharComentarios && window.HagahCompartilhar) {
            var comp = botao("↗", "hc-fechar", function () {
              HagahCompartilhar.versiculo(c.texto,
                nomeExibido(c.pessoa) + " · Comunidade Hagah");
            });
            comp.setAttribute("aria-label", "Compartilhar este comentário");
            li.appendChild(comp);
          }
          if (c.pessoa.souEu) {
            var editar = botao("✏️", "hc-fechar", function () { editarComentario(c); });
            editar.setAttribute("aria-label", "Editar meu comentário");
            li.appendChild(editar);
            var apagar = botao("🗑", "hc-fechar", function () { apagarComentario(c.id); });
            apagar.setAttribute("aria-label", "Apagar meu comentário");
            li.appendChild(apagar);
          } else if (ctx.logado) {
            var denunciar = botao("⚑", "hc-fechar", function () { denunciarComentario(c.id); });
            denunciar.setAttribute("aria-label", "Denunciar este comentário");
            denunciar.title = "Denunciar";
            li.appendChild(denunciar);
          }
          listaC.appendChild(li);
        });
        blocoC.appendChild(listaC);
        var ocultos = estado.comentarios.length - visiveis(estado.comentarios, false).length;
        if (!estado.verTodosComentarios && ocultos > 0) {
          blocoC.appendChild(botao(
            "Ver todos os comentários (" + estado.totalComentarios + ")", "hc-expandir",
            function () { estado.verTodosComentarios = true; desenharListas(); }));
        } else if (estado.verTodosComentarios && ocultos > 0) {
          blocoC.appendChild(botao("Mostrar só a minha igreja", "hc-expandir",
            function () { estado.verTodosComentarios = false; desenharListas(); }));
        }
        areaListas.appendChild(blocoC);
      }
    }
    ctx.redesenharListas = function () {
      // Troca de igreja muda quem é "da minha igreja": recalcula e redesenha.
      estado.curtidas.forEach(function (c) {
        c.pessoa = pessoa(ctx, c.perfil_id, estado.perfisPorId);
      });
      estado.comentarios.forEach(function (c) {
        c.pessoa = pessoa(ctx, c.perfil_id, estado.perfisPorId);
      });
      estado.curtidas = ordenar(estado.curtidas);
      estado.comentarios = ordenar(estado.comentarios);
      desenharListas();
    };

    function carregarListas() {
      var data = encodeURIComponent(v.data);
      return Promise.all([
        rest("GET", "/rest/v1/curtidas_dia?select=perfil_id,criado_em,tipo&data=eq." + data +
          "&order=criado_em.asc&limit=500", null, { prefer: "count=exact" }),
        rest("GET", "/rest/v1/comentarios_dia?select=id,perfil_id,texto,criado_em,editado_em" +
          "&removido=eq.false&data=eq." + data + "&order=criado_em.asc&limit=500",
          null, { prefer: "count=exact" })
      ]).then(function (respostas) {
        var curtidas = respostas[0].ok && Array.isArray(respostas[0].dados)
          ? respostas[0].dados : [];
        var comentarios = respostas[1].ok && Array.isArray(respostas[1].dados)
          ? respostas[1].dados : [];
        var ids = {};
        curtidas.concat(comentarios).forEach(function (i) { ids[i.perfil_id] = true; });
        var listaIds = Object.keys(ids);
        var camposPerfil = "id,nome,cidade,igreja_id,foto_url," +
          "mostrar_nome,mostrar_cidade,mostrar_igreja,mapa_personalizacao";
        var buscaPerfis = listaIds.length
          ? getLista("/rest/v1/perfis?select=" + camposPerfil + ",mostrar_foto&id=in.(" +
              listaIds.map(encodeURIComponent).join(",") + ")")
              .then(function (lista) {
                return lista || getLista("/rest/v1/perfis?select=" + camposPerfil +
                  "&id=in.(" + listaIds.map(encodeURIComponent).join(",") + ")");
              })
          : Promise.resolve([]);
        var idsComentarios = comentarios.map(function (c) { return c.id; });
        var buscaCurtidasComentarios = idsComentarios.length
          ? getLista("/rest/v1/curtidas_comentarios?select=comentario_id,perfil_id,tipo" +
              "&comentario_id=in.(" + idsComentarios.map(encodeURIComponent).join(",") +
              ")&limit=5000")
          : Promise.resolve([]);
        return Promise.all([buscaPerfis, buscaCurtidasComentarios])
        .then(function (par) {
          var perfis = par[0];
          if (!ctx.vivo()) return;
          estado.curtidasComentarios = {};
          (par[1] || []).forEach(function (cc) {
            var reg = estado.curtidasComentarios[cc.comentario_id] ||
              (estado.curtidasComentarios[cc.comentario_id] = { total: 0, eu: false, minha: null, contagens: {} });
            reg.total += 1; reg.contagens[cc.tipo || "amem"] = (reg.contagens[cc.tipo || "amem"] || 0) + 1;
            if (ctx.logado && cc.perfil_id === ctx.sessao.id) { reg.eu = true; reg.minha = cc.tipo || "amem"; }
          });
          estado.perfisPorId = {};
          (perfis || []).forEach(function (p) { estado.perfisPorId[p.id] = p; });
          // Se a pessoa liberou a foto mas foto_url ficou vazio/desatualizado
          // (login antigo), sincroniza agora a partir da sessão.
          if (ctx.logado && ctx.sessao.foto) {
            var meu = estado.perfisPorId[ctx.sessao.id];
            var permLoc = lerJSON("hagah_permissoes", {}) || {};
            if (meu && (permissao(meu, "mostrar_foto") || permLoc.mostrar_foto === true) &&
                meu.foto_url !== ctx.sessao.foto) {
              meu.foto_url = ctx.sessao.foto;
              rest("PATCH", "/rest/v1/perfis?id=eq." + encodeURIComponent(ctx.sessao.id),
                { foto_url: ctx.sessao.foto }, { prefer: "return=minimal" });
            }
          }
          estado.curtidas = ordenar(curtidas.map(function (c) {
            return { perfil_id: c.perfil_id, criado_em: c.criado_em, tipo: c.tipo || "amem",
              pessoa: pessoa(ctx, c.perfil_id, estado.perfisPorId) };
          }));
          estado.comentarios = ordenar(comentarios.map(function (c) {
            return { id: c.id, perfil_id: c.perfil_id, texto: c.texto,
              criado_em: c.criado_em, editado_em: c.editado_em,
              pessoa: pessoa(ctx, c.perfil_id, estado.perfisPorId) };
          }));
          estado.totalCurtidas = respostas[0].total != null
            ? respostas[0].total : curtidas.length;
          estado.totalComentarios = respostas[1].total != null
            ? respostas[1].total : comentarios.length;
          var minha = ctx.logado ? curtidas.find(function (c) { return c.perfil_id === ctx.sessao.id; }) : null;
          estado.curtido = Boolean(minha); estado.minhaReacao = minha ? (minha.tipo || "amem") : null;
          estado.reacoes = {}; curtidas.forEach(function(c){ var t=c.tipo||"amem"; estado.reacoes[t]=(estado.reacoes[t]||0)+1; });
          estado.carregou = true;
          desenharListas();
        });
      });
    }

    // Aviso prévio da primeira interação (igual ao Space).
    function chaveConsentimento() {
      return "hagah_comunidade_publico_" + (ctx.sessao ? ctx.sessao.id : "");
    }
    function consentiu() {
      return lerJSON(chaveConsentimento(), null) === true;
    }
    function pedirConsentimento(acao) {
      areaAviso.innerHTML = "";
      var caixa = el("div", "hc-aviso-publico");
      caixa.setAttribute("role", "alertdialog");
      caixa.setAttribute("aria-label", "Aviso: améns e comentários são públicos");
      caixa.appendChild(el("strong", null, "Curtidas e comentários são públicos"));
      var texto = "Aqui na Comunidade, todo mundo vê quem disse amém e comentou — " +
        "primeiro quem é da sua igreja. Seu nome, foto, cidade e igreja só aparecem " +
        "se você liberou no perfil.";
      if (!ctx.minhaIgrejaId) texto += " Você ainda não escolheu sua igreja — toque na lupa Igrejas.";
      caixa.appendChild(el("p", "muted", texto));
      var linha = el("div", "linha");
      linha.appendChild(botao("Entendi, pode publicar", null, function () {
        gravarJSON(chaveConsentimento(), true);
        areaAviso.innerHTML = "";
        acao();
      }));
      linha.appendChild(botao("Agora não", "secundario", function () {
        areaAviso.innerHTML = "";
      }));
      caixa.appendChild(linha);
      areaAviso.appendChild(caixa);
    }
    function semLogin() {
      status.textContent = "Entre no Perfil para curtir e comentar.";
    }

    function reagirVersiculo(tipo) {
      if (!ctx.logado) { semLogin(); return; }
      if (!estado.curtido && !consentiu()) { pedirConsentimento(function(){reagirVersiculo(tipo);}); return; }
      Object.values(botoesReacao).forEach(function(b){b.disabled=true;});
      garantirPerfil(ctx).then(function () {
        var filtro = "?perfil_id=eq." + encodeURIComponent(ctx.sessao.id) + "&data=eq." + encodeURIComponent(v.data);
        if (estado.minhaReacao === tipo) return rest("DELETE", "/rest/v1/curtidas_dia" + filtro);
        if (estado.minhaReacao) return rest("PATCH", "/rest/v1/curtidas_dia" + filtro, { tipo: tipo });
        return rest("POST", "/rest/v1/curtidas_dia", { perfil_id: ctx.sessao.id, data: v.data, tipo: tipo });
      }).then(function (r) {
        Object.values(botoesReacao).forEach(function(b){b.disabled=false;});
        if (!ctx.vivo()) return;
        if (!r.ok && r.status !== 409) { status.textContent = "Não consegui guardar a reação agora."; return; }
        status.textContent = ""; carregarListas();
      });
    }
    function abrirComentario() {
      form.hidden = !form.hidden;
      btnComentar.setAttribute("aria-expanded", form.hidden ? "false" : "true");
      if (!form.hidden && campo.focus) campo.focus();
    }
    btnComentar.addEventListener("click", function () {
      if (!ctx.logado) { semLogin(); return; }
      if (form.hidden && !consentiu()) { pedirConsentimento(abrirComentario); return; }
      abrirComentario();
    });
    form.addEventListener("submit", function (evento) {
      if (evento && evento.preventDefault) evento.preventDefault();
      var texto = campo.value.trim();
      if (!texto) { status.textContent = "Escreva o comentário antes de guardar."; return; }
      btnPublicar.disabled = true;
      garantirPerfil(ctx).then(function () {
        return rest("POST", "/rest/v1/comentarios_dia",
          { perfil_id: ctx.sessao.id, data: v.data, texto: texto },
          { prefer: "return=representation" });
      }).then(function (r) {
        btnPublicar.disabled = false;
        if (!ctx.vivo()) return;
        if (!r.ok) {
          status.textContent = r.status === 401
            ? "Entre de novo no Perfil para comentar."
            : "Não consegui guardar o comentário agora.";
          return;
        }
        campo.value = "";
        form.hidden = true;
        btnComentar.setAttribute("aria-expanded", "false");
        var criado = Array.isArray(r.dados) ? r.dados[0] : null;
        status.textContent = criado && criado.status_moderacao === "revisao"
          ? "Seu comentário ficou segurado para revisão da moderação (" +
            (criado.motivo_moderacao || "conteúdo sinalizado") + ")."
          : "";
        carregarListas();
      });
    });
    function alternarCurtidaComentario(comentarioId, btn, tipo) {
      if (!ctx.logado) { semLogin(); return; }
      var reg = estado.curtidasComentarios[comentarioId] || { total: 0, eu: false };
      function fazer() {
        btn.disabled = true;
        garantirPerfil(ctx).then(function () {
          var filtro = "?comentario_id=eq." + encodeURIComponent(comentarioId) +
            "&perfil_id=eq." + encodeURIComponent(ctx.sessao.id);
          if (reg.minha === tipo) return rest("DELETE", "/rest/v1/curtidas_comentarios" + filtro);
          if (reg.minha) return rest("PATCH", "/rest/v1/curtidas_comentarios" + filtro, { tipo: tipo });
          return rest("POST", "/rest/v1/curtidas_comentarios",
            { comentario_id: comentarioId, perfil_id: ctx.sessao.id, tipo: tipo });
        }).then(function (r) {
          btn.disabled = false;
          if (!ctx.vivo()) return;
          if (!r.ok && r.status !== 409) {
            status.textContent = r.status === 401
              ? "Entre de novo no Perfil para curtir."
              : "Não consegui guardar o amém agora.";
            return;
          }
          status.textContent = "";
          carregarListas();
        });
      }
      if (!reg.eu && !consentiu()) { pedirConsentimento(fazer); return; }
      fazer();
    }
    function registrarModeracao(comentarioId, acao, motivo) {
      return rest("POST", "/rest/v1/moderacao_registro",
        { comentario_id: comentarioId, acao: acao, motivo: motivo || null,
          ator_id: ctx.sessao.id }, { prefer: "return=minimal" })
        .catch(function () { return null; });
    }
    function denunciarComentario(id) {
      var motivo = prompt("Denunciar este comentário. Motivo:\n" +
        "1 palavrão/ofensa · 2 spam/link · 3 outro", "1");
      if (motivo == null) return;
      var rotulo = motivo === "2" ? "spam/link suspeito"
        : motivo === "3" ? "outro" : "palavrão/ofensa";
      garantirPerfil(ctx).then(function () {
        return rest("POST", "/rest/v1/denuncias",
          { denunciante_id: ctx.sessao.id, comentario_id: id, motivo: rotulo },
          { prefer: "return=minimal" });
      }).then(function (r) {
        status.textContent = r && r.ok
          ? "Denúncia enviada para a moderação. Obrigado."
          : "Não consegui enviar a denúncia agora.";
      });
    }
    function editarComentario(c) {
      var novo = prompt("Editar comentário", c.texto);
      if (novo == null) return; novo = novo.trim();
      if (!novo || novo === c.texto) return;
      rest("PATCH", "/rest/v1/comentarios_dia?id=eq." + encodeURIComponent(c.id),
        { texto: novo, editado_em: new Date().toISOString(), status_moderacao: "publicado", motivo_moderacao: null },
        { prefer: "return=representation" }).then(function (r) {
          if (!ctx.vivo()) return;
          if (!r.ok) { status.textContent = "Não consegui editar o comentário agora."; return; }
          var criado = Array.isArray(r.dados) ? r.dados[0] : null;
          status.textContent = criado && criado.status_moderacao === "revisao"
            ? "Comentário editado e segurado para revisão da moderação." : "Comentário editado.";
          carregarListas();
        });
    }
    function apagarComentario(id) {
      // Soft delete com registro: nada some silenciosamente.
      rest("PATCH", "/rest/v1/comentarios_dia?id=eq." + encodeURIComponent(id),
        { removido: true, status_moderacao: "removido",
          motivo_moderacao: "removido pelo autor" },
        { prefer: "return=minimal" })
        .then(function (r) {
          if (r.ok) registrarModeracao(id, "removido_pelo_autor", null);
          return r;
        })
        .then(function (r) {
          if (!ctx.vivo()) return;
          if (!r.ok) { status.textContent = "Não consegui apagar o comentário agora."; return; }
          status.textContent = "";
          carregarListas();
        });
    }

    btnCompartilhar.addEventListener("click", function () {
      if (window.HagahCompartilhar && HagahCompartilhar.versiculo) {
        HagahCompartilhar.versiculo(v.texto, ref || "", "", "Versículo do dia", v.imagem || "");
        return;
      }
      var texto = ref ? "“" + v.texto + "”\n" + ref : v.texto;
      var movel = (navigator.userAgentData && navigator.userAgentData.mobile) ||
        /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
      if (movel && navigator.share) {
        navigator.share({ title: "Versículo do dia — Bíblia Hagah", text: texto })
          .catch(function () { /* cancelou */ });
      } else if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(texto).then(function () {
          status.textContent = "Versículo copiado para compartilhar.";
        }).catch(function () {
          status.textContent = "Não consegui compartilhar neste aparelho.";
        });
      } else {
        status.textContent = "Não consegui compartilhar neste aparelho.";
      }
    });

    carregarListas();
  }

  // ---------- avisos ----------
  function rotuloAudiencia(audiencia) {
    if (audiencia === "membros") return "Só membros";
    if (audiencia === "membros_seguidores") return "Membros e seguidores";
    return "Para todos";
  }
  function audienciaAlcanca(ctx, aviso) {
    if (aviso.audiencia === "todos" || aviso.audiencia === "geral" || !aviso.igreja_id) {
      return true;
    }
    var tipos = [ctx.vinculos[aviso.igreja_id]];
    // Quem é do núcleo também recebe o aviso da matriz.
    Object.keys(ctx.vinculos).forEach(function (id) {
      var i = ctx.igrejaPorId[id];
      if (i && i.igreja_mae_id === aviso.igreja_id) tipos.push(ctx.vinculos[id]);
    });
    if (aviso.audiencia === "membros") return tipos.indexOf("membro") >= 0;
    if (aviso.audiencia === "membros_seguidores") {
      return tipos.indexOf("membro") >= 0 || tipos.indexOf("seguidor") >= 0;
    }
    return false;
  }
  function secaoAvisos(ctx, secao) {
    function desenhar(avisos, autoresPorId) {
      secao.innerHTML = "";
      var fechados = lerJSON("hagah_avisos_fechados", []);
      var hoje = hojeISO();
      var vigentes = (avisos || []).filter(function (a) {
        return !a.pausado &&
          (!a.valido_de || a.valido_de <= hoje) &&
          (!a.valido_ate || a.valido_ate >= hoje) &&
          fechados.indexOf(a.id) < 0 &&
          audienciaAlcanca(ctx, a);
      });
      // Sem aviso vigente a seção some (igual ao Início do Space).
      vigentes.forEach(function (a) {
        var cartao = el("div", "card");
        var topo = el("div", "linha");
        var rotulo = (a.convite ? "✉️ Convite" : "📣 Aviso") +
          (nomeIgreja(ctx, a.igreja_id) ? " · " + nomeIgreja(ctx, a.igreja_id) : "");
        var rotuloEl = el("strong", null, rotulo);
        rotuloEl.style.flex = "1";
        topo.appendChild(rotuloEl);
        var fechar = botao("×", "hc-fechar", function () {
          var lista = lerJSON("hagah_avisos_fechados", []);
          if (lista.indexOf(a.id) < 0) lista.push(a.id);
          gravarJSON("hagah_avisos_fechados", lista.slice(-200));
          desenhar(avisos, autoresPorId);
        });
        fechar.setAttribute("aria-label", "Fechar aviso " + a.titulo);
        topo.appendChild(fechar);
        cartao.appendChild(topo);
        cartao.appendChild(el("h3", null, a.titulo));
        var texto = el("p", "hc-texto", a.texto);
        cartao.appendChild(texto);
        var autor = autoresPorId[a.autor_id];
        var meta = [
          autor && autor.mostrar_nome ? autor.nome : "",
          rotuloAudiencia(a.audiencia),
          a.valido_ate ? "vale até " + dataCurta(a.valido_ate) : ""
        ].filter(Boolean).join(" · ");
        cartao.appendChild(el("p", "muted", meta));
        secao.appendChild(cartao);
      });
    }
    ctx.redesenharAvisos = function () {
      if (ctx.avisosCache) desenhar(ctx.avisosCache, ctx.autoresCache || {});
    };
    var promessa = window.HagahSupabase && typeof window.HagahSupabase.avisos === "function"
      ? window.HagahSupabase.avisos()
      : getLista("/rest/v1/avisos?select=id,titulo,texto,convite,valido_de,valido_ate," +
          "igreja_id,audiencia,autor_id,criado_em&pausado=eq.false" +
          "&order=criado_em.desc&limit=50");
    return Promise.resolve(promessa).catch(function () { return null; })
      .then(function (avisos) {
        if (!Array.isArray(avisos) || !avisos.length) return null;
        var ids = {};
        avisos.forEach(function (a) { if (a.autor_id) ids[a.autor_id] = true; });
        var listaIds = Object.keys(ids);
        if (!listaIds.length) return { avisos: avisos, autores: {} };
        return getLista("/rest/v1/perfis?select=id,nome,mostrar_nome&id=in.(" +
          listaIds.map(encodeURIComponent).join(",") + ")")
          .then(function (perfis) {
            var autores = {};
            (perfis || []).forEach(function (p) { autores[p.id] = p; });
            return { avisos: avisos, autores: autores };
          });
      })
      .then(function (resultado) {
        if (!ctx.vivo() || !resultado) return;
        ctx.avisosCache = resultado.avisos;
        ctx.autoresCache = resultado.autores;
        desenhar(resultado.avisos, resultado.autores);
      });
  }


  // "Como chegar": abre o mapa com rota até o endereço cadastrado.
  // Sem endereço cadastrado, o botão não aparece (nada inventado).
  function linkComoChegar(igreja) {
    if (!igreja || !igreja.endereco) return null;
    var destino = [igreja.nome, igreja.endereco, igreja.cidade, igreja.estado]
      .filter(Boolean).join(", ");
    var a = el("a", "hc-como-chegar", "📍 Como chegar");
    a.href = "https://www.google.com/maps/dir/?api=1&destination=" +
      encodeURIComponent(destino);
    a.target = "_blank"; a.rel = "noopener";
    a.setAttribute("aria-label", "Como chegar em " + (igreja.nome || "igreja"));
    return a;
  }

  // Card da igreja inteiro clicável abre a página dela (sem botão
  // "Abrir página"). No card só Seguir e Como chegar; botões/links
  // internos (e o próprio nome) fazem só a ação deles e não disparam
  // a abertura pelo card. "É minha igreja" fica dentro da página.
  function cardIgrejaClicavel(card, abrir) {
    card.classList.add("hc-igreja-clicavel");
    card.addEventListener("click", function (e) {
      if (e.target.closest("button,a,input,select,textarea,label")) return;
      abrir();
    });
  }


  function iniciaisIgreja(nome) {
    var limpo = String(nome || "Igreja").replace(/[-–—]/g, " ");
    var palavras = limpo.split(/\s+/).filter(Boolean);
    if (palavras[0] && /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{2,6}$/.test(palavras[0]))
      return palavras[0].slice(0, 4);
    var vazias = { de:1, do:1, da:1, dos:1, das:1, e:1, em:1 };
    var uteis = palavras.filter(function (p) {
      return !vazias[semAcento(p).toLowerCase()];
    });
    return (uteis.length ? uteis : palavras).slice(0, 3)
      .map(function (p) { return p.charAt(0).toUpperCase(); }).join("") || "⛪";
  }
  function logoIgreja(igreja, grande) {
    var classe = "hc-igreja-logo" + (grande ? " hc-igreja-logo-grande" : "");
    if (!igreja || !igreja.logo_url) {
      var ini = el("span", classe + " hc-igreja-logo-iniciais",
        iniciaisIgreja(igreja && igreja.nome));
      ini.setAttribute("aria-hidden", "true");
      return ini;
    }
    var img = el("img", classe);
    img.src = igreja.logo_url;
    img.alt = "Logo de " + (igreja.nome || "igreja");
    img.loading = "lazy"; img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.onerror = function () {
      img.replaceWith(logoIgreja(
        Object.assign({}, igreja, { logo_url: null }), grande));
    };
    return img;
  }
  function enderecoSemRepetirCidade(igreja) {
    var e = String((igreja && igreja.endereco) || "").trim();
    if (!e) return "";
    var cidade = String(igreja.cidade || "").trim();
    var estado = String(igreja.estado || "").trim();
    if (cidade) {
      var esc = cidade.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      e = e.replace(new RegExp("\\s*[-,]\\s*" + esc +
        "(\\s*[-/]\\s*" + estado + ")?\\s*,\\s*([0-9]{5}-[0-9]{3})\\s*$", "i"),
        " - CEP $2");
      e = e.replace(new RegExp("\\s*[-,]\\s*" + esc +
        "(\\s*[-/]?\\s*" + estado + ")?\\s*$", "i"), "");
    }
    return e.trim();
  }
  function detalhesSemRedes(detalhes) {
    return String(detalhes || "")
      .replace(/\bFacebook:\s*https?:\/\/\S+/gi, "")
      .replace(/\bInstagram:\s*@[A-Za-z0-9._]+\.?/gi, "")
      .replace(/\bHorários listados:/gi, "Horários:")
      .replace(/\s{2,}/g, " ")
      .replace(/\s+\./g, ".")
      .replace(/^\.\s*/, "")
      .trim();
  }
  function metaIgreja(igreja, comDetalhes) {
    var nome = semAcento(igreja.nome || "").toLowerCase();
    var denom = String(igreja.denominacao || "").trim();
    if (denom && nome.indexOf(semAcento(denom).toLowerCase()) >= 0) denom = "";
    var partes = [
      [igreja.cidade, igreja.estado].filter(Boolean).join("/"),
      denom,
      enderecoSemRepetirCidade(igreja),
      comDetalhes ? detalhesSemRedes(igreja.detalhes) : ""
    ].filter(Boolean);
    var vistos = {};
    return partes.filter(function (p) {
      var k = semAcento(p).toLowerCase();
      if (vistos[k]) return false;
      vistos[k] = true; return true;
    }).join(" · ");
  }

  function filiaisDe(ctx, igreja) {
    return (ctx.igrejas || []).filter(function (i) {
      return i.igreja_mae_id && igreja && i.igreja_mae_id === igreja.id;
    });
  }
  function maeDe(ctx, igreja) {
    return igreja && igreja.igreja_mae_id
      ? (ctx.igrejaPorId || {})[igreja.igreja_mae_id] || null : null;
  }

  // ---------- página da igreja ----------
  function paginaIgreja(ctx, corpo, igreja, voltar, mensagem) {
    corpo.innerHTML = "";
    corpo.appendChild(botao("‹ Voltar às igrejas", "secundario", voltar));
    var cabecaIgreja = el("div", "hc-igreja-topo");
    cabecaIgreja.appendChild(logoIgreja(igreja, true));
    var cabecaTextos = el("span", "hc-nome");
    cabecaTextos.appendChild(el("h3", null, igreja.nome || ""));
    var meta = metaIgreja(igreja, false);
    if (meta) cabecaTextos.appendChild(el("p", "muted", meta));
    cabecaIgreja.appendChild(cabecaTextos);
    corpo.appendChild(cabecaIgreja);
    var detalhesLimpos = detalhesSemRedes(igreja.detalhes);
    if (detalhesLimpos) corpo.appendChild(el("p", null, detalhesLimpos));
    // "É minha igreja" / "Não é mais minha igreja" só aqui dentro;
    // no card ficam apenas Seguir e Como chegar.
    var tipo = (ctx.vinculos && ctx.vinculos[igreja.id]) ||
      (ctx.minhasIgrejasIds.indexOf(igreja.id) >= 0 ? "membro" : null);
    if (tipo === "membro") corpo.appendChild(el("span", "selo", "Minha igreja"));
    var linhaAcoes = el("div", "hc-acoes");
    var chegar = linkComoChegar(igreja);
    if (chegar) linhaAcoes.appendChild(chegar);
    var statusPagina = el("p", "muted", mensagem || "");
    statusPagina.setAttribute("role", "status");
    if (ctx.logado) {
      var redesenharPagina = function (msg) {
        paginaIgreja(ctx, corpo, igreja, voltar, msg);
      };
      if (tipo === "membro") {
        linhaAcoes.appendChild(botao("Não é mais minha igreja", "secundario", function () {
          removerVinculo(ctx, igreja, statusPagina, redesenharPagina,
            igreja.nome + " não é mais sua igreja.");
        }));
      } else {
        linhaAcoes.appendChild(botao("É minha igreja", "secundario", function () {
          escolherMinhaIgreja(ctx, igreja, statusPagina, redesenharPagina);
        }));
      }
    }
    if (linhaAcoes.childNodes.length) corpo.appendChild(linhaAcoes);
    corpo.appendChild(statusPagina);

    // Filial: aponta para a mãe. Mãe: congregações dentro da página,
    // sem card separado na lista da cidade.
    var mae = maeDe(ctx, igreja);
    if (mae) {
      corpo.appendChild(botao("⛪ Congregação de " + mae.nome, "secundario",
        function () { paginaIgreja(ctx, corpo, mae, voltar); }));
    }
    var filiais = filiaisDe(ctx, igreja);
    if (filiais.length) {
      corpo.appendChild(el("h4", null,
        "Congregações nesta cidade (" + filiais.length + ")"));
      filiais.forEach(function (filial) {
        var linhaF = el("div", "hc-igreja hc-igreja-card");
        var textosF = el("span", "hc-nome");
        var voltarMae = function () { paginaIgreja(ctx, corpo, igreja, voltar); };
        textosF.appendChild(botao(filial.nome || "", "hc-expandir", function () {
          paginaIgreja(ctx, corpo, filial, voltarMae);
        }));
        var metaF = metaIgreja(filial, true);
        if (metaF) textosF.appendChild(el("div", "muted", metaF));
        var topoF = el("div", "hc-igreja-topo");
        topoF.appendChild(logoIgreja(filial, false));
        topoF.appendChild(textosF);
        linhaF.appendChild(topoF);
        var tipoF = ctx.vinculos[filial.id] ||
          (ctx.minhasIgrejasIds.indexOf(filial.id) >= 0 ? "membro" : null);
        if (tipoF === "membro") linhaF.appendChild(el("span", "selo", "Minha igreja"));
        else if (tipoF === "seguidor") linhaF.appendChild(el("span", "selo", "Seguindo"));
        var acoesF = el("div", "hc-igreja-acoes");
        var chegarF = linkComoChegar(filial);
        if (chegarF) acoesF.appendChild(chegarF);
        if (ctx.logado && tipoF !== "membro") {
          var redesenharMae = function (msg) {
            paginaIgreja(ctx, corpo, igreja, voltar, msg);
          };
          acoesF.appendChild(botao("É minha igreja", "secundario", function () {
            escolherMinhaIgreja(ctx, filial, statusPagina, redesenharMae);
          }));
          if (tipoF === "seguidor") {
            acoesF.appendChild(botao("Deixar de seguir", "secundario", function () {
              removerVinculo(ctx, filial, statusPagina, redesenharMae,
                "Você deixou de seguir " + filial.nome + ".");
            }));
          } else {
            acoesF.appendChild(botao("Seguir", null, function () {
              seguirIgreja(ctx, filial, statusPagina, redesenharMae);
            }));
          }
        }
        linhaF.appendChild(acoesF);
        cardIgrejaClicavel(linhaF, function () {
          paginaIgreja(ctx, corpo, filial, voltarMae);
        });
        corpo.appendChild(linhaF);
      });
    }

    // Redes sociais cadastradas nos detalhes: links oficiais; postagens
    // só por embed oficial quando houver URL de página/post cadastrada.
    var det = String(igreja.detalhes || "");
    var redes = el("div", "hc-acoes");
    var handles = det.match(/@[A-Za-z0-9._]+/g) || [];
    // Também aceita instagram.com/<perfil> cadastrado nos detalhes.
    (det.match(/instagram\.com\/([A-Za-z0-9._]+)/g) || []).forEach(function (u) {
      var h = "@" + u.split("/")[1];
      if (h !== "@p" && h !== "@reel" && handles.indexOf(h) < 0) handles.push(h);
    });
    handles.filter(function (h, i) { return handles.indexOf(h) === i; })
      .forEach(function (h) {
        var a = el("a", "hc-como-chegar", "Instagram " + h);
        a.href = "https://www.instagram.com/" + h.slice(1) + "/";
        a.target = "_blank"; a.rel = "noopener";
        redes.appendChild(a);
      });
    var fbUrl = (det.match(/https?:\/\/(www\.)?facebook\.com\/[^\s)]+/) || [])[0];
    var fbNome = (det.match(/Facebook:\s*([^.]+)/) || [])[1];
    if (fbUrl) {
      var af = el("a", "hc-como-chegar", "Facebook");
      af.href = fbUrl; af.target = "_blank"; af.rel = "noopener";
      redes.appendChild(af);
    } else if (fbNome) {
      redes.appendChild(el("span", "muted", "Facebook: " + fbNome.trim()));
    }
    if (redes.childNodes.length) {
      corpo.appendChild(el("h4", null, "Redes sociais"));
      corpo.appendChild(redes);
    }
    // Últimas postagens: embed oficial, carregado só ao tocar (leve).
    // Instagram: post/reel cadastrado ou perfil da igreja; se o embed
    // oficial não renderizar, fica o link para abrir no Instagram.
    var igPost = (det.match(/https?:\/\/(www\.)?instagram\.com\/(p|reel)\/[^\s)]+/) || [])[0];
    var igPerfil = handles.length
      ? "https://www.instagram.com/" + handles[0].slice(1) + "/" : null;
    var igAlvo = igPost || igPerfil;
    if (igAlvo) {
      var caixaIg = el("div");
      var btnIg = botao("📸 Ver últimas postagens no Instagram", "secundario",
        function () {
          btnIg.remove();
          var bq = el("blockquote", "instagram-media");
          bq.setAttribute("data-instgrm-permalink", igAlvo);
          bq.setAttribute("data-instgrm-version", "14");
          bq.style.cssText = "margin:12px auto;max-width:540px;width:100%";
          var linkIg = el("a", null,
            "Ver no Instagram " + (handles[0] || ""));
          linkIg.href = igAlvo; linkIg.target = "_blank"; linkIg.rel = "noopener";
          bq.appendChild(linkIg);
          caixaIg.appendChild(bq);
          function processarIg() {
            if (window.instgrm && window.instgrm.Embeds)
              window.instgrm.Embeds.process();
          }
          if (window.instgrm) processarIg();
          else {
            var sc = document.createElement("script");
            sc.src = "https://www.instagram.com/embed.js"; sc.async = true;
            sc.onload = processarIg;
            document.body.appendChild(sc);
          }
        });
      caixaIg.appendChild(btnIg);
      corpo.appendChild(caixaIg);
    }
    if (fbUrl && fbUrl.indexOf("profile.php") < 0) {
      // Facebook: largura otimizada e centrada no PC, inteira no celular.
      var caixaFb = el("div");
      caixaFb.style.cssText = "max-width:500px;margin:12px auto;width:100%";
      var ifr = document.createElement("iframe");
      ifr.src = "https://www.facebook.com/plugins/page.php?href=" +
        encodeURIComponent(fbUrl) + "&tabs=timeline&width=500&height=600" +
        "&small_header=true&adapt_container_width=true&hide_cover=false";
      ifr.style.cssText = "width:100%;max-width:500px;height:600px;border:0;" +
        "display:block;margin:0 auto;overflow:hidden";
      ifr.loading = "lazy";
      ifr.setAttribute("title", "Postagens no Facebook");
      ifr.setAttribute("scrolling", "no");
      ifr.setAttribute("frameborder", "0");
      caixaFb.appendChild(ifr);
      corpo.appendChild(caixaFb);
    }
    if ((handles.length || fbNome) && !igAlvo && !fbUrl) {
      corpo.appendChild(el("p", "muted",
        "As últimas postagens ficam nas redes acima — toque para abrir."));
    }

    // Coisas públicas postadas no app ligadas a esta igreja.
    var blocoApp = el("div");
    blocoApp.appendChild(el("h4", null, "Postado no Hagah"));
    blocoApp.appendChild(el("p", "muted", "Carregando…"));
    corpo.appendChild(blocoApp);
    var hoje = hojeISO();
    Promise.all([
      getLista("/rest/v1/avisos?select=titulo,texto,valido_ate,criado_em" +
        "&igreja_id=eq." + encodeURIComponent(igreja.id) +
        "&pausado=eq.false&valido_ate=gte." + hoje + "&order=criado_em.desc&limit=10"),
      getLista("/rest/v1/devocionais?select=titulo,texto,autor_nome,valido_de,valido_ate" +
        "&igreja_id=eq." + encodeURIComponent(igreja.id) +
        "&status=eq.aprovado&order=valido_de.desc&limit=10"),
      getLista("/rest/v1/perfis?select=id,nome,foto_url,mostrar_nome,mapa_personalizacao&igreja_id=eq." +
        encodeURIComponent(igreja.id) + "&limit=100")
    ]).then(function (r) {
      if (!ctx.vivo()) return;
      var avisos = r[0] || [], devocionais = r[1] || [], membros = r[2] || [];
      var nomes = {};
      var publicos = {};
      var fotos = {};
      membros.forEach(function (m) {
        nomes[m.id] = (m.mostrar_nome && permissao(m, "aparecer_sugestoes")) ? m.nome : "";
        publicos[m.id] = permissao(m, "anotacoes_publicas");
        fotos[m.id] = permissao(m, "mostrar_foto") ? httpUrl(m.foto_url) : null;
      });
      var ids = membros.map(function (m) { return m.id; });
      var comentariosP = ids.length
        ? getLista("/rest/v1/comentarios_dia?select=perfil_id,texto,criado_em" +
            "&perfil_id=in.(" + ids.join(",") + ")&removido=eq.false&order=criado_em.desc&limit=10")
        : Promise.resolve([]);
      return comentariosP.then(function (comentarios) {
        if (!ctx.vivo()) return;
        blocoApp.innerHTML = "";
        blocoApp.appendChild(el("h4", null, "Postado no Hagah"));
        var nada = true;
        avisos.forEach(function (a) {
          nada = false;
          var d = el("div", "hc-comentario");
          var t = el("div");
          t.appendChild(el("div", "hc-quem", "📣 " + (a.titulo || "Aviso")));
          t.appendChild(el("div", "hc-texto", a.texto || ""));
          d.appendChild(t); blocoApp.appendChild(d);
        });
        devocionais.forEach(function (dv) {
          nada = false;
          var d = el("div", "hc-comentario");
          var t = el("div");
          t.appendChild(el("div", "hc-quem", "📖 " + (dv.titulo || "Devocional")));
          if (dv.autor_nome) t.appendChild(el("div", "hc-detalhe", dv.autor_nome));
          t.appendChild(el("div", "hc-texto", dv.texto || ""));
          d.appendChild(t); blocoApp.appendChild(d);
        });
        (comentarios || []).filter(function (c) { return publicos[c.perfil_id]; })
        .forEach(function (c) {
          nada = false;
          var d = el("div", "hc-comentario");
          d.appendChild(avatar({ nome: nomes[c.perfil_id] || "",
            foto: fotos[c.perfil_id] || null }));
          var t = el("div");
          t.appendChild(el("div", "hc-quem", nomes[c.perfil_id] || "Membro da igreja"));
          t.appendChild(el("div", "hc-texto", c.texto || ""));
          d.appendChild(t); blocoApp.appendChild(d);
        });
        if (nada) blocoApp.appendChild(el("p", "muted",
          "Nada postado no app por esta igreja ainda."));
      });
    }).catch(function () {
      if (ctx.vivo()) blocoApp.appendChild(el("p", "muted", "Em breve."));
    });
  }

  // ---------- igrejas (lupa, fora da Comunidade) ----------
  function secaoIgrejas(ctx, secao) {
    secao.innerHTML = "";
    var cartao = el("div", "card");
    cartao.appendChild(el("h2", null, "🔍 Buscar igrejas"));
    var corpo = el("div");
    corpo.appendChild(el("p", "muted", "Carregando…"));
    cartao.appendChild(corpo);
    secao.appendChild(cartao);

    function desenhar(mensagem) {
      corpo.innerHTML = "";
      if (ctx.igrejas === null) {
        corpo.appendChild(el("p", "muted", "Carregando…"));
        return;
      }
      if (!ctx.igrejas.length) {
        corpo.appendChild(el("p", null, "Em breve."));
        return;
      }
      if (!ctx.logado) {
        corpo.appendChild(el("p", "muted",
          "Entre no Perfil para escolher sua igreja e seguir outras congregações."));
      } else if (ctx.minhasIgrejasIds.length) {
        corpo.appendChild(el("p", "muted",
          (ctx.minhasIgrejasIds.length > 1 ? "Suas igrejas: " : "Sua igreja: ") +
          ctx.minhasIgrejasIds.map(function (id) {
            return nomeIgreja(ctx, id);
          }).filter(Boolean).join(" · ") +
          ". Pode ser da matriz e do núcleo ao mesmo tempo."));
      } else {
        corpo.appendChild(el("p", "muted",
          "Escolha sua igreja e, se quiser, siga outras congregações por afinidade."));
      }

      // Cidade primeiro: a lista de igrejas só aparece depois de
      // escolher a cidade (busca de cidade + cidades cadastradas).
      var cidadesMap = {};
      ctx.igrejas.forEach(function (i) {
        if (!i.cidade || i.igreja_mae_id) return;
        var chave = semAcento(i.cidade) + "|" + semAcento(i.estado || "");
        if (!cidadesMap[chave]) cidadesMap[chave] = {
          chave: chave, cidade: i.cidade, estado: i.estado || "", total: 0
        };
        cidadesMap[chave].total++;
      });
      var cidades = Object.keys(cidadesMap).map(function (k) {
        return cidadesMap[k];
      }).sort(function (a, b) { return a.cidade.localeCompare(b.cidade, "pt-BR"); });
      var escolhida = ctx.cidadeIgrejas ? cidadesMap[ctx.cidadeIgrejas] : null;

      if (!escolhida) {
        corpo.appendChild(el("p", null,
          "Primeiro escolha a cidade para ver as igrejas cadastradas nela."));
        var buscaCidade = el("input");
        buscaCidade.type = "search";
        buscaCidade.placeholder = "Buscar cidade";
        buscaCidade.setAttribute("aria-label", "Buscar cidade");
        buscaCidade.autocomplete = "off";
        var listaCidades = el("datalist");
        listaCidades.id = "hc-cidades";
        cidades.forEach(function (c) {
          var opcao = el("option");
          opcao.value = c.cidade;
          listaCidades.appendChild(opcao);
        });
        buscaCidade.setAttribute("list", "hc-cidades");
        var linhaCidade = el("div", "hc-acoes");
        linhaCidade.appendChild(buscaCidade);
        var btnLimparCidade = botao("Limpar ✕", "secundario", function () {
          buscaCidade.value = ""; desenharCidades(); buscaCidade.focus();
        });
        btnLimparCidade.hidden = true;
        linhaCidade.appendChild(btnLimparCidade);
        corpo.appendChild(linhaCidade);
        corpo.appendChild(listaCidades);
        var sugestoes = el("div", "hc-acoes");
        corpo.appendChild(sugestoes);
        var statusCidade = el("p", "muted", mensagem || "");
        statusCidade.setAttribute("role", "status");
        corpo.appendChild(statusCidade);

        function escolherCidade(c) {
          ctx.cidadeIgrejas = c.chave;
          desenhar();
        }
        function desenharCidades() {
          sugestoes.innerHTML = "";
          var q = semAcento(buscaCidade.value.trim());
          btnLimparCidade.hidden = !buscaCidade.value;
          var achadas = cidades.filter(function (c) {
            if (!q) return true;
            return semAcento(c.cidade + " " + c.estado).indexOf(q) >= 0;
          });
          if (!achadas.length) {
            sugestoes.appendChild(el("p", null,
              "Nenhuma cidade com igrejas cadastradas nessa busca ainda."));
            return;
          }
          achadas.forEach(function (c) {
            var rotulo = c.cidade + (c.estado ? "/" + c.estado : "") +
              " (" + c.total + (c.total === 1 ? " igreja" : " igrejas") + ")";
            sugestoes.appendChild(botao("📍 " + rotulo, "secundario", function () {
              escolherCidade(c);
            }));
          });
        }
        buscaCidade.addEventListener("input", function () {
          var q = semAcento(buscaCidade.value.trim());
          var exatas = cidades.filter(function (c) {
            return semAcento(c.cidade) === q;
          });
          if (exatas.length === 1) { escolherCidade(exatas[0]); return; }
          desenharCidades();
        });
        buscaCidade.addEventListener("keydown", function (e) {
          if (e.key !== "Enter") return;
          var q = semAcento(buscaCidade.value.trim());
          var achada = cidades.filter(function (c) {
            return semAcento(c.cidade + " " + c.estado).indexOf(q) >= 0;
          })[0];
          if (achada) escolherCidade(achada);
        });
        desenharCidades();
        return;
      }

      var linhaTitulo = el("div", "hc-acoes");
      var tituloCidade = el("strong", null, "⛪ Igrejas em " + escolhida.cidade +
        (escolhida.estado ? "/" + escolhida.estado : ""));
      tituloCidade.style.flex = "1 1 180px";
      linhaTitulo.appendChild(tituloCidade);
      linhaTitulo.appendChild(botao("Trocar cidade", "secundario", function () {
        ctx.cidadeIgrejas = null;
        desenhar();
      }));
      corpo.appendChild(linhaTitulo);

      var busca = el("input");
      busca.type = "search";
      busca.placeholder = "Nome, denominação ou pastor";
      busca.setAttribute("aria-label", "Buscar igreja nesta cidade por nome, denominação ou pastor");
      busca.autocomplete = "off";
      var linhaBusca = el("div", "hc-acoes");
      linhaBusca.appendChild(busca);
      var btnLimpar = botao("Limpar ✕", "secundario", function () {
        busca.value = ""; desenharLista(); busca.focus();
      });
      btnLimpar.hidden = true;
      linhaBusca.appendChild(btnLimpar);
      corpo.appendChild(linhaBusca);

      var status = el("p", "muted", mensagem || "");
      status.setAttribute("role", "status");
      var lista = el("div");
      corpo.appendChild(lista);
      corpo.appendChild(status);

      function ordem(i) {
        if (ctx.vinculos[i.id] === "membro" || ehMinhaIgreja(ctx, i.id)) return 0;
        if (ctx.vinculos[i.id] === "seguidor") return 1;
        return 2;
      }
      function desenharLista() {
        lista.innerHTML = "";
        var q = semAcento(busca.value.trim());
        btnLimpar.hidden = !busca.value;
        function casaIgreja(i) {
          if (!q) return true;
          var tudo = semAcento([i.nome, i.denominacao,
            i.endereco, i.detalhes].filter(Boolean).join(" "));
          return q.split(/\s+/).every(function (parte) {
            return tudo.indexOf(parte) >= 0;
          });
        }
        var filtradas = ctx.igrejas.filter(function (i) {
          if (i.igreja_mae_id) return false; // filial mora dentro da mãe
          if (semAcento(i.cidade || "") !== semAcento(escolhida.cidade) ||
              semAcento(i.estado || "") !== semAcento(escolhida.estado)) return false;
          return casaIgreja(i) || filiaisDe(ctx, i).some(casaIgreja);
        }).slice().sort(function (a, b) { return ordem(a) - ordem(b); });
        lista.appendChild(el("p", "muted", filtradas.length +
          (filtradas.length === 1 ? " igreja em " : " igrejas em ") +
          escolhida.cidade));
        if (!filtradas.length) {
          lista.appendChild(el("p", null, "Nenhuma igreja encontrada nessa busca ainda."));
          return;
        }
        filtradas.forEach(function (igreja) {
          var linha = el("div", "hc-igreja hc-igreja-card");
          var textos = el("span", "hc-nome");
          var nomeBtn = botao(igreja.nome || "", "hc-expandir", function () {
            paginaIgreja(ctx, corpo, igreja, function () { desenhar(); });
          });
          nomeBtn.style.fontSize = "17px";
          textos.appendChild(nomeBtn);
          var meta = metaIgreja(igreja, true);
          if (meta) textos.appendChild(el("div", "muted", meta));
          var nFiliais = filiaisDe(ctx, igreja).length;
          if (nFiliais) textos.appendChild(el("div", "muted",
            "⛪ " + nFiliais + (nFiliais === 1
              ? " congregação nesta cidade" : " congregações nesta cidade")));
          var topo = el("div", "hc-igreja-topo");
          topo.appendChild(logoIgreja(igreja, false));
          topo.appendChild(textos);
          linha.appendChild(topo);

          var tipo = ctx.vinculos[igreja.id] ||
            (ctx.minhasIgrejasIds.indexOf(igreja.id) >= 0 ? "membro" : null);
          if (tipo === "membro") linha.appendChild(el("span", "selo", "Minha igreja"));
          else if (tipo === "seguidor") linha.appendChild(el("span", "selo", "Seguindo"));

          var acoesIgreja = el("div", "hc-igreja-acoes");
          var chegar = linkComoChegar(igreja);
          if (chegar) acoesIgreja.appendChild(chegar);
          // No card só Seguir (ou Deixar de seguir) e Como chegar;
          // "É minha igreja" fica dentro da página da igreja. Quem já
          // é membro não precisa de Seguir aqui.
          if (ctx.logado && tipo !== "membro") {
            if (tipo === "seguidor") {
              acoesIgreja.appendChild(botao("Deixar de seguir", "secundario", function () {
                removerVinculo(ctx, igreja, status, desenhar,
                  "Você deixou de seguir " + igreja.nome + ".");
              }));
            } else {
              acoesIgreja.appendChild(botao("Seguir", null, function () {
                seguirIgreja(ctx, igreja, status, desenhar);
              }));
            }
          }
          linha.appendChild(acoesIgreja);
          cardIgrejaClicavel(linha, function () {
            paginaIgreja(ctx, corpo, igreja, function () { desenhar(); });
          });
          lista.appendChild(linha);
        });
      }
      busca.addEventListener("input", desenharLista);
      desenharLista();
    }
    desenhar();
    return desenhar;
  }

  function depoisDeVinculo(ctx, redesenhar, mensagem) {
    atualizarMinhaIgreja(ctx);
    redesenhar(mensagem);
    if (ctx.redesenharListas) ctx.redesenharListas();
    if (ctx.redesenharAvisos) ctx.redesenharAvisos();
  }
  function upsertVinculo(ctx, igrejaId, tipo) {
    return garantirPerfil(ctx).then(function () {
      return rest("POST",
        "/rest/v1/vinculos_igreja?on_conflict=perfil_id,igreja_id",
        { perfil_id: ctx.sessao.id, igreja_id: igrejaId, tipo: tipo },
        { prefer: "resolution=merge-duplicates,return=minimal" });
    });
  }
  function seguirIgreja(ctx, igreja, status, redesenhar) {
    upsertVinculo(ctx, igreja.id, "seguidor").then(function (r) {
      if (!ctx.vivo()) return;
      if (!r.ok) { status.textContent = "Não consegui seguir agora. Tente de novo."; return; }
      ctx.vinculos[igreja.id] = "seguidor";
      depoisDeVinculo(ctx, redesenhar,
        "Agora você segue " + igreja.nome + ". Os avisos dela aparecem aqui.");
    });
  }
  function escolherMinhaIgreja(ctx, igreja, status, redesenhar) {
    // Soma, não troca: pode ser da matriz e do núcleo ao mesmo tempo.
    var jaTinhaOutra = ctx.minhasIgrejasIds.some(function (id) {
      return id !== igreja.id;
    });
    upsertVinculo(ctx, igreja.id, "membro").then(function (r) {
      if (!r.ok) throw new Error("vinculo");
      // Principal (perfis.igreja_id) só define se ainda não houver uma.
      if (ctx.meuPerfil && ctx.meuPerfil.igreja_id) return { ok: true };
      return rest("PATCH", "/rest/v1/perfis?id=eq." +
        encodeURIComponent(ctx.sessao.id), { igreja_id: igreja.id });
    }).then(function (r) {
      if (!ctx.vivo()) return;
      if (!r.ok) { status.textContent = "Não consegui guardar agora. Tente de novo."; return; }
      ctx.vinculos[igreja.id] = "membro";
      if (ctx.meuPerfil && !ctx.meuPerfil.igreja_id) {
        ctx.meuPerfil.igreja_id = igreja.id;
        var perfilLocal = lerJSON("hagah_perfil", {});
        perfilLocal.igreja = igreja.nome; perfilLocal.igrejaId = igreja.id;
        if (!perfilLocal.cidade && igreja.cidade) perfilLocal.cidade = igreja.cidade;
        gravarJSON("hagah_perfil", perfilLocal);
      }
      depoisDeVinculo(ctx, redesenhar, jaTinhaOutra
        ? igreja.nome + " também é sua igreja."
        : igreja.nome + " agora é sua igreja.");
    }).catch(function () {
      if (ctx.vivo()) status.textContent = "Não consegui guardar agora. Tente de novo.";
    });
  }
  function removerVinculo(ctx, igreja, status, redesenhar, mensagem) {
    rest("DELETE", "/rest/v1/vinculos_igreja?perfil_id=eq." +
      encodeURIComponent(ctx.sessao.id) + "&igreja_id=eq." +
      encodeURIComponent(igreja.id))
      .then(function (r) {
        if (!r.ok) throw new Error("vinculo");
        if (ctx.meuPerfil && ctx.meuPerfil.igreja_id === igreja.id) {
          // Outra igreja minha vira a principal; sem outra, limpa.
          var outra = ctx.minhasIgrejasIds.filter(function (id) {
            return id !== igreja.id;
          })[0] || null;
          ctx.novaPrincipalId = outra;
          return rest("PATCH", "/rest/v1/perfis?id=eq." +
            encodeURIComponent(ctx.sessao.id), { igreja_id: outra });
        }
        return { ok: true };
      })
      .then(function (r) {
        if (!ctx.vivo()) return;
        if (!r.ok) { status.textContent = "Não consegui guardar agora. Tente de novo."; return; }
        delete ctx.vinculos[igreja.id];
        if (ctx.meuPerfil && ctx.meuPerfil.igreja_id === igreja.id) {
          ctx.meuPerfil.igreja_id = ctx.novaPrincipalId || null;
        }
        depoisDeVinculo(ctx, redesenhar, mensagem);
      })
      .catch(function () {
        if (ctx.vivo()) status.textContent = "Não consegui guardar agora. Tente de novo.";
      });
  }

  function secaoModeracao(ctx, secao) {
    var moderador = ctx.papeis.some(function (p) {
      return p.papel === "admin" || p.papel === "pastor";
    });
    if (!ctx.logado || !moderador) return;
    Promise.all([
      getLista("/rest/v1/comentarios_dia?select=id,perfil_id,texto,criado_em,editado_em," +
        "status_moderacao,motivo_moderacao,igreja_id" +
        "&status_moderacao=eq.revisao&order=criado_em.asc&limit=100"),
      getLista("/rest/v1/denuncias?select=id,comentario_id,motivo,criado_em" +
        "&resolvida=eq.false&order=criado_em.asc&limit=100")
    ]).then(function (r) {
      if (!ctx.vivo()) return;
      var fila = r[0] || [], denuncias = r[1] || [];
      if (!fila.length && !denuncias.length) return;
      var cartao = el("div", "card");
      cartao.appendChild(el("h2", null, "🛡️ Moderação"));
      var status = el("p", "muted"); status.setAttribute("role", "status");
      function registrar(id, acao, motivo) {
        return rest("POST", "/rest/v1/moderacao_registro",
          { comentario_id: id, acao: acao, motivo: motivo || null,
            ator_id: ctx.sessao.id }, { prefer: "return=minimal" });
      }
      function agir(c, aprovar) {
        rest("PATCH", "/rest/v1/comentarios_dia?id=eq." + encodeURIComponent(c.id),
          aprovar
            ? { status_moderacao: "publicado", removido: false,
                motivo_moderacao: null, moderado_por: ctx.sessao.id,
                moderado_em: new Date().toISOString() }
            : { status_moderacao: "removido", removido: true,
                moderado_por: ctx.sessao.id,
                moderado_em: new Date().toISOString() },
          { prefer: "return=minimal" }).then(function (resp) {
          if (!ctx.vivo()) return;
          if (!resp.ok) { status.textContent = "Não consegui moderar agora."; return; }
          registrar(c.id, aprovar ? "aprovado" : "removido_moderacao",
            c.motivo_moderacao);
          secao.innerHTML = ""; secaoModeracao(ctx, secao);
        });
      }
      fila.forEach(function (c) {
        var item = el("div", "hc-comentario");
        var textos = el("span"); textos.style.flex = "1";
        textos.appendChild(el("div", "hc-detalhe",
          "Segurado: " + (c.motivo_moderacao || "revisão") +
          (c.igreja_id && nomeIgreja(ctx, c.igreja_id)
            ? " · " + nomeIgreja(ctx, c.igreja_id) : "")));
        textos.appendChild(el("div", "hc-texto", c.texto + (c.editado_em ? "  (editado)" : "")));
        var linha = el("div", "hc-acoes");
        linha.appendChild(botao("Aprovar", null, function () { agir(c, true); }));
        linha.appendChild(botao("Remover", "secundario", function () { agir(c, false); }));
        textos.appendChild(linha);
        item.appendChild(textos);
        cartao.appendChild(item);
      });
      denuncias.forEach(function (d) {
        var item = el("div", "hc-comentario");
        var textos = el("span"); textos.style.flex = "1";
        textos.appendChild(el("div", "hc-texto", "⚑ Denúncia: " + d.motivo));
        var linha = el("div", "hc-acoes");
        linha.appendChild(botao("Remover comentário", "secundario", function () {
          rest("PATCH", "/rest/v1/comentarios_dia?id=eq." +
            encodeURIComponent(d.comentario_id),
            { status_moderacao: "removido", removido: true,
              motivo_moderacao: "denúncia: " + d.motivo,
              moderado_por: ctx.sessao.id,
              moderado_em: new Date().toISOString() },
            { prefer: "return=minimal" }).then(function () {
            registrar(d.comentario_id, "removido_denuncia", d.motivo);
            rest("PATCH", "/rest/v1/denuncias?id=eq." + encodeURIComponent(d.id),
              { resolvida: true, resolvida_por: ctx.sessao.id },
              { prefer: "return=minimal" }).then(function () {
              secao.innerHTML = ""; secaoModeracao(ctx, secao);
            });
          });
        }));
        linha.appendChild(botao("Manter e resolver", null, function () {
          registrar(d.comentario_id, "denuncia_mantido", d.motivo);
          rest("PATCH", "/rest/v1/denuncias?id=eq." + encodeURIComponent(d.id),
            { resolvida: true, resolvida_por: ctx.sessao.id },
            { prefer: "return=minimal" }).then(function () {
            secao.innerHTML = ""; secaoModeracao(ctx, secao);
          });
        }));
        textos.appendChild(linha);
        item.appendChild(textos);
        cartao.appendChild(item);
      });
      cartao.appendChild(status);
      secao.appendChild(cartao);
    });
  }

  // ---------- montagem ----------
  function carregarBase(ctx, aoCarregar) {
    return Promise.all([
      carregarLivros(),
      window.HagahSupabase && typeof window.HagahSupabase.igrejas === "function"
        ? window.HagahSupabase.igrejas().catch(function () { return null; })
        : getLista("/rest/v1/igrejas?select=id,nome,cidade,estado,endereco,denominacao,detalhes,logo_url,igreja_mae_id" +
            "&ativa=eq.true&order=cidade.asc,nome.asc"),
      ctx.logado
        ? getLista("/rest/v1/perfis?select=id,nome,cidade,igreja_id,mostrar_nome," +
            "mostrar_cidade,mostrar_igreja&id=eq." + encodeURIComponent(ctx.sessao.id))
        : Promise.resolve(null),
      ctx.logado
        ? getLista("/rest/v1/vinculos_igreja?select=igreja_id,tipo&perfil_id=eq." +
            encodeURIComponent(ctx.sessao.id))
        : Promise.resolve(null),
      ctx.logado
        ? getLista("/rest/v1/papeis?select=papel,igreja_id,titulo,pode_gerenciar" +
            "&perfil_id=eq." + encodeURIComponent(ctx.sessao.id) + "&ativo=eq.true")
        : Promise.resolve(null)
    ]).then(function (resultados) {
      if (!ctx.vivo()) return;
      ctx.livros = resultados[0] || [];
      ctx.igrejas = Array.isArray(resultados[1]) ? resultados[1] : [];
      ctx.igrejaPorId = {};
      ctx.igrejas.forEach(function (i) { ctx.igrejaPorId[i.id] = i; });
      ctx.meuPerfil = resultados[2] && resultados[2][0] ? resultados[2][0] : null;
      ctx.vinculos = {};
      (resultados[3] || []).forEach(function (v) { ctx.vinculos[v.igreja_id] = v.tipo; });
      ctx.papeis = resultados[4] || [];
      atualizarMinhaIgreja(ctx);
      if (aoCarregar) aoCarregar();
    });
  }

  // ---------- pessoas para seguir (só quem já usa e liberou) ----------
  // Sem importar contatos: sugere apenas perfis do Hagah que ligaram
  // "Aparecer em sugestões" e "Mostrar meu nome", mesma igreja primeiro,
  // depois mesma cidade. Seguir grava em conexoes (migration 0008).
  function secaoSugestoes(ctx, secao) {
    if (!ctx.logado) return;
    Promise.all([
      getLista("/rest/v1/perfis?select=id,nome,cidade,igreja_id,foto_url," +
        "mostrar_nome,mostrar_cidade,mostrar_igreja,mapa_personalizacao&limit=300"),
      getLista("/rest/v1/conexoes?select=seguido_id&seguidor_id=eq." +
        encodeURIComponent(ctx.sessao.id)),
      getLista("/rest/v1/conexoes?select=seguidor_id&seguido_id=eq." +
        encodeURIComponent(ctx.sessao.id))
    ]).then(function (r) {
      if (!ctx.vivo()) return;
      var perfis = r[0] || [];
      var seguindo = {}, meSeguem = {};
      (r[1] || []).forEach(function (c) { seguindo[c.seguido_id] = true; });
      (r[2] || []).forEach(function (c) { meSeguem[c.seguidor_id] = true; });
      var minhaCidade = ctx.meuPerfil && ctx.meuPerfil.cidade
        ? semAcento(ctx.meuPerfil.cidade) : "";
      var chaveFechadas = "hagah_recomendacoes_fechadas_" + ctx.sessao.id;
      var fechadas = {};
      (lerJSON(chaveFechadas, []) || []).forEach(function (id) { fechadas[id] = true; });
      function guardarFechadas() { gravarJSON(chaveFechadas, Object.keys(fechadas)); }
      var sugestoes = perfis.filter(function (p) {
        return p.id !== ctx.sessao.id && p.mostrar_nome && p.nome &&
          permissao(p, "aparecer_sugestoes") && !seguindo[p.id] && !fechadas[p.id];
      }).map(function (p) {
        var mesmaIgreja = ehMinhaIgreja(ctx, p.igreja_id);
        var mesmaCidade = Boolean(minhaCidade && p.cidade &&
          semAcento(p.cidade) === minhaCidade);
        return { perfil: p, mesmaIgreja: mesmaIgreja, mesmaCidade: mesmaCidade };
      }).filter(function (s) { return s.mesmaIgreja || s.mesmaCidade; })
        .sort(function (a, b) {
          return (a.mesmaIgreja ? 0 : 1) - (b.mesmaIgreja ? 0 : 1);
        }).slice(0, 5);
      if (!sugestoes.length) return; // sem recomendação, nada de card fixo
      var cartao = el("div", "card");
      var cabecalho = el("div", "hc-acoes");
      cabecalho.style.justifyContent = "space-between";
      cabecalho.style.alignItems = "center";
      var titulo = el("h2", null, "Recomendação para caminhar junto");
      titulo.style.margin = "0";
      cabecalho.appendChild(titulo);
      var fecharCartao = botao("✕", "secundario", function () {
        sugestoes.forEach(function (s) { fechadas[s.perfil.id] = true; });
        guardarFechadas();
        cartao.remove();
      });
      fecharCartao.setAttribute("aria-label", "Fechar recomendação de pessoas");
      cabecalho.appendChild(fecharCartao);
      cartao.appendChild(cabecalho);
      cartao.appendChild(el("p", "muted",
        "Gente da sua igreja e da sua cidade que já usa o Hagah. " +
        "Você também encontra pessoas na pesquisa acima."));
      var status = el("p", "muted", "");
      status.setAttribute("role", "status");
      var lista = el("ul", "hc-comentarios");
      sugestoes.forEach(function (s) {
        var p = s.perfil;
        var pessoaS = pessoa(ctx, p.id, (function () {
          var m = {}; m[p.id] = p; return m;
        })());
        var li = el("li", "hc-comentario");
        li.appendChild(avatar(pessoaS));
        var textos = el("span");
        textos.style.flex = "1"; textos.style.minWidth = "0";
        textos.appendChild(el("span", "hc-quem", p.nome));
        var detalhe = detalheExibido(pessoaS);
        if (detalhe) textos.appendChild(el("div", "hc-detalhe", detalhe));
        li.appendChild(textos);
        function sairDaRecomendacao() {
          li.remove();
          if (!lista.children.length) cartao.remove();
        }
        var btn = botao(meSeguem[p.id] ? "Conectar de volta" : "Conectar", null, function () {
          btn.disabled = true;
          garantirPerfil(ctx).then(function () {
            return rest("POST", "/rest/v1/conexoes",
              { seguidor_id: ctx.sessao.id, seguido_id: p.id });
          }).then(function (resp) {
            btn.disabled = false;
            if (!ctx.vivo()) return;
            if (!resp.ok && resp.status !== 409) {
              status.textContent = "Não consegui guardar agora. Tente de novo.";
              return;
            }
            seguindo[p.id] = true;
            sairDaRecomendacao();
          });
        });
        li.appendChild(btn);
        var fecharPessoa = botao("✕", "secundario", function () {
          fechadas[p.id] = true;
          guardarFechadas();
          sairDaRecomendacao();
        });
        fecharPessoa.setAttribute("aria-label",
          "Não recomendar " + p.nome + " por agora");
        li.appendChild(fecharPessoa);
        lista.appendChild(li);
      });
      cartao.appendChild(lista);
      cartao.appendChild(status);
      secao.appendChild(cartao);
    }).catch(function () { /* sem dado: seção some, sem mock */ });
  }

  // ---------- pesquisa na Comunidade: igrejas e pessoas ----------
  // Pessoas só aparecem se ligaram "Mostrar meu nome" e "Aparecer em
  // sugestões"; foto/cidade/igreja só se liberados item a item.
  function secaoBusca(ctx, secao) {
    var cartao = el("div", "card");
    cartao.appendChild(el("h2", null, "🔍 Pesquisar"));
    var corpo = el("div");
    cartao.appendChild(corpo);
    secao.appendChild(cartao);

    var busca = el("input");
    busca.type = "search";
    busca.placeholder = "Igreja, pessoa, cidade…";
    busca.setAttribute("aria-label", "Pesquisar igreja ou pessoa na Comunidade");
    busca.autocomplete = "off";
    var linha = el("div", "hc-acoes");
    linha.appendChild(busca);
    var btnLimpar = botao("Limpar ✕", "secundario", function () {
      busca.value = ""; desenhar(); busca.focus();
    });
    btnLimpar.hidden = true;
    linha.appendChild(btnLimpar);
    corpo.appendChild(linha);
    var resultados = el("div");
    corpo.appendChild(resultados);
    var status = el("p", "muted", "");
    status.setAttribute("role", "status");
    corpo.appendChild(status);

    var perfisCache = null;   // null = não buscou ainda
    var seguindoCache = {}, meSeguemCache = {};
    function carregarPessoas() {
      if (perfisCache) return Promise.resolve();
      return Promise.all([
        getLista("/rest/v1/perfis?select=id,nome,cidade,igreja_id,foto_url," +
          "mostrar_nome,mostrar_cidade,mostrar_igreja,mapa_personalizacao&limit=300"),
        ctx.logado
          ? getLista("/rest/v1/conexoes?select=seguido_id&seguidor_id=eq." +
              encodeURIComponent(ctx.sessao.id))
          : Promise.resolve([]),
        ctx.logado
          ? getLista("/rest/v1/conexoes?select=seguidor_id&seguido_id=eq." +
              encodeURIComponent(ctx.sessao.id))
          : Promise.resolve([])
      ]).then(function (r) {
        perfisCache = (r[0] || []).filter(function (p) {
          return p.mostrar_nome && p.nome && permissao(p, "aparecer_sugestoes") &&
            !(ctx.logado && p.id === ctx.sessao.id);
        });
        (r[1] || []).forEach(function (c) { seguindoCache[c.seguido_id] = true; });
        (r[2] || []).forEach(function (c) { meSeguemCache[c.seguidor_id] = true; });
      });
    }
    document.addEventListener("hagah-abrir-pessoa", function (e) {
      carregarPessoas().then(function () {
        var p = (perfisCache || []).filter(function(x){return x.id===e.detail;})[0];
        if (p && ctx.vivo()) { perfilPublico(p); cartao.scrollIntoView({behavior:"smooth"}); }
      });
    });
    function botaoSeguirPessoa(p) {
      // Caminhar junto só conta quando é mútuo: os dois conectaram.
      function rotulo() {
        if (seguindoCache[p.id] && meSeguemCache[p.id]) return "Caminhando junto";
        if (seguindoCache[p.id]) return "Conectado · aguardando";
        if (meSeguemCache[p.id]) return "Conectar de volta";
        return "Conectar";
      }
      var btn = botao(rotulo(),
        seguindoCache[p.id] ? "secundario" : null, function () {
          if (!ctx.logado) {
            status.textContent = "Entre no Perfil para conectar e caminhar junto.";
            return;
          }
          btn.disabled = true;
          garantirPerfil(ctx).then(function () {
            if (seguindoCache[p.id]) {
              return rest("DELETE", "/rest/v1/conexoes?seguidor_id=eq." +
                encodeURIComponent(ctx.sessao.id) + "&seguido_id=eq." +
                encodeURIComponent(p.id));
            }
            return rest("POST", "/rest/v1/conexoes",
              { seguidor_id: ctx.sessao.id, seguido_id: p.id });
          }).then(function (resp) {
            btn.disabled = false;
            if (!ctx.vivo()) return;
            if (!resp.ok && resp.status !== 409) {
              status.textContent = "Não consegui guardar agora. Tente de novo.";
              return;
            }
            seguindoCache[p.id] = !seguindoCache[p.id];
            btn.textContent = rotulo();
            btn.className = seguindoCache[p.id] ? "secundario" : "";
            status.textContent = seguindoCache[p.id] && !meSeguemCache[p.id]
              ? "Conectado. Vira Caminhar junto quando a pessoa conectar de volta."
              : "";
          });
        });
      return btn;
    }
    function perfilPublico(p) {
      // Só o que a pessoa liberou: nome (já filtrado), foto/cidade/igreja
      // conforme as permissões dela. Sem mensagem privada.
      resultados.innerHTML = "";
      resultados.appendChild(botao("‹ Voltar à pesquisa", "secundario", desenhar));
      var mapa = {}; mapa[p.id] = p;
      var pessoaP = pessoa(ctx, p.id, mapa);
      var cabeca = el("div", "hc-comentario");
      cabeca.appendChild(avatar(pessoaP));
      var textos = el("span");
      textos.style.flex = "1"; textos.style.minWidth = "0";
      textos.appendChild(el("div", "hc-quem", p.nome));
      var detalhe = detalheExibido(pessoaP);
      if (detalhe) textos.appendChild(el("div", "hc-detalhe", detalhe));
      cabeca.appendChild(textos);
      cabeca.appendChild(botaoSeguirPessoa(p));
      resultados.appendChild(cabeca);
      var contagens = el("p", "muted", "Caminhar junto: carregando…");
      resultados.appendChild(contagens);
      var contatosEl=el("div");resultados.appendChild(contatosEl);
      getLista("/rest/v1/perfil_contatos?select=whatsapp,instagram,facebook,youtube&perfil_id=eq."+encodeURIComponent(p.id))
      .then(function(r){var c=r&&r[0];if(!c||!ctx.vivo())return;
        var links=[];
        if(c.whatsapp)links.push(["WhatsApp","https://wa.me/"+String(c.whatsapp).replace(/\D/g,"")]);
        if(c.instagram)links.push(["Instagram","https://instagram.com/"+String(c.instagram).replace(/^@/,"")]);
        if(c.facebook)links.push(["Facebook",/^https?:/.test(c.facebook)?c.facebook:"https://facebook.com/"+c.facebook]);
        if(c.youtube)links.push(["YouTube",/^https?:/.test(c.youtube)?c.youtube:"https://youtube.com/"+c.youtube]);
        links.forEach(function(par){var a=el("a",null,par[0]);a.href=par[1];a.target="_blank";a.rel="noopener";a.style.marginRight="12px";contatosEl.appendChild(a);});
      });
      getLista("/rest/v1/conexoes_contagens?select=caminhando_com&perfil_id=eq." + encodeURIComponent(p.id))
        .then(function (r) {
          if (!ctx.vivo()) return;
          var c = r && r[0];
          var n = c ? Number(c.caminhando_com || 0) : 0;
          contagens.textContent = "Caminhando com " + n +
            (n === 1 ? " pessoa" : " pessoas");
        });
      if (pessoaP.igreja && ctx.igrejaPorId[p.igreja_id]) {
        resultados.appendChild(botao("⛪ " + pessoaP.igreja, "secundario", function () {
          paginaIgreja(ctx, resultados, ctx.igrejaPorId[p.igreja_id], desenhar);
        }));
      }
    }
    function desenhar() {
      var q = semAcento(busca.value.trim());
      btnLimpar.hidden = !busca.value;
      resultados.innerHTML = "";
      if (!q) return;
      var partes = q.split(/\s+/);
      function casa(texto) {
        var t = semAcento(texto);
        return partes.every(function (parte) { return t.indexOf(parte) >= 0; });
      }
      var igrejasVistas = {};
      var igrejas = (ctx.igrejas || []).filter(function (i) {
        return casa([i.nome, i.cidade, i.estado, i.denominacao, i.endereco,
          i.detalhes].filter(Boolean).join(" "));
      }).map(function (i) { return maeDe(ctx, i) || i; })
      .filter(function (i) {
        if (igrejasVistas[i.id]) return false;
        igrejasVistas[i.id] = true; return true;
      }).slice(0, 10);
      if (igrejas.length) {
        resultados.appendChild(el("h3", null, "Igrejas"));
        igrejas.forEach(function (igreja) {
          var linhaI = el("div", "hc-igreja hc-igreja-card");
          var textos = el("span", "hc-nome");
          textos.appendChild(botao(igreja.nome || "", "hc-expandir", function () {
            paginaIgreja(ctx, resultados, igreja, desenhar);
          }));
          var meta = metaIgreja(igreja, false);
          if (meta) textos.appendChild(el("div", "muted", meta));
          var topoI = el("div", "hc-igreja-topo");
          topoI.appendChild(logoIgreja(igreja, false));
          topoI.appendChild(textos);
          linhaI.appendChild(topoI);
          cardIgrejaClicavel(linhaI, function () {
            paginaIgreja(ctx, resultados, igreja, desenhar);
          });
          resultados.appendChild(linhaI);
        });
      }
      var pessoas = (perfisCache || []).filter(function (p) {
        return casa([p.nome,
          p.mostrar_cidade ? p.cidade : "",
          p.mostrar_igreja ? nomeIgreja(ctx, p.igreja_id) : ""]
          .filter(Boolean).join(" "));
      }).slice(0, 10);
      if (pessoas.length) {
        resultados.appendChild(el("h3", null, "Pessoas"));
        var lista = el("ul", "hc-comentarios");
        pessoas.forEach(function (p) {
          var mapa = {}; mapa[p.id] = p;
          var pessoaP = pessoa(ctx, p.id, mapa);
          var li = el("li", "hc-comentario");
          li.appendChild(avatar(pessoaP));
          var textos = el("span");
          textos.style.flex = "1"; textos.style.minWidth = "0";
          textos.appendChild(botao(p.nome, "hc-expandir", function () {
            perfilPublico(p);
          }));
          var detalhe = detalheExibido(pessoaP);
          if (detalhe) textos.appendChild(el("div", "hc-detalhe", detalhe));
          li.appendChild(textos);
          li.appendChild(botaoSeguirPessoa(p));
          lista.appendChild(li);
        });
        resultados.appendChild(lista);
      }
      if (!igrejas.length && !pessoas.length && perfisCache) {
        resultados.appendChild(el("p", "muted",
          "Nada encontrado nessa pesquisa ainda."));
      }
    }
    busca.addEventListener("input", function () {
      if (busca.value.trim() && !perfisCache) {
        resultados.innerHTML = "";
        resultados.appendChild(el("p", "muted", "Pesquisando…"));
        carregarPessoas().then(function () { if (ctx.vivo()) desenhar(); });
      } else {
        desenhar();
      }
    });
    busca.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { busca.value = ""; desenhar(); }
    });
  }



  function secaoMomentos(ctx, secao) {
    if (!ctx.logado) return;
    var cartao=el("div","card");secao.appendChild(cartao);
    cartao.appendChild(el("h2",null,"Graça de hoje"));
    var fileira=el("div");fileira.style.cssText="display:flex;gap:14px;overflow-x:auto;padding:8px 2px";
    var detalhe=el("div");cartao.appendChild(fileira);cartao.appendChild(detalhe);
    var formGraca=el("div");
    formGraca.appendChild(el("p","muted","Compartilhe uma foto, vídeo curto, versículo ou parte de um estudo. Some após 24 horas."));
    var tipoGraca=el("select");[["versiculo","Versículo"],["estudo","Parte de estudo"],["foto","Foto"],["video","Vídeo curto"]].forEach(function(x){var o=el("option",null,x[1]);o.value=x[0];tipoGraca.appendChild(o);});
    var textoGraca=el("textarea");textoGraca.rows=3;textoGraca.placeholder="Escreva a graça de hoje…";
    var refGraca=el("input");refGraca.placeholder="Referência (ex.: Salmos 23:1)";
    var arquivoGraca=el("input");arquivoGraca.type="file";arquivoGraca.accept="image/*,video/*";
    var statusGraca=el("p","muted","");statusGraca.setAttribute("role","status");
    var btnGraca=botao("Publicar graça de hoje",null,function(){publicarGraca();});
    formGraca.appendChild(tipoGraca);formGraca.appendChild(textoGraca);formGraca.appendChild(refGraca);
    formGraca.appendChild(arquivoGraca);formGraca.appendChild(btnGraca);formGraca.appendChild(statusGraca);
    formGraca.style.cssText="position:fixed;inset:0;z-index:80;background:rgba(0,0,0,.55);display:none;align-items:center;justify-content:center;padding:16px";
    var caixaGraca=el("div","card");caixaGraca.style.cssText="max-width:520px;width:100%;max-height:90dvh;overflow:auto";
    caixaGraca.appendChild(el("h2",null,"Publicar Graça de hoje"));
    while(formGraca.firstChild)caixaGraca.appendChild(formGraca.firstChild);
    caixaGraca.appendChild(botao("Fechar","secundario",function(){formGraca.style.display="none";}));
    formGraca.appendChild(caixaGraca);document.body.appendChild(formGraca);
    function publicarGraca(){
      var tipo=tipoGraca.value,texto=textoGraca.value.trim();
      if((tipo==="versiculo"||tipo==="estudo")&&!texto){statusGraca.textContent="Escreva o texto primeiro.";return;}
      btnGraca.disabled=true;statusGraca.textContent="Publicando…";
      var arquivo=arquivoGraca.files&&arquivoGraca.files[0];
      var subir=Promise.resolve(null);
      if(tipo==="foto"||tipo==="video"){
        if(!arquivo){btnGraca.disabled=false;statusGraca.textContent="Escolha o arquivo.";return;}
        if(arquivo.size>15*1024*1024){btnGraca.disabled=false;statusGraca.textContent="Arquivo grande demais (máximo 15 MB).";return;}
        var cfg=window.HagahSupabase&&HagahSupabase.config();
        var caminho=ctx.sessao.id+"/"+Date.now()+"-"+arquivo.name.replace(/[^a-zA-Z0-9._-]/g,"-");
        subir=fetch(cfg.url+"/storage/v1/object/gracas-hoje/"+caminho,{method:"POST",
          headers:{apikey:cfg.anon,Authorization:"Bearer "+ctx.sessao.token,"Content-Type":arquivo.type||"application/octet-stream"},
          body:arquivo}).then(function(r){if(!r.ok)throw new Error("upload");
            return {caminho:caminho,url:cfg.url+"/storage/v1/object/public/gracas-hoje/"+caminho};});
      }
      garantirPerfil(ctx).then(function(){return subir;}).then(function(midia){
        return rest("POST","/rest/v1/gracas_hoje",{perfil_id:ctx.sessao.id,igreja_id:ctx.minhaIgrejaId||null,
          tipo:tipo,texto:texto||null,referencia:refGraca.value.trim()||null,
          midia_url:midia?midia.url:null,midia_caminho:midia?midia.caminho:null},
          {prefer:"return=representation"});
      }).then(function(r){
        btnGraca.disabled=false;
        if(!r.ok){statusGraca.textContent="Não consegui publicar agora.";return;}
        statusGraca.textContent="Graça de hoje publicada por 24 horas.";
        textoGraca.value="";refGraca.value="";arquivoGraca.value="";
        secao.innerHTML="";secaoMomentos(ctx,secao);
      }).catch(function(){btnGraca.disabled=false;statusGraca.textContent="Não consegui publicar agora.";});
    }
    var REACOES_GRACA=[["amem","🙏 Amém"],["eita_gloria","🔥 Eita glória!"],["aleluia","🎶 Aleluia!"],["gloria_a_deus","🙌 Glória a Deus!"],["tocou_alma","🫂 Tocou na alma"]];
    function circulo(rotulo,miniatura,emoji,acao){
      var b=botao("","secundario",acao);b.style.cssText="display:grid;justify-items:center;gap:5px;border:0;background:none;min-width:72px;padding:0";
      var c=el("span",null,miniatura?"":emoji);
      c.style.cssText="width:62px;height:62px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:27px;border:3px solid var(--dourado);background:var(--cartao);overflow:hidden;position:relative";
      if(miniatura){var img=el("img");img.src=miniatura;img.alt="";img.referrerPolicy="no-referrer";img.loading="lazy";img.style.cssText="width:100%;height:100%;object-fit:cover";c.appendChild(img);}
      b.appendChild(c);var n=el("span",null,rotulo);n.style.cssText="font-size:12px;max-width:76px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";b.appendChild(n);
      fileira.appendChild(b);return b;
    }
    circulo("Publicar","","➕",function(){formGraca.style.display="flex";});

    function abrirGraca(grupos,gi,ii){
      var antigo=document.getElementById("graca-tela");if(antigo)antigo.remove();
      var tela=el("div");tela.id="graca-tela";tela.setAttribute("role","dialog");tela.setAttribute("aria-label","Graça de hoje");
      tela.style.cssText="position:fixed;inset:0;z-index:120;background:#0d100b;color:#fffdf7;display:flex;flex-direction:column;overflow:hidden";
      document.body.appendChild(tela);
      var pausado=false,restante=6000,inicio=0,timer=null,raf=null,videoAtual=null,comentariosAbertos=false;
      function pararTimer(){if(timer)clearTimeout(timer);timer=null;if(raf)cancelAnimationFrame(raf);raf=null;}
      function fechar(){pararTimer();if(videoAtual)videoAtual.pause();tela.remove();document.removeEventListener("keydown",tecla);}
      function tecla(e){if(e.key==="Escape")fechar();if(e.key==="ArrowRight")avancar(1);if(e.key==="ArrowLeft")avancar(-1);if(e.key===" "){e.preventDefault();alternarPausa();}}
      document.addEventListener("keydown",tecla);
      function avancar(d){
        pararTimer();if(videoAtual)videoAtual.pause();
        ii+=d;
        if(ii>=grupos[gi].itens.length){gi+=1;ii=0;}
        if(ii<0){gi-=1;if(gi>=0)ii=grupos[gi].itens.length-1;}
        if(gi>=grupos.length||gi<0){fechar();return;}
        comentariosAbertos=false;desenhar();
      }
      function alternarPausa(){
        pausado=!pausado;
        if(pausado){restante=Math.max(0,restante-(Date.now()-inicio));pararTimer();if(videoAtual)videoAtual.pause();}
        else{inicio=Date.now();agendar();if(videoAtual)videoAtual.play().catch(function(){});}
        var b=tela.querySelector("#graca-pausar");if(b)b.textContent=pausado?"▶ Continuar":"⏸ Pausar";
      }
      function agendar(){
        pararTimer();inicio=Date.now();
        var barra=tela.querySelector("#graca-progresso-atual");
        function passo(){
          var fracao=restante?Math.min(1,(Date.now()-inicio)/restante):1;
          if(barra)barra.style.width=(fracao*100)+"%";
          if(fracao<1&&!pausado)raf=requestAnimationFrame(passo);
        }
        passo();timer=setTimeout(function(){avancar(1);},restante);
      }
      function desenhar(){
        var grupo=grupos[gi],g=grupo.itens[ii];pausado=false;restante=g.tipo==="video"?15000:6000;videoAtual=null;
        tela.innerHTML="";
        var topo=el("div");topo.style.cssText="padding:calc(10px + env(safe-area-inset-top)) 14px 8px;display:grid;gap:10px;z-index:3";
        var barras=el("div");barras.style.cssText="display:flex;gap:5px";
        grupo.itens.forEach(function(_,i){
          var trilho=el("div");trilho.style.cssText="flex:1;height:4px;border-radius:99px;background:rgba(255,255,255,.32);overflow:hidden";
          var dentro=el("div");dentro.style.cssText="height:100%;background:#fff;width:"+(i<ii?100:0)+"%";
          if(i===ii)dentro.id="graca-progresso-atual";
          trilho.appendChild(dentro);barras.appendChild(trilho);
        });
        topo.appendChild(barras);
        var cab=el("div");cab.style.cssText="display:flex;align-items:center;gap:10px";
        if(grupo.foto){var av=el("img");av.src=grupo.foto;av.alt="";av.referrerPolicy="no-referrer";av.style.cssText="width:40px;height:40px;border-radius:50%;object-fit:cover;border:2px solid var(--dourado)";cab.appendChild(av);}
        var quem=el("div");quem.style.cssText="flex:1;min-width:0";
        quem.appendChild(el("strong",null,grupo.nome||"Graça de hoje"));
        quem.appendChild(el("div",null,new Date(g.criado_em).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})+" · some em 24h"));
        quem.lastChild.style.cssText="font-size:12px;opacity:.8";
        cab.appendChild(quem);
        var btnPausar=botao("⏸ Pausar","secundario",alternarPausa);btnPausar.id="graca-pausar";
        var btnFechar=botao("✕","secundario",fechar);btnFechar.setAttribute("aria-label","Fechar");
        cab.appendChild(btnPausar);cab.appendChild(btnFechar);topo.appendChild(cab);tela.appendChild(topo);

        var palco=el("div");palco.style.cssText="position:relative;flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:8px 14px;overflow:hidden";
        if(g.midia_url&&g.tipo==="foto"){var img=el("img");img.src=g.midia_url;img.alt=g.referencia||"Graça de hoje";img.style.cssText="flex:0 1 auto;min-height:0;max-width:100%;max-height:100%;object-fit:contain;border-radius:16px";palco.appendChild(img);}
        else if(g.midia_url&&g.tipo==="video"){
          videoAtual=el("video");videoAtual.src=g.midia_url;videoAtual.playsInline=true;videoAtual.controls=false;
          videoAtual.style.cssText="flex:0 1 auto;min-height:0;max-width:100%;max-height:100%;border-radius:16px;background:#000";
          videoAtual.addEventListener("loadedmetadata",function(){if(isFinite(videoAtual.duration)&&videoAtual.duration>0){restante=Math.min(60000,videoAtual.duration*1000);if(!pausado)agendar();}});
          videoAtual.addEventListener("ended",function(){avancar(1);});
          palco.appendChild(videoAtual);videoAtual.play().catch(function(){});
        }
        if(g.texto||g.referencia){
          if(g.midia_url){
            // Com foto/vídeo, a legenda fica abaixo da mídia (nunca por cima):
            // só a referência discreta; o texto completo, recolhido.
            var caixa=el("div");caixa.style.cssText="flex:none;max-width:min(680px,100%);margin-top:8px;text-align:center;z-index:4";
            if(g.referencia){var r=el("div",null,g.referencia);r.style.cssText="display:inline-block;font-size:13px;font-weight:700;opacity:.92;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.22);border-radius:999px;padding:4px 12px";caixa.appendChild(r);}
            if(g.texto){
              var textoLegenda=el("p",null,g.texto);
              textoLegenda.style.cssText="display:none;max-height:22dvh;overflow:auto;margin:8px 0 0;padding:10px 14px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);border-radius:14px;font-size:15px;line-height:1.45;text-align:left;white-space:pre-wrap";
              textoLegenda.addEventListener("pointerdown",function(e){e.stopPropagation();});
              var btnLegenda=botao("Ver legenda","secundario",function(){
                var aberta=textoLegenda.style.display!=="none";
                textoLegenda.style.display=aberta?"none":"block";
                btnLegenda.textContent=aberta?"Ver legenda":"Ocultar legenda";
                if(!aberta&&!pausado)alternarPausa();
              });
              btnLegenda.style.cssText="margin-left:6px;min-height:30px;padding:4px 12px;font-size:13px;background:transparent;color:#fff;border:1px solid rgba(255,255,255,.3);border-radius:999px";
              caixa.appendChild(btnLegenda);caixa.appendChild(textoLegenda);
            }
            palco.appendChild(caixa);
          }else{
            var caixa2=el("div");caixa2.style.cssText="max-width:680px;text-align:center;border-radius:16px;padding:18px;overflow:auto;min-height:0";
            if(g.texto){var t=el("p",null,g.texto);t.style.cssText="font-family:Georgia,serif;font-size:clamp(22px,5vw,38px);line-height:1.4;margin:0;white-space:pre-wrap";caixa2.appendChild(t);}
            if(g.referencia){var r2=el("p",null,g.referencia);r2.style.cssText="font-weight:700;margin:12px 0 0;opacity:.9";caixa2.appendChild(r2);}
            palco.appendChild(caixa2);
          }
        }
        [["‹",-1,"left:0"],["›",1,"right:0"]].forEach(function(z){
          var zona=botao(z[0],"",function(){avancar(z[1]);});
          zona.setAttribute("aria-label",z[1]<0?"Anterior":"Próxima");
          zona.style.cssText="position:absolute;top:0;bottom:0;"+z[2]+";width:18%;background:transparent;border:0;color:rgba(255,255,255,.75);font-size:42px;z-index:2";
          palco.appendChild(zona);
        });
        palco.addEventListener("pointerdown",function(e){if(e.target.tagName!=="BUTTON"&&!pausado)alternarPausa();});
        palco.addEventListener("pointerup",function(){if(pausado&&!comentariosAbertos)alternarPausa();});
        tela.appendChild(palco);

        var rodape=el("div");rodape.style.cssText="padding:10px 14px calc(12px + env(safe-area-inset-bottom));display:grid;gap:10px;z-index:3;background:linear-gradient(180deg,transparent,rgba(0,0,0,.55))";
        var linhaReacoes=el("div");linhaReacoes.style.cssText="display:flex;gap:6px;overflow-x:auto;padding-bottom:2px";
        var botoes={};
        REACOES_GRACA.forEach(function(r){
          var b=botao(r[1],"secundario",function(){reagir(r[0]);});
          b.style.cssText="flex:1 0 auto;min-height:42px;background:rgba(255,255,255,.1);color:#fff;border:1px solid rgba(255,255,255,.35)";
          botoes[r[0]]=b;linhaReacoes.appendChild(b);
        });
        rodape.appendChild(linhaReacoes);
        var painel=el("div");painel.style.cssText="display:none;max-height:34dvh;overflow:auto;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);border-radius:14px;padding:12px";
        var listaComentarios=el("div");listaComentarios.style.cssText="display:grid;gap:10px;margin-bottom:10px";
        var campo=el("input");campo.placeholder="Comentar…";campo.maxLength=1000;
        campo.style.cssText="flex:1;min-width:0;background:rgba(0,0,0,.35);color:#fff;border:1px solid rgba(255,255,255,.3);border-radius:999px;padding:11px 14px";
        campo.addEventListener("focus",function(){if(!pausado)alternarPausa();});
        var enviar=botao("Enviar",null,function(){comentar();});
        var linhaCampo=el("div");linhaCampo.style.cssText="display:flex;gap:8px";linhaCampo.appendChild(campo);linhaCampo.appendChild(enviar);
        painel.appendChild(listaComentarios);painel.appendChild(linhaCampo);rodape.appendChild(painel);
        var btnComentarios=botao("💬 Comentários","secundario",function(){
          comentariosAbertos=!comentariosAbertos;painel.style.display=comentariosAbertos?"block":"none";
          if(comentariosAbertos){if(!pausado)alternarPausa();carregarComentarios();}
        });
        btnComentarios.style.cssText="justify-self:start;background:rgba(255,255,255,.1);color:#fff;border:1px solid rgba(255,255,255,.35)";
        rodape.appendChild(btnComentarios);tela.appendChild(rodape);

        var minha=null,contagens={};
        function pintarReacoes(){
          REACOES_GRACA.forEach(function(r){
            var n=contagens[r[0]]||0;
            botoes[r[0]].textContent=r[1]+(n?" "+n:"");
            botoes[r[0]].style.borderColor=minha===r[0]?"var(--dourado)":"rgba(255,255,255,.35)";
            botoes[r[0]].style.boxShadow=minha===r[0]?"inset 0 -3px 0 var(--dourado)":"none";
            botoes[r[0]].style.fontWeight=minha===r[0]?"800":"600";
          });
        }
        function carregarReacoes(){
          getLista("/rest/v1/gracas_reacoes?select=perfil_id,tipo&graca_id=eq."+encodeURIComponent(g.id)).then(function(lista){
            contagens={};minha=null;
            (lista||[]).forEach(function(x){contagens[x.tipo]=(contagens[x.tipo]||0)+1;if(x.perfil_id===ctx.sessao.id)minha=x.tipo;});
            pintarReacoes();
          });
        }
        function reagir(tipo){
          var anterior=minha;
          if(minha===tipo){
            minha=null;contagens[tipo]=Math.max(0,(contagens[tipo]||1)-1);pintarReacoes();
            rest("DELETE","/rest/v1/gracas_reacoes?graca_id=eq."+encodeURIComponent(g.id)+"&perfil_id=eq."+encodeURIComponent(ctx.sessao.id))
              .then(function(r){if(!r.ok)carregarReacoes();});
          }else{
            if(anterior)contagens[anterior]=Math.max(0,(contagens[anterior]||1)-1);
            minha=tipo;contagens[tipo]=(contagens[tipo]||0)+1;pintarReacoes();
            garantirPerfil(ctx).then(function(){
              return rest("POST","/rest/v1/gracas_reacoes?on_conflict=graca_id,perfil_id",
                {graca_id:g.id,perfil_id:ctx.sessao.id,tipo:tipo},
                {prefer:"resolution=merge-duplicates,return=minimal"});
            }).then(function(r){if(!r.ok)carregarReacoes();});
          }
        }
        function carregarComentarios(){
          listaComentarios.innerHTML="Carregando…";
          getLista("/rest/v1/gracas_comentarios?select=id,perfil_id,texto,criado_em,status_moderacao&graca_id=eq."+encodeURIComponent(g.id)+"&order=criado_em.asc&limit=100")
          .then(function(lista){
            lista=lista||[];btnComentarios.textContent="💬 Comentários"+(lista.length?" ("+lista.length+")":"");
            if(!lista.length){listaComentarios.textContent="Nenhum comentário ainda.";return;}
            var ids=[...new Set(lista.map(function(c){return c.perfil_id;}))];
            return getLista("/rest/v1/perfis?select=id,nome,foto_url,mostrar_nome,mostrar_foto&id=in.("+ids.join(",")+")").then(function(perfis){
              var mapa={};(perfis||[]).forEach(function(p){mapa[p.id]=p;});
              listaComentarios.innerHTML="";
              lista.forEach(function(c){
                var p=mapa[c.perfil_id],linha=el("div");linha.style.cssText="display:flex;gap:9px;align-items:flex-start";
                if(p&&p.mostrar_foto&&p.foto_url){var f=el("img");f.src=p.foto_url;f.alt="";f.referrerPolicy="no-referrer";f.style.cssText="width:34px;height:34px;border-radius:50%;object-fit:cover";linha.appendChild(f);}
                var corpo=el("div");corpo.style.cssText="flex:1;min-width:0";
                corpo.appendChild(el("strong",null,p&&p.mostrar_nome?p.nome:"Alguém da comunidade"));
                var tx=el("div",null,c.texto);tx.style.cssText="white-space:pre-wrap;overflow-wrap:anywhere";corpo.appendChild(tx);
                if(c.status_moderacao==="revisao")corpo.appendChild(el("div",null,"Segurado para revisão."));
                linha.appendChild(corpo);listaComentarios.appendChild(linha);
              });
            });
          }).catch(function(){listaComentarios.textContent="Não consegui carregar os comentários.";});
        }
        function comentar(){
          var texto=campo.value.trim();if(!texto)return;
          enviar.disabled=true;
          garantirPerfil(ctx).then(function(){
            return rest("POST","/rest/v1/gracas_comentarios",
              {graca_id:g.id,perfil_id:ctx.sessao.id,texto:texto},{prefer:"return=representation"});
          }).then(function(r){
            enviar.disabled=false;
            if(r.ok){campo.value="";carregarComentarios();}
            else listaComentarios.textContent="Não consegui comentar agora.";
          }).catch(function(){enviar.disabled=false;});
        }
        campo.addEventListener("keydown",function(e){if(e.key==="Enter")comentar();});
        carregarReacoes();carregarComentarios();
        agendar();
      }
      desenhar();
    }

    Promise.all([
      getLista("/rest/v1/gracas_hoje?select=id,perfil_id,igreja_id,tipo,texto,referencia,midia_url,criado_em,expira_em&expira_em=gt."+encodeURIComponent(new Date().toISOString())+"&status_moderacao=eq.publicado&order=criado_em.asc&limit=120")
    ]).then(function(r){
      var gracas=r[0]||[];
      if(!gracas.length){detalhe.appendChild(el("p","muted","Ninguém postou ainda hoje. Toque em Publicar."));return;}
      var autores=[...new Set(gracas.map(function(g){return g.perfil_id;}))];
      return getLista("/rest/v1/perfis?select=id,nome,foto_url,mostrar_nome,mostrar_foto&id=in.("+autores.join(",")+")").then(function(perfis){
        var mapa={};(perfis||[]).forEach(function(p){mapa[p.id]=p;});
        var grupos=[],porAutor={};
        gracas.forEach(function(g){
          if(!porAutor[g.perfil_id]){
            var p=mapa[g.perfil_id];
            porAutor[g.perfil_id]={id:g.perfil_id,nome:p&&p.mostrar_nome?p.nome:"Graça de hoje",
              foto:p&&p.mostrar_foto?p.foto_url:"",itens:[]};
            grupos.push(porAutor[g.perfil_id]);
          }
          porAutor[g.perfil_id].itens.push(g);
        });
        grupos.forEach(function(grupo,gi){
          var primeiraFoto=grupo.itens.find(function(g){return g.tipo==="foto"&&g.midia_url;});
          var miniatura=primeiraFoto?primeiraFoto.midia_url:grupo.foto;
          var emoji=grupo.itens[0].tipo==="video"?"🎬":grupo.itens[0].tipo==="estudo"?"📚":"📖";
          circulo(grupo.nome,miniatura,emoji,function(){abrirGraca(grupos,gi,0);});
        });
      });
    }).catch(function(){});
  }

  function secaoNotificacoes(ctx, secao, modo) {
    if (!ctx.logado) return;
    var prefs = lerJSON("hagah_notif_prefs", {});
    var cartao = el("div","card"); secao.appendChild(cartao);
    cartao.appendChild(el("h2",null,"🔔 Notificações"));
    cartao.appendChild(el("p","muted","Só o que você ativar. Nada vem ligado por padrão."));
    var itens=[["conexoes","Querem caminhar junto comigo (e quando vira mútuo)"],
      ["graca","Reagiram ou comentaram na minha Graça de hoje"],
      ["comentarios_reagi","Comentaram no versículo em que reagi"],
      ["reacoes_meu_comentario","Reagiram ao meu comentário"],
      ["pastores","Postagens dos pastores da minha igreja e das que acompanho"],
      ["avisos_devocionais","Avisos e devocionais novos"]];
    if(modo!=="central") itens.forEach(function(par){
      var lab=el("label","hc-check");var cb=el("input");cb.type="checkbox";cb.checked=Boolean(prefs[par[0]]);
      cb.onchange=function(){prefs[par[0]]=cb.checked;gravarJSON("hagah_notif_prefs",prefs);salvarPrefs();carregar();setTimeout(function(){atualizarBadgeNotificacoes(true);},900);};
      lab.appendChild(cb);lab.appendChild(document.createTextNode(" "+par[1]));cartao.appendChild(lab);
    });
    var status=el("p","muted","");status.setAttribute("role","status");
    var btnPush=botao("Ativar avisos neste aparelho","secundario",function(){ativarPush();});
    if(modo!=="central")cartao.appendChild(btnPush);cartao.appendChild(status);
    var lista=el("div");cartao.appendChild(lista);
    function salvarPrefs(){
      rest("POST","/rest/v1/notificacoes_preferencias?on_conflict=perfil_id",
        Object.assign({perfil_id:ctx.sessao.id,push:Boolean(prefs.push)},prefs),
        {prefer:"resolution=merge-duplicates,return=minimal"});
    }
    function ativarPush(){
      if(window.HagahAndroid&&HagahAndroid.pedirNotificacoes){HagahAndroid.pedirNotificacoes();prefs.push=true;gravarJSON("hagah_notif_prefs",prefs);salvarPrefs();status.textContent="Avisos pedidos no aplicativo.";return;}
      if(!("Notification" in window)){status.textContent="Este aparelho não oferece avisos do navegador.";return;}
      Notification.requestPermission().then(function(permissao){
        prefs.push=permissao==="granted";gravarJSON("hagah_notif_prefs",prefs);salvarPrefs();
        status.textContent=prefs.push?"Avisos ativados neste aparelho.":"Avisos não ativados.";
        if(prefs.push&&navigator.serviceWorker&&navigator.serviceWorker.ready)
          navigator.serviceWorker.ready.then(function(reg){reg.showNotification("Bíblia Hagah",{body:"Avisos ativados. Você escolhe o que recebe.",icon:"icons/icon-192.png"});});
        carregar();
      });
    }
    function carregar(){
      lista.innerHTML="";
      lista.appendChild(el("p","muted","Carregando…"));
      var meu=encodeURIComponent(ctx.sessao.id);
      getLista("/rest/v1/notificacoes_preferencias?select=*&perfil_id=eq."+meu)
      .then(function(rows){
        if(rows&&rows[0]){Object.assign(prefs,rows[0]);gravarJSON("hagah_notif_prefs",prefs);
          cartao.querySelectorAll("input[type=checkbox]").forEach(function(cb,i){cb.checked=Boolean(prefs[itens[i][0]]);});}
        return getLista("/rest/v1/notificacoes?select=id,tipo,titulo,texto,url,lida_em,criado_em&perfil_id=eq."+meu+"&order=criado_em.desc&limit=50");
      }).then(function(notas){
        if(!ctx.vivo())return;lista.innerHTML="";
        notas=notas||[];
        var naoLidas=notas.filter(function(n){return !n.lida_em;});
        if(notas.length>=50&&naoLidas.length>=50)atualizarBadgeNotificacoes(true);
        else pintarBadgeNotificacoes(naoLidas.length);
        if(naoLidas.length){
          var btnLidas=botao("Marcar todas como lidas ("+naoLidas.length+")","secundario",function(){
            rest("PATCH","/rest/v1/notificacoes?perfil_id=eq."+meu+"&lida_em=is.null",
              {lida_em:new Date().toISOString()},{prefer:"return=minimal"}).then(function(r){
                if(r.ok)pintarBadgeNotificacoes(0);
                atualizarBadgeNotificacoes(true);carregar();
              });
          });
          lista.appendChild(btnLidas);
        }
        if(!notas.length){lista.appendChild(el("p","muted","Nada novo por aqui."));return;}
        notas.forEach(function(n){
          var linha=el("div","hc-igreja");
          linha.appendChild(el("span","hc-nome",(n.lida_em?"":"🔵 ")+n.texto));
          linha.appendChild(el("span","muted",n.criado_em?new Date(n.criado_em).toLocaleString("pt-BR"):""));
          if(!n.lida_em)linha.appendChild(botao("Lida","secundario",function(){
            rest("PATCH","/rest/v1/notificacoes?id=eq."+encodeURIComponent(n.id),
              {lida_em:new Date().toISOString()},{prefer:"return=minimal"}).then(function(r){
                if(r.ok&&badgeTotal!=null)pintarBadgeNotificacoes(badgeTotal-1);
                atualizarBadgeNotificacoes(true);carregar();
              });
          }));
          lista.appendChild(linha);
        });
        var vistas=lerJSON("hagah_notif_vistas","");
        var maisNova=naoLidas.length?naoLidas[0].id:"";
        if(prefs.push&&maisNova&&maisNova!==vistas&&"Notification" in window&&Notification.permission==="granted"&&navigator.serviceWorker&&navigator.serviceWorker.ready)
          navigator.serviceWorker.ready.then(function(reg){reg.showNotification("Bíblia Hagah",{body:naoLidas[0].texto,icon:"icons/icon-192.png",data:{url:naoLidas[0].url||"./#comunidade"}});});
        if(maisNova)gravarJSON("hagah_notif_vistas",maisNova);
      }).catch(function(){if(ctx.vivo()){lista.innerHTML="";lista.appendChild(el("p","muted","Não consegui carregar as notificações agora."));}});
    }
    carregar();
  }

  // Comunidade: versículo do dia e interação (igrejas moram na lupa).
  function HagahComunidade(raiz) {
    if (!raiz) return;
    estilos();
    var gen = ++geracao;
    var ctx = novoContexto(raiz, gen);
    raiz.innerHTML = "";
    var secaoMomentosEl = el("div");
    var secaoBuscaEl = el("div");
    var secaoVersiculo = el("div");
    var secaoAvisosEl = el("div");
    var secaoSugestoesEl = el("div");
    var secaoModeracaoEl = el("div");
    raiz.appendChild(secaoMomentosEl);
    raiz.appendChild(secaoBuscaEl);
    raiz.appendChild(secaoVersiculo);
    raiz.appendChild(secaoAvisosEl);
    raiz.appendChild(secaoSugestoesEl);
    raiz.appendChild(secaoModeracaoEl);
    carregarBase(ctx, function () {
      secaoMomentos(ctx, secaoMomentosEl);
      secaoBusca(ctx, secaoBuscaEl);
      cartaoVersiculo(ctx, secaoVersiculo);
      secaoAvisos(ctx, secaoAvisosEl);
      secaoSugestoes(ctx, secaoSugestoesEl);
      secaoModeracao(ctx, secaoModeracaoEl);
    });
  }

  // Tela própria de igrejas, aberta pela lupa (fora da Comunidade).
  function renderIgrejas(raiz) {
    if (!raiz) return;
    estilos();
    var gen = ++geracao;
    var ctx = novoContexto(raiz, gen);
    raiz.innerHTML = "";
    var secao = el("div");
    raiz.appendChild(secao);
    var redesenhar = secaoIgrejas(ctx, secao);
    carregarBase(ctx, function () { redesenhar(); });
  }

  HagahComunidade.abrirNotificacoes = function(abrirPerfil){
    estilos();
    atualizarBadgeNotificacoes(true);
    var antigo=document.getElementById("notificacoes-modal");if(antigo)antigo.remove();
    var fundo=el("div");fundo.id="notificacoes-modal";fundo.setAttribute("role","dialog");fundo.setAttribute("aria-label","Notificações");
    fundo.style.cssText="position:fixed;inset:0;z-index:110;background:rgba(0,0,0,.58);display:flex;align-items:flex-start;justify-content:center;padding:calc(14px + env(safe-area-inset-top)) 14px 14px";
    var caixa=el("div");caixa.style.cssText="width:min(560px,100%);max-height:88dvh;overflow:auto";
    var topo=el("div");topo.style.cssText="display:flex;justify-content:flex-end;margin-bottom:8px";
    function fechar(){fundo.remove();document.removeEventListener("keydown",tecla);atualizarBadgeNotificacoes(true);}
    function tecla(e){if(e.key==="Escape")fechar();}
    document.addEventListener("keydown",tecla);
    fundo.addEventListener("click",function(e){if(e.target===fundo)fechar();});
    topo.appendChild(botao("✕ Fechar","secundario",fechar));caixa.appendChild(topo);
    var corpo=el("div");caixa.appendChild(corpo);
    var rodape=el("div","card");rodape.appendChild(el("p","muted","As configurações de notificações ficam no Perfil."));
    rodape.appendChild(botao("Abrir Perfil","secundario",function(){fechar();if(abrirPerfil)abrirPerfil();}));
    caixa.appendChild(rodape);fundo.appendChild(caixa);document.body.appendChild(fundo);
    var gen=++geracao;var ctx=novoContexto(corpo,gen);
    if(!ctx.logado){var c=el("div","card");c.appendChild(el("h2",null,"🔔 Notificações"));c.appendChild(el("p",null,"Entre no Perfil para ver suas notificações."));corpo.appendChild(c);return;}
    carregarBase(ctx,function(){secaoNotificacoes(ctx,corpo,"central");});
  };
  HagahComunidade.renderNotificacoesPerfil = function(raiz){
    if(!raiz)return; estilos(); var gen=++geracao; var ctx=novoContexto(raiz,gen);
    raiz.innerHTML=""; carregarBase(ctx,function(){secaoNotificacoes(ctx,raiz,"perfil");});
  };
  HagahComunidade.render = HagahComunidade;
  HagahComunidade.renderIgrejas = renderIgrejas;
  HagahComunidade.atualizarBadgeNotificacoes = atualizarBadgeNotificacoes;
  HagahComunidade.iniciarBadgeNotificacoes = iniciarBadgeNotificacoes;
  window.HagahComunidade = HagahComunidade;
  iniciarBadgeNotificacoes();
})();
