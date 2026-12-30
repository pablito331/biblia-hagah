// Bíblia Hagah PWA — aba Estudo (JS puro, sem framework).
// Uso: HagahEstudo(elemento[, { baseDados: "dados/" }])
// Grade de cards compactos; tocar abre painel focado com botão Voltar.
// Dados reais (fetch relativo; gerados por scripts/exportar-pwa.py e
// scripts/exportar-estudo-pwa.py a partir de biblia.db):
//   dados/catalogo-resumo.json   módulos da Biblioteca
//   dados/utley/indice.json      livros/extras do Utley + utley/<COD>.json
//                                com o texto completo por seção/capítulo
//   dados/historias.json         50 histórias, quadros com imagem Door43
//   dados/temas.json             Deus e a Família, lições com texto completo
//   dados/ilustrados.json        partes + imagens (dados/ilustrados-img/)
//   dados/lugares-resumo.json    lugares com lat/lng (mapa: tiles OSM
//                                desenhados aqui, sem biblioteca de CDN)
//   dados/rotas.json             rotas com paradas (lat/lng) p/ mapa
//   dados/linha-tempo.json       eventos
//   dados/original/<COD>.json    palavras do livro (formatos tolerados abaixo)
// Arquivo ausente/vazio => só "Em breve." na tela. Sem mock, sem chave,
// sem link de Drive exposto: módulo se mostra pelo nome/tipo/tamanho.
(function () {
  "use strict";

  var LIVROS = [
    ["GEN", "Gênesis", 50], ["EXO", "Êxodo", 40], ["LEV", "Levítico", 27],
    ["NUM", "Números", 36], ["DEU", "Deuteronômio", 34], ["JOS", "Josué", 24],
    ["JDG", "Juízes", 21], ["RUT", "Rute", 4], ["1SA", "1 Samuel", 31],
    ["2SA", "2 Samuel", 24], ["1KI", "1 Reis", 22], ["2KI", "2 Reis", 25],
    ["1CH", "1 Crônicas", 29], ["2CH", "2 Crônicas", 36], ["EZR", "Esdras", 10],
    ["NEH", "Neemias", 13], ["EST", "Ester", 10], ["JOB", "Jó", 42],
    ["PSA", "Salmos", 150], ["PRO", "Provérbios", 31], ["ECC", "Eclesiastes", 12],
    ["SNG", "Cantares", 8], ["ISA", "Isaías", 66], ["JER", "Jeremias", 52],
    ["LAM", "Lamentações", 5], ["EZK", "Ezequiel", 48], ["DAN", "Daniel", 12],
    ["HOS", "Oseias", 14], ["JOL", "Joel", 3], ["AMO", "Amós", 9],
    ["OBA", "Obadias", 1], ["JON", "Jonas", 4], ["MIC", "Miqueias", 7],
    ["NAM", "Naum", 3], ["HAB", "Habacuque", 3], ["ZEP", "Sofonias", 3],
    ["HAG", "Ageu", 2], ["ZEC", "Zacarias", 14], ["MAL", "Malaquias", 4],
    ["MAT", "Mateus", 28], ["MRK", "Marcos", 16], ["LUK", "Lucas", 24],
    ["JHN", "João", 21], ["ACT", "Atos", 28], ["ROM", "Romanos", 16],
    ["1CO", "1 Coríntios", 16], ["2CO", "2 Coríntios", 13], ["GAL", "Gálatas", 6],
    ["EPH", "Efésios", 6], ["PHP", "Filipenses", 4], ["COL", "Colossenses", 4],
    ["1TH", "1 Tessalonicenses", 5], ["2TH", "2 Tessalonicenses", 3],
    ["1TI", "1 Timóteo", 6], ["2TI", "2 Timóteo", 4], ["TIT", "Tito", 3],
    ["PHM", "Filemom", 1], ["HEB", "Hebreus", 13], ["JAS", "Tiago", 5],
    ["1PE", "1 Pedro", 5], ["2PE", "2 Pedro", 3], ["1JN", "1 João", 5],
    ["2JN", "2 João", 1], ["3JN", "3 João", 1], ["JUD", "Judas", 1],
    ["REV", "Apocalipse", 22]
  ];
  var AT = {};
  LIVROS.slice(0, 39).forEach(function (l) { AT[l[0]] = true; });

  var CARDS = [
    { id: "original", titulo: "Original", sub: "Hebraico e grego" },
    { id: "utley", titulo: "Utley", sub: "Comentário completo" },
    { id: "videos", titulo: "Vídeos", sub: "Estudos em vídeo" },
    { id: "ilustrados", titulo: "Ilustrados", sub: "Estudos com imagens" },
    { id: "historias", titulo: "Histórias", sub: "50 histórias bíblicas" },
    { id: "temas", titulo: "Temas", sub: "Deus e a Família" },
    { id: "mapas", titulo: "Mapas", sub: "Lugares bíblicos" },
    { id: "rotas", titulo: "Rotas", sub: "Jornadas" },
    { id: "linha-tempo", titulo: "Linha do tempo", sub: "Eventos" },
    { id: "concordancia", titulo: "Concordância", sub: "Onde a palavra aparece" },
    { id: "biblioteca", titulo: "Biblioteca", sub: "125 módulos" }
  ];

  function estilos() {
    if (document.getElementById("hagah-estudo-css")) return;
    var s = document.createElement("style");
    s.id = "hagah-estudo-css";
    s.textContent =
      ".he-grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(138px,1fr));gap:10px}" +
      ".he-card{text-align:left;background:var(--cartao,#fffdf7);color:var(--texto,#26241d);" +
      "border:1px solid color-mix(in srgb,var(--texto,#26241d) 16%,transparent);border-radius:14px;" +
      "padding:14px 12px;cursor:pointer;font:inherit}" +
      ".he-card b{display:block;font-size:16px;margin-bottom:3px}" +
      ".he-card span{font-size:13px;opacity:.72}" +
      ".he-voltar{background:transparent;color:var(--texto,#26241d);border:1px solid " +
      "color-mix(in srgb,var(--texto,#26241d) 30%,transparent);border-radius:999px;" +
      "padding:8px 16px;font:inherit;cursor:pointer;margin-bottom:12px}" +
      ".he-painel h3{margin:0 0 12px;font-size:19px}" +
      ".he-item{padding:10px 0;border-bottom:1px solid color-mix(in srgb,var(--texto,#26241d) 12%,transparent)}" +
      ".he-item b{display:block}" +
      ".he-meta{font-size:13px;opacity:.72}" +
      ".he-busca,.he-sel,.he-num{font:inherit;color:var(--texto,#26241d);background:var(--cartao,#fffdf7);" +
      "border:1px solid color-mix(in srgb,var(--texto,#26241d) 28%,transparent);border-radius:10px;padding:9px 11px}" +
      ".he-busca{width:100%;margin-bottom:8px}.he-num{width:84px}" +
      ".he-linha{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}" +
      ".he-palavras{display:flex;flex-wrap:wrap;gap:8px}" +
      ".he-palavra{border:1px solid color-mix(in srgb,var(--texto,#26241d) 18%,transparent);" +
      "border-radius:12px;padding:9px 11px;min-width:86px;text-align:center}" +
      ".he-palavra .p{font-size:21px;line-height:1.35;display:block}" +
      ".he-palavra .t,.he-palavra .g,.he-palavra .c{display:block;font-size:12.5px}" +
      ".he-palavra .t{opacity:.75;font-style:italic}.he-palavra .c{opacity:.65}" +
      ".he-acao{background:var(--verde,#556b2f);color:#fff;border:0;border-radius:999px;" +
      "padding:9px 18px;font:inherit;cursor:pointer}" +
      ".he-compartilhar{background:transparent;color:var(--verde,#556b2f);border:1px solid " +
      "color-mix(in srgb,var(--verde,#556b2f) 55%,transparent);border-radius:999px;" +
      "padding:6px 14px;font:inherit;font-size:13.5px;cursor:pointer;margin:8px 8px 4px 0}" +
      ".he-texto{line-height:1.65}.he-texto p{margin:0 0 10px;white-space:pre-wrap}" +
      ".he-img{width:100%;max-height:420px;object-fit:contain;border-radius:12px;" +
      "background:color-mix(in srgb,var(--texto,#26241d) 6%,transparent);margin:8px 0 4px}" +
      ".he-thumb{width:100%;height:96px;object-fit:cover;border-radius:10px;display:block;margin-bottom:8px}" +
      ".he-clicavel{cursor:pointer}.he-clicavel:hover{opacity:.85}" +
      ".he-destaque{background:color-mix(in srgb,var(--verde,#556b2f) 14%,transparent);border-radius:10px;padding:10px}" +
      ".he-mapa{position:relative;width:100%;height:320px;overflow:hidden;border-radius:14px;" +
      "background:#e8e4d8;border:1px solid color-mix(in srgb,var(--texto,#26241d) 18%,transparent);margin:8px 0}" +
      ".he-mapa img.tile{position:absolute;width:256px;height:256px;max-width:none}" +
      ".he-mapa svg{position:absolute;inset:0;pointer-events:none}" +
      ".he-pin{position:absolute;transform:translate(-50%,-50%);min-width:22px;height:22px;" +
      "padding:0 5px;border-radius:999px;background:var(--verde,#556b2f);color:#fff;" +
      "border:2px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.45);font-size:12px;font-weight:700;" +
      "display:flex;align-items:center;justify-content:center;z-index:3}" +
      ".he-atribuicao{position:absolute;right:0;bottom:0;z-index:4;background:rgba(255,255,255,.85);" +
      "color:#333;font-size:11px;padding:2px 7px;border-radius:8px 0 0 0}" +
      ".he-atribuicao a{color:#2456a6}" +
      ".he-zoom{position:absolute;left:8px;top:8px;z-index:4;display:flex;flex-direction:column;gap:6px}" +
      ".he-zoom button{width:36px;height:36px;border-radius:10px;border:1px solid rgba(0,0,0,.25);" +
      "background:rgba(255,255,255,.92);color:#26241d;font-size:19px;cursor:pointer;padding:0}" +
      ".he-mapa-nota{position:absolute;inset:auto 10px 26px 10px;z-index:4;background:rgba(255,255,255,.92);" +
      "color:#333;border-radius:10px;padding:8px 11px;font-size:13px}" +
      "details.he-item summary{cursor:pointer;font-weight:600;padding:2px 0}";
    document.head.appendChild(s);
  }

  function el(tag, classe, texto) {
    var e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto != null) e.textContent = texto;
    return e;
  }
  function emBreve(caixa) { caixa.appendChild(el("p", null, "Em breve.")); }
  function primeiro(obj, chaves) {
    for (var i = 0; i < chaves.length; i++) {
      var v = obj && obj[chaves[i]];
      if (v != null && v !== "") return v;
    }
    return null;
  }
  function listaDe(dados, chaves) {
    if (Array.isArray(dados)) return dados;
    if (!dados || typeof dados !== "object") return [];
    for (var i = 0; i < chaves.length; i++) {
      if (Array.isArray(dados[chaves[i]])) return dados[chaves[i]];
    }
    return [];
  }
  function mb(bytes) {
    var n = Number(bytes);
    if (!(n > 0)) return null;
    return n < 104857 ? Math.round(n / 1024) + " KB"
      : (n / 1048576).toFixed(1).replace(".", ",") + " MB";
  }
  function semAcento(t) {
    return String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function HagahEstudo(raiz, opcoes) {
    if (!raiz) return;
    estilos();
    var base = (opcoes && opcoes.baseDados) || "dados/";
    var abrirVersiculoCb = opcoes && opcoes.abrirVersiculo;
    if (base.slice(-1) !== "/") base += "/";
    var cache = {};

    function buscar(arquivo) {
      if (!(arquivo in cache)) {
        cache[arquivo] = fetch(base + arquivo)
          .then(function (r) { return r.ok ? r.json() : null; })
          .catch(function () { return null; });
      }
      return cache[arquivo];
    }
    function catalogo() {
      return buscar("catalogo-resumo.json").then(function (d) {
        return listaDe(d, ["modulos", "itens", "catalogo"]);
      });
    }
    function doCatalogo(tipos, trechoId) {
      return catalogo().then(function (mods) {
        return mods.filter(function (m) {
          return tipos.indexOf(m.tipo) >= 0 ||
            (trechoId && String(m.id || "").indexOf(trechoId) >= 0);
        });
      });
    }

    // Item genérico: título + descrição + meta, só com o que o dado traz.
    function itemGenerico(caixa, item) {
      if (typeof item === "string") { caixa.appendChild(el("div", "he-item", item)); return; }
      var titulo = primeiro(item, ["nome", "titulo", "title", "livro", "id"]);
      if (!titulo) return;
      var div = el("div", "he-item");
      div.appendChild(el("b", null, String(titulo)));
      var desc = primeiro(item, ["descricao", "resumo", "texto", "description"]);
      if (desc && String(desc) !== String(titulo)) div.appendChild(el("div", null, String(desc)));
      var metas = [];
      var autor = primeiro(item, ["autor", "marcador", "selo"]);
      if (autor) metas.push(String(autor));
      if (item.tipo) metas.push(String(item.tipo).replace(/_/g, " "));
      if (item.secoes) metas.push(item.secoes + " seções");
      if (item.capitulos) metas.push(item.capitulos + " capítulos");
      if (item.versiculos && typeof item.versiculos === "number") metas.push(item.versiculos + " versículos");
      var tam = mb(item.tamanho_bytes || item.tamanho);
      if (tam) metas.push(tam);
      if (item.embutido_no_apk) metas.push("já vem no app");
      if (metas.length) div.appendChild(el("div", "he-meta", metas.join(" · ")));
      var url = primeiro(item, ["url", "link", "youtube", "video_url"]);
      if (url && /^https?:\/\//.test(String(url))) {
        var a = el("a", null, "Abrir");
        a.href = String(url); a.target = "_blank"; a.rel = "noopener";
        div.appendChild(a);
      }
      var comp = el("button", "he-compartilhar", "Compartilhar");
      comp.type = "button";
      comp.addEventListener("click", function () { compartilharEstudo(item, titulo); });
      div.appendChild(comp);
      caixa.appendChild(div);
    }
    // Compartilhar estudo com anotação própria opcional (privada só vai se incluir).
    function compartilharEstudo(item, titulo) {
      var chave = "hagah-nota-estudo-" + String((item && item.id) || titulo || "");
      var nota = "";
      try { nota = localStorage.getItem(chave) || ""; } catch (e) {}
      var incluir = nota ? confirm("Incluir sua anotação neste compartilhamento?\n\n" + nota) : false;
      var extra = prompt("Anotação para anexar (opcional, deixe vazio para não anexar):", incluir ? nota : "");
      if (extra === null) return;
      if (extra) { try { localStorage.setItem(chave, extra); } catch (e) {} }
      var texto = primeiro(item, ["descricao", "resumo", "texto", "description"]) || titulo || "";
      texto = String(texto);
      if (texto.length > 1500) texto = texto.slice(0, 1500).trim() + "…";
      var autor = primeiro(item, ["autor", "fonte", "marcador"]) || "";
      var selo = primeiro(item, ["selo", "licenca", "marcador_traducao"]) || "";
      if (window.HagahCompartilhar && HagahCompartilhar.estudo) {
        HagahCompartilhar.estudo({ titulo: String(titulo || "Estudo"), texto: String(texto),
          autor: String(autor), selo: String(selo), anotacao: extra || "" });
      }
    }
    function listaSimples(caixa, itens, render) {
      if (!itens || !itens.length) { emBreve(caixa); return; }
      itens.forEach(function (item) { (render || itemGenerico)(caixa, item); });
    }
    // Lista com busca (mapas, linha do tempo, biblioteca): filtra no aparelho.
    function listaComBusca(caixa, itens, textoBusca, render, rotulo) {
      if (!itens || !itens.length) { emBreve(caixa); return; }
      var busca = el("input", "he-busca");
      busca.type = "search"; busca.placeholder = rotulo || "Buscar";
      busca.setAttribute("aria-label", rotulo || "Buscar");
      var resultado = el("div");
      caixa.appendChild(busca); caixa.appendChild(resultado);
      function desenhar() {
        var q = semAcento(busca.value.trim());
        var filtrados = q
          ? itens.filter(function (i) { return semAcento(textoBusca(i)).indexOf(q) >= 0; })
          : itens;
        resultado.innerHTML = "";
        if (!filtrados.length) { resultado.appendChild(el("p", null, "Nada encontrado.")); return; }
        filtrados.slice(0, 200).forEach(function (i) { (render || itemGenerico)(resultado, i); });
        if (filtrados.length > 200) {
          resultado.appendChild(el("p", "he-meta",
            "Mostrando 200 de " + filtrados.length + " — refine a busca."));
        }
      }
      busca.addEventListener("input", desenhar);
      desenhar();
    }

    // Texto longo em parágrafos (quebra dupla do dado; sem HTML do dado).
    function paragrafos(caixa, texto) {
      var div = el("div", "he-texto");
      String(texto || "").split(/\n\s*\n/).forEach(function (p) {
        if (p.trim()) div.appendChild(el("p", null, p.trim()));
      });
      caixa.appendChild(div);
      return div;
    }
    function botaoCompartilhar(caixa, item, titulo) {
      var b = el("button", "he-compartilhar", "Compartilhar");
      b.type = "button";
      b.addEventListener("click", function () { compartilharEstudo(item, titulo); });
      caixa.appendChild(b);
      return b;
    }
    function botaoVoltarInterno(caixa, rotulo, acao) {
      var b = el("button", "he-voltar", "← " + rotulo);
      b.type = "button";
      b.addEventListener("click", acao);
      caixa.appendChild(b);
      return b;
    }
    function nomeLivro(cod) {
      var l = LIVROS.filter(function (x) { return x[0] === cod; })[0];
      return l ? l[1] : cod;
    }

    // Mapa com tiles do OpenStreetMap desenhados aqui (img posicionadas +
    // pinos/linha em SVG), sem biblioteca de CDN. pontos: [{lat,lng,nome}]
    // opcoes: { zoom, linha } — sem zoom, enquadra todos os pontos.
    function mapaTiles(caixa, pontos, opcoes) {
      opcoes = opcoes || {};
      var validos = (pontos || []).filter(function (p) {
        return p && isFinite(p.lat) && isFinite(p.lng);
      });
      if (!validos.length) return null;
      var altura = 320;
      var mapa = el("div", "he-mapa");
      mapa.setAttribute("role", "img");
      mapa.setAttribute("aria-label",
        "Mapa: " + validos.map(function (p) { return p.nome || ""; }).join(", "));
      caixa.appendChild(mapa);
      var zoom = opcoes.zoom || null;

      function projetar(lat, lng, z) {
        var tam = 256 * Math.pow(2, z);
        var rad = lat * Math.PI / 180;
        return {
          x: (lng + 180) / 360 * tam,
          y: (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2 * tam
        };
      }
      function desenhar() {
        var largura = mapa.clientWidth || caixa.clientWidth || 640;
        var z = zoom;
        if (z == null) {
          z = 8;
          for (var cand = 15; cand >= 3; cand--) {
            var xs = validos.map(function (p) { return projetar(p.lat, p.lng, cand).x; });
            var ys = validos.map(function (p) { return projetar(p.lat, p.lng, cand).y; });
            if (Math.max.apply(null, xs) - Math.min.apply(null, xs) <= largura - 70 &&
                Math.max.apply(null, ys) - Math.min.apply(null, ys) <= altura - 70) {
              z = cand; break;
            }
            z = cand;
          }
          zoom = z;
        }
        var proj = validos.map(function (p) { return projetar(p.lat, p.lng, z); });
        var cx = (Math.min.apply(null, proj.map(function (p) { return p.x; })) +
                  Math.max.apply(null, proj.map(function (p) { return p.x; }))) / 2;
        var cy = (Math.min.apply(null, proj.map(function (p) { return p.y; })) +
                  Math.max.apply(null, proj.map(function (p) { return p.y; }))) / 2;
        var origemX = cx - largura / 2, origemY = cy - altura / 2;
        mapa.innerHTML = "";
        var maxTile = Math.pow(2, z);
        var falhas = 0, totalTiles = 0;
        for (var tx = Math.floor(origemX / 256); tx * 256 < origemX + largura; tx++) {
          for (var ty = Math.floor(origemY / 256); ty * 256 < origemY + altura; ty++) {
            if (ty < 0 || ty >= maxTile) continue;
            var img = document.createElement("img");
            img.className = "tile";
            img.alt = "";
            img.loading = "lazy";
            img.style.left = (tx * 256 - origemX) + "px";
            img.style.top = (ty * 256 - origemY) + "px";
            totalTiles++;
            img.addEventListener("error", function () {
              falhas++;
              if (falhas >= totalTiles && !mapa.querySelector(".he-mapa-nota")) {
                mapa.appendChild(el("div", "he-mapa-nota",
                  "O mapa precisa de internet para carregar as imagens do OpenStreetMap."));
              }
            });
            img.src = "https://tile.openstreetmap.org/" + z + "/" +
              ((tx % maxTile) + maxTile) % maxTile + "/" + ty + ".png";
            mapa.appendChild(img);
          }
        }
        if (opcoes.linha && proj.length > 1) {
          var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          svg.setAttribute("width", largura); svg.setAttribute("height", altura);
          var linha = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
          linha.setAttribute("points", proj.map(function (p) {
            return (p.x - origemX) + "," + (p.y - origemY);
          }).join(" "));
          linha.setAttribute("fill", "none");
          linha.setAttribute("stroke", "#b8860b");
          linha.setAttribute("stroke-width", "3");
          linha.setAttribute("stroke-linejoin", "round");
          svg.appendChild(linha);
          mapa.appendChild(svg);
        }
        proj.forEach(function (p, i) {
          var pin = el("div", "he-pin",
            validos.length > 1 ? String(i + 1) : "●");
          pin.style.left = (p.x - origemX) + "px";
          pin.style.top = (p.y - origemY) + "px";
          if (validos[i].nome) pin.title = validos[i].nome;
          mapa.appendChild(pin);
        });
        var zoomBox = el("div", "he-zoom");
        [["+", 1, "Aproximar mapa"], ["−", -1, "Afastar mapa"]].forEach(function (cfg) {
          var b = el("button", null, cfg[0]);
          b.type = "button"; b.setAttribute("aria-label", cfg[2]);
          b.addEventListener("click", function () {
            zoom = Math.max(3, Math.min(16, zoom + cfg[1]));
            desenhar();
          });
          zoomBox.appendChild(b);
        });
        mapa.appendChild(zoomBox);
        var atrib = el("div", "he-atribuicao");
        atrib.appendChild(document.createTextNode("© "));
        var a = el("a", null, "OpenStreetMap");
        a.href = "https://www.openstreetmap.org/copyright";
        a.target = "_blank"; a.rel = "noopener";
        atrib.appendChild(a);
        atrib.appendChild(document.createTextNode(" contributors"));
        mapa.appendChild(atrib);
      }
      // Largura real só depois de entrar na tela.
      if (window.requestAnimationFrame) requestAnimationFrame(desenhar);
      else desenhar();
      return mapa;
    }

    // ---- Painéis ----
    var paineis = {
      "utley": function (caixa) {
        return buscar("utley/indice.json").then(function (indice) {
          if (!indice || !indice.livros || !indice.livros.length) {
            return doCatalogo(["comentario"], "utley-").then(function (mods) {
              listaSimples(caixa, mods);
            });
          }
          caixa.appendChild(el("p", "he-meta",
            (indice.marcador || "Fonte humana — Bob Utley") + " · " +
            indice.total_secoes + " seções de texto completo · " +
            (indice.licenca || "")));
          var linha = el("div", "he-linha");
          var selLivro = el("select", "he-sel");
          selLivro.setAttribute("aria-label", "Livro do comentário");
          function grupo(rotulo, entradas) {
            if (!entradas || !entradas.length) return;
            var g = document.createElement("optgroup");
            g.label = rotulo;
            entradas.forEach(function (e) {
              var o = el("option", null, e.nome + " (" + e.secoes + " seções)");
              o.value = e.arquivo;
              g.appendChild(o);
            });
            selLivro.appendChild(g);
          }
          grupo("Livros", indice.livros);
          grupo("Volumes de estudo", indice.extras);
          var selCap = el("select", "he-sel");
          selCap.setAttribute("aria-label", "Capítulo");
          linha.appendChild(selLivro); linha.appendChild(selCap);
          var busca = el("input", "he-busca");
          busca.type = "search";
          busca.placeholder = "Buscar neste livro (título ou texto)";
          busca.setAttribute("aria-label", "Buscar no Utley");
          var resultados = el("div");
          var area = el("div");
          caixa.appendChild(linha); caixa.appendChild(busca);
          caixa.appendChild(resultados); caixa.appendChild(area);

          var dados = null, capitulos = [];
          var TIPOS = { comentario: "Comentário", topico: "Tópico especial",
            capitulo_contexto: "Contexto do capítulo", introducao: "Introdução",
            abertura: "Abertura do volume", pagina: "Texto do volume" };

          function refSecao(s) {
            if (!dados || !dados.codigo || s.capitulo == null) return null;
            var r = dados.nome + " " + s.capitulo;
            if (s.versiculo_inicio) {
              r += ":" + s.versiculo_inicio;
              if (s.versiculo_fim && s.versiculo_fim !== s.versiculo_inicio) {
                r += "–" + s.versiculo_fim;
              }
            }
            return r;
          }
          function secaoDiv(s, recolhida) {
            var div = el("div", "he-item");
            div.id = "he-utley-" + s.id;
            var titulo = s.titulo || refSecao(s) || "Seção";
            var metas = [refSecao(s), TIPOS[s.tipo] || s.tipo];
            if (dados.volumes && dados.volumes.length > 1) metas.push(s.volume);
            if (recolhida) {
              var det = el("details");
              det.appendChild(el("summary", null, titulo));
              var corpo = el("div");
              det.appendChild(corpo);
              var montado = false;
              det.addEventListener("toggle", function () {
                if (!det.open || montado) return;
                montado = true;
                corpo.appendChild(el("div", "he-meta",
                  metas.filter(Boolean).join(" · ")));
                paragrafos(corpo, s.texto);
                botaoCompartilhar(corpo,
                  { id: "utley-" + s.id, texto: s.texto,
                    autor: dados.autor, selo: dados.marcador }, titulo);
              });
              div.appendChild(det);
              return div;
            }
            div.appendChild(el("b", null, titulo));
            div.appendChild(el("div", "he-meta", metas.filter(Boolean).join(" · ")));
            paragrafos(div, s.texto);
            botaoCompartilhar(div,
              { id: "utley-" + s.id, texto: s.texto,
                autor: dados.autor, selo: dados.marcador }, titulo);
            return div;
          }
          function mostrarCapitulo(destacarId) {
            area.innerHTML = "";
            if (!dados) return;
            var valor = selCap.value;
            var secoes = dados.secoes.filter(function (s) {
              if (valor === "tudo") return true;
              if (valor === "") return s.capitulo == null;
              return String(s.capitulo) === valor;
            });
            if (!secoes.length) { emBreve(area); return; }
            var recolher = valor === "tudo";
            secoes.forEach(function (s) { area.appendChild(secaoDiv(s, recolher)); });
            // Anterior / próximo capítulo.
            var idx = capitulos.indexOf(valor);
            var nav = el("div", "he-linha");
            if (idx > 0) {
              var ant = el("button", "he-voltar", "← Anterior");
              ant.type = "button";
              ant.addEventListener("click", function () {
                selCap.value = capitulos[idx - 1]; mostrarCapitulo();
                selCap.scrollIntoView();
              });
              nav.appendChild(ant);
            }
            if (idx >= 0 && idx < capitulos.length - 1) {
              var prox = el("button", "he-voltar", "Próximo →");
              prox.type = "button";
              prox.addEventListener("click", function () {
                selCap.value = capitulos[idx + 1]; mostrarCapitulo();
                selCap.scrollIntoView();
              });
              nav.appendChild(prox);
            }
            if (nav.children.length) area.appendChild(nav);
            if (destacarId) {
              var alvo = document.getElementById("he-utley-" + destacarId);
              if (alvo) {
                var det = alvo.querySelector("details");
                if (det && !det.open) {
                  det.open = true;
                  det.dispatchEvent(new Event("toggle"));
                }
                alvo.classList.add("he-destaque");
                alvo.scrollIntoView();
              }
            }
          }
          function carregar(arquivo) {
            area.innerHTML = "";
            area.appendChild(el("p", "he-meta", "Carregando…"));
            resultados.innerHTML = ""; busca.value = "";
            return buscar("utley/" + arquivo).then(function (d) {
              dados = d;
              if (!dados) { area.innerHTML = ""; emBreve(area); return; }
              capitulos = [];
              selCap.innerHTML = "";
              if (dados.codigo && dados.secoes.some(function (s) { return s.capitulo == null; })) {
                capitulos.push("");
                var o0 = el("option", null, "Abertura / introdução");
                o0.value = ""; selCap.appendChild(o0);
              }
              (dados.capitulos || []).forEach(function (c) {
                capitulos.push(String(c));
                var o = el("option", null, "Capítulo " + c);
                o.value = String(c); selCap.appendChild(o);
              });
              if (!capitulos.length) {
                capitulos.push("tudo");
                var ot = el("option", null,
                  "Texto completo (" + dados.secoes.length + " seções)");
                ot.value = "tudo"; selCap.appendChild(ot);
              }
              selCap.value = capitulos.length > 1 && capitulos[0] === ""
                ? capitulos[1] : capitulos[0];
              mostrarCapitulo();
            });
          }
          selLivro.addEventListener("change", function () { carregar(selLivro.value); });
          selCap.addEventListener("change", function () { mostrarCapitulo(); });

          var timer = null;
          busca.addEventListener("input", function () {
            clearTimeout(timer);
            timer = setTimeout(function () {
              resultados.innerHTML = "";
              var q = semAcento(busca.value.trim());
              if (!dados || q.length < 3) return;
              var achados = [];
              dados.secoes.forEach(function (s) {
                var pos = semAcento((s.titulo || "") + " " + (s.texto || "")).indexOf(q);
                if (pos >= 0) achados.push({ s: s, pos: pos });
              });
              resultados.appendChild(el("p", "he-meta",
                achados.length + (achados.length === 1 ? " seção encontrada" :
                  " seções encontradas") + " em " + dados.nome));
              achados.slice(0, 50).forEach(function (a) {
                var s = a.s;
                var div = el("div", "he-item he-clicavel");
                div.appendChild(el("b", null, s.titulo || refSecao(s) || "Seção"));
                var meta = [refSecao(s), TIPOS[s.tipo] || s.tipo].filter(Boolean);
                if (meta.length) div.appendChild(el("div", "he-meta", meta.join(" · ")));
                var texto = String(s.texto || "");
                var ini = Math.max(0, Math.min(a.pos, texto.length) - 70);
                div.appendChild(el("div", "he-meta",
                  (ini ? "…" : "") + texto.slice(ini, ini + 180).replace(/\s+/g, " ") + "…"));
                div.addEventListener("click", function () {
                  selCap.value = s.capitulo == null
                    ? (capitulos.indexOf("") >= 0 ? "" : "tudo")
                    : String(s.capitulo);
                  mostrarCapitulo(s.id);
                });
                resultados.appendChild(div);
              });
              if (achados.length > 50) {
                resultados.appendChild(el("p", "he-meta",
                  "Mostrando 50 de " + achados.length + " — refine a busca."));
              }
            }, 250);
          });
          return carregar(selLivro.value);
        });
      },
      "videos": function (caixa) {
        return doCatalogo(["video", "videos"], "video").then(function (mods) {
          listaSimples(caixa, mods);
        });
      },
      "ilustrados": function (caixa) {
        return buscar("ilustrados.json").then(function (d) {
          var itens = listaDe(d, ["itens", "ilustrados", "modulos", "estudos"]);
          if (!itens.length) {
            return doCatalogo(["estudo_ilustrado"], "ilustrado-").then(function (mods) {
              listaSimples(caixa, mods);
            });
          }
          function imagemDiv(img) {
            var div = el("div");
            if (!img) return div;
            if (img.src) {
              var im = document.createElement("img");
              im.className = "he-img";
              im.loading = "lazy";
              im.alt = img.legenda || img.titulo_commons || "";
              if (img.largura && img.altura) {
                im.width = img.largura; im.height = img.altura;
              }
              im.src = base + img.src;
              div.appendChild(im);
            }
            if (img.legenda) div.appendChild(el("div", null, String(img.legenda)));
            var credito = [img.credito || img.autor, img.licenca]
              .filter(Boolean).join(" · ");
            if (credito) div.appendChild(el("div", "he-meta", credito));
            if (img.pagina && /^https?:\/\//.test(img.pagina)) {
              var a = el("a", "he-meta", "Página da imagem");
              a.href = img.pagina; a.target = "_blank"; a.rel = "noopener";
              div.appendChild(a);
            }
            return div;
          }
          function lista() {
            caixa.innerHTML = "";
            var grade = el("div", "he-grade");
            itens.forEach(function (item) {
              var b = el("button", "he-card");
              b.type = "button";
              var capa = (item.imagens || [])[0] ||
                ((item.partes || []).filter(function (p) { return p.imagem; })[0] || {}).imagem;
              if (capa && capa.src) {
                var im = document.createElement("img");
                im.className = "he-thumb"; im.loading = "lazy"; im.alt = "";
                im.src = base + capa.src;
                b.appendChild(im);
              }
              b.appendChild(el("b", null, String(item.titulo || item.id)));
              b.appendChild(el("span", null,
                (item.total_partes || (item.partes || []).length) + " partes · " +
                (item.total_imagens || (item.imagens || []).length) + " imagens"));
              b.addEventListener("click", function () { detalhe(item); });
              grade.appendChild(b);
            });
            caixa.appendChild(grade);
          }
          function detalhe(item) {
            caixa.innerHTML = "";
            botaoVoltarInterno(caixa, "Ilustrados", lista);
            caixa.appendChild(el("h3", null, String(item.titulo || "")));
            if (item.descricao) paragrafos(caixa, item.descricao);
            var fontes = Array.isArray(item.fontes) ? item.fontes.map(function (f) {
              return typeof f === "string" ? f : (f.fonte || "");
            }).filter(Boolean) : [];
            caixa.appendChild(el("p", "he-meta",
              [item.marcador].concat(fontes).filter(Boolean).join(" · ")));
            botaoCompartilhar(caixa,
              { id: "ilustrado-" + item.id, texto: item.descricao || item.titulo,
                selo: item.marcador }, item.titulo);
            var usadas = {};
            (item.partes || []).forEach(function (parte) {
              var div = el("div", "he-item");
              div.appendChild(el("b", null,
                (parte.ordem ? parte.ordem + ". " : "") + String(parte.titulo || "")));
              var ref = parte.referencia ||
                (parte.livro ? nomeLivro(parte.livro) + " " + parte.capitulo +
                  (parte.versiculo_inicio ? ":" + parte.versiculo_inicio : "") : null);
              if (ref) div.appendChild(el("div", "he-meta", String(ref)));
              if (parte.imagem) {
                usadas[parte.imagem.src] = true;
                div.appendChild(imagemDiv(parte.imagem));
              }
              if (parte.texto_blivre) paragrafos(div, parte.texto_blivre);
              if (parte.texto_nota) {
                div.appendChild(el("div", "he-meta", String(parte.texto_nota)));
              }
              if (parte.explicacao) paragrafos(div, parte.explicacao);
              [["Notas", parte.notas], ["Verbetes", parte.verbetes]].forEach(function (cfg) {
                var listaNotas = Array.isArray(cfg[1]) ? cfg[1] : [];
                if (!listaNotas.length) return;
                var det = el("details", "he-item");
                det.appendChild(el("summary", null, cfg[0] + " (" + listaNotas.length + ")"));
                listaNotas.forEach(function (n) {
                  if (n.titulo) det.appendChild(el("b", null, String(n.titulo)));
                  if (n.texto) paragrafos(det, n.texto);
                  var fonte = [n.fonte, n.marcador].filter(Boolean).join(" · ");
                  if (fonte) det.appendChild(el("div", "he-meta", fonte));
                });
                div.appendChild(det);
              });
              if (Array.isArray(parte.veja_tambem) && parte.veja_tambem.length) {
                div.appendChild(el("div", "he-meta", "Veja também: " +
                  parte.veja_tambem.map(function (v) {
                    return nomeLivro(v.livro) + " " + v.capitulo +
                      (v.versiculo ? ":" + v.versiculo : "");
                  }).join(" · ")));
              }
              botaoCompartilhar(div,
                { id: "ilustrado-" + item.id + "-" + parte.ordem,
                  texto: (ref ? ref + "\n" : "") +
                    (parte.texto_blivre || parte.explicacao || parte.titulo || ""),
                  selo: item.marcador },
                item.titulo + " — " + parte.titulo);
              caixa.appendChild(div);
            });
            var extras = (item.imagens || []).filter(function (img) {
              return !usadas[img.src];
            });
            if (extras.length) {
              caixa.appendChild(el("h3", null, "Imagens do estudo"));
              extras.forEach(function (img) {
                var div = el("div", "he-item");
                div.appendChild(imagemDiv(img));
                caixa.appendChild(div);
              });
            }
          }
          lista();
        });
      },
      "historias": function (caixa) {
        return buscar("historias.json").then(function (d) {
          var historias = listaDe(d, ["historias", "itens"]);
          if (!historias.length) {
            return doCatalogo(["historias"], "historias").then(function (mods) {
              listaSimples(caixa, mods);
            });
          }
          var busca = el("input", "he-busca");
          busca.type = "search"; busca.placeholder = "Buscar história";
          busca.setAttribute("aria-label", "Buscar história");
          var area = el("div");
          function lista() {
            caixa.innerHTML = "";
            caixa.appendChild(busca); caixa.appendChild(area);
            desenhar();
          }
          function desenhar() {
            var q = semAcento(busca.value.trim());
            var filtradas = q ? historias.filter(function (h) {
              return semAcento(h.numero + " " + h.titulo + " " + h.referencia)
                .indexOf(q) >= 0;
            }) : historias;
            area.innerHTML = "";
            if (!filtradas.length) {
              area.appendChild(el("p", null, "Nada encontrado."));
              return;
            }
            var grade = el("div", "he-grade");
            filtradas.forEach(function (h) {
              var b = el("button", "he-card");
              b.type = "button";
              var primeiroQuadro = (h.quadros || [])[0];
              if (primeiroQuadro && primeiroQuadro.imagem_url) {
                var im = document.createElement("img");
                im.className = "he-thumb"; im.loading = "lazy"; im.alt = "";
                im.src = primeiroQuadro.imagem_url;
                b.appendChild(im);
              }
              b.appendChild(el("b", null, h.numero + ". " + h.titulo));
              b.appendChild(el("span", null, String(h.referencia || "")));
              b.addEventListener("click", function () { detalhe(h); });
              grade.appendChild(b);
            });
            area.appendChild(grade);
          }
          function detalhe(h) {
            caixa.innerHTML = "";
            botaoVoltarInterno(caixa, "Histórias", lista);
            caixa.appendChild(el("h3", null, h.numero + ". " + h.titulo));
            caixa.appendChild(el("p", "he-meta",
              [h.referencia, h.marcador, h.licenca].filter(Boolean).join(" · ")));
            botaoCompartilhar(caixa,
              { id: "historia-" + h.numero,
                texto: (h.referencia || "") + "\n" +
                  (h.quadros || []).map(function (q) { return q.texto; }).join("\n\n"),
                selo: h.creditos || h.marcador }, h.titulo);
            (h.quadros || []).forEach(function (q) {
              var div = el("div", "he-item");
              if (q.imagem_url) {
                var im = document.createElement("img");
                im.className = "he-img"; im.loading = "lazy";
                im.alt = h.titulo + " — quadro " + q.ordem;
                im.src = q.imagem_url;
                div.appendChild(im);
              }
              paragrafos(div, q.texto);
              caixa.appendChild(div);
            });
            if (h.creditos) caixa.appendChild(el("p", "he-meta", h.creditos));
            var nav = el("div", "he-linha");
            var anterior = historias.filter(function (x) {
              return x.numero === h.numero - 1;
            })[0];
            var proxima = historias.filter(function (x) {
              return x.numero === h.numero + 1;
            })[0];
            if (anterior) {
              var ba = el("button", "he-voltar", "← " + anterior.titulo);
              ba.type = "button";
              ba.addEventListener("click", function () { detalhe(anterior); });
              nav.appendChild(ba);
            }
            if (proxima) {
              var bp = el("button", "he-voltar", proxima.titulo + " →");
              bp.type = "button";
              bp.addEventListener("click", function () { detalhe(proxima); });
              nav.appendChild(bp);
            }
            if (nav.children.length) caixa.appendChild(nav);
          }
          busca.addEventListener("input", desenhar);
          lista();
        });
      },
      "temas": function (caixa) {
        return buscar("temas.json").then(function (d) {
          var temas = listaDe(d, ["temas", "itens"]);
          if (!temas.length) {
            return doCatalogo(["estudo_tema", "tema", "temas"], null)
              .then(function (mods) { listaSimples(caixa, mods); });
          }
          function listaLicoes(tema) {
            caixa.innerHTML = "";
            caixa.appendChild(el("h3", null, String(tema.titulo || "")));
            caixa.appendChild(el("p", "he-meta",
              [tema.autor, tema.marcador, tema.licenca].filter(Boolean).join(" · ")));
            (tema.licoes || []).forEach(function (licao, i) {
              var div = el("div", "he-item he-clicavel");
              div.appendChild(el("b", null,
                (i + 1) + ". " + String(licao.titulo || "")));
              div.addEventListener("click", function () { detalhe(tema, i); });
              caixa.appendChild(div);
            });
          }
          function detalhe(tema, i) {
            var licao = tema.licoes[i];
            caixa.innerHTML = "";
            botaoVoltarInterno(caixa, tema.titulo, function () { listaLicoes(tema); });
            caixa.appendChild(el("h3", null,
              (i + 1) + ". " + String(licao.titulo || "")));
            caixa.appendChild(el("p", "he-meta",
              [tema.titulo, tema.autor, tema.marcador].filter(Boolean).join(" · ")));
            paragrafos(caixa, licao.texto);
            botaoCompartilhar(caixa,
              { id: "tema-" + tema.id + "-" + licao.ordem, texto: licao.texto,
                autor: tema.autor, selo: tema.marcador },
              tema.titulo + " — " + licao.titulo);
            var nav = el("div", "he-linha");
            if (i > 0) {
              var ba = el("button", "he-voltar", "← Lição anterior");
              ba.type = "button";
              ba.addEventListener("click", function () { detalhe(tema, i - 1); });
              nav.appendChild(ba);
            }
            if (i < tema.licoes.length - 1) {
              var bp = el("button", "he-voltar", "Próxima lição →");
              bp.type = "button";
              bp.addEventListener("click", function () { detalhe(tema, i + 1); });
              nav.appendChild(bp);
            }
            if (nav.children.length) caixa.appendChild(nav);
          }
          if (temas.length === 1) { listaLicoes(temas[0]); return; }
          temas.forEach(function (tema) {
            var div = el("div", "he-item he-clicavel");
            div.appendChild(el("b", null, String(tema.titulo || "")));
            div.appendChild(el("div", "he-meta",
              (tema.licoes || []).length + " lições · " + (tema.autor || "")));
            div.addEventListener("click", function () { listaLicoes(tema); });
            caixa.appendChild(div);
          });
        });
      },
      "mapas": function (caixa) {
        buscar("mapas-ilustrados.json").then(function (ilustrados) {
          if (!Array.isArray(ilustrados) || !ilustrados.length) return;
          var det = el("details", "he-item");
          det.appendChild(el("summary", null, "🗺️ Mapas ilustrados (" + ilustrados.length + ")"));
          var corpo = el("div"); det.appendChild(corpo);
          var montado = false;
          det.addEventListener("toggle", function () {
            if (!det.open || montado) return; montado = true;
            ilustrados.forEach(function (m) {
              var item = el("div", "he-item");
              item.appendChild(el("b", null, m.titulo));
              var img = el("img", "he-img"); img.loading = "lazy"; img.src = m.url; img.alt = m.titulo;
              item.appendChild(img);
              item.appendChild(el("div", "he-meta", m.autor + " · " + m.licenca + " · " + m.fonte + " (rótulos no mapa em inglês)"));
              corpo.appendChild(item);
            });
          });
          caixa.insertBefore(det, caixa.firstChild);
        });
        return buscar("lugares-resumo.json").then(function (d) {
          var lugares = listaDe(d, ["lugares", "itens"]);
          if (!lugares.length) { emBreve(caixa); return; }
          var busca = el("input", "he-busca");
          busca.type = "search"; busca.placeholder = "Buscar lugar";
          busca.setAttribute("aria-label", "Buscar lugar");
          var area = el("div");
          function nomeDe(l) {
            return String(primeiro(l, ["nome_pt", "nome_en", "nome", "name", "id"]) || "");
          }
          function metasDe(l) {
            var metas = [];
            if (l.nome_pt && l.nome_en && l.nome_pt !== l.nome_en) metas.push(l.nome_en);
            if (l.nome_atual) metas.push("hoje: " + l.nome_atual);
            if (l.pais) metas.push(String(l.pais));
            if (l.regiao) metas.push(String(l.regiao));
            if (l.confianca) metas.push("identificação: " + l.confianca);
            var n = Array.isArray(l.versiculos) ? l.versiculos.length
              : (l.total_versiculos || l.versiculos);
            if (typeof n === "number" && n > 0) {
              metas.push(n + (n === 1 ? " versículo" : " versículos"));
            }
            return metas;
          }
          function lista() {
            caixa.innerHTML = "";
            caixa.appendChild(busca); caixa.appendChild(area);
            desenhar();
          }
          function desenhar() {
            var q = semAcento(busca.value.trim());
            var filtrados = q ? lugares.filter(function (l) {
              return semAcento([l.nome_pt, l.nome_en, l.nome_atual, l.pais, l.regiao]
                .filter(Boolean).join(" ")).indexOf(q) >= 0;
            }) : lugares;
            area.innerHTML = "";
            if (!filtrados.length) {
              area.appendChild(el("p", null, "Nada encontrado."));
              return;
            }
            filtrados.slice(0, 200).forEach(function (l) {
              var div = el("div", "he-item he-clicavel");
              div.appendChild(el("b", null, nomeDe(l)));
              var metas = metasDe(l);
              if (metas.length) div.appendChild(el("div", "he-meta", metas.join(" · ")));
              div.addEventListener("click", function () { detalhe(l); });
              area.appendChild(div);
            });
            if (filtrados.length > 200) {
              area.appendChild(el("p", "he-meta",
                "Mostrando 200 de " + filtrados.length + " — refine a busca."));
            }
          }
          function detalhe(l) {
            caixa.innerHTML = "";
            botaoVoltarInterno(caixa, "Mapas", lista);
            caixa.appendChild(el("h3", null, nomeDe(l)));
            var metas = metasDe(l);
            if (metas.length) caixa.appendChild(el("p", "he-meta", metas.join(" · ")));
            if (isFinite(l.lat) && isFinite(l.lng)) {
              mapaTiles(caixa, [{ lat: l.lat, lng: l.lng, nome: nomeDe(l) }],
                { zoom: 12 });
            } else {
              caixa.appendChild(el("p", null,
                "Este lugar ainda não tem coordenadas confirmadas no módulo."));
            }
            if (l.marcador) caixa.appendChild(el("p", "he-meta", String(l.marcador)));
            botaoCompartilhar(caixa,
              { id: "lugar-" + l.id,
                texto: metas.join(" · ") ||
                  "Lugar bíblico no mapa da Bíblia Hagah.",
                selo: l.marcador || "Fonte humana — OpenBible.info (CC BY 4.0)" },
              nomeDe(l));
          }
          busca.addEventListener("input", desenhar);
          lista();
        });
      },
      "rotas": function (caixa) {
        return buscar("rotas.json").then(function (d) {
          var rotas = listaDe(d, ["rotas", "itens"]);
          listaSimples(caixa, rotas, function (cx, r) {
            var div = el("div", "he-item");
            div.appendChild(el("b", null, String(primeiro(r, ["nome", "titulo", "id"]) || "")));
            var desc = primeiro(r, ["descricao", "resumo"]);
            if (desc) div.appendChild(el("div", null, String(desc)));
            if (r.marcador) div.appendChild(el("div", "he-meta", String(r.marcador)));
            if (r.nota_incerteza) div.appendChild(el("div", "he-meta", String(r.nota_incerteza)));
            var paradas = primeiro(r, ["paradas", "pontos", "etapas"]) || [];
            function refParada(p) {
              if (typeof p === "string") return p;
              var nome = primeiro(p, ["nome", "lugar", "titulo"]) || "";
              var ref = primeiro(p, ["referencia", "ref"]);
              if (!ref && p.livro && p.capitulo) {
                ref = nomeLivro(p.livro) + " " + p.capitulo +
                  (p.versiculo ? ":" + p.versiculo : "");
              }
              return ref ? nome + " (" + ref + ")" : nome;
            }
            if (Array.isArray(paradas) && paradas.length) {
              var det = el("details", "he-item");
              det.appendChild(el("summary", null,
                "Mapa e " + paradas.length + " paradas"));
              var corpo = el("div");
              det.appendChild(corpo);
              var montado = false;
              det.addEventListener("toggle", function () {
                if (!det.open || montado) return;
                montado = true;
                mapaTiles(corpo, paradas.map(function (p) {
                  return { lat: p.lat, lng: p.lng,
                           nome: primeiro(p, ["nome", "lugar"]) || "" };
                }), { linha: true });
                paradas.forEach(function (p, i) {
                  corpo.appendChild(el("div", "he-meta",
                    (i + 1) + ". " + refParada(p)));
                });
              });
              div.appendChild(det);
            }
            var refs = primeiro(r, ["referencias", "versiculos"]);
            if (Array.isArray(refs) && refs.length) {
              div.appendChild(el("div", "he-meta", refs.join(" · ")));
            }
            botaoCompartilhar(div,
              { id: "rota-" + r.id,
                texto: [desc, paradas.map(refParada).filter(Boolean).join(" → ")]
                  .filter(Boolean).join("\n"),
                selo: r.marcador },
              primeiro(r, ["nome", "titulo", "id"]));
            cx.appendChild(div);
          });
        });
      },
      "linha-tempo": function (caixa) {
        return buscar("linha-tempo.json").then(function (d) {
          var eventos = listaDe(d, ["eventos", "itens", "linha_do_tempo"]);
          if (d && !Array.isArray(d) && (d.cronologia || d.marcador)) {
            caixa.appendChild(el("p", "he-meta",
              [d.marcador, d.cronologia].filter(Boolean).join(" · ")));
          }
          var area = el("div");
          caixa.appendChild(area);
          listaComBusca(area, eventos,
            function (e) {
              return [e.titulo, e.nome, e.descricao, e.ano, e.data, e.periodo,
                      e.ano_rotulo].filter(Boolean).join(" ");
            },
            function (cx, e) {
              var div = el("div", "he-item");
              var quando = primeiro(e, ["ano_rotulo", "data", "quando", "periodo", "ano"]);
              var titulo = primeiro(e, ["titulo", "nome", "evento"]) || "";
              div.appendChild(el("b", null, quando ? quando + " — " + titulo : String(titulo)));
              var desc = primeiro(e, ["descricao", "resumo", "texto"]);
              if (desc) div.appendChild(el("div", null, String(desc)));
              var refs = Array.isArray(e.versiculos) ? e.versiculos.slice(0, 6).join(" · ")
                : primeiro(e, ["referencia", "versiculo", "ref"]);
              if (refs) div.appendChild(el("div", "he-meta", String(refs)));
              if (e.titulo_marcador) {
                div.appendChild(el("div", "he-meta", String(e.titulo_marcador)));
              }
              botaoCompartilhar(div,
                { id: "evento-" + semAcento(titulo).replace(/[^a-z0-9]+/g, "-"),
                  texto: [quando, desc, refs].filter(Boolean).join("\n"),
                  selo: e.titulo_marcador || (d && d.marcador) || "" },
                String(titulo));
              cx.appendChild(div);
            }, "Buscar evento");
        });
      },
      "concordancia": function (caixa) {
        caixa.appendChild(el("p", "he-meta",
          "Todas as ocorrências da palavra na BLIVRE (palavra exata, sem acento serve)."));
        var linha = el("div", "he-linha");
        var campo = el("input", "he-busca"); campo.type = "search";
        campo.placeholder = "Palavra, ex.: coração"; campo.style.flex = "1";
        var btn = el("button", "he-acao", "Buscar"); btn.type = "button";
        linha.appendChild(campo); linha.appendChild(btn); caixa.appendChild(linha);
        var resultado = el("div"); caixa.appendChild(resultado);
        function buscarPalavra() {
          var termo = semAcento(campo.value.trim()).replace(/[^a-z0-9 ]/g, " ").trim();
          if (!termo) return;
          resultado.innerHTML = ""; resultado.appendChild(el("p", "he-meta", "Buscando…"));
          buscar("busca-blivre.json").then(function (indice) {
            if (!indice || !indice.versiculos) { resultado.innerHTML = ""; emBreve(resultado); return; }
            var re = new RegExp("(^|[^a-z0-9])" + termo.replace(/ /g, "[^a-z0-9]+") + "([^a-z0-9]|$)");
            var achados = indice.versiculos.filter(function (v) { return re.test(v[3] || ""); });
            resultado.innerHTML = "";
            resultado.appendChild(el("p", null,
              achados.length + (achados.length === 1 ? " versículo" : " versículos") +
              " com “" + campo.value.trim() + "”"));
            var mostrar = 100;
            function desenhar() {
              resultado.querySelectorAll(".he-ocorrencia,.he-mais").forEach(function (n) { n.remove(); });
              achados.slice(0, mostrar).forEach(function (v) {
                var cod = indice.livros[v[0]];
                var item = el("div", "he-item he-clicavel he-ocorrencia");
                item.appendChild(el("b", null, nomeLivro(cod) + " " + v[1] + ":" + v[2]));
                var trecho = el("div", "he-meta", "…");
                item.appendChild(trecho);
                buscar("blivre/" + cod + ".json").then(function (livro) {
                  var caps = livro && (livro.capitulos || livro);
                  var texto = caps && caps[v[1] - 1] && caps[v[1] - 1][v[2] - 1];
                  trecho.textContent = texto || "";
                });
                item.addEventListener("click", function () {
                  if (abrirVersiculoCb) abrirVersiculoCb(cod, v[1], v[2], "blivre");
                });
                resultado.appendChild(item);
              });
              if (achados.length > mostrar) {
                var mais = el("button", "he-compartilhar he-mais",
                  "Mostrar mais (" + (achados.length - mostrar) + " restantes)");
                mais.type = "button";
                mais.addEventListener("click", function () { mostrar += 100; desenhar(); });
                resultado.appendChild(mais);
              }
            }
            desenhar();
          });
        }
        btn.addEventListener("click", buscarPalavra);
        campo.addEventListener("keydown", function (e) { if (e.key === "Enter") buscarPalavra(); });
      },
      "biblioteca": function (caixa) {
        return catalogo().then(function (mods) {
          if (!mods.length) { emBreve(caixa); return; }
          caixa.appendChild(el("p", "he-meta", mods.length + " módulos"));
          listaComBusca(caixa, mods,
            function (m) { return [m.nome, m.tipo, m.autor, m.id].filter(Boolean).join(" "); },
            itemGenerico, "Buscar módulo");
        });
      },
      "original": painelOriginal
    };

    function painelOriginal(caixa, preset) {
      var linha = el("div", "he-linha");
      var selLivro = el("select", "he-sel");
      selLivro.setAttribute("aria-label", "Livro");
      LIVROS.forEach(function (l) {
        var o = el("option", null, l[1]); o.value = l[0]; selLivro.appendChild(o);
      });
      var selCap = el("select", "he-sel");
      selCap.setAttribute("aria-label", "Capítulo");
      var numVer = el("input", "he-num");
      numVer.type = "number"; numVer.min = "1"; numVer.value = "1";
      numVer.setAttribute("aria-label", "Versículo");
      var botao = el("button", "he-acao", "Ver palavras");
      botao.type = "button";
      linha.appendChild(selLivro); linha.appendChild(selCap);
      linha.appendChild(numVer); linha.appendChild(botao);
      var area = el("div");
      caixa.appendChild(linha); caixa.appendChild(area);

      function encherCapitulos() {
        var livro = LIVROS.filter(function (l) { return l[0] === selLivro.value; })[0];
        selCap.innerHTML = "";
        for (var i = 1; i <= (livro ? livro[2] : 1); i++) {
          var o = el("option", null, String(i)); o.value = String(i); selCap.appendChild(o);
        }
        selCap.value = "1";
      }
      selLivro.value = (preset && preset.livro) || "GEN";
      selLivro.addEventListener("change", encherCapitulos);
      encherCapitulos();
      selCap.value = String((preset && preset.capitulo) || 1);
      numVer.value = String((preset && preset.versiculo) || 1);

      function palavrasDoVersiculo(dados, cap, ver) {
        if (!dados) return null;
        var chave = cap + ":" + ver, chavePonto = cap + "." + ver;
        var fontes = [dados.versiculos, dados.dados, dados];
        for (var i = 0; i < fontes.length; i++) {
          var f = fontes[i];
          if (!f || typeof f !== "object") continue;
          if (Array.isArray(f[chave])) return f[chave];
          if (Array.isArray(f[chavePonto])) return f[chavePonto];
          var capObj = f.capitulos || f;
          if (capObj[cap] && Array.isArray(capObj[cap][ver])) return capObj[cap][ver];
          if (capObj[cap] && capObj[cap].versiculos &&
              Array.isArray(capObj[cap].versiculos[ver])) return capObj[cap].versiculos[ver];
        }
        var linhas = listaDe(dados, ["linhas", "itens", "palavras"]);
        for (var j = 0; j < linhas.length; j++) {
          var r = linhas[j];
          if (Number(r.capitulo) === Number(cap) && Number(r.versiculo) === Number(ver)) {
            return r.palavras || r.itens || null;
          }
        }
        return null;
      }

      function mostrar() {
        var cod = selLivro.value, cap = selCap.value, ver = numVer.value || "1";
        area.innerHTML = "";
        area.appendChild(el("p", "he-meta", "Carregando…"));
        buscar("original/" + cod + ".json").then(function (dados) {
          area.innerHTML = "";
          if (!dados) { emBreve(area); return; }
          var palavras = palavrasDoVersiculo(dados, cap, ver);
          if (!palavras || !palavras.length) {
            area.appendChild(el("p", null, "Versículo não encontrado neste módulo."));
            return;
          }
          var grade = el("div", "he-palavras");
          if (AT[cod]) grade.dir = "rtl";
          palavras.forEach(function (p) {
            if (typeof p === "string") p = { palavra: p };
            // Formato exportado em dados/original/: [palavra, transliteração,
            // gloss PT, classe, Strong, lemma].
            if (Array.isArray(p)) {
              p = { palavra: p[0], transliteracao: p[1], gloss_pt: p[2],
                    classe: p[3], strong: p[4], lemma: p[5] };
            }
            var texto = primeiro(p, ["palavra", "texto", "original", "forma", "word"]);
            if (!texto) return;
            var cartao = el("div", "he-palavra");
            var forma = el("span", "p", String(texto));
            if (/[\u0590-\u05FF]/.test(String(texto))) forma.dir = "rtl";
            cartao.appendChild(forma);
            var trans = primeiro(p, ["transliteracao", "translit", "pronuncia"]);
            if (trans) cartao.appendChild(el("span", "t", String(trans)));
            var gloss = primeiro(p, ["gloss_pt", "gloss", "glossa", "significado", "traducao"]);
            if (gloss) cartao.appendChild(el("span", "g", String(gloss)));
            var classe = primeiro(p, ["classe", "classe_gramatical", "pos", "morfologia"]);
            if (classe) cartao.appendChild(el("span", "c", String(classe)));
            var extra = [];
            if (p.lemma) extra.push(String(p.lemma));
            if (p.strong) extra.push("Strong " + p.strong);
            if (extra.length) cartao.appendChild(el("span", "c", extra.join(" · ")));
            grade.appendChild(cartao);
          });
          if (!grade.children.length) { emBreve(area); return; }
          area.appendChild(grade);
          area.appendChild(el("p", "he-meta",
            "Fonte humana — STEPBible (CC BY 4.0); gloss em português com selo da fonte no módulo."));
        });
      }
      botao.addEventListener("click", mostrar);
      numVer.addEventListener("keydown", function (e) { if (e.key === "Enter") mostrar(); });
      if (preset) mostrar();
    }

    // ---- Grade e navegação ----
    function mostrarGrade() {
      raiz.innerHTML = "";
      var grade = el("div", "he-grade");
      var subs = {};
      CARDS.forEach(function (card) {
        var b = el("button", "he-card");
        b.type = "button";
        b.appendChild(el("b", null, card.titulo));
        var sub = el("span", null, card.sub);
        subs[card.id] = sub;
        b.appendChild(sub);
        b.addEventListener("click", function () { abrir(card); });
        grade.appendChild(b);
      });
      raiz.appendChild(grade);
      // Contagem real da Biblioteca quando o catálogo existe (sem travar a grade).
      catalogo().then(function (mods) {
        if (mods.length && subs.biblioteca) {
          subs.biblioteca.textContent = mods.length + " módulos";
        }
      });
    }
    function abrir(card, preset) {
      raiz.innerHTML = "";
      var voltar = el("button", "he-voltar", "← Voltar");
      voltar.type = "button";
      voltar.addEventListener("click", mostrarGrade);
      var painel = el("div", "he-painel");
      painel.appendChild(el("h3", null, card.titulo));
      var compPainel = el("button", "he-compartilhar", "Compartilhar este estudo");
      compPainel.type = "button";
      compPainel.addEventListener("click", function () {
        compartilharEstudo({ id: card.id, descricao: card.sub }, card.titulo);
      });
      painel.appendChild(compPainel);
      var corpo = el("div");
      corpo.appendChild(el("p", "he-meta", "Carregando…"));
      painel.appendChild(corpo);
      raiz.appendChild(voltar);
      raiz.appendChild(painel);
      corpo.innerHTML = "";
      var resultado = paineis[card.id] ? paineis[card.id](corpo, preset) : null;
      if (resultado && resultado.catch) {
        resultado.catch(function () {
          if (!corpo.children.length) emBreve(corpo);
        });
      }
    }

    mostrarGrade();
    var api = { voltar: mostrarGrade, abrir: function (id) {
      var card = CARDS.filter(function (c) { return c.id === id; })[0];
      if (card) abrir(card);
    }, abrirOriginal: function (livro, capitulo, versiculo) {
      var card = CARDS.filter(function (c) { return c.id === "original"; })[0];
      abrir(card, { livro: livro, capitulo: capitulo, versiculo: versiculo });
    } };
    HagahEstudo._atual = api;
    return api;
  }

  HagahEstudo.render = HagahEstudo;
  // Folha do versículo (app.js): abre o Original já no versículo tocado.
  HagahEstudo.abrirOriginal = function (livro, capitulo, versiculo) {
    if (HagahEstudo._atual) HagahEstudo._atual.abrirOriginal(livro, capitulo, versiculo);
  };
  window.HagahEstudo = HagahEstudo;
})();
