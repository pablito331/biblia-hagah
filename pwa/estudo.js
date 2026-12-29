// Bíblia Hagah PWA — aba Estudo (JS puro, sem framework).
// Uso: HagahEstudo(elemento[, { baseDados: "dados/" }])
// Grade de cards compactos; tocar abre painel focado com botão Voltar.
// Dados (fetch relativo, gerados fora daqui):
//   dados/catalogo-resumo.json   { modulos: [...] } (ou lista direta)
//   dados/linha-tempo.json       { eventos: [...] } (ou lista direta)
//   dados/lugares-resumo.json    { lugares: [...] } (ou lista direta)
//   dados/rotas.json             { rotas: [...] }   (ou lista direta)
//   dados/ilustrados.json        { itens: [...] }   (ou lista direta)
//   dados/utley-livros.json      { livros: [...] }  (ou lista direta)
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
    { id: "utley", titulo: "Utley", sub: "Comentário" },
    { id: "videos", titulo: "Vídeos", sub: "Estudos em vídeo" },
    { id: "ilustrados", titulo: "Ilustrados", sub: "Estudos ilustrados" },
    { id: "historias", titulo: "Histórias", sub: "Histórias bíblicas" },
    { id: "temas", titulo: "Temas", sub: "Estudos por tema" },
    { id: "mapas", titulo: "Mapas", sub: "Lugares bíblicos" },
    { id: "rotas", titulo: "Rotas", sub: "Jornadas" },
    { id: "linha-tempo", titulo: "Linha do tempo", sub: "Eventos" },
    { id: "biblioteca", titulo: "Biblioteca", sub: "129 módulos" }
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
      "padding:9px 18px;font:inherit;cursor:pointer}";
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

    // ---- Painéis ----
    var paineis = {
      "utley": function (caixa) {
        return buscar("utley-livros.json").then(function (d) {
          var itens = listaDe(d, ["volumes", "livros", "itens", "modulos"]);
          if (itens.length) { listaSimples(caixa, itens); return; }
          return doCatalogo(["comentario"], "utley-").then(function (mods) {
            listaSimples(caixa, mods);
          });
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
          itens.forEach(function (item) {
            itemGenerico(caixa, item);
            var partes = Array.isArray(item.partes) ? item.partes : [];
            if (!partes.length) return;
            var det = el("details", "he-item");
            det.appendChild(el("summary", null, "Abrir as " + partes.length + " partes"));
            partes.forEach(function (p) {
              var div = el("div", "he-item");
              div.appendChild(el("b", null,
                (p.ordem ? p.ordem + ". " : "") + String(p.titulo || "")));
              if (p.referencia) div.appendChild(el("div", "he-meta", String(p.referencia)));
              var texto = primeiro(p, ["explicacao", "texto_resumido", "texto_blivre", "texto_nota"]);
              if (texto) div.appendChild(el("div", null, String(texto)));
              var img = p.imagem && typeof p.imagem === "object" ? p.imagem : null;
              if (img && (img.legenda || img.credito)) {
                div.appendChild(el("div", "he-meta",
                  [img.legenda, img.credito].filter(Boolean).join(" · ")));
              }
              det.appendChild(div);
            });
            caixa.appendChild(det);
          });
        });
      },
      "historias": function (caixa) {
        return doCatalogo(["historias"], "historias").then(function (mods) {
          listaSimples(caixa, mods);
        });
      },
      "temas": function (caixa) {
        return doCatalogo(["estudo_tema", "tema", "temas"], null).then(function (mods) {
          listaSimples(caixa, mods);
        });
      },
      "mapas": function (caixa) {
        return buscar("lugares-resumo.json").then(function (d) {
          var lugares = listaDe(d, ["lugares", "itens"]);
          listaComBusca(caixa, lugares,
            function (l) {
              return [l.nome_pt, l.nome_en, l.nome, l.nome_atual, l.pais, l.regiao]
                .filter(Boolean).join(" ");
            },
            function (cx, l) {
              var div = el("div", "he-item");
              div.appendChild(el("b", null,
                String(primeiro(l, ["nome_pt", "nome_en", "nome", "name", "id"]) || "")));
              var metas = [];
              if (l.nome_pt && l.nome_en && l.nome_pt !== l.nome_en) metas.push(l.nome_en);
              if (l.nome_atual) metas.push("hoje: " + l.nome_atual);
              if (l.pais) metas.push(String(l.pais));
              if (l.regiao) metas.push(String(l.regiao));
              if (l.confianca) metas.push("identificação: " + l.confianca);
              var n = Array.isArray(l.versiculos) ? l.versiculos.length
                : (l.total_versiculos || l.versiculos);
              if (typeof n === "number" && n > 0) metas.push(n + (n === 1 ? " versículo" : " versículos"));
              if (metas.length) div.appendChild(el("div", "he-meta", metas.join(" · ")));
              cx.appendChild(div);
            }, "Buscar lugar");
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
            var paradas = primeiro(r, ["paradas", "pontos", "etapas"]);
            if (Array.isArray(paradas) && paradas.length) {
              var nomes = paradas.map(function (p) {
                if (typeof p === "string") return p;
                var nome = primeiro(p, ["nome", "lugar", "titulo"]) || "";
                var ref = primeiro(p, ["referencia", "ref"]);
                if (!ref && p.livro && p.capitulo) {
                  var livro = LIVROS.filter(function (l) { return l[0] === p.livro; })[0];
                  ref = (livro ? livro[1] : p.livro) + " " + p.capitulo +
                    (p.versiculo ? ":" + p.versiculo : "");
                }
                return ref ? nome + " (" + ref + ")" : nome;
              }).filter(Boolean);
              if (nomes.length) div.appendChild(el("div", "he-meta", nomes.join(" → ")));
            }
            var refs = primeiro(r, ["referencias", "versiculos"]);
            if (Array.isArray(refs) && refs.length) {
              div.appendChild(el("div", "he-meta", refs.join(" · ")));
            }
            cx.appendChild(div);
          });
        });
      },
      "linha-tempo": function (caixa) {
        return buscar("linha-tempo.json").then(function (d) {
          var eventos = listaDe(d, ["eventos", "itens", "linha_do_tempo"]);
          listaComBusca(caixa, eventos,
            function (e) {
              return [e.titulo, e.nome, e.descricao, e.ano, e.data, e.periodo]
                .filter(Boolean).join(" ");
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
              cx.appendChild(div);
            }, "Buscar evento");
        });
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
