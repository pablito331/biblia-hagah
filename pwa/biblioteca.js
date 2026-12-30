// Bíblia Hagah PWA — Biblioteca (módulos do Drive) e Vídeos licenciados.
//
// Biblioteca: baixa o catálogo-mestre do Drive (config.drive.catalogoMestreId,
// injetado no deploy), baixa o .db.gz escolhido direto do Drive
// (drive.usercontent.google.com, CORS liberado, sem expor link de pasta),
// confere o SHA-256 contra o catálogo, guarda no IndexedDB do aparelho e
// abre o SQLite com sql.js carregado sob demanda (só na primeira abertura:
// ~645 KB de wasm, ~323 KB comprimido; depois fica em Cache Storage e
// funciona offline). BLIVRE/ONBV já vêm em JSON em dados/ — para as outras
// traduções não existe JSON equivalente, por isso o sql.js.
// Deuterocanônicos fora da tela (decisão do Pablo, 28/12/2026): bpm, web,
// lxx e vulgata nem aparecem na lista.
//
// Vídeos: lista as prateleiras da Edge Function `videos` (a chave da
// YouVersion fica no servidor) e toca o stream HLS licenciado.
//
// Integração sem mexer em estudo.js/app.js: observa a grade do Estudo e
// assume os cards "Biblioteca" e "Vídeos". Também expõe
// window.HagahBiblioteca para uso direto (ex.: Perfil → módulos baixados).
(function () {
  "use strict";

  const cfg = window.HAGAH_CONFIG || {};
  const FORA_DO_CANON = new Set([
    "traducao-bpm", "traducao-web", "traducao-lxx", "traducao-vulgata",
  ]);
  const LIVROS66 = [
    "GEN", "EXO", "LEV", "NUM", "DEU", "JOS", "JDG", "RUT", "1SA", "2SA",
    "1KI", "2KI", "1CH", "2CH", "EZR", "NEH", "EST", "JOB", "PSA", "PRO",
    "ECC", "SNG", "ISA", "JER", "LAM", "EZK", "DAN", "HOS", "JOL", "AMO",
    "OBA", "JON", "MIC", "NAM", "HAB", "ZEP", "HAG", "ZEC", "MAL", "MAT",
    "MRK", "LUK", "JHN", "ACT", "ROM", "1CO", "2CO", "GAL", "EPH", "PHP",
    "COL", "1TH", "2TH", "1TI", "2TI", "TIT", "PHM", "HEB", "JAS", "1PE",
    "2PE", "1JN", "2JN", "3JN", "JUD", "REV",
  ];
  const CANON66 = new Set(LIVROS66);
  const TIPOS = {
    traducao: "Traduções", comentario: "Comentários",
    notas_perguntas: "Notas e perguntas", estudo_ilustrado: "Ilustrados",
    estudo_tema: "Temas", historias: "Histórias", mapas: "Mapas",
    original: "Original", devocionais: "Devocionais",
    referencias_cruzadas: "Referências cruzadas",
  };

  const esc = (t) => String(t ?? "").replace(/[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const semAcento = (t) => String(t || "").toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const mb = (n) => !n ? "" : n < 104857
    ? Math.round(n / 1024) + " KB"
    : (n / 1048576).toFixed(1).replace(".", ",") + " MB";
  const urlDrive = (id) =>
    "https://drive.usercontent.google.com/download?id=" +
    encodeURIComponent(id) + "&export=download&confirm=t";

  function estilos() {
    if (document.getElementById("hagah-biblioteca-css")) return;
    const s = document.createElement("style");
    s.id = "hagah-biblioteca-css";
    s.textContent =
      ".hb-voltar{background:transparent;color:var(--texto);border:1px solid var(--borda);border-radius:999px;padding:8px 16px;font:inherit;cursor:pointer;margin-bottom:12px}" +
      ".hb-busca,.hb-sel{font:inherit;color:var(--texto);background:var(--cartao);border:1px solid var(--borda);border-radius:10px;padding:9px 11px}" +
      ".hb-busca{width:100%;margin-bottom:8px;box-sizing:border-box}" +
      ".hb-linha{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}" +
      ".hb-item{padding:10px 0;border-bottom:1px solid var(--borda)}" +
      ".hb-item b{display:block}" +
      ".hb-meta{font-size:13px;color:var(--muted)}" +
      ".hb-acao{background:var(--verde);color:#fff;border:0;border-radius:999px;padding:8px 16px;font:inherit;cursor:pointer;margin:6px 6px 0 0}" +
      ".hb-acao.secundario{background:transparent;color:var(--texto);border:1px solid var(--borda)}" +
      ".hb-acao:disabled{opacity:.55;cursor:default}" +
      ".hb-progresso{height:6px;background:var(--borda);border-radius:99px;overflow:hidden;margin-top:8px}" +
      ".hb-progresso i{display:block;height:100%;background:var(--verde);width:0}" +
      ".hb-grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:8px;margin-bottom:12px}" +
      ".hb-grade button{font:inherit;background:var(--cartao);color:var(--texto);border:1px solid var(--borda);border-radius:10px;padding:9px 4px;cursor:pointer}" +
      ".hb-texto{white-space:pre-wrap;line-height:1.55}" +
      ".hb-versos{font-family:var(--fonte-leitura);font-size:var(--tam-leitura);line-height:var(--esp-leitura)}" +
      ".hb-versos sup{color:var(--dourado);margin-right:4px}" +
      ".hb-prateleira{display:flex;gap:12px;overflow-x:auto;padding-bottom:10px}" +
      ".hb-video{flex:0 0 220px;text-align:left;background:var(--cartao);color:var(--texto);border:1px solid var(--borda);border-radius:14px;padding:0;overflow:hidden;cursor:pointer;font:inherit}" +
      ".hb-video img{width:100%;aspect-ratio:16/9;object-fit:cover;display:block;background:#000}" +
      ".hb-video span{display:block;padding:10px 12px}" +
      ".hb-player{width:100%;aspect-ratio:16/9;background:#000;border-radius:14px;margin-bottom:12px}" +
      ".hb-chip{display:inline-block;border:1px solid var(--borda);border-radius:999px;padding:2px 10px;margin:2px 4px 2px 0;font-size:13px}";
    document.head.appendChild(s);
  }

  // ---------- IndexedDB (módulos baixados + catálogo) ----------
  let idbPromise = null;
  function idb() {
    if (!idbPromise) {
      idbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open("hagah-biblioteca", 1);
        req.onupgradeneeded = () => {
          req.result.createObjectStore("modulos", { keyPath: "id" });
          req.result.createObjectStore("meta", { keyPath: "chave" });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return idbPromise;
  }
  async function idbOp(loja, modo, fn) {
    const db = await idb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(loja, modo);
      const req = fn(tx.objectStore(loja));
      tx.oncomplete = () => resolve(req && req.result);
      tx.onerror = () => reject(tx.error);
    });
  }
  const idbGet = (loja, chave) => idbOp(loja, "readonly", (s) => s.get(chave));
  const idbPut = (loja, valor) => idbOp(loja, "readwrite", (s) => s.put(valor));
  const idbDel = (loja, chave) => idbOp(loja, "readwrite", (s) => s.delete(chave));
  const idbTodos = (loja) => idbOp(loja, "readonly", (s) => s.getAll());

  // ---------- SHA-256 (crypto.subtle; reserva pura p/ WebView sem contexto seguro) ----------
  async function sha256Hex(buffer) {
    if (window.crypto && crypto.subtle) {
      const hash = await crypto.subtle.digest("SHA-256", buffer);
      return [...new Uint8Array(hash)]
        .map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    return sha256Puro(new Uint8Array(buffer));
  }
  function sha256Puro(bytes) {
    const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b,
      0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be,
      0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1,
      0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc,
      0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3,
      0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc,
      0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1,
      0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585,
      0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3,
      0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814,
      0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f,
      0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const bitLen = bytes.length * 8;
    const total = (((bytes.length + 9 + 63) >> 6) << 6);
    const msg = new Uint8Array(total);
    msg.set(bytes); msg[bytes.length] = 0x80;
    const dv = new DataView(msg.buffer);
    dv.setUint32(total - 4, bitLen >>> 0);
    dv.setUint32(total - 8, Math.floor(bitLen / 4294967296));
    const w = new Uint32Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let bloco = 0; bloco < total; bloco += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(bloco + i * 4);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + w[i]) | 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0;
        d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0;
      H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0;
      H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("");
  }

  // ---------- catálogo ----------
  function visivelNaTela(m) {
    if (FORA_DO_CANON.has(m.id) || m.fora_do_canon_padrao) return false;
    if (semAcento(m.selo || m.canon || "").includes("deuterocanon")) return false;
    return true;
  }
  let catalogoCache = null;
  async function catalogo() {
    if (catalogoCache) return catalogoCache;
    const guardado = await idbGet("meta", "catalogo").catch(() => null);
    const idDrive = cfg.drive && cfg.drive.catalogoMestreId;
    if (idDrive) {
      try {
        const r = await fetch(urlDrive(idDrive));
        if (r.ok) {
          const dados = await r.json();
          const modulos = (dados.modulos || []).filter(visivelNaTela);
          catalogoCache = { modulos, fonte: "drive", versao: dados.versao_catalogo };
          await idbPut("meta", { chave: "catalogo", dados: catalogoCache })
            .catch(() => {});
          return catalogoCache;
        }
      } catch { /* offline: usa o guardado */ }
    }
    if (guardado && guardado.dados && guardado.dados.modulos) {
      catalogoCache = guardado.dados;
      return catalogoCache;
    }
    // Sem config do Drive: resumo embutido lista os módulos, mas sem
    // drive_file_id não dá para baixar — a tela diz isso, sem fingir.
    try {
      const r = await fetch("dados/catalogo-resumo.json");
      const lista = r.ok ? await r.json() : [];
      const modulos = (Array.isArray(lista) ? lista : lista.modulos || [])
        .filter(visivelNaTela)
        .map((m) => ({ ...m, tamanho_bytes: m.tamanho_bytes || m.tamanho }));
      catalogoCache = { modulos, fonte: "resumo" };
    } catch {
      catalogoCache = { modulos: [], fonte: "nenhuma" };
    }
    return catalogoCache;
  }

  // ---------- baixar / apagar ----------
  async function baixar(mod, aoProgredir) {
    if (!mod.drive_file_id) throw new Error("sem arquivo no Drive");
    const r = await fetch(urlDrive(mod.drive_file_id));
    if (!r.ok || !r.body) throw new Error("download falhou (" + r.status + ")");
    const total = Number(r.headers.get("content-length")) || mod.tamanho_bytes || 0;
    const leitor = r.body.getReader();
    const partes = [];
    let recebido = 0;
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      partes.push(value);
      recebido += value.length;
      if (aoProgredir && total) aoProgredir(recebido / total);
    }
    const gz = await new Blob(partes).arrayBuffer();
    if (mod.sha256) {
      const hash = await sha256Hex(gz);
      if (hash !== mod.sha256.toLowerCase()) {
        throw new Error("arquivo não confere com o catálogo (SHA-256)");
      }
    }
    const registro = {
      id: mod.id, nome: mod.nome, tipo: mod.tipo, versao: mod.versao,
      sha256: mod.sha256 || null, tamanho: gz.byteLength,
      baixadoEm: new Date().toISOString(), gz,
    };
    await idbPut("modulos", registro);
    return registro;
  }
  const apagar = (id) => idbDel("modulos", id);
  async function baixados() {
    const lista = await idbTodos("modulos").catch(() => []);
    return new Map(lista.map((m) => [m.id, m]));
  }

  // ---------- abrir o SQLite (sql.js sob demanda) ----------
  async function gunzip(buffer) {
    if (window.DecompressionStream) {
      const fluxo = new Blob([buffer]).stream()
        .pipeThrough(new DecompressionStream("gzip"));
      return new Uint8Array(await new Response(fluxo).arrayBuffer());
    }
    await carregarScript(
      "https://cdn.jsdelivr.net/npm/pako@2.1.0/dist/pako_inflate.min.js");
    return window.pako.inflate(new Uint8Array(buffer));
  }

  // Recurso de CDN guardado em Cache Storage: baixa uma vez, abre offline.
  async function blobDoCDN(url) {
    try {
      const cache = await caches.open("hagah-biblioteca-v1");
      let resp = await cache.match(url);
      if (!resp) {
        resp = await fetch(url);
        if (!resp.ok) throw new Error("CDN " + resp.status);
        await cache.put(url, resp.clone());
      }
      return URL.createObjectURL(await resp.blob());
    } catch {
      return url; // sem Cache Storage: direto do CDN
    }
  }
  function carregarScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error("não carregou " + src));
      document.head.appendChild(s);
    });
  }
  let sqlPromise = null;
  function sqlJs() {
    if (!sqlPromise) {
      sqlPromise = (async () => {
        const base = "https://cdn.jsdelivr.net/npm/sql.js@1.13.0/dist/";
        const [jsUrl, wasmUrl] = await Promise.all([
          blobDoCDN(base + "sql-wasm.js"), blobDoCDN(base + "sql-wasm.wasm"),
        ]);
        await carregarScript(jsUrl);
        return window.initSqlJs({ locateFile: () => wasmUrl });
      })();
    }
    return sqlPromise;
  }

  let bancoAberto = null;
  async function abrirBanco(mod) {
    const registro = await idbGet("modulos", mod.id);
    if (!registro || !registro.gz) throw new Error("módulo não baixado");
    const [SQL, bytes] = await Promise.all([sqlJs(), gunzip(registro.gz)]);
    if (bancoAberto) { try { bancoAberto.close(); } catch {} }
    bancoAberto = new SQL.Database(bytes);
    return bancoAberto;
  }
  function linhas(db, sql, params) {
    const stmt = db.prepare(sql);
    try {
      if (params) stmt.bind(params);
      const saida = [];
      while (stmt.step()) saida.push(stmt.getAsObject());
      return saida;
    } finally {
      stmt.free();
    }
  }
  const temTabela = (db, nome) => linhas(db,
    "SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name=?",
    [nome]).length > 0;

  // ---------- tela: Biblioteca ----------
  async function renderBiblioteca(raiz, voltar) {
    estilos();
    raiz.innerHTML = "<p class='hb-meta'>Carregando catálogo…</p>";
    const [cat, noAparelho] = await Promise.all([catalogo(), baixados()]);
    const modulos = cat.modulos;
    if (!modulos.length) {
      raiz.innerHTML = "<p>Em breve.</p>";
      return;
    }
    const tipos = [...new Set(modulos.map((m) => m.tipo))];
    raiz.innerHTML =
      "<div class='hb-linha'><input class='hb-busca' type='search' " +
      "placeholder='Buscar módulo' aria-label='Buscar módulo' style='flex:1'>" +
      "<select class='hb-sel' aria-label='Tipo'><option value=''>Todos</option>" +
      tipos.map((t) => "<option value='" + esc(t) + "'>" +
        esc(TIPOS[t] || t) + "</option>").join("") + "</select></div>" +
      "<p class='hb-meta'>" + modulos.length + " módulos · " +
      noAparelho.size + " no aparelho" +
      (cat.fonte === "resumo"
        ? " · download indisponível nesta cópia (sem catálogo do Drive)" : "") +
      "</p><div class='hb-lista'></div>";
    const busca = raiz.querySelector(".hb-busca");
    const selTipo = raiz.querySelector(".hb-sel");
    const lista = raiz.querySelector(".hb-lista");

    function desenhar() {
      const q = semAcento(busca.value.trim());
      const filtrados = modulos.filter((m) =>
        (!selTipo.value || m.tipo === selTipo.value) &&
        (!q || semAcento(m.nome + " " + (m.autor || "") + " " + m.id).includes(q)));
      lista.innerHTML = filtrados.slice(0, 200).map((m) => {
        const tenho = noAparelho.get(m.id);
        const desatualizado = tenho && m.sha256 && tenho.sha256 &&
          tenho.sha256 !== m.sha256;
        const meta = [TIPOS[m.tipo] || m.tipo, mb(m.tamanho_bytes),
          m.marcador || m.selo, m.embutido_no_apk ? "já vem no app" : "",
          tenho ? "no aparelho" : ""].filter(Boolean).join(" · ");
        let botoes = "";
        if (tenho) {
          botoes += "<button class='hb-acao' data-abrir='" + esc(m.id) +
            "'>Abrir</button>";
          if (desatualizado) {
            botoes += "<button class='hb-acao secundario' data-baixar='" +
              esc(m.id) + "'>Atualizar</button>";
          }
          botoes += "<button class='hb-acao secundario' data-apagar='" +
            esc(m.id) + "'>Apagar</button>";
        } else if (m.drive_file_id) {
          botoes = "<button class='hb-acao' data-baixar='" + esc(m.id) +
            "'>Baixar</button>";
        }
        return "<div class='hb-item' data-item='" + esc(m.id) + "'><b>" +
          esc(m.nome) + "</b><div class='hb-meta'>" + esc(meta) + "</div>" +
          botoes + "<div class='hb-estado'></div></div>";
      }).join("") || "<p class='hb-meta'>Nada encontrado.</p>";

      lista.querySelectorAll("[data-baixar]").forEach((b) => {
        b.onclick = async () => {
          const mod = modulos.find((m) => m.id === b.dataset.baixar);
          const item = b.closest(".hb-item");
          const estado = item.querySelector(".hb-estado");
          b.disabled = true;
          estado.innerHTML = "<div class='hb-progresso'><i></i></div>" +
            "<span class='hb-meta'>Baixando…</span>";
          const barra = estado.querySelector("i");
          try {
            const registro = await baixar(mod, (f) => {
              barra.style.width = Math.round(f * 100) + "%";
            });
            noAparelho.set(mod.id, registro);
            desenhar();
          } catch (e) {
            b.disabled = false;
            estado.innerHTML = "<span class='hb-meta'>Não baixou: " +
              esc(e.message) + "</span>";
          }
        };
      });
      lista.querySelectorAll("[data-abrir]").forEach((b) => {
        b.onclick = () => {
          const mod = modulos.find((m) => m.id === b.dataset.abrir);
          renderModulo(raiz, mod, () => renderBiblioteca(raiz, voltar));
        };
      });
      lista.querySelectorAll("[data-apagar]").forEach((b) => {
        b.onclick = async () => {
          await apagar(b.dataset.apagar);
          noAparelho.delete(b.dataset.apagar);
          desenhar();
        };
      });
    }
    busca.addEventListener("input", desenhar);
    selTipo.addEventListener("change", desenhar);
    desenhar();
  }

  // ---------- tela: módulo aberto ----------
  async function renderModulo(raiz, mod, voltar) {
    estilos();
    raiz.innerHTML = "<button class='hb-voltar'>← Voltar</button>" +
      "<h3>" + esc(mod.nome) + "</h3><p class='hb-meta'>Abrindo…</p>";
    raiz.querySelector(".hb-voltar").onclick = voltar;
    let db;
    try {
      db = await abrirBanco(mod);
    } catch (e) {
      raiz.innerHTML += "<p>Não abriu: " + esc(e.message) + "</p>";
      return;
    }
    const corpo = document.createElement("div");
    raiz.querySelector(".hb-meta").replaceWith(corpo);
    try {
      if (mod.tipo === "traducao" && temTabela(db, "versiculos")) {
        renderTraducao(corpo, db, mod);
      } else if (mod.tipo === "original" && temTabela(db, "palavras")) {
        renderOriginal(corpo, db);
      } else if (mod.tipo === "mapas" && temTabela(db, "lugares")) {
        renderMapas(corpo, db);
      } else if (mod.tipo === "referencias_cruzadas") {
        renderReferencias(corpo, db);
      } else {
        renderSecoes(corpo, db, mod);
      }
    } catch (e) {
      corpo.innerHTML = "<p>Não abriu: " + esc(e.message) + "</p>";
    }
  }

  function renderTraducao(corpo, db, mod) {
    const livros = linhas(db,
      "SELECT codigo, nome, capitulos FROM livros ORDER BY ordem")
      .filter((l) => CANON66.has(l.codigo)); // 66 livros, sempre
    corpo.innerHTML =
      "<input class='hb-busca' type='search' placeholder='Buscar nesta tradução' " +
      "aria-label='Buscar nesta tradução'><div class='hb-resultado'></div>" +
      "<div class='hb-grade'>" + livros.map((l) =>
        "<button data-livro='" + esc(l.codigo) + "'>" + esc(l.nome) +
        "</button>").join("") + "</div><div class='hb-leitura'></div>";
    const leitura = corpo.querySelector(".hb-leitura");
    const resultado = corpo.querySelector(".hb-resultado");
    function abrirCapitulo(codigo, capitulo) {
      const versos = linhas(db,
        "SELECT versiculo, texto FROM versiculos WHERE livro_codigo=? " +
        "AND capitulo=? ORDER BY ordem", [codigo, capitulo]);
      const livro = livros.find((l) => l.codigo === codigo);
      leitura.innerHTML = "<h4>" + esc(livro ? livro.nome : codigo) + " " +
        capitulo + "</h4><p class='hb-versos'>" + versos.map((v) =>
          "<sup>" + v.versiculo + "</sup>" + esc(v.texto)).join(" ") + "</p>";
      leitura.scrollIntoView({ behavior: "smooth" });
    }
    corpo.querySelectorAll("[data-livro]").forEach((b) => {
      b.onclick = () => {
        const livro = livros.find((l) => l.codigo === b.dataset.livro);
        leitura.innerHTML = "<h4>" + esc(livro.nome) + "</h4>" +
          "<div class='hb-grade'>" +
          Array.from({ length: livro.capitulos }, (_, i) =>
            "<button data-cap='" + (i + 1) + "'>" + (i + 1) + "</button>")
            .join("") + "</div>";
        leitura.querySelectorAll("[data-cap]").forEach((c) => {
          c.onclick = () => abrirCapitulo(livro.codigo, Number(c.dataset.cap));
        });
        leitura.scrollIntoView({ behavior: "smooth" });
      };
    });
    let timer = null;
    corpo.querySelector(".hb-busca").addEventListener("input", (e) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const q = e.target.value.trim();
        if (q.length < 3) { resultado.innerHTML = ""; return; }
        // sql.js não traz FTS5: LIKE em ~31 mil versículos é rápido o bastante.
        const achados = linhas(db,
          "SELECT livro_codigo, capitulo, versiculo, texto FROM versiculos " +
          "WHERE texto LIKE ? LIMIT 100", ["%" + q + "%"]);
        resultado.innerHTML = achados.map((v) => {
          const livro = livros.find((l) => l.codigo === v.livro_codigo);
          return "<div class='hb-item'><b>" +
            esc((livro ? livro.nome : v.livro_codigo) + " " + v.capitulo +
              ":" + v.versiculo) + "</b><div>" + esc(v.texto) + "</div></div>";
        }).join("") || "<p class='hb-meta'>Nada encontrado.</p>";
      }, 300);
    });
    if (mod.licenca || mod.creditos) {
      corpo.innerHTML += "<p class='hb-meta'>" +
        esc([mod.licenca, mod.creditos].filter(Boolean).join(" · ")) + "</p>";
    }
  }

  // Seções de texto (comentário, notas, temas, devocionais, histórias,
  // ilustrados e qualquer módulo com tabela titulo/texto).
  const SECOES = [
    { tabela: "estudos_secoes", titulo: "titulo", texto: "texto",
      meta: (r) => [r.livro_codigo, r.capitulo && r.capitulo + ":" +
        (r.versiculo_inicio || "")].filter(Boolean).join(" ") },
    { tabela: "perguntas_versiculo", titulo: "pergunta", texto: "resposta",
      meta: (r) => r.livro_codigo + " " + r.capitulo + ":" + r.versiculo },
    { tabela: "notas_versiculo", titulo: "titulo", texto: "texto",
      meta: (r) => r.livro_codigo + " " + r.capitulo + ":" + r.versiculo },
    { tabela: "estudos_tema", titulo: "titulo", texto: "texto",
      meta: (r) => r.autor || r.marcador || "" },
    { tabela: "devocionais", titulo: "titulo_pt", texto: "texto_pt",
      meta: (r) => [r.autor, r.data_mes_dia, r.referencia]
        .filter(Boolean).join(" · ") },
    { tabela: "estudos_ilustrados_partes", titulo: "titulo",
      texto: "explicacao", meta: (r) => r.referencia || "" },
    { tabela: "historias", titulo: "titulo", texto: null,
      meta: (r) => r.referencia_biblica || "" },
  ];
  function renderSecoes(corpo, db, mod) {
    const fontes = SECOES.filter((f) => temTabela(db, f.tabela));
    if (!fontes.length) {
      const tabelas = linhas(db,
        "SELECT name FROM sqlite_master WHERE type='table' " +
        "AND name NOT LIKE '%_fts%'").map((r) => r.name);
      corpo.innerHTML = "<p class='hb-meta'>Módulo baixado e guardado. " +
        "Leitor desta estrutura ainda não existe (" +
        esc(tabelas.join(", ")) + ").</p>";
      return;
    }
    corpo.innerHTML =
      "<input class='hb-busca' type='search' placeholder='Buscar neste módulo' " +
      "aria-label='Buscar neste módulo'><div class='hb-resultado'></div>";
    const resultado = corpo.querySelector(".hb-resultado");
    function desenhar(q) {
      let html = "";
      for (const f of fontes) {
        const cols = "*";
        let sql = "SELECT " + cols + " FROM " + f.tabela;
        const params = [];
        if (q) {
          sql += " WHERE " + f.titulo + " LIKE ?" +
            (f.texto ? " OR " + f.texto + " LIKE ?" : "");
          params.push("%" + q + "%");
          if (f.texto) params.push("%" + q + "%");
        }
        sql += " LIMIT 200";
        for (const r of linhas(db, sql, params)) {
          let texto = f.texto ? r[f.texto] : "";
          if (f.tabela === "historias") {
            texto = linhas(db,
              "SELECT texto FROM historias_quadros WHERE historia_numero=? " +
              "ORDER BY ordem", [r.numero]).map((x) => x.texto).join("\n\n");
          }
          if (f.tabela === "estudos_ilustrados_partes" && r.texto_resumido) {
            texto = [r.texto_resumido, texto].filter(Boolean).join("\n\n");
          }
          html += "<details class='hb-item'><summary><b style='display:inline'>" +
            esc(r[f.titulo] || "(sem título)") + "</b> <span class='hb-meta'>" +
            esc(f.meta(r)) + "</span></summary><p class='hb-texto'>" +
            esc(texto || "") + "</p></details>";
        }
      }
      resultado.innerHTML = html || "<p class='hb-meta'>Nada encontrado.</p>";
    }
    let timer = null;
    corpo.querySelector(".hb-busca").addEventListener("input", (e) => {
      clearTimeout(timer);
      timer = setTimeout(() => desenhar(e.target.value.trim()), 300);
    });
    desenhar("");
  }

  function renderOriginal(corpo, db) {
    corpo.innerHTML =
      "<div class='hb-linha'><select class='hb-sel' data-livro aria-label='Livro'>" +
      LIVROS66.map((c) => "<option>" + c + "</option>").join("") +
      "</select><input class='hb-sel' data-cap type='number' min='1' value='1' " +
      "style='width:80px' aria-label='Capítulo'>" +
      "<input class='hb-sel' data-ver type='number' min='1' value='1' " +
      "style='width:80px' aria-label='Versículo'>" +
      "<button class='hb-acao' data-ver-palavras>Ver palavras</button></div>" +
      "<div class='hb-resultado'></div>";
    const resultado = corpo.querySelector(".hb-resultado");
    corpo.querySelector("[data-ver-palavras]").onclick = () => {
      const palavras = linhas(db,
        "SELECT forma, transliteracao, gloss_pt, classe_pt, strong, lemma " +
        "FROM palavras WHERE livro_codigo=? AND capitulo=? AND versiculo=? " +
        "ORDER BY posicao",
        [corpo.querySelector("[data-livro]").value,
         Number(corpo.querySelector("[data-cap]").value),
         Number(corpo.querySelector("[data-ver]").value)]);
      resultado.innerHTML = palavras.length
        ? palavras.map((p) => "<div class='hb-item'><b>" + esc(p.forma) +
            "</b><div class='hb-meta'>" + esc([p.transliteracao, p.gloss_pt,
              p.classe_pt, p.lemma, p.strong && "Strong " + p.strong]
              .filter(Boolean).join(" · ")) + "</div></div>").join("")
        : "<p class='hb-meta'>Versículo não encontrado neste módulo.</p>";
    };
  }

  function renderMapas(corpo, db) {
    corpo.innerHTML =
      "<input class='hb-busca' type='search' placeholder='Buscar lugar' " +
      "aria-label='Buscar lugar'><div class='hb-resultado'></div>";
    const resultado = corpo.querySelector(".hb-resultado");
    function desenhar(q) {
      const lugares = linhas(db,
        "SELECT nome_pt, nome_en, nome_atual_pt, pais_pt, total_versiculos, " +
        "confianca_rotulo FROM lugares WHERE nome_pt LIKE ? OR nome_en LIKE ? " +
        "ORDER BY total_versiculos DESC LIMIT 100",
        ["%" + q + "%", "%" + q + "%"]);
      resultado.innerHTML = lugares.map((l) =>
        "<div class='hb-item'><b>" + esc(l.nome_pt || l.nome_en) + "</b>" +
        "<div class='hb-meta'>" + esc([l.nome_atual_pt && "hoje: " +
          l.nome_atual_pt, l.pais_pt,
          l.total_versiculos && l.total_versiculos + " versículos",
          l.confianca_rotulo && "identificação: " + l.confianca_rotulo]
          .filter(Boolean).join(" · ")) + "</div></div>").join("") ||
        "<p class='hb-meta'>Nada encontrado.</p>";
    }
    let timer = null;
    corpo.querySelector(".hb-busca").addEventListener("input", (e) => {
      clearTimeout(timer);
      timer = setTimeout(() => desenhar(e.target.value.trim()), 300);
    });
    desenhar("");
  }

  function renderReferencias(corpo, db) {
    corpo.innerHTML =
      "<div class='hb-linha'><select class='hb-sel' data-livro aria-label='Livro'>" +
      LIVROS66.map((c) => "<option>" + c + "</option>").join("") +
      "</select><input class='hb-sel' data-cap type='number' min='1' value='1' " +
      "style='width:80px' aria-label='Capítulo'>" +
      "<input class='hb-sel' data-ver type='number' min='1' value='1' " +
      "style='width:80px' aria-label='Versículo'>" +
      "<button class='hb-acao' data-buscar>Ver referências</button></div>" +
      "<div class='hb-resultado'></div>";
    const resultado = corpo.querySelector(".hb-resultado");
    corpo.querySelector("[data-buscar]").onclick = () => {
      const refs = linhas(db,
        "SELECT para_livro, para_capitulo, para_versiculo, " +
        "para_fim_versiculo, votos FROM referencias_cruzadas " +
        "WHERE de_livro=? AND de_capitulo=? AND de_versiculo=? " +
        "ORDER BY votos DESC LIMIT 100",
        [corpo.querySelector("[data-livro]").value,
         Number(corpo.querySelector("[data-cap]").value),
         Number(corpo.querySelector("[data-ver]").value)]);
      resultado.innerHTML = refs.length
        ? refs.map((r) => "<span class='hb-chip'>" + esc(r.para_livro + " " +
            r.para_capitulo + ":" + r.para_versiculo +
            (r.para_fim_versiculo && r.para_fim_versiculo !== r.para_versiculo
              ? "-" + r.para_fim_versiculo : "")) + "</span>").join("")
        : "<p class='hb-meta'>Sem referências para este versículo.</p>";
    };
  }

  // ---------- tela: Vídeos licenciados ----------
  function supabaseBase() {
    const s = cfg.supabase || {};
    return s.url && s.anonKey
      ? { url: s.url.replace(/\/$/, ""), anon: s.anonKey } : null;
  }
  async function buscarVideos(query) {
    const base = supabaseBase();
    if (!base) return null;
    const r = await fetch(base.url + "/functions/v1/videos" + (query || ""), {
      headers: { apikey: base.anon, Authorization: "Bearer " + base.anon },
    });
    if (!r.ok) return null;
    return r.json();
  }
  const duracao = (seg) => !seg ? "" :
    Math.floor(seg / 60) + ":" + String(seg % 60).padStart(2, "0");

  async function renderVideos(raiz) {
    estilos();
    raiz.innerHTML = "<p class='hb-meta'>Carregando vídeos…</p>";
    const dados = await buscarVideos("").catch(() => null);
    if (!dados || !dados.prateleiras || !dados.prateleiras.length) {
      raiz.innerHTML = "<p>Em breve.</p>";
      return;
    }
    raiz.innerHTML = dados.prateleiras.map((p) =>
      "<h3>" + esc(p.titulo) + "</h3><div class='hb-prateleira'>" +
      p.videos.map((v) =>
        "<button class='hb-video' data-video='" + esc(v.id) + "'>" +
        (v.capa ? "<img loading='lazy' src='" + esc(v.capa) + "' alt=''>" : "") +
        "<span><b>" + esc(v.titulo) + "</b><br><small class='hb-meta'>" +
        esc([duracao(v.duracao_seg), (v.passage_ids || []).join(" · ")]
          .filter(Boolean).join(" · ")) + "</small></span></button>").join("") +
      "</div>").join("");
    const porId = new Map(dados.videos.map((v) => [v.id, v]));
    raiz.querySelectorAll("[data-video]").forEach((b) => {
      b.onclick = async () => {
        let video = porId.get(b.dataset.video);
        const original = b.innerHTML;
        b.disabled = true; b.innerHTML = "<span>Carregando…</span>";
        // Stream fresco na hora de tocar (o id da YouVersion muda por resposta).
        const fresco = await buscarVideos(
          "?id=" + encodeURIComponent(video.id)).catch(() => null);
        if (fresco && fresco.video) video = fresco.video;
        const palco = document.createElement("div");
        palco.className = "hb-video hb-player-box";
        b.replaceWith(palco);
        palco.innerHTML =
          "<video class='hb-player' controls playsinline" +
          (video.capa ? " poster='" + esc(video.capa) + "'" : "") +
          "></video><h3>" + esc(video.titulo) + "</h3>" +
          (video.descricao ? "<p>" + esc(video.descricao) + "</p>" : "") +
          (video.passage_ids || []).map((p) =>
            "<span class='hb-chip'>" + esc(p) + "</span>").join("");
        const player = palco.querySelector("video");
        const stream = video.stream_hls || video.preview;
        if (!stream) {
          palco.innerHTML += "<p class='hb-meta'>Stream indisponível.</p>";
          return;
        }
        if (player.canPlayType("application/vnd.apple.mpegurl")) {
          player.src = stream; // Safari/iPhone toca HLS nativo
        } else {
          // Chrome/Android: hls.js sob demanda (docs da YouVersion recomendam
          // hls.js mesmo quando o Chrome diz suportar HLS nativo).
          try {
            await carregarScript(await blobDoCDN(
              "https://cdn.jsdelivr.net/npm/hls.js@1.5.13/dist/hls.min.js"));
            if (window.Hls && window.Hls.isSupported()) {
              const hls = new window.Hls();
              hls.on(window.Hls.Events.ERROR, function (_e, data) {
                if (data && data.fatal) { hls.destroy(); player.src = video.preview || stream; }
              });
              hls.loadSource(stream);
              hls.attachMedia(player);
            } else {
              player.src = stream;
            }
          } catch {
            player.src = stream;
          }
        }
        player.play().catch(() => {});
      };
    });
  }

  // ---------- integração com a grade do Estudo (sem mexer em estudo.js) ----------
  function assumirCards() {
    const aba = document.getElementById("aba-estudo");
    if (!aba || aba.dataset.hbObservando) return;
    aba.dataset.hbObservando = "1";
    const ligar = () => {
      aba.querySelectorAll(".he-card:not([data-hb])").forEach((card) => {
        const titulo = (card.querySelector("b") || {}).textContent || "";
        if (titulo !== "Biblioteca" && titulo !== "Vídeos") return;
        card.dataset.hb = titulo;
        card.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          const voltar = () => {
            if (window.HagahEstudo) window.HagahEstudo.render(aba, {});
          };
          aba.innerHTML = "<button class='hb-voltar'>← Voltar</button>" +
            "<h3>" + esc(titulo) + "</h3><div class='hb-corpo'></div>";
          estilos();
          aba.querySelector(".hb-voltar").onclick = voltar;
          const corpo = aba.querySelector(".hb-corpo");
          if (titulo === "Biblioteca") renderBiblioteca(corpo, voltar);
          else renderVideos(corpo);
          window.scrollTo(0, 0);
        }, true);
      });
    };
    new MutationObserver(ligar).observe(aba, { childList: true, subtree: true });
    ligar();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", assumirCards);
  } else {
    assumirCards();
  }

  window.HagahBiblioteca = {
    render: renderBiblioteca,
    renderVideos,
    catalogo,
    baixar,
    apagar,
    baixados,
  };
})();
