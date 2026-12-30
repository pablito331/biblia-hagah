// Bíblia Hagah PWA — leitura completa BLIVRE+ONBV, Início, Planos, Perfil.
// Dados reais em dados/ (exportados do banco); módulos extras via catálogo/Drive.
// Sem mock: o que não está disponível some ou fica "Em breve.".
const $ = (s, el = document) => el.querySelector(s);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const guarda = {
  get(k, padrao) { try { const v = localStorage.getItem("hagah_" + k); return v ? JSON.parse(v) : padrao; } catch { return padrao; } },
  set(k, v) { try { localStorage.setItem("hagah_" + k, JSON.stringify(v)); } catch {} },
};
const hojeISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
// Login social além do Google: botão só aparece quando o provedor estiver
// ligado de verdade no Supabase. Facebook aguarda o app da Meta (ID/chave
// no painel); Instagram não tem provedor no Supabase. Ao ligar, trocar a
// flag para true — o fluxo abaixo já está pronto.
const LOGIN_FACEBOOK_ATIVO = false;
const LOGIN_INSTAGRAM_ATIVO = false;

let LIVROS = [];
const cacheLivro = {};
async function livros() {
  if (!LIVROS.length) LIVROS = await (await fetch("dados/livros.json")).json();
  return LIVROS;
}
async function livroDados(traducao, codigo) {
  const chave = traducao + "/" + codigo;
  if (!cacheLivro[chave]) cacheLivro[chave] = await (await fetch(`dados/${traducao}/${codigo}.json`)).json();
  return cacheLivro[chave]; // {capitulos:[[versos...],...]}
}
const nomeLivro = (cod) => (LIVROS.find((l) => l.codigo === cod) || {}).nome || cod;
async function textoVersiculo(traducao, cod, cap, ver) {
  const d = await livroDados(traducao, cod);
  return ((d.capitulos[cap - 1] || [])[ver - 1]) || "";
}
async function textoIntervalo(traducao, cod, cap, ini, fim) {
  const d = await livroDados(traducao, cod);
  const versos = d.capitulos[cap - 1] || [];
  const a = Math.max(1, ini || 1), b = Math.min(versos.length, fim || a);
  return b >= a ? versos.slice(a - 1, b).join(" ") : "";
}
// A Edge Function devolve a referência como passage_id ("JHN.3.16");
// na tela vai o nome em português.
function referenciaPT(ref) {
  const m = String(ref || "").match(/^([1-3]?[A-Z]{2,3})\.(\d+)\.(\d+)(?:-(\d+))?$/);
  if (!m) return String(ref || "");
  return `${nomeLivro(m[1])} ${m[2]}:${m[3]}${m[4] ? "-" + m[4] : ""}`;
}

// ---------- abas ----------
const ABAS = [
  ["inicio", "🏠", "Início"], ["biblia", "📖", "Bíblia"], ["planos", "🗓️", "Planos"],
  ["estudo", "🔎", "Estudo"], ["comunidade", "🤝", "Comunidade"], ["igrejas", "⛪", "Igrejas"],
];
let abaAtual = "inicio";
let mostrarAdmin = false;
async function atualizarAcessoAdmin(){const antes=mostrarAdmin;mostrarAdmin=!!(window.HagahAdmin&&await HagahAdmin.temAcesso().catch(()=>false));if(antes!==mostrarAdmin)montarAbas();}
// Foto/nome do Google: vêm do user_metadata da sessão Supabase e ficam
// só neste aparelho (localStorage da sessão) — nunca sobem pra nossa nuvem.
function fotoSegura(u) {
  try { const url = new URL(String(u || "")); return url.protocol === "https:" ? url.href : ""; }
  catch { return ""; }
}
function identidadeDaConta(u) {
  const metas = [u && u.user_metadata, ...(((u && u.identities) || []).map((i) => i && i.identity_data))].filter(Boolean);
  const pegar = (...chaves) => { for (const m of metas) for (const c of chaves) if (m[c]) return String(m[c]); return ""; };
  return { nome: pegar("full_name", "name"), foto: fotoSegura(pegar("avatar_url", "picture")) };
}
function salvarSessao(u, token, extras) {
  const id = identidadeDaConta(u || {});
  const antiga = guarda.get("sessao", null) || {};
  extras = extras || {};
  guarda.set("sessao", {
    id: (u && u.id) || antiga.id, email: (u && u.email) || antiga.email || "", token,
    nome: id.nome || antiga.nome || "", foto: id.foto || antiga.foto || "",
    refresh: extras.refresh || antiga.refresh || "",
    expiraEm: extras.expiraEm || antiga.expiraEm || 0,
  });
}
// Usuário do Auth ≠ linha em perfis: sem gatilho no banco, quem entra
// (Google ou email) precisa criar a própria linha, senão Comunidade e
// papéis não enxergam a pessoa. Só o id sobe — nome/foto ficam no aparelho.
let perfilGarantidoPara = "";
function garantirPerfil(u, token) {
  const cfg = (window.HAGAH_CONFIG || {}).supabase || {};
  if (!u || !u.id || !token || !cfg.url || !cfg.anonKey) return;
  if (perfilGarantidoPara === u.id) return;
  perfilGarantidoPara = u.id;
  fetch(cfg.url.replace(/\/$/, "") + "/rest/v1/perfis", {
    method: "POST",
    headers: { apikey: cfg.anonKey, Authorization: "Bearer " + token,
      "Content-Type": "application/json",
      Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify({ id: u.id }),
  }).catch(() => { perfilGarantidoPara = ""; });
}
function expiraEmDe(dados) {
  if (!dados) return 0;
  if (dados.expires_at) return Number(dados.expires_at) * 1000;
  if (dados.expires_in) return Date.now() + Number(dados.expires_in) * 1000;
  return 0;
}
function avatarPerfil(classe) {
  const sessao = guarda.get("sessao", null);
  const foto = sessao && fotoSegura(sessao.foto);
  return foto
    ? `<img class="foto-perfil ${classe || ""}" src="${esc(foto)}" alt="" referrerpolicy="no-referrer">`
    : `<span class="glifo">👤</span>`;
}
function ligarFallbackFoto(raiz) {
  (raiz || document).querySelectorAll("img.foto-perfil").forEach((img) => {
    img.onerror = () => { const s = document.createElement("span"); s.className = "glifo"; s.textContent = "👤"; img.replaceWith(s); };
  });
}
function atualizarBotaoPerfil() {
  const btn = $("#btn-perfil"); if (!btn) return;
  const sessao = guarda.get("sessao", null);
  btn.innerHTML = avatarPerfil("foto-topo");
  btn.setAttribute("aria-label", sessao && sessao.nome ? `Perfil de ${sessao.nome}` : "Perfil");
  ligarFallbackFoto(btn);
  if (window.HagahComunidade && HagahComunidade.atualizarBadgeNotificacoes)
    HagahComunidade.atualizarBadgeNotificacoes(true);
}
// Sessão antiga (antes desta correção) só tinha id/email/token: completa
// nome/foto buscando /auth/v1/user uma vez, sem precisar logar de novo.
let completandoSessao = null;
let sessaoJaTentada = "";
function completarSessao() {
  const sessao = guarda.get("sessao", null);
  const cfg = (window.HAGAH_CONFIG || {}).supabase || {};
  if (!sessao || !sessao.token || !cfg.url || !cfg.anonKey) return Promise.resolve(false);
  const vencendo = !sessao.expiraEm || sessao.expiraEm - Date.now() < 5 * 60 * 1000;
  const incompleta = !(sessao.foto && sessao.nome && sessao.id);
  if (!vencendo && !incompleta) return Promise.resolve(true);
  const chaveTentativa = sessao.token + "|" + (sessao.refresh || "");
  if (sessaoJaTentada === chaveTentativa) return Promise.resolve(false);
  if (!completandoSessao) {
    sessaoJaTentada = chaveTentativa;
    const base = cfg.url.replace(/\/$/, "");
    const cab = { apikey: cfg.anonKey, "Content-Type": "application/json" };
    const renovar = (vencendo && sessao.refresh)
      ? fetch(base + "/auth/v1/token?grant_type=refresh_token", {
          method: "POST", headers: cab, body: JSON.stringify({ refresh_token: sessao.refresh }) })
          .then(async (r) => {
            const d = await r.json().catch(() => ({}));
            if (!r.ok || !d.access_token) return null;
            salvarSessao(d.user || {}, d.access_token,
              { refresh: d.refresh_token || "", expiraEm: expiraEmDe(d) });
            return guarda.get("sessao", null);
          }).catch(() => null)
      : Promise.resolve(sessao);
    completandoSessao = renovar.then((atual) => {
      if (!atual || !atual.token) {
        // Refresh recusado: sessão morreu de verdade — limpa e mostra login.
        guarda.set("sessao", null);
        try { sessionStorage.setItem("hagah-login-erro", "Sua sessão expirou. Entre de novo."); } catch {}
        montarAbas(); atualizarBotaoPerfil(); atualizarAcessoAdmin();
        if (abaAtual === "perfil") renderPerfil();
        return false;
      }
      if (atual.foto && atual.nome && atual.id) {
        montarAbas(); atualizarBotaoPerfil(); atualizarAcessoAdmin();
        if (abaAtual === "perfil") renderPerfil();
        return true;
      }
      return fetch(base + "/auth/v1/user", {
        headers: { apikey: cfg.anonKey, Authorization: "Bearer " + atual.token } })
        .then(async (r) => {
          if (r.status === 401 && !atual.refresh) {
            guarda.set("sessao", null);
            try { sessionStorage.setItem("hagah-login-erro", "Sua sessão expirou. Entre de novo."); } catch {}
            montarAbas(); atualizarBotaoPerfil(); atualizarAcessoAdmin();
            if (abaAtual === "perfil") renderPerfil();
            return false;
          }
          const u = r.ok ? await r.json().catch(() => null) : null;
          if (!u || !u.id) return false;
          salvarSessao(u, atual.token);
          garantirPerfil(u, atual.token);
          montarAbas(); atualizarBotaoPerfil(); atualizarAcessoAdmin();
          if (abaAtual === "perfil") renderPerfil();
          return true;
        }).catch(() => false);
    }).finally(() => { completandoSessao = null; });
  }
  return completandoSessao;
}
let renderToken = 0;
function montarAbas() {
  const abasVisiveis = mostrarAdmin ? [...ABAS, ["admin", "🛡️", "Admin"]] : ABAS;
  // Com Admin são 7 abas no rodapé: a classe espreme fonte/ícone só nesse
  // caso, pra caber tudo na tela do celular sem cortar o Admin.
  $("#abas").classList.toggle("muitas-abas", mostrarAdmin);
  $("#abas").innerHTML = abasVisiveis.map(([id, g, n]) =>
    `<button data-aba="${id}" class="${id === abaAtual ? "ativo" : ""}"><span class="glifo">${g}</span><span class="rotulo">${n}</span></button>`).join("") +
    `<button data-aba="perfil" class="nav-perfil ${abaAtual === "perfil" ? "ativo" : ""}">${avatarPerfil()}<span class="nav-perfil-nome">${esc((guarda.get("sessao", null) || {}).nome || "Perfil")}</span></button>`;
  $("#abas").querySelectorAll("button").forEach((b) => b.onclick = () => abrirAba(b.dataset.aba));
  ligarFallbackFoto($("#abas"));
}
async function abrirAba(id) {
  if(abaAtual==="admin"&&id!=="admin"&&window.HagahAdmin)HagahAdmin.travar();
  abaAtual = id;
  const meuToken = ++renderToken;
  document.querySelectorAll(".aba").forEach((s) => s.hidden = s.id !== "aba-" + id);
  montarAbas();
  if (id === "inicio") renderInicio();
  if (id === "biblia") renderBiblia();
  if (id === "planos") renderPlanos();
  if (id === "estudo" && window.HagahEstudo) HagahEstudo.render($("#aba-estudo"), { abrirVersiculo });
  // Completa nome/foto da sessão antes da Comunidade: sessão antiga sem
  // foto fazia o avatar do próprio comentário cair nas iniciais.
  if ((id === "comunidade" || id === "igrejas") && meuToken === renderToken) {
    await completarSessao();
    if (meuToken !== renderToken) return;
  }
  if (id === "comunidade" && window.HagahComunidade) HagahComunidade.render($("#aba-comunidade"));
  if (id === "igrejas" && window.HagahComunidade) HagahComunidade.renderIgrejas($("#aba-igrejas"));
  if (id === "admin" && window.HagahAdmin) HagahAdmin.render($("#aba-admin"));
  if (id === "perfil") renderPerfil();
  window.scrollTo(0, 0);
}
$("#btn-perfil").onclick = () => abrirAba("perfil");
const btnNotif=$("#btn-notificacoes"); if(btnNotif)btnNotif.onclick=()=>{if(window.HagahComunidade&&HagahComunidade.abrirNotificacoes)HagahComunidade.abrirNotificacoes(()=>abrirAba("perfil"));};
$("#btn-igrejas").onclick = () => abrirAba("igrejas");

// ---------- sequência / continuar / medalhas ----------
function registrarDia() {
  const dias = guarda.get("dias", []);
  const h = hojeISO();
  if (!dias.includes(h)) { dias.push(h); guarda.set("dias", dias.slice(-400)); }
  let seq = 0; const d = new Date(h + "T12:00:00");
  while (dias.includes(d.toLocaleDateString("sv-SE"))) { seq++; d.setDate(d.getDate() - 1); }
  return { seq, total: dias.length };
}

// ---------- Início (ordem do Space) ----------
async function devocionalDeHoje() {
  const agora = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
  const mm = String(agora.getMonth() + 1).padStart(2, "0");
  try {
    const mes = await (await fetch(`dados/devocionais/${mm}.json`)).json();
    const dia = agora.getDate();
    const sp = (mes.spurgeon || []).filter((d) => d.dia === dia);
    const dl = (mes.daily_light || []).filter((d) => d.dia === dia);
    return {
      manha: sp.find((d) => d.periodo === "manha"), noite: sp.find((d) => d.periodo === "noite"),
      luzManha: dl.find((d) => d.periodo === "manha"), luzNoite: dl.find((d) => d.periodo === "noite"),
      dataLonga: agora.toLocaleDateString("pt-BR", { day: "numeric", month: "long" }),
      hora: agora.getHours(),
    };
  } catch { return null; }
}
async function renderInicio(periodoManual) {
  const meuToken = renderToken;
  const el = $("#aba-inicio");
  await livros().catch(() => {});
  const { seq, total } = registrarDia();
  const dias = guarda.get("dias", []);
  const cont = guarda.get("continuar", null);
  // semana seg..dom com os dias lidos marcados
  const hoje = new Date(hojeISO() + "T12:00:00");
  const segunda = new Date(hoje); segunda.setDate(hoje.getDate() - ((hoje.getDay() + 6) % 7));
  const letras = ["S", "T", "Q", "Q", "S", "S", "D"];
  const semana = letras.map((l, i) => {
    const d = new Date(segunda); d.setDate(segunda.getDate() + i);
    const iso = d.toLocaleDateString("sv-SE");
    const lido = dias.includes(iso), ehHoje = iso === hojeISO();
    return `<span class="dia-semana ${lido ? "lido" : ""} ${ehHoje ? "hoje" : ""}" title="${iso}"><small>${l}</small><i>${lido ? "✓" : d.getDate()}</i></span>`;
  }).join("");
  const marcos = [1, 2, 3, 7, 14, 30, 60, 90, 180, 365, 730];
  const ganhas = marcos.filter((n) => total >= n).length;
  const medalhas = marcos.map((n) =>
    `<span class="selo ${total >= n ? "" : "apagado"}">${total >= n ? "🏅" : "🔒"} ${n} ${n === 1 ? "dia" : "dias"}</span>`).join(" ");
  el.innerHTML = `
    <div class="card sequencia-card"><div class="sequencia-topo"><span class="sequencia-fogo">🔥</span>
      <div><strong>${seq} ${seq === 1 ? "dia" : "dias"} seguidos</strong><br><span class="muted">${total} ${total === 1 ? "dia lido" : "dias lidos"} no total</span></div></div>
      <div class="semana">${semana}</div>
      <p class="muted">Quebrou a sequência? Recomeça sem culpa.</p></div>
    ${cont ? `<div class="card"><h2>Continuar de onde parou</h2>
      <button id="continuar">${esc(nomeLivro(cont.livro))} ${cont.capitulo} · ${esc(cont.traducao.toUpperCase())}</button></div>` : ""}
    <div class="card"><h2>🏅 Medalhas · ${ganhas} de ${marcos.length}</h2><p>${medalhas}</p></div>
    <div id="devocional"></div><div id="luz-diaria"></div><div id="avisos-inicio"></div><div id="meus-itens"></div>
    <div class="card"><details><summary><strong>Arquivo de devocionais</strong></summary>
      <div class="linha"><input type="date" id="arq-data" style="width:auto">
      <button class="secundario" id="arq-buscar">Abrir</button></div>
      <div id="arq-resultado"></div></details></div>`;
  if (cont) $("#continuar").onclick = () => abrirVersiculo(cont.livro, cont.capitulo, cont.versiculo || 1, cont.traducao);
  // Arquivo recolhido: Manhã e Noite do dia escolhido + Luz Diária.
  // Ligado já, sem esperar o Supabase.
  $("#arq-buscar").onclick = async () => {
    const data = $("#arq-data").value; if (!data) return;
    const [, mm, dd] = data.split("-");
    const alvo = $("#arq-resultado");
    try {
      const mes = await (await fetch(`dados/devocionais/${mm}.json`)).json();
      const blocos = [];
      for (const per of ["manha", "noite"]) {
        const m = (mes.spurgeon || []).find((d) => d.dia === Number(dd) && d.periodo === per);
        if (m) blocos.push(`<p><strong>Charles Spurgeon</strong> · ${per === "manha" ? "Manhã" : "Noite"} · ${esc(m.referencia || "")}</p>
          <p>${esc(m.texto || "").replace(/\n+/g, "</p><p>")}</p>
          <span class="selo">${esc(m.marcador_traducao || "Tradução por IA — sem revisão humana")}</span>`);
        const l = (mes.daily_light || []).find((d) => d.dia === Number(dd) && d.periodo === per);
        if (l && (l.referencias || []).length) blocos.push(
          `<p><strong>Luz Diária</strong> · ${per === "manha" ? "Manhã" : "Noite"}</p>
           <p class="muted">${l.referencias.map((r) => esc(r.referencia)).join(" · ")}</p>`);
      }
      alvo.innerHTML = blocos.length ? blocos.join("") : "<p>Em breve.</p>";
    } catch { alvo.innerHTML = "<p>Em breve.</p>"; }
  };
  const dev = await devocionalDeHoje();
  if (meuToken !== renderToken || abaAtual !== "inicio") return;
  const periodo = periodoManual || (dev && dev.hora >= 18 ? "noite" : "manha");
  const rotulo = periodo === "manha" ? "Manhã" : "Noite";
  const sp = dev && (periodo === "manha" ? dev.manha : dev.noite);
  const luz = dev && (periodo === "manha" ? dev.luzManha : dev.luzNoite);
  const base = sp ? await textoIntervalo("blivre", sp.livro, sp.capitulo,
    sp.versiculo_inicio || 1, sp.versiculo_fim || sp.versiculo_inicio || 1).catch(() => "") : "";
  if (meuToken !== renderToken || abaAtual !== "inicio") return;
  const chips = `<div class="linha">
    <button class="secundario ${periodo === "manha" ? "ativo" : ""}" id="per-manha">Manhã</button>
    <button class="secundario ${periodo === "noite" ? "ativo" : ""}" id="per-noite">Noite</button></div>`;
  // Início é só o devocional nosso (Spurgeon/Luz Diária). O versículo do
  // dia da YouVersion vive só na Comunidade (decisão do Pablo, 29/12/2026).
  // Palavra e devocional em cartões separados (decisão do Pablo, 29/12/2026):
  // cartão próprio da palavra acima, cartão do devocional recolhido abaixo;
  // trocar Manhã/Noite troca palavra + texto juntos.
  if (sp) {
    $("#devocional").innerHTML = `
      <div class="card"><h2>Palavra da ${periodo === "manha" ? "manhã" : "noite"}</h2>${chips}
        ${base ? `<p class="leitura">${esc(base)}</p><p class="muted">${esc(sp.referencia || "")} · BLIVRE</p>` : ""}
        <div class="linha"><button class="secundario" id="dev-capitulo">Ler o capítulo</button>
        <button class="secundario" id="palavra-compartilhar">Compartilhar</button></div></div>
      <div class="card"><h2>Devocional da ${periodo === "manha" ? "manhã" : "noite"}</h2>
        <p><strong>Charles Spurgeon</strong> · Manhã e Noite · ${esc(dev.dataLonga)} · ${rotulo}</p>
        <span class="selo">${esc(sp.marcador_traducao || "Tradução por IA — sem revisão humana")}</span>
        <div class="linha"><button class="secundario" id="dev-abrir">Ler o devocional</button>
        <button class="secundario" id="dev-compartilhar">Compartilhar</button>
        <button class="secundario" id="dev-combo">Palavra + devocional</button></div>
        <div id="dev-texto" hidden>
          <p>${esc(sp.texto || "").replace(/\n+/g, "</p><p>")}</p>
          <p class="muted">${esc(sp.autor || "Charles Haddon Spurgeon")} · ${esc(sp.obra || "Morning and Evening (Manhã e Noite)")}</p>
        </div></div>`;
    const dadosDev = { titulo: sp.titulo, texto: sp.texto, autor: sp.autor || "Charles Haddon Spurgeon",
      selo: sp.marcador_traducao || "Tradução por IA — sem revisão humana", referencia: sp.referencia };
    $("#per-manha").onclick = () => renderInicio("manha");
    $("#per-noite").onclick = () => renderInicio("noite");
    $("#dev-capitulo").onclick = () => abrirVersiculo(sp.livro, sp.capitulo, sp.versiculo_inicio || 1, "blivre");
    $("#palavra-compartilhar").onclick = () => HagahCompartilhar.versiculo(base, sp.referencia || "", "", "Palavra da " + (periodo === "manha" ? "manhã" : "noite"));
    $("#dev-compartilhar").onclick = () => HagahCompartilhar.devocional(dadosDev);
    $("#dev-combo").onclick = () => HagahCompartilhar.combo(Object.assign({ versiculo: base }, dadosDev));
    $("#dev-abrir").onclick = (e) => {
      const t = $("#dev-texto"); t.hidden = !t.hidden;
      e.target.textContent = t.hidden ? "Ler o devocional" : "Fechar";
    };
  }
  // Luz Diária: versículos encadeados, recolhida
  if (luz && (luz.referencias || []).length) {
    $("#luz-diaria").innerHTML = `<div class="card"><h2>Luz Diária · ${rotulo}</h2>
      <p class="muted">Família Bagster · Daily Light on the Daily Path</p>
      <button class="secundario" id="luz-abrir">Versículos encadeados (${luz.referencias.length})</button>
      <div id="luz-texto" hidden></div></div>`;
    $("#luz-abrir").onclick = async (e) => {
      const t = $("#luz-texto");
      if (!t.innerHTML) {
        const partes = [];
        for (const r of luz.referencias) {
          const txt = await textoIntervalo("blivre", r.livro, r.capitulo,
            r.versiculo_inicio || 1, r.versiculo_fim || r.versiculo_inicio || 1).catch(() => "");
          // Referência fora do cânon nos dados (ex.: "João 2:28-29") não
          // mostra linha vazia: fica só a referência, sem inventar texto.
          partes.push(txt
            ? `<p class="leitura">${esc(txt)}</p><p class="muted">${esc(r.referencia)} · BLIVRE</p>`
            : `<p class="muted">${esc(r.referencia)} · BLIVRE</p>`);
        }
        t.innerHTML = partes.join("");
      }
      t.hidden = !t.hidden;
      e.target.textContent = t.hidden ? `Versículos encadeados (${luz.referencias.length})` : "Fechar";
    };
  }
  // Favoritos, marcações e anotações (guardados neste aparelho)
  (() => {
    const marc = guarda.get("marcacoes", {}), notas = guarda.get("notas", {});
    const chaves = [...new Set([...Object.keys(marc), ...Object.keys(notas)])]
      .filter((k) => (marc[k] && (marc[k].favorito || marc[k].cor)) || notas[k]);
    const caixa = $("#meus-itens"); if (!caixa || !chaves.length) return;
    caixa.innerHTML = `<div class="card"><h2>⭐ Favoritos e anotações</h2>` +
      chaves.slice(0, 30).map((k) => {
        const [cod, cap, ver] = k.split(".");
        return `<div class="resultado" data-k="${k}"><strong>${marc[k] && marc[k].favorito ? "★ " : ""}${esc(nomeLivro(cod))} ${cap}:${ver}</strong>` +
          (notas[k] ? `<br><span class="muted">📝 ${esc(notas[k])}</span>` : "") + `</div>`;
      }).join("") + `</div>`;
    caixa.querySelectorAll(".resultado").forEach((r) => r.onclick = () => {
      const [cod, cap, ver] = r.dataset.k.split(".");
      abrirVersiculo(cod, Number(cap), Number(ver), "blivre");
    });
  })();
  // Avisos do Supabase (não trava o resto)
  if (window.HagahSupabase && HagahSupabase.ativo) {
    const avisos = await HagahSupabase.avisos().catch(() => null);
    if (meuToken !== renderToken || abaAtual !== "inicio") return;
    const vigentes = (avisos || []).filter((a) => !a.valido_ate || a.valido_ate >= hojeISO());
    if (vigentes.length) $("#avisos-inicio").innerHTML = vigentes.map((a) =>
      `<div class="card"><h2>${a.convite ? "✉️ " : "📣 "}${esc(a.titulo)}</h2><p>${esc(a.texto)}</p></div>`).join("");
  }
}
function compartilhar(texto) {
  const movel = (navigator.userAgentData && navigator.userAgentData.mobile) ||
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
  if (movel && navigator.share) navigator.share({ text: texto }).catch(() => {});
  else navigator.clipboard && navigator.clipboard.writeText(texto);
}

// ---------- Bíblia (leitura) ----------
const leitura = Object.assign({ traducao: "blivre", livro: "GEN", capitulo: 1, versiculo: 0, comparar: "" },
  guarda.get("leitura", {}));
async function renderBiblia() {
  const el = $("#aba-biblia");
  const meuToken = renderToken;
  await livros();
  // Estado salvo pode vir de versão antiga: valida antes de buscar arquivo.
  if (!LIVROS.some((l) => l.codigo === leitura.livro)) leitura.livro = "GEN";
  if (!["blivre", "onbv"].includes(leitura.traducao)) leitura.traducao = "blivre";
  if (!["", "blivre", "onbv"].includes(leitura.comparar)) leitura.comparar = "";
  const livro = LIVROS.find((l) => l.codigo === leitura.livro) || LIVROS[0];
  const dados = await livroDados(leitura.traducao, leitura.livro);
  if (meuToken !== renderToken || abaAtual !== "biblia") return;
  const caps = dados.capitulos.length;
  leitura.capitulo = Math.min(Math.max(1, leitura.capitulo || 1), caps);
  const versos = dados.capitulos[leitura.capitulo - 1] || [];
  if (leitura.versiculo > versos.length) leitura.versiculo = 0;
  let versosComp = null;
  if (leitura.comparar && leitura.comparar !== leitura.traducao) {
    const dc = await livroDados(leitura.comparar, leitura.livro).catch(() => null);
    versosComp = dc ? (dc.capitulos[leitura.capitulo - 1] || []) : null;
  }
  const marcacoes = guarda.get("marcacoes", {});
  const htmlVersos = (lista, trad) => lista.map((t, i) => {
    const chave = `${leitura.livro}.${leitura.capitulo}.${i + 1}`;
    const cor = marcacoes[chave] && marcacoes[chave].cor;
    return `<span class="vers ${leitura.versiculo === i + 1 ? "destacado" : ""}" data-ver="${i + 1}" data-trad="${trad}" ${cor ? `data-cor="${cor}"` : ""}><sup>${i + 1}</sup>${esc(t)}</span> `;
  }).join("");
  el.innerHTML = `
    <div class="barra">
      <select id="sel-livro" aria-label="Livro">${LIVROS.map((l) =>
        `<option value="${l.codigo}" ${l.codigo === leitura.livro ? "selected" : ""}>${esc(l.nome)}</option>`).join("")}</select>
      <select id="sel-cap" aria-label="Capítulo">${Array.from({ length: caps }, (_, i) =>
        `<option ${i + 1 === leitura.capitulo ? "selected" : ""}>${i + 1}</option>`).join("")}</select>
      <select id="sel-ver" aria-label="Versículo"><option value="0">Todos</option>${versos.map((_, i) =>
        `<option value="${i + 1}" ${leitura.versiculo === i + 1 ? "selected" : ""}>${i + 1}</option>`).join("")}</select>
      <select id="sel-trad" aria-label="Tradução">
        <option value="blivre" ${leitura.traducao === "blivre" ? "selected" : ""}>BLIVRE</option>
        <option value="onbv" ${leitura.traducao === "onbv" ? "selected" : ""}>ONBV</option></select>
      <select id="sel-comp" aria-label="Comparar com">
        <option value="">Comparar…</option>
        <option value="blivre" ${leitura.comparar === "blivre" ? "selected" : ""}>BLIVRE</option>
        <option value="onbv" ${leitura.comparar === "onbv" ? "selected" : ""}>ONBV</option></select>
      <button class="secundario" id="cap-ant">‹</button>
      <button class="secundario" id="cap-prox">›</button>
    </div>
    <div class="card"><div class="linha"><input id="busca" type="search" placeholder="Buscar na Bíblia (sem acento serve)" style="flex:1">
      <button id="btn-busca">Buscar</button>
      <button class="secundario" id="limpar-busca" hidden>Limpar ✕</button></div><div id="resultados"></div></div>
    <div class="card"><div class="linha"><h2 style="flex:1">${esc(livro.nome)} ${leitura.capitulo}</h2>
      <button class="secundario" id="ouvir">🔊 Ouvir</button>
      <button class="secundario" id="ouvir-pausa" hidden>Pausar</button>
      <select id="ouvir-vel" aria-label="Velocidade"><option value="0.8">0,8×</option>
      <option value="1" selected>1×</option><option value="1.25">1,25×</option></select></div>
      ${versosComp ? `<div class="comparar"><div><p class="muted">${leitura.traducao.toUpperCase()}</p>
        <p class="leitura">${htmlVersos(versos, leitura.traducao)}</p></div>
        <div><p class="muted">${leitura.comparar.toUpperCase()}</p>
        <p class="leitura">${htmlVersos(versosComp, leitura.comparar)}</p></div></div>`
      : `<p class="leitura">${htmlVersos(versos, leitura.traducao)}</p>`}
      <div class="linha"><button class="secundario" id="cap-ant2">‹ Anterior</button><span class="espaco"></span>
      <button class="secundario" id="cap-prox2">Próximo ›</button></div></div>`;
  guarda.set("leitura", leitura);
  guarda.set("continuar", { livro: leitura.livro, capitulo: leitura.capitulo, versiculo: leitura.versiculo, traducao: leitura.traducao });
  const trocar = () => renderBiblia();
  $("#sel-livro").onchange = (e) => { leitura.livro = e.target.value; leitura.capitulo = 1; leitura.versiculo = 0; trocar(); };
  $("#sel-cap").onchange = (e) => { leitura.capitulo = Number(e.target.value); leitura.versiculo = 0; trocar(); };
  $("#sel-ver").onchange = (e) => { leitura.versiculo = Number(e.target.value); trocar(); rolarVersiculo(); };
  $("#sel-trad").onchange = (e) => { leitura.traducao = e.target.value; trocar(); };
  $("#sel-comp").onchange = (e) => { leitura.comparar = e.target.value; guarda.set("comparar", leitura.comparar); trocar(); };
  const passo = (d) => {
    const idx = LIVROS.findIndex((l) => l.codigo === leitura.livro);
    leitura.capitulo += d; leitura.versiculo = 0;
    if (leitura.capitulo < 1) {
      if (idx > 0) { leitura.livro = LIVROS[idx - 1].codigo; leitura.capitulo = 999; }
      else leitura.capitulo = 1; // Gênesis 1: anterior não sai do cânon
    }
    if (leitura.capitulo > caps) {
      if (idx < LIVROS.length - 1) { leitura.livro = LIVROS[idx + 1].codigo; leitura.capitulo = 1; }
      else leitura.capitulo = caps; // Apocalipse 22: próximo não sai do cânon
    }
    trocar();
  };
  $("#cap-ant").onclick = $("#cap-ant2").onclick = () => passo(-1);
  $("#cap-prox").onclick = $("#cap-prox2").onclick = () => passo(1);
  el.querySelectorAll(".vers").forEach((v) => v.onclick = () =>
    folhaVersiculo(leitura.livro, leitura.capitulo, Number(v.dataset.ver), v.dataset.trad));
  $("#btn-busca").onclick = buscar;
  // Limpar a pesquisa: some o texto e os resultados, volta só a leitura.
  const limparBusca = () => {
    $("#busca").value = "";
    $("#resultados").innerHTML = "";
    $("#limpar-busca").hidden = true;
    $("#busca").focus();
  };
  $("#limpar-busca").onclick = limparBusca;
  $("#busca").oninput = (e) => {
    $("#limpar-busca").hidden = !e.target.value;
    if (!e.target.value.trim()) $("#resultados").innerHTML = "";
  };
  $("#busca").onkeydown = (e) => {
    if (e.key === "Enter") buscar();
    if (e.key === "Escape") limparBusca();
  };
  // Áudio: voz do aparelho lendo o capítulo (tradução livre).
  const btnOuvir = $("#ouvir"), btnPausa = $("#ouvir-pausa");
  if (btnOuvir) btnOuvir.onclick = () => {
    if (!("speechSynthesis" in window)) { btnOuvir.textContent = "Sem voz neste aparelho"; return; }
    if (speechSynthesis.speaking && !speechSynthesis.paused) {
      speechSynthesis.cancel(); btnOuvir.textContent = "🔊 Ouvir"; btnPausa.hidden = true; return;
    }
    speechSynthesis.cancel();
    const fala = new SpeechSynthesisUtterance(
      `${livro.nome}, capítulo ${leitura.capitulo}. ` + versos.join(" "));
    fala.lang = "pt-BR"; fala.rate = Number($("#ouvir-vel").value || 1);
    const voz = speechSynthesis.getVoices().find((v) => /^pt/i.test(v.lang));
    if (voz) fala.voice = voz;
    fala.onend = () => { btnOuvir.textContent = "🔊 Ouvir"; btnPausa.hidden = true; };
    speechSynthesis.speak(fala);
    btnOuvir.textContent = "⏹ Parar"; btnPausa.hidden = false; btnPausa.textContent = "Pausar";
  };
  if (btnPausa) btnPausa.onclick = () => {
    if (speechSynthesis.paused) { speechSynthesis.resume(); btnPausa.textContent = "Pausar"; }
    else { speechSynthesis.pause(); btnPausa.textContent = "Continuar"; }
  };
  rolarVersiculo();
}
function rolarVersiculo() {
  if (!leitura.versiculo) return;
  const v = $(`.vers[data-ver="${leitura.versiculo}"]`);
  if (v) setTimeout(() => v.scrollIntoView({ block: "center", behavior: "smooth" }), 60);
}
async function abrirVersiculo(livro, capitulo, versiculo, traducao) {
  await livros();
  leitura.livro = livro; leitura.capitulo = capitulo; leitura.versiculo = versiculo || 0;
  if (traducao) leitura.traducao = traducao;
  abrirAba("biblia");
}
let indiceBusca = null;
async function buscar() {
  const termo = $("#busca").value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const caixa = $("#resultados");
  if (!termo) return;
  caixa.innerHTML = "<p class='muted'>Buscando…</p>";
  const btnLimpar = $("#limpar-busca"); if (btnLimpar) btnLimpar.hidden = false;
  if (!indiceBusca) indiceBusca = await (await fetch("dados/busca-blivre.json")).json();
  const itens = indiceBusca.versiculos || indiceBusca.itens || indiceBusca;
  const achados = [];
  for (const it of itens) {
    const norm = Array.isArray(it) ? it[3] : (it.n || it.texto_norm || "");
    if (norm && norm.includes(termo)) achados.push(it);
    if (achados.length >= 60) break;
  }
  const linhas = [];
  for (const it of achados) {
    let cod, cap, ver;
    if (Array.isArray(it)) { cod = LIVROS[it[0]].codigo; cap = it[1]; ver = it[2]; }
    else { [cod, cap, ver] = (it.r || it.ref).split("."); }
    const texto = await textoVersiculo("blivre", cod, Number(cap), Number(ver)).catch(() => "");
    linhas.push(`<div class="resultado" data-cod="${cod}" data-cap="${cap}" data-ver="${ver}">
      <strong>${esc(nomeLivro(cod))} ${cap}:${ver}</strong><br>${esc(texto)}</div>`);
  }
  caixa.innerHTML = linhas.length
    ? linhas.join("") + (achados.length >= 60
        ? "<p class='muted'>Mostrando os primeiros 60 — refine a busca.</p>" : "")
    : "<p>Nenhum versículo encontrado.</p>";
  caixa.querySelectorAll(".resultado").forEach((r) => r.onclick = () =>
    abrirVersiculo(r.dataset.cod, Number(r.dataset.cap), Number(r.dataset.ver), "blivre"));
}

// ---------- folha do versículo (compacta, sem teclado ao abrir) ----------
async function folhaVersiculo(cod, cap, ver, traducao) {
  const texto = await textoVersiculo(traducao, cod, cap, ver);
  const chave = `${cod}.${cap}.${ver}`;
  const marcacoes = guarda.get("marcacoes", {});
  const notas = guarda.get("notas", {});
  const m = marcacoes[chave] || {};
  const folha = $("#folha");
  folha.hidden = false;
  folha.innerHTML = `
    <div class="linha"><span class="ref">${esc(nomeLivro(cod))} ${cap}:${ver}</span>
      <span class="selo">${traducao.toUpperCase()}</span><span class="espaco"></span>
      <button class="icone" id="folha-fechar">✕</button></div>
    <p class="leitura">${esc(texto)}</p>
    <div class="linha">
      ${["amarelo", "verde", "azul", "rosa"].map((c) =>
        `<button class="cor" data-cor="${c}" style="background:${{ amarelo: "#ffeb78", verde: "#8cdc8c", azul: "#8cbeff", rosa: "#ffaac8" }[c]}" aria-label="Marcar ${c}"></button>`).join("")}
      <button class="chip" id="f-fav">${m.favorito ? "★ Favorito" : "☆ Favoritar"}</button>
      <button class="chip" id="f-anotar">Anotar</button>
      <button class="chip" id="f-copiar">Copiar</button>
      <button class="chip" id="f-compartilhar">Compartilhar</button>
      <button class="chip" id="f-original">Ver no Original</button>
      <button class="chip" id="f-imagem">🎨 Criar imagem</button>
    </div>
    <div id="f-nota" hidden><textarea id="f-nota-texto" rows="3" placeholder="Sua anotação (privada)">${esc(notas[chave] || "")}</textarea>
      <div class="linha"><button id="f-nota-salvar">Salvar anotação</button></div></div>
    ${notas[chave] ? `<p class="muted">📝 ${esc(notas[chave])}</p>` : ""}
    <div id="f-estudos">
      ${[["veja","👀 Veja também"],["utley","📚 Comentário — Bob Utley"],["notas","📝 Notas de tradução — Door43"],["perguntas","❓ Perguntas — Door43"],["pessoas","👥 Pessoas neste versículo"],["lugares","🗺️ Lugares neste versículo"],["concordancia","🔎 Concordância"],["original","א Original"],["video","▶ Vídeo relacionado"]].map(([id,t])=>`<details class="f-secao" data-secao="${id}"><summary>${t}</summary><div class="f-corpo"><p class="muted">Toque para carregar.</p></div></details>`).join("")}
    </div>`;
  $("#folha-fechar").onclick = () => folha.hidden = true;
  folha.querySelectorAll(".cor").forEach((b) => b.onclick = () => {
    marcacoes[chave] = Object.assign({}, m, { cor: m.cor === b.dataset.cor ? null : b.dataset.cor });
    guarda.set("marcacoes", marcacoes); folha.hidden = true; renderBiblia();
  });
  $("#f-fav").onclick = () => {
    marcacoes[chave] = Object.assign({}, m, { favorito: !m.favorito });
    guarda.set("marcacoes", marcacoes); folhaVersiculo(cod, cap, ver, traducao);
  };
  $("#f-anotar").onclick = () => { $("#f-nota").hidden = false; $("#f-nota-texto").focus(); };
  $("#f-nota-salvar").onclick = () => {
    notas[chave] = $("#f-nota-texto").value.trim();
    guarda.set("notas", notas); folhaVersiculo(cod, cap, ver, traducao);
  };
  $("#f-copiar").onclick = () => navigator.clipboard && navigator.clipboard.writeText(`${texto} — ${nomeLivro(cod)} ${cap}:${ver}`);
  $("#f-compartilhar").onclick = () => {
    const nota = notas[chave];
    const incluir = nota
      ? confirm("Incluir sua anotação neste compartilhamento?\n\n" + nota) : false;
    HagahCompartilhar.versiculo(texto, `${nomeLivro(cod)} ${cap}:${ver}`,
      incluir ? nota : "");
  };
  $("#f-imagem").onclick = () => criarImagem(texto, `${nomeLivro(cod)} ${cap}:${ver}`, () => folhaVersiculo(cod, cap, ver, traducao));
  carregarEstudosFolha(cod, cap, ver, texto);
  $("#f-original").onclick = () => {
    folha.hidden = true;
    abrirAba("estudo");
    if (window.HagahEstudo && HagahEstudo.abrirOriginal) HagahEstudo.abrirOriginal(cod, cap, ver);
  };
}


// Estudos dentro da folha rolável: cada seção carrega só ao abrir.
function carregarEstudosFolha(cod, cap, ver, texto) {
  const folha = $("#folha"); folha.scrollTop = 0;
  const cacheDados = {};
  const buscar = (url) => cacheDados[url] || (cacheDados[url] = fetch(url).then(r => r.ok ? r.json() : null).catch(() => null));
  const vazio = (c, t) => c.innerHTML = `<p class="muted">${esc(t || "Nada neste versículo.")}</p>`;
  const abrirRef = (c) => c.querySelectorAll("[data-ref]").forEach(b => b.onclick = () => {
    const [lc, lcap, lver] = b.dataset.ref.split("."); folhaVersiculo(lc, Number(lcap), Number(lver), "blivre");
  });
  folha.querySelectorAll(".f-secao").forEach(det => det.addEventListener("toggle", async () => {
    if (!det.open || det.dataset.carregado) return; det.dataset.carregado = "1";
    const corpo = det.querySelector(".f-corpo"); corpo.innerHTML = `<p class="muted">Carregando…</p>`;
    const id = det.dataset.secao;
    try {
      if (id === "concordancia") {
        const parar = new Set("para como mais muito sobre entre também quando onde porque pelo pela pelos pelas este esta esse essa isso aquilo foram seja sendo seus suas dele dela deles delas nosso nossa vosso vossa".split(" "));
        const palavras = [...new Set(String(texto).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9 ]/g," ").split(/\s+/).filter(w => w.length >= 4 && !parar.has(w)))].slice(0,18);
        corpo.innerHTML = `<div class="linha">${palavras.map(w=>`<button class="chip" data-palavra="${esc(w)}">${esc(w)}</button>`).join("")}</div><div id="f-conc-resultado"></div>`;
        corpo.querySelectorAll("[data-palavra]").forEach(b => b.onclick = async () => {
          const alvo = corpo.querySelector("#f-conc-resultado"); alvo.innerHTML = `<p class="muted">Buscando…</p>`;
          const indice = await buscar("dados/busca-blivre.json"); if (!indice) return vazio(alvo);
          const re = new RegExp("(^|[^a-z0-9])" + b.dataset.palavra + "([^a-z0-9]|$)");
          const achados = indice.versiculos.filter(v => re.test(v[3] || ""));
          alvo.innerHTML = `<p><strong>${achados.length}</strong> versículos com “${esc(b.dataset.palavra)}”</p>` +
            achados.slice(0,30).map(v=>{const lc=indice.livros[v[0]];return `<button class="chip" data-ref="${lc}.${v[1]}.${v[2]}">${esc(nomeLivro(lc))} ${v[1]}:${v[2]}</button>`}).join(" ");
          abrirRef(alvo);
        });
      } else if (id === "utley") {
        const indice = await buscar("dados/utley/indice.json");
        const livro = indice && indice.livros.find(l => l.codigo === cod);
        if (!livro) return vazio(corpo, "Utley ainda não tem comentário deste livro em português.");
        const dados = await buscar("dados/utley/" + livro.arquivo);
        const secoes = (dados.secoes || []).filter(s => Number(s.capitulo) === cap && (!s.versiculo_inicio || (ver >= s.versiculo_inicio && ver <= (s.versiculo_fim || s.versiculo_inicio))));
        if (!secoes.length) return vazio(corpo, "Sem seção do Utley para este versículo.");
        corpo.innerHTML = `<p class="muted">${esc(dados.marcador || "Fonte humana — Bob Utley")}</p>` + secoes.map(s=>`<details class="f-sub"><summary>${esc(s.titulo || (nomeLivro(cod)+" "+cap))}</summary>${String(s.texto||"").split(/\n{2,}/).map(p=>`<p>${esc(p)}</p>`).join("")}</details>`).join("");
      } else if (["veja","notas","perguntas","pessoas","lugares"].includes(id)) {
        const d = await buscar(`dados/versiculo/${cod}.json`); if (!d) return vazio(corpo);
        if (id === "veja") {
          const refs = (d.refs || {})[cap+":"+ver] || [];
          if (!refs.length) return vazio(corpo);
          corpo.innerHTML = `<p class="muted">Fonte humana — OpenBible.info</p><div class="linha">` + refs.map(r=>`<button class="chip" data-ref="${r[0]}.${r[1]}.${r[2]}">${esc(nomeLivro(r[0]))} ${r[1]}:${r[2]}${r[3]&&r[3]!==r[2]?"–"+r[3]:""}</button>`).join("") + `</div>`; abrirRef(corpo);
        } else if (id === "notas" || id === "perguntas") {
          const dentro = a => (a || []).filter(x => ver >= x[0] && ver <= (x[1] || x[0]));
          const itens = dentro((d[id] || {})[cap]);
          if (!itens.length) return vazio(corpo);
          corpo.innerHTML = itens.map(n=>`<div class="f-item"><strong>${esc(n[2])}</strong><p>${esc(n[3])}</p><p class="muted">${esc(n[4]||"")}</p></div>`).join("");
        } else if (id === "pessoas") {
          const mapaPessoas = await buscar(`dados/pessoas-versiculo/${cod}.json`); const ids = (mapaPessoas || {})[cap+":"+ver] || [];
          if (!ids.length) return vazio(corpo);
          const todas = await buscar("dados/pessoas.json"); if (!todas) return vazio(corpo);
          corpo.innerHTML = `<p class="muted">Fonte humana — Theographic (CC BY-SA 4.0); nomes e resumo em inglês na fonte.</p>` + ids.map(pid=>{const x=todas[pid];if(!x)return "";
            const linha=(r,v)=>v&&v.length?`<br><span class="muted">${r}:</span> ${esc(Array.isArray(v)?v.join(", "):v)}`:"";
            return `<details class="f-sub"><summary>${esc(x.nome)}${x.ambiguo?" (identificação incerta)":""}</summary>
              ${linha("Também chamado",x.tambem)}${linha("Ocupação",x.ocupacoes)}${linha("Família/tribo/grupo",x.grupo)}
              ${linha("Mãe",x.mae)}${linha("Pai",x.pai)}${linha("Cônjuge",x.conjuge)}${linha("Filhos",x.filhos)}${linha("Irmãos",x.irmaos)}
              ${linha("Nasceu em",x.nascimento)}${linha("Morreu em",x.morte)}
              ${x.resumo?`<p>${esc(x.resumo)}…</p>`:""}
              <p class="muted">Aparece em ${esc(x.total||"")} versículos. Outros:</p>
              <div class="linha">${(x.versiculos||[]).map(r=>`<button class="chip" data-ref="${r[0]}.${r[1]}.${r[2]}">${esc(nomeLivro(r[0]))} ${r[1]}:${r[2]}</button>`).join("")}</div></details>`}).join("");
          abrirRef(corpo);
        } else {
          const lugares = (d.lugares || {})[cap+":"+ver] || [];
          if (!lugares.length) return vazio(corpo);
          corpo.innerHTML = lugares.map(l=>`<div class="f-item"><strong>${esc(l[0])}</strong>${l[3]?` · ${esc(l[3])}`:""}${l[4]?`<br><span class="muted">${esc(l[4])}</span>`:""}
            ${isFinite(l[1])&&isFinite(l[2])?`<iframe class="f-mapa" loading="lazy" title="Mapa de ${esc(l[0])}" src="https://www.openstreetmap.org/export/embed.html?bbox=${l[2]-0.08}%2C${l[1]-0.05}%2C${l[2]+0.08}%2C${l[1]+0.05}&layer=mapnik&marker=${l[1]}%2C${l[2]}"></iframe><p class="muted">© OpenStreetMap contributors</p>`:""}
            <p class="muted">${esc(l[5]||"")}</p></div>`).join("");
        }
      } else if (id === "original") {
        const d = await buscar(`dados/original/${cod}.json`);
        const palavras = d && d.versiculos && d.versiculos[cap+":"+ver];
        if (!palavras || !palavras.length) return vazio(corpo);
        const at = LIVROS.findIndex(l=>l.codigo===cod) < 39;
        corpo.innerHTML = `<div class="palavras ${at?"rtl":""}">` + palavras.map(p=>`<div class="palavra"><span class="orig">${esc(p[0])}</span><br><span class="trans">${esc(p[1]||"")}</span><br><span class="gloss">${esc(p[2]||"")}</span><br><span class="muted">${esc(p[3]||"")}${p[4]?" · "+esc(p[4]):""}</span></div>`).join("") + `</div><p class="muted">Fonte humana — STEPBible (CC BY 4.0)</p>`;
      } else if (id === "video") {
        corpo.innerHTML = `<button class="secundario" id="f-video-buscar">▶ Buscar vídeo relacionado</button><div id="f-video-area"></div>`;
        corpo.querySelector("#f-video-buscar").onclick = async (e) => {
          e.target.disabled = true; const area = corpo.querySelector("#f-video-area"); area.innerHTML = `<p class="muted">Buscando…</p>`;
          const cfg = (window.HAGAH_CONFIG || {}).supabase || {};
          if (!cfg.url || !cfg.anonKey) return vazio(area, "Em breve.");
          const r = await fetch(cfg.url.replace(/\/$/,"") + "/functions/v1/videos", {headers:{apikey:cfg.anonKey,Authorization:"Bearer "+cfg.anonKey}}).catch(()=>null);
          const dados = r && r.ok ? await r.json().catch(()=>null) : null;
          const videos = (dados && dados.videos) || [];
          const alvo = `${cod}.${cap}.${ver}`, capAlvo = `${cod}.${cap}`;
          const v = videos.find(x=>(x.passage_ids||[]).includes(alvo)) || videos.find(x=>(x.passage_ids||[]).some(p=>String(p).startsWith(capAlvo))) || videos.find(x=>String(x.titulo||"").toLowerCase().includes(nomeLivro(cod).toLowerCase()));
          if (!v) return vazio(area, "Nenhum vídeo relacionado encontrado.");
          area.innerHTML = `<div class="f-item">${v.capa?`<img class="capa" loading="lazy" src="${esc(v.capa)}" alt="">`:""}<strong>${esc(v.titulo)}</strong><p class="muted">Vídeo relacionado · YouVersion</p><button id="f-video-assistir">▶ Assistir</button><div id="f-video-player"></div></div>`;
          area.querySelector("#f-video-assistir").onclick = async () => {
            const frescoR = await fetch(cfg.url.replace(/\/$/,"") + "/functions/v1/videos?id=" + encodeURIComponent(v.id), {headers:{apikey:cfg.anonKey,Authorization:"Bearer "+cfg.anonKey}}).catch(()=>null);
            const fresco = frescoR && frescoR.ok ? await frescoR.json().catch(()=>null) : null;
            const video = (fresco && fresco.video) || v, stream = video.stream_hls || video.preview;
            const playerArea = area.querySelector("#f-video-player");
            playerArea.innerHTML = stream ? `<video class="f-video" controls playsinline ${video.capa?`poster="${esc(video.capa)}"`:""} src="${esc(stream)}"></video>` : `<p class="muted">Stream indisponível.</p>`;
            const player = playerArea.querySelector("video"); if (player) player.play().catch(()=>{});
          };
        };
      }
    } catch (e) { vazio(corpo, "Não foi possível carregar agora."); }
  }));
}

// Criar imagem: paisagens livres, foto própria, degradês, fontes,
// véu/sombra, formatos, tamanho e texto/referência arrastáveis.
function criarImagem(texto, referencia, voltar) {
  const folha = $("#folha"); folha.hidden = false; folha.scrollTop = 0;
  const versiculo = String(texto || "").trim(), ref = String(referencia || "").trim();
  const fundos = [["Verde","#2e3d1e","#556b2f"],["Noite","#101828","#344054"],["Aurora","#7c2d12","#f59e0b"],["Céu","#0c4a6e","#38bdf8"],["Vinho","#4c0519","#9f1239"],["Areia","#fef3c7","#fde68a"]];
  const fontes = [["Clássica","Georgia,'Times New Roman',serif"],["Moderna","system-ui,Arial,sans-serif"],["Manuscrita","'Segoe Script','Comic Sans MS',cursive"],["Forte","Impact,'Arial Black',sans-serif"]];
  const formatos = [["Feed 4:5",1080,1350,"4/5"],["Story 9:16",1080,1920,"9/16"],["Quadrado",1080,1080,"1/1"]];
  folha.innerHTML = `<div class="linha img-cabeca"><button class="secundario" id="img-voltar">← Voltar</button>
    <span class="ref">🎨 Criar imagem</span><span class="espaco"></span><button class="icone" id="img-fechar" aria-label="Fechar">✕</button></div>
    <div id="img-previa" role="img" aria-label="${esc(versiculo)} — ${esc(ref)}">
      <div class="img-veu"></div><div class="img-texto" title="Arraste para reposicionar">“${esc(versiculo)}”</div>
      <div class="img-ref" title="Arraste para reposicionar">${esc(ref)}</div>
      <div class="img-rodape"><span class="img-credito"></span><span class="img-assinatura">הגה · Bíblia Hagah</span></div></div>
    <p class="muted img-dica">Arraste o versículo e a referência para onde quiser.</p>
    <div class="img-galeria" id="img-galeria"><span class="muted">Carregando paisagens…</span></div>
    <div class="linha img-opcoes"><label class="chip img-foto-propria">📷 Minha foto<input id="img-arquivo" type="file" accept="image/*" hidden></label>
    ${fundos.map(([n],i)=>`<button class="chip" data-fundo="${i}">${n}</button>`).join("")}</div>
    <div class="linha img-opcoes">${fontes.map(([n],i)=>`<button class="chip${i===0?" ativo":""}" data-fonte="${i}">${n}</button>`).join("")}
    ${formatos.map(([n],i)=>`<button class="chip${i===0?" ativo":""}" data-formato="${i}">${n}</button>`).join("")}</div>
    <div class="img-controles">
      <label>Tamanho da fonte <input id="img-tamanho" type="range" min="70" max="150" value="100"></label>
      <label>Véu <input id="img-veu" type="range" min="0" max="75" value="35"></label>
      <label>Sombra <input id="img-sombra" type="range" min="0" max="100" value="55"></label>
    </div>
    <div class="linha"><button id="img-compartilhar">Compartilhar</button><button class="secundario" id="img-baixar">Baixar</button><button class="secundario" id="img-graca">Enviar para Graça de hoje</button></div><p class="muted" id="img-estado"></p>`;
  let fundo=0,fonte=0,formato=0,imagem=null,credito="",escala=1,veu=.35,sombra=.55;
  const posTexto={x:50,y:44},posRef={x:50,y:72};
  const previa=$("#img-previa"),elTexto=previa.querySelector(".img-texto"),elRef=previa.querySelector(".img-ref");
  const aplicar=()=>{
    previa.style.aspectRatio=formatos[formato][3];
    previa.style.backgroundImage=imagem?`url("${imagem.src}")`:`linear-gradient(180deg,${fundos[fundo][1]},${fundos[fundo][2]})`;
    previa.style.backgroundSize="cover";previa.style.backgroundPosition="center";
    previa.style.color=!imagem&&fundo===5?"#451a03":"#fffdf7";previa.style.fontFamily=fontes[fonte][1];
    const base=versiculo.length>320?15:versiculo.length>220?17:versiculo.length>140?19:22;
    previa.style.setProperty("--img-tam",(base*escala)+"px");
    previa.querySelector(".img-veu").style.background=`rgba(0,0,0,${imagem?veu:0})`;
    previa.style.textShadow=`0 2px ${Math.round(sombra*14)}px rgba(0,0,0,${sombra*.75})`;
    elTexto.style.left=posTexto.x+"%";elTexto.style.top=posTexto.y+"%";
    elRef.style.left=posRef.x+"%";elRef.style.top=posRef.y+"%";
    previa.querySelector(".img-credito").textContent=credito;
    folha.querySelectorAll("[data-fonte]").forEach(b=>b.classList.toggle("ativo",Number(b.dataset.fonte)===fonte));
    folha.querySelectorAll("[data-formato]").forEach(b=>b.classList.toggle("ativo",Number(b.dataset.formato)===formato));
    folha.querySelectorAll("[data-fundo]").forEach(b=>b.classList.toggle("ativo",!imagem&&Number(b.dataset.fundo)===fundo));
  };
  const arrastar=(el,pos)=>{el.addEventListener("pointerdown",e=>{e.preventDefault();el.setPointerCapture(e.pointerId);
    const mover=ev=>{const r=previa.getBoundingClientRect();pos.x=Math.max(8,Math.min(92,(ev.clientX-r.left)/r.width*100));pos.y=Math.max(6,Math.min(86,(ev.clientY-r.top)/r.height*100));aplicar();};
    const soltar=()=>{el.removeEventListener("pointermove",mover);el.removeEventListener("pointerup",soltar);};
    el.addEventListener("pointermove",mover);el.addEventListener("pointerup",soltar);});};
  arrastar(elTexto,posTexto);arrastar(elRef,posRef);aplicar();
  fetch("dados/wallpapers/creditos.json").then(r=>r.ok?r.json():[]).then(lista=>{
    const g=$("#img-galeria");if(!g)return;
    g.innerHTML=lista.map((w,i)=>`<button class="img-thumb" data-wall="${i}" title="${esc(w.nome)} — ${esc(w.autor)}, ${esc(w.licenca)}"><img loading="lazy" src="${esc(w.url)}" alt="${esc(w.nome)}"></button>`).join("");
    g.querySelectorAll("[data-wall]").forEach(b=>b.onclick=()=>{const w=lista[Number(b.dataset.wall)];const img=new Image();
      img.onload=()=>{imagem=img;credito=`Foto: ${w.autor} · ${w.licenca} · Wikimedia Commons`;aplicar();};img.crossOrigin="anonymous";img.src=w.url;});
  }).catch(()=>{});
  $("#img-arquivo").onchange=e=>{const f=e.target.files[0];if(!f)return;const img=new Image();
    img.onload=()=>{imagem=img;credito="";aplicar();};img.src=URL.createObjectURL(f);};
  folha.querySelectorAll("[data-fundo]").forEach(b=>b.onclick=()=>{fundo=Number(b.dataset.fundo);imagem=null;credito="";aplicar();});
  folha.querySelectorAll("[data-fonte]").forEach(b=>b.onclick=()=>{fonte=Number(b.dataset.fonte);aplicar();});
  folha.querySelectorAll("[data-formato]").forEach(b=>b.onclick=()=>{formato=Number(b.dataset.formato);aplicar();});
  $("#img-tamanho").oninput=e=>{escala=Number(e.target.value)/100;aplicar();};
  $("#img-veu").oninput=e=>{veu=Number(e.target.value)/100;aplicar();};
  $("#img-sombra").oninput=e=>{sombra=Number(e.target.value)/100;aplicar();};
  $("#img-fechar").onclick=()=>folha.hidden=true;
  $("#img-voltar").onclick=()=>voltar?voltar():folha.hidden=true;
  const desenhar=canvas=>{
    const ctx=canvas.getContext("2d"),W=canvas.width,H=canvas.height;
    if(imagem){const esc=Math.max(W/imagem.naturalWidth,H/imagem.naturalHeight),w=imagem.naturalWidth*esc,h=imagem.naturalHeight*esc;
      ctx.drawImage(imagem,(W-w)/2,(H-h)/2,w,h);ctx.fillStyle=`rgba(0,0,0,${veu})`;ctx.fillRect(0,0,W,H);}
    else{const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,fundos[fundo][1]);g.addColorStop(1,fundos[fundo][2]);ctx.fillStyle=g;ctx.fillRect(0,0,W,H);}
    ctx.fillStyle=!imagem&&fundo===5?"#451a03":"#fffdf7";ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.shadowColor=`rgba(0,0,0,${sombra*.75})`;ctx.shadowBlur=W*.014*sombra;ctx.shadowOffsetY=3;
    const quebrar=tam=>{ctx.font=`italic ${tam}px ${fontes[fonte][1]}`;const linhas=[];let atual="";
      for(const palavra of (`“${versiculo}”`).split(/\s+/)){const teste=atual?atual+" "+palavra:palavra;
        if(ctx.measureText(teste).width>W*.84&&atual){linhas.push(atual);atual=palavra;}else atual=teste;}
      if(atual)linhas.push(atual);return linhas;};
    let tam=W*.056*escala,linhas=quebrar(tam);
    while(linhas.length*tam*1.38>H*.66&&tam>W*.024){tam*=.92;linhas=quebrar(tam);}
    ctx.font=`italic ${tam}px ${fontes[fonte][1]}`;
    let y=H*posTexto.y/100-(linhas.length*tam*1.38)/2+tam*.69;
    for(const linha of linhas){ctx.fillText(linha,W*posTexto.x/100,y);y+=tam*1.38;}
    ctx.font=`700 ${W*.042*Math.max(.8,escala)}px ${fontes[fonte][1]}`;
    ctx.fillText(ref,W*posRef.x/100,H*posRef.y/100);
    ctx.shadowBlur=0;ctx.shadowOffsetY=0;
    const rodapeH=W*.105,grad=ctx.createLinearGradient(0,H-rodapeH,0,H);
    grad.addColorStop(0,"rgba(0,0,0,0)");grad.addColorStop(1,"rgba(0,0,0,.42)");
    ctx.fillStyle=grad;ctx.fillRect(0,H-rodapeH,W,rodapeH);
    ctx.fillStyle=!imagem&&fundo===5?"#451a03":"#fffdf7";
    ctx.shadowColor="rgba(0,0,0,.65)";ctx.shadowBlur=5;ctx.shadowOffsetY=1;
    ctx.textBaseline="alphabetic";
    ctx.font=`600 ${W*.027}px sans-serif`;ctx.textAlign="right";
    ctx.fillText("הגה · Bíblia Hagah",W*.962,H-W*.032);
    if(credito){ctx.font=`${W*.021}px sans-serif`;ctx.textAlign="left";
      const larguraMax=W*.62;let texto=credito;
      while(ctx.measureText(texto).width>larguraMax&&texto.length>8)texto=texto.slice(0,-2);
      if(texto!==credito)texto=texto.trimEnd()+"…";
      ctx.fillText(texto,W*.038,H-W*.032);}
  };
  const gerar=()=>new Promise(res=>{const c=document.createElement("canvas");
    c.width=formatos[formato][1];c.height=formatos[formato][2];desenhar(c);c.toBlob(res,"image/png");});
  $("#img-baixar").onclick=async()=>{const blob=await gerar(),a=document.createElement("a");
    a.href=URL.createObjectURL(blob);a.download="hagah-versiculo.png";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);};
  $("#img-graca").onclick=async()=>{
    const estado=$("#img-estado"),sessao=guarda.get("sessao",null);
    if(!sessao||!window.HagahSupabase){estado.textContent="Entre no Perfil para publicar na Graça de hoje.";return;}
    estado.textContent="Enviando para Graça de hoje…";
    try{
      const blob=await gerar(),cfg=HagahSupabase.config();
      const caminho=sessao.id+"/"+Date.now()+"-versiculo.png";
      const up=await fetch(cfg.url+"/storage/v1/object/gracas-hoje/"+caminho,{method:"POST",
        headers:{apikey:cfg.anon,Authorization:"Bearer "+sessao.token,"Content-Type":"image/png"},body:blob});
      if(!up.ok)throw new Error("upload");
      const r=await HagahSupabase.rest("POST","/rest/v1/gracas_hoje",
        {perfil_id:sessao.id,tipo:"foto",texto:versiculo,referencia:ref,
         midia_url:cfg.url+"/storage/v1/object/public/gracas-hoje/"+caminho,midia_caminho:caminho},
        {prefer:"return=minimal"});
      estado.textContent=r.ok?"Publicado na Graça de hoje por 24 horas.":"Não consegui publicar agora.";
    }catch{estado.textContent="Não consegui publicar agora.";}
  };
  $("#img-compartilhar").onclick=async()=>{const blob=await gerar();
    HagahCompartilhar.generico({titulo:ref+" — Bíblia Hagah",texto:versiculo+" — "+ref,imagem:blob,graca:{tipo:"foto",texto:versiculo,referencia:ref}});};
}

// ---------- Planos ----------
const PLANOS = [
  ["biblia-1-ano", "Bíblia em 1 ano", 365], ["biblia-90", "Bíblia em 90 dias", 90],
  ["nt-90", "Novo Testamento em 90 dias", 90], ["salmos-30", "Salmos em 30 dias", 30],
  ["proverbios-31", "Provérbios em 31 dias", 31], ["evangelhos", "Evangelhos", 89],
  ["cronologico", "Cronológico", 365],
];
function renderPlanos() {
  const prog = guarda.get("planos", {});
  $("#aba-planos").innerHTML = PLANOS.map(([id, nome, dias]) => {
    const feitos = (prog[id] || []).length;
    return `<div class="card"><h2>${nome}</h2>
      <progress max="${dias}" value="${feitos}"></progress>
      <p class="muted">${feitos} de ${dias} dias</p>
      <div class="linha"><button data-plano="${id}">${feitos ? "Continuar" : "Começar"}</button>
      ${feitos < dias ? `<button class="secundario" data-marcar="${id}">Marcar hoje como lido</button>` : "<span class='selo'>Concluído 🎉</span>"}
      </div></div>`;
  }).join("") + `<div class="card"><h2>Clube do livro bíblico</h2><p class="muted">Ler um livro juntos, com meta semanal e comentários do grupo.</p><p>Em breve.</p></div>`;
  $("#aba-planos").querySelectorAll("[data-marcar]").forEach((b) => b.onclick = () => {
    const p = guarda.get("planos", {}); const id = b.dataset.marcar;
    p[id] = p[id] || []; if (!p[id].includes(hojeISO())) p[id].push(hojeISO());
    guarda.set("planos", p); renderPlanos();
  });
  $("#aba-planos").querySelectorAll("[data-plano]").forEach((b) => b.onclick = async () => {
    await livros();
    const [id, , dias] = PLANOS.find(([p]) => p === b.dataset.plano);
    const escopo = id === "nt-90" ? LIVROS.slice(39)
      : id === "salmos-30" ? LIVROS.filter((l) => l.codigo === "PSA")
      : id === "proverbios-31" ? LIVROS.filter((l) => l.codigo === "PRO")
      : id === "evangelhos" ? LIVROS.filter((l) => ["MAT","MRK","LUK","JHN"].includes(l.codigo))
      : LIVROS;
    const capitulos = [];
    escopo.forEach((l) => { for (let c = 1; c <= l.capitulos; c++) capitulos.push([l.codigo, c]); });
    const dia = Math.min((prog[id] || []).length, dias - 1);
    const porDia = Math.ceil(capitulos.length / dias);
    const [cod, cap] = capitulos[Math.min(dia * porDia, capitulos.length - 1)];
    abrirVersiculo(cod, cap, 1, "blivre");
  });
}


function mostrarOnboarding(rever) {
  if (!rever && guarda.get("onboarding_visto", false)) return;
  const perfil = guarda.get("perfil", {}), prefs = guarda.get("notif_prefs", {});
  const fundo = document.createElement("div");
  fundo.style.cssText = "position:fixed;inset:0;z-index:100;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px";
  fundo.innerHTML = `<div class="card" style="max-width:560px;width:100%;max-height:92dvh;overflow:auto">
    <h2>הגה · Bem-vindo ao Hagah</h2>
    <p><em>Hagah</em> é meditar na Palavra dia e noite. Você pode ler sem cadastro;
    conta só serve para comunidade, sincronização e backup, se quiser.</p>
    <label>Tradução para começar<select id="onb-traducao">
      <option value="blivre">BLIVRE — reserva offline</option>
      <option value="onbv">ONBV — linguagem simples</option></select></label>
    <label>Cidade (opcional)<input id="onb-cidade" value="${esc(perfil.cidade || "")}" placeholder="Só o nome da cidade"></label>
    <label>Igreja (opcional)<input id="onb-igreja" value="${esc(perfil.igreja || "")}" placeholder="Você pode escolher depois"></label>
    <p class="muted">Permissões do perfil começam desligadas: nome, foto, cidade e igreja
    só aparecem se você ligar item a item no Perfil.</p>
    <p><strong>Notificações (só se quiser)</strong></p>
    ${[["comentarios_reagi","Comentaram no versículo em que reagi"],["reacoes_meu_comentario","Reagiram ao meu comentário"],
       ["pastores","Postagens dos pastores"],["avisos_devocionais","Avisos e devocionais"]]
      .map(([k,n])=>`<label style="display:block;padding:6px 0"><input type="checkbox" data-onb-notif="${k}" ${prefs[k]?"checked":""}> ${n}</label>`).join("")}
    <div class="linha" style="margin-top:14px"><button id="onb-concluir">Começar a ler</button>
    <button class="secundario" id="onb-pular">Pular</button></div>
    <p class="muted">Você pode rever isto no Perfil.</p></div>`;
  document.body.appendChild(fundo);
  const fechar = (salvar) => {
    if (salvar) {
      const p = guarda.get("perfil", {});
      p.cidade = fundo.querySelector("#onb-cidade").value.trim();
      p.igreja = fundo.querySelector("#onb-igreja").value.trim();
      guarda.set("perfil", p);
      guarda.set("traducao", fundo.querySelector("#onb-traducao").value);
      const np = {};
      fundo.querySelectorAll("[data-onb-notif]").forEach(c => { np[c.dataset.onbNotif] = c.checked; });
      guarda.set("notif_prefs", np);
      try { localStorage.setItem("hagah_notif_prefs", JSON.stringify(np)); } catch {}
    }
    guarda.set("onboarding_visto", true);
    fundo.remove();
  };
  fundo.querySelector("#onb-concluir").onclick = () => fechar(true);
  fundo.querySelector("#onb-pular").onclick = () => fechar(false);
}
// ---------- Perfil / personalização / login ----------
function aplicarPersonalizacao() {
  const p = guarda.get("personalizacao", {});
  if (p.tema && p.tema !== "aparelho") document.documentElement.dataset.tema = p.tema;
  else delete document.documentElement.dataset.tema;
  if (p.cor) document.documentElement.style.setProperty("--verde", p.cor);
  if (p.fonte) document.documentElement.style.setProperty("--fonte-leitura", p.fonte);
  if (p.tamanho) document.documentElement.style.setProperty("--tam-leitura", p.tamanho + "px");
  if (p.fundo) document.body.style.background = p.fundo;
}

// Permissões do que fica público: item a item, tudo desligado por padrão.
// Guarda no aparelho e, logado, no mapa leve da conta (mapa_personalizacao)
// + colunas mostrar_* que já existem; foto só sobe se a pessoa ligar.
const PERMISSOES = [
  ["mostrar_nome", "Mostrar meu nome", "Na Comunidade e nas páginas das igrejas."],
  ["mostrar_foto", "Mostrar minha foto", "Só sobe para a conta se você ligar."],
  ["mostrar_cidade", "Mostrar minha cidade", "Só o nome da cidade, sem GPS."],
  ["mostrar_igreja", "Mostrar minha igreja", "A igreja que você escolheu no perfil."],
  ["anotacoes_publicas", "Anotações públicas", "Outros podem ver anotações/comentários seus nas páginas das igrejas."],
  ["aparecer_sugestoes", "Aparecer em sugestões", "Para pessoas da mesma igreja/cidade te encontrarem."],
  ["compartilhar_versiculos", "Compartilhar meus versículos", "Outros podem compartilhar versículos que você postou."],
  ["compartilhar_comentarios", "Compartilhar meus comentários", "Outros podem compartilhar comentários que você postou."],
];
function permissoesAtuais() {
  const salvas = guarda.get("permissoes", {}) || {};
  const out = {};
  PERMISSOES.forEach(([k]) => { out[k] = salvas[k] === true; });
  return out;
}
async function renderPerfil() {
  const perfil = guarda.get("perfil", {});
  const contatos = guarda.get("contatos", {});
  const pers = guarda.get("personalizacao", {});
  const sessao = guarda.get("sessao", null);
  $("#aba-perfil").innerHTML = `
    <div class="card"><h2>Perfil</h2>
      ${sessao ? `<div class="linha perfil-cabeca">${avatarPerfil("foto-grande")}
        <div>${sessao.nome ? `<strong>${esc(sessao.nome)}</strong><br>` : ""}<span class="muted">${esc(sessao.email || "")}</span></div></div>
        <button class="secundario" id="sair">Sair</button>`
      : `<label>Email<input id="login-email" type="email" autocomplete="email"></label>
        <label>Senha<input id="login-senha" type="password" autocomplete="current-password"></label>
        <div class="linha"><button id="entrar">Entrar</button>
        <button class="secundario" id="criar-conta">Criar conta</button>
        <button class="secundario" id="entrar-google">Entrar com Google</button>
        ${LOGIN_FACEBOOK_ATIVO ? `<button class="secundario" id="entrar-facebook">Entrar com Facebook</button>` : ""}
        ${LOGIN_INSTAGRAM_ATIVO ? `<button class="secundario" id="entrar-instagram">Entrar com Instagram</button>` : ""}</div>
        <p class="muted" id="login-estado">${esc(sessionStorage.getItem("hagah-login-erro") || "Sem conta, tudo fica guardado neste aparelho.")}</p>`}
      <label>Nome<input id="perfil-nome" value="${esc(perfil.nome || (sessao && sessao.nome) || "")}"></label>
      <label>Cidade<input id="perfil-cidade" value="${esc(perfil.cidade || "")}" placeholder="Só o nome da cidade" list="perfil-cidades" autocomplete="off"></label>
      <datalist id="perfil-cidades"></datalist>
      <label>Minha igreja<input id="perfil-igreja" value="${esc(perfil.igreja || "")}" placeholder="Digite para buscar nas cadastradas" autocomplete="off"></label>
      <div id="perfil-minhas-igrejas"></div>
      <div id="perfil-igrejas-sugestoes"></div>
      <p class="muted" id="perfil-estado"></p>
            <button id="perfil-salvar">Salvar perfil</button></div>
    <div class="card"><h2>O que fica público</h2>
      <p class="muted">Você escolhe item a item. Tudo começa desligado; só aparece o que você ligar.</p>
      ${PERMISSOES.map(([k, rotulo, ajuda]) => `
        <label class="linha" style="justify-content:space-between;align-items:center;gap:12px;padding:8px 0;border-bottom:1px solid var(--borda,#ddd)">
          <span><strong>${rotulo}</strong><br><span class="muted">${ajuda}</span></span>
          <input type="checkbox" data-permissao="${k}" ${permissoesAtuais()[k] ? "checked" : ""}
            style="width:26px;height:26px;flex:none" aria-label="${rotulo}">
        </label>`).join("")}
      <p class="muted" id="permissoes-estado"></p></div>
    <div class="card"><h2>Contatos e redes sociais</h2>
      <p class="muted">Opcional. Você decide com quem compartilhar; o Hagah não é um app de conversa.</p>
      <label>WhatsApp<input id="contato-whatsapp" value="${esc(contatos.whatsapp || "")}" placeholder="DDD + número" autocomplete="tel"></label>
      <label>Instagram<input id="contato-instagram" value="${esc(contatos.instagram || "")}" placeholder="@usuario"></label>
      <label>Facebook<input id="contato-facebook" value="${esc(contatos.facebook || "")}" placeholder="Nome ou link do perfil"></label>
      <label>YouTube<input id="contato-youtube" value="${esc(contatos.youtube || "")}" placeholder="@canal ou link"></label>
      <label>Compartilhar com<select id="contato-audiencia">
        ${[["ninguem","Ninguém"],["caminham_junto","Quem caminha junto comigo"],["mesma_igreja","Mesma igreja"],["publico","Público"]].map(([v,n])=>`<option value="${v}" ${(contatos.audiencia||"ninguem")===v?"selected":""}>${n}</option>`).join("")}
      </select></label>
      <button id="contatos-salvar">Salvar contatos</button>
      <p class="muted" id="contatos-estado"></p></div>
    <div id="perfil-notificacoes"></div>
    <div class="card"><h2>Boas-vindas</h2><p class="muted">Rever a apresentação inicial do Hagah.</p>
      <button class="secundario" id="rever-onboarding">Rever boas-vindas</button></div>
    <div class="card"><h2>Personalização</h2>
      <label>Tema<select id="pers-tema">
        ${[["aparelho", "Do aparelho"], ["claro", "Claro"], ["escuro", "Escuro"]].map(([v, n]) =>
          `<option value="${v}" ${pers.tema === v ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      <label>Cor dos botões<input id="pers-cor" type="color" value="${esc(pers.cor || "#556b2f")}"></label>
      <label>Fonte da leitura<select id="pers-fonte">
        ${[["Georgia,serif", "Clássica"], ["system-ui,sans-serif", "Moderna"], ["'Times New Roman',serif", "Times"]].map(([v, n]) =>
          `<option value="${v}" ${pers.fonte === v ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      <label>Tamanho da letra<input id="pers-tamanho" type="range" min="15" max="28" value="${pers.tamanho || 19}"></label>
      <label>Plano de fundo<select id="pers-fundo">
        <option value="">Padrão</option>
        <option value="linear-gradient(160deg,#2e3d1e,#556b2f)" ${pers.fundo === "linear-gradient(160deg,#2e3d1e,#556b2f)" ? "selected" : ""}>Verde Hagah</option>
        <option value="linear-gradient(160deg,#1c2733,#35506b)" ${pers.fundo === "linear-gradient(160deg,#1c2733,#35506b)" ? "selected" : ""}>Azul noite</option>
        <option value="linear-gradient(160deg,#3a2a1a,#7a5a33)" ${pers.fundo === "linear-gradient(160deg,#3a2a1a,#7a5a33)" ? "selected" : ""}>Terra</option></select></label>
      <p class="leitura">No princípio, Deus criou os céus e a terra.</p></div>
    ${window.HagahAndroid ? "" : `<div class="card"><h2>Aplicativo Android</h2>
      <p class="muted">Opcional. O PWA continua funcionando sem baixar nada.</p>
      <div class="linha"><button class="secundario" id="baixar-android">Baixar para Android</button>
      <button class="secundario" id="verificar-atualizacao">Verificar atualização</button></div>
      <p class="muted" id="android-estado"></p></div>`}
    <div class="card"><h2>Créditos</h2>
      <p class="muted">BLIVRE (CC BY 3.0 BR) · ONBV (CC BY-SA 4.0) · Original STEPBible (CC BY 4.0) ·
      Comentário Bob Utley · Devocionais Charles Haddon Spurgeon (domínio público; tradução por IA marcada) ·
      Versículo do dia e vídeos licenciados via YouVersion.</p></div>`;
  ligarFallbackFoto($("#aba-perfil"));
  if(window.HagahComunidade&&HagahComunidade.renderNotificacoesPerfil)
    HagahComunidade.renderNotificacoesPerfil($("#perfil-notificacoes"));
  $("#rever-onboarding").onclick=()=>mostrarOnboarding(true);
  $("#contatos-salvar").onclick = async () => {
    const dados={whatsapp:$("#contato-whatsapp").value.trim(),instagram:$("#contato-instagram").value.trim(),
      facebook:$("#contato-facebook").value.trim(),youtube:$("#contato-youtube").value.trim(),
      audiencia:$("#contato-audiencia").value};
    guarda.set("contatos",dados);
    const estado=$("#contatos-estado");
    if(!sessao||!window.HagahSupabase){estado.textContent="Guardado neste aparelho. Entre para compartilhar com quem você escolheu.";return;}
    const r=await HagahSupabase.rest("POST","/rest/v1/perfil_contatos?on_conflict=perfil_id",
      Object.assign({perfil_id:sessao.id},dados),{prefer:"resolution=merge-duplicates,return=minimal"});
    estado.textContent=r.ok?"Contatos salvos. Só vê quem você escolheu.":"Guardado neste aparelho; não consegui sincronizar agora.";
  };
  if(sessao&&window.HagahSupabase){
    HagahSupabase.rest("GET","/rest/v1/perfil_contatos?select=whatsapp,instagram,facebook,youtube,audiencia&perfil_id=eq."+encodeURIComponent(sessao.id))
    .then(r=>{const c=r.ok&&r.dados&&r.dados[0];if(!c)return;guarda.set("contatos",c);
      $("#contato-whatsapp").value=c.whatsapp||"";$("#contato-instagram").value=c.instagram||"";
      $("#contato-facebook").value=c.facebook||"";$("#contato-youtube").value=c.youtube||"";
      $("#contato-audiencia").value=c.audiencia||"ninguem";}).catch(()=>{});
  }
  completarSessao();
  // Permissões: liga/desliga salva na hora no aparelho e na conta.
  const salvarPermissoes = async () => {
    const perm = permissoesAtuais();
    document.querySelectorAll("[data-permissao]").forEach((c) => { perm[c.dataset.permissao] = c.checked; });
    guarda.set("permissoes", perm);
    const estado = $("#permissoes-estado");
    if (!sessao || !window.HagahSupabase || !HagahSupabase.rest) {
      if (estado) estado.textContent = "Guardado neste aparelho. Entre para sincronizar com a conta.";
      return;
    }
    try {
      // Foto do Google pode ainda não estar na sessão: completa antes de
      // salvar, senão foto_url sobe vazio e a foto some dos comentários.
      await completarSessao();
      const sessaoAtual = guarda.get("sessao", null) || sessao;
      const atual = await HagahSupabase.rest("GET",
        "/rest/v1/perfis?select=mapa_personalizacao&id=eq." + encodeURIComponent(sessao.id));
      const mapa = (atual.ok && atual.dados && atual.dados[0] &&
        atual.dados[0].mapa_personalizacao) || {};
      mapa.permissoes = perm;
      const r = await HagahSupabase.rest("PATCH",
        "/rest/v1/perfis?id=eq." + encodeURIComponent(sessao.id),
        { mostrar_nome: perm.mostrar_nome, mostrar_cidade: perm.mostrar_cidade,
          mostrar_igreja: perm.mostrar_igreja, mapa_personalizacao: mapa,
          foto_url: perm.mostrar_foto ? (sessaoAtual.foto || null) : null },
        { prefer: "return=minimal" });
      // Colunas novas (migration 0006): tenta, sem quebrar se ainda não existirem.
      HagahSupabase.rest("PATCH", "/rest/v1/perfis?id=eq." + encodeURIComponent(sessao.id),
        { mostrar_foto: perm.mostrar_foto, anotacoes_publicas: perm.anotacoes_publicas,
          aparecer_sugestoes: perm.aparecer_sugestoes,
          compartilhar_versiculos: perm.compartilhar_versiculos,
          compartilhar_comentarios: perm.compartilhar_comentarios },
        { prefer: "return=minimal" }).catch(() => {});
      if (estado) estado.textContent = r.ok
        ? "Permissões salvas e sincronizadas com a conta."
        : "Guardado neste aparelho; não consegui sincronizar agora.";
    } catch {
      if (estado) estado.textContent = "Guardado neste aparelho; não consegui sincronizar agora.";
    }
  };
  document.querySelectorAll("[data-permissao]").forEach((c) =>
    c.addEventListener("change", salvarPermissoes));
  // Puxa da conta ao abrir o Perfil (outro aparelho manda).
  if (sessao && window.HagahSupabase && HagahSupabase.rest) {
    HagahSupabase.rest("GET", "/rest/v1/perfis?select=mostrar_nome,mostrar_cidade," +
      "mostrar_igreja,mapa_personalizacao&id=eq." + encodeURIComponent(sessao.id))
      .then((r) => {
        const meu = r.ok && r.dados && r.dados[0];
        if (!meu) return;
        const perm = permissoesAtuais();
        const doMapa = (meu.mapa_personalizacao || {}).permissoes || {};
        PERMISSOES.forEach(([k]) => { if (k in doMapa) perm[k] = doMapa[k] === true; });
        perm.mostrar_nome = meu.mostrar_nome === true;
        perm.mostrar_cidade = meu.mostrar_cidade === true;
        perm.mostrar_igreja = meu.mostrar_igreja === true;
        guarda.set("permissoes", perm);
        document.querySelectorAll("[data-permissao]").forEach((c) => {
          c.checked = perm[c.dataset.permissao] === true;
        });
      }).catch(() => {});
  }

  // Igrejas cadastradas: sugestões pela cidade digitada; escolher aqui
  // sincroniza com a conta (perfis.igreja_id + vínculo membro), igual à lupa.
  let igrejasCadastradas = [];
  let igrejaEscolhidaId = perfil.igrejaId || "";
  let igrejaPrincipalId = perfil.igrejaId || "";
  let minhasIgrejasIdsP = []; // matriz + núcleo, todas onde é membro
  const desenharMinhasIgrejas = () => {
    const caixa = $("#perfil-minhas-igrejas"); if (!caixa) return;
    const minhas = minhasIgrejasIdsP
      .map((id) => igrejasCadastradas.find((i) => i.id === id)).filter(Boolean);
    caixa.innerHTML = minhas.length
      ? `<p class="muted">${minhas.length > 1 ? "Minhas igrejas" : "Minha igreja"} ` +
        `(pode ser da matriz e do núcleo ao mesmo tempo):</p>` +
        minhas.map((i) => {
          const mae = i.igreja_mae_id &&
            igrejasCadastradas.find((x) => x.id === i.igreja_mae_id);
          return `<div class="linha" style="align-items:center;gap:8px;margin:4px 0">` +
            `<span style="flex:1">⛪ ${esc(i.nome)}` +
            (mae ? ` <span class="muted">· congregação de ${esc(mae.nome)}</span>` : "") +
            (i.id === igrejaPrincipalId ? ` <span class="muted">· principal</span>` : "") +
            `</span><button type="button" class="secundario" data-remover-minha="${esc(i.id)}">Não é mais minha</button></div>`;
        }).join("")
      : "";
    caixa.querySelectorAll("[data-remover-minha]").forEach((b) => b.onclick = async () => {
      if (!sessao || !window.HagahSupabase || !HagahSupabase.rest) return;
      const id = b.dataset.removerMinha;
      const r = await HagahSupabase.rest("DELETE",
        "/rest/v1/vinculos_igreja?perfil_id=eq." + encodeURIComponent(sessao.id) +
        "&igreja_id=eq." + encodeURIComponent(id), null, { prefer: "return=minimal" });
      if (!r.ok) return;
      minhasIgrejasIdsP = minhasIgrejasIdsP.filter((x) => x !== id);
      if (igrejaPrincipalId === id) {
        igrejaPrincipalId = minhasIgrejasIdsP[0] || "";
        await HagahSupabase.rest("PATCH", "/rest/v1/perfis?id=eq." +
          encodeURIComponent(sessao.id), { igreja_id: igrejaPrincipalId || null },
          { prefer: "return=minimal" });
      }
      if (igrejaEscolhidaId === id) { igrejaEscolhidaId = ""; $("#perfil-igreja").value = ""; }
      desenharMinhasIgrejas(); desenharSugestoes();
    });
  };
  const semAcentoP = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const desenharSugestoes = () => {
    const caixa = $("#perfil-igrejas-sugestoes"); if (!caixa) return;
    const cidade = semAcentoP($("#perfil-cidade").value.trim());
    const busca = semAcentoP($("#perfil-igreja").value.trim());
    const lista = igrejasCadastradas.filter((i) =>
      (!cidade || semAcentoP(i.cidade).includes(cidade) || cidade.includes(semAcentoP(i.cidade))) &&
      (!busca || semAcentoP([i.nome, i.denominacao, i.detalhes,
        ...igrejasCadastradas.filter((f) => f.igreja_mae_id === i.id).map((f) => f.nome)]
        .filter(Boolean).join(" ")).includes(busca)));
    caixa.innerHTML = lista.length
      ? `<p class="muted">Igrejas cadastradas${cidade ? " em " + esc($("#perfil-cidade").value) : ""}:</p>` +
        lista.map((i) => {
          const mae = i.igreja_mae_id &&
            igrejasCadastradas.find((x) => x.id === i.igreja_mae_id);
          const jaMinha = minhasIgrejasIdsP.includes(i.id);
          return `<button type="button" class="secundario" data-igreja-id="${esc(i.id)}" style="display:block;width:100%;text-align:left;margin:4px 0">${jaMinha || igrejaEscolhidaId === i.id ? "✓ " : ""}${mae ? "↳ " : ""}${esc(i.nome)} <span class="muted">${esc([mae ? "congregação de " + mae.nome : "", i.cidade, i.estado].filter(Boolean).join(" · "))}</span></button>`;
        }).join("")
      : (igrejasCadastradas.length ? `<p class="muted">Nenhuma igreja cadastrada nessa cidade ainda.</p>` : "");
    caixa.querySelectorAll("[data-igreja-id]").forEach((b) => b.onclick = () => {
      const i = igrejasCadastradas.find((x) => x.id === b.dataset.igrejaId);
      if (!i) return;
      igrejaEscolhidaId = i.id;
      $("#perfil-igreja").value = i.nome;
      if (!$("#perfil-cidade").value) $("#perfil-cidade").value = i.cidade || "";
      desenharSugestoes();
    });
  };
  $("#perfil-cidade").addEventListener("input", desenharSugestoes);
  $("#perfil-igreja").addEventListener("input", () => {
    const v = $("#perfil-igreja").value.trim();
    const achada = igrejasCadastradas.find((i) => semAcentoP(i.nome) === semAcentoP(v));
    igrejaEscolhidaId = achada ? achada.id : "";
    desenharSugestoes();
  });
  if (window.HagahSupabase && HagahSupabase.igrejas) {
    HagahSupabase.igrejas().then(async (lista) => {
      igrejasCadastradas = Array.isArray(lista) ? lista : [];
      const dl = $("#perfil-cidades");
      if (dl) dl.innerHTML = [...new Set(igrejasCadastradas.map((i) => i.cidade).filter(Boolean))]
        .sort().map((c) => `<option value="${esc(c)}">`).join("");
      // Puxa da conta: minha igreja marcada na lupa/Comunidade aparece aqui.
      if (sessao && HagahSupabase.rest) {
        const r = await HagahSupabase.rest("GET",
          "/rest/v1/perfis?select=nome,cidade,igreja_id&id=eq." + encodeURIComponent(sessao.id));
        const meu = r.ok && r.dados && r.dados[0];
        if (meu) {
          if (meu.cidade && !$("#perfil-cidade").value) $("#perfil-cidade").value = meu.cidade;
          if (meu.igreja_id) {
            igrejaEscolhidaId = meu.igreja_id;
            igrejaPrincipalId = meu.igreja_id;
            const i = igrejasCadastradas.find((x) => x.id === meu.igreja_id);
            if (i) $("#perfil-igreja").value = i.nome;
          }
          const rv = await HagahSupabase.rest("GET",
            "/rest/v1/vinculos_igreja?select=igreja_id&perfil_id=eq." +
            encodeURIComponent(sessao.id) + "&tipo=eq.membro");
          if (rv.ok && Array.isArray(rv.dados)) {
            minhasIgrejasIdsP = rv.dados.map((v) => v.igreja_id);
            if (igrejaPrincipalId && !minhasIgrejasIdsP.includes(igrejaPrincipalId)) {
              minhasIgrejasIdsP.unshift(igrejaPrincipalId);
            }
          }
        }
      }
      desenharMinhasIgrejas();
      desenharSugestoes();
    }).catch(() => {});
  }
  $("#perfil-salvar").onclick = async () => {
    const dados = { nome: $("#perfil-nome").value, cidade: $("#perfil-cidade").value,
      igreja: $("#perfil-igreja").value, igrejaId: igrejaEscolhidaId };
    guarda.set("perfil", dados);
    const estado = $("#perfil-estado");
    if (!sessao || !window.HagahSupabase || !HagahSupabase.rest) {
      if (estado) estado.textContent = "Perfil guardado neste aparelho. Entre para sincronizar com a conta.";
      return;
    }
    try {
      await HagahSupabase.rest("POST", "/rest/v1/perfis?on_conflict=id",
        { id: sessao.id }, { prefer: "resolution=ignore-duplicates,return=minimal" });
      if (igrejaEscolhidaId) {
        // Soma vínculo de membro sem rebaixar as outras igrejas:
        // matriz e núcleo ao mesmo tempo.
        await HagahSupabase.rest("POST", "/rest/v1/vinculos_igreja?on_conflict=perfil_id,igreja_id",
          { perfil_id: sessao.id, igreja_id: igrejaEscolhidaId, tipo: "membro" },
          { prefer: "resolution=merge-duplicates,return=minimal" });
        if (!minhasIgrejasIdsP.includes(igrejaEscolhidaId)) {
          minhasIgrejasIdsP.push(igrejaEscolhidaId);
        }
        if (!igrejaPrincipalId) igrejaPrincipalId = igrejaEscolhidaId;
        desenharMinhasIgrejas();
      }
      const r = await HagahSupabase.rest("PATCH",
        "/rest/v1/perfis?id=eq." + encodeURIComponent(sessao.id),
        { nome: dados.nome || null, cidade: dados.cidade || null,
          igreja_id: igrejaPrincipalId || igrejaEscolhidaId || null },
        { prefer: "return=minimal" });
      if (estado) estado.textContent = r.ok
        ? "Perfil salvo e sincronizado com a conta."
        : "Guardado neste aparelho; não consegui sincronizar agora.";
    } catch {
      if (estado) estado.textContent = "Guardado neste aparelho; não consegui sincronizar agora.";
    }
  };
  const salvarPers = () => {
    guarda.set("personalizacao", { tema: $("#pers-tema").value, cor: $("#pers-cor").value,
      fonte: $("#pers-fonte").value, tamanho: Number($("#pers-tamanho").value), fundo: $("#pers-fundo").value });
    aplicarPersonalizacao();
  };
  ["pers-tema", "pers-cor", "pers-fonte", "pers-tamanho", "pers-fundo"].forEach((id) =>
    $("#" + id).onchange = salvarPers);
  const baixarAndroid = $("#baixar-android");
  if (baixarAndroid) baixarAndroid.onclick = async () => {
    const estado = $("#android-estado");
    baixarAndroid.disabled = true;
    estado.textContent = "Procurando a versão Android mais recente…";
    try {
      // Só depois do toque da pessoa: APK da release mais recente do GitHub.
      const r = await fetch("https://api.github.com/repos/pablito331/biblia-hagah/releases/latest",
        { headers: { Accept: "application/vnd.github+json" } });
      if (!r.ok) throw new Error("sem-release");
      const release = await r.json();
      const apk = (release.assets || []).find((a) => /\.apk$/i.test(a.name || ""));
      if (!apk || !apk.browser_download_url) throw new Error("sem-apk");
      estado.textContent = `Baixando ${release.tag_name || "a versão mais recente"}…`;
      location.href = apk.browser_download_url;
    } catch {
      estado.textContent = "Ainda não há versão Android publicada nas Releases.";
      baixarAndroid.disabled = false;
    }
  };
  const verificarAtualizacao = $("#verificar-atualizacao");
  if (verificarAtualizacao) verificarAtualizacao.onclick = () => {
    $("#android-estado").textContent = "Verificando…";
    if (window.HagahAtualizacao) window.HagahAtualizacao.verificar();
  };
  if (sessao) { $("#sair").onclick = () => {
      const cfgS = (window.HAGAH_CONFIG || {}).supabase || {};
      if (cfgS.url && cfgS.anonKey && sessao.token)
        fetch(cfgS.url.replace(/\/$/, "") + "/auth/v1/logout", { method: "POST",
          headers: { apikey: cfgS.anonKey, Authorization: "Bearer " + sessao.token } }).catch(() => {});
      guarda.set("sessao", null); montarAbas(); atualizarBotaoPerfil(); atualizarAcessoAdmin(); renderPerfil();
    }; return; }
  const cfg = (window.HAGAH_CONFIG || {}).supabase || {};
  const auth = async (caminho, corpo) => {
    if (!cfg.url || !cfg.anonKey) { $("#login-estado").textContent = "Em breve."; return; }
    const r = await fetch(cfg.url.replace(/\/$/, "") + caminho, {
      method: "POST", headers: { apikey: cfg.anonKey, "Content-Type": "application/json" },
      body: JSON.stringify(corpo) });
    const dados = await r.json().catch(() => ({}));
    if (r.ok && dados.access_token) {
      salvarSessao(dados.user || {}, dados.access_token,
        { refresh: dados.refresh_token || "", expiraEm: expiraEmDe(dados) });
      garantirPerfil(dados.user, dados.access_token);
      montarAbas(); atualizarBotaoPerfil(); atualizarAcessoAdmin(); renderPerfil();
    } else if (r.ok) $("#login-estado").textContent =
      "Conta criada. Confira seu email para confirmar e depois entre.";
    else $("#login-estado").textContent = dados.msg || dados.message || "Não foi possível entrar agora.";
  };
  $("#entrar").onclick = () => auth("/auth/v1/token?grant_type=password",
    { email: $("#login-email").value, password: $("#login-senha").value });
  $("#criar-conta").onclick = () => auth("/auth/v1/signup",
    { email: $("#login-email").value, password: $("#login-senha").value });
  const entrarComProvedor = (provedor) => {
    if (!cfg.url) { $("#login-estado").textContent = "Em breve."; return; }
    // URL canônica do PWA: precisa bater com Site URL/Redirect URLs do Supabase,
    // sem index.html, query ou fragmento da tela atual.
    const retorno = new URL("./", location.href).href;
    location.href = cfg.url.replace(/\/$/, "") +
      "/auth/v1/authorize?provider=" + provedor +
      "&redirect_to=" + encodeURIComponent(retorno);
  };
  $("#entrar-google").onclick = () => entrarComProvedor("google");
  // Facebook: provedor nativo do Supabase Auth; funciona ao ligar o
  // provedor no painel com o app da Meta (mesmo retorno do Google) e
  // trocar LOGIN_FACEBOOK_ATIVO para true. Botão oculto até lá.
  const botaoFacebook = $("#entrar-facebook");
  if (botaoFacebook) botaoFacebook.onclick = () => entrarComProvedor("facebook");
  // Instagram: o Supabase não tem provedor Instagram e a Meta exige app
  // próprio aprovado; sem esse cadastro, não inventa login. Botão oculto
  // até existir caminho real (LOGIN_INSTAGRAM_ATIVO).
  const botaoInstagram = $("#entrar-instagram");
  if (botaoInstagram) botaoInstagram.onclick = () => {
    $("#login-estado").textContent = "Em breve.";
  };
}

// retorno do login Google (token/erro no fragmento ou código na query)
let retornoLogin = false;
const paramsRetorno = new URLSearchParams(location.search);
if (location.hash.includes("error=") || location.hash.includes("error_description=") ||
    paramsRetorno.has("error") || paramsRetorno.has("error_description")) {
  const p = location.hash.includes("error")
    ? new URLSearchParams(location.hash.slice(1)) : paramsRetorno;
  try { sessionStorage.setItem("hagah-login-erro",
    p.get("error_description") || p.get("error") || "Não foi possível entrar com Google."); } catch {}
  history.replaceState(null, "", location.pathname);
  retornoLogin = true; // abre no Perfil mostrando o erro, sem sumir com ele
}
if (paramsRetorno.has("code")) {
  // Fluxo PKCE: troca o código pela sessão (o verificador, se houver,
  // foi guardado antes de sair para o Google).
  retornoLogin = true;
  const codigo = paramsRetorno.get("code");
  history.replaceState(null, "", location.pathname);
  const cfgP = (window.HAGAH_CONFIG || {}).supabase || {};
  if (cfgP.url && cfgP.anonKey && codigo) {
    fetch(cfgP.url.replace(/\/$/, "") + "/auth/v1/token?grant_type=pkce", {
      method: "POST",
      headers: { apikey: cfgP.anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ auth_code: codigo,
        code_verifier: sessionStorage.getItem("hagah-pkce-verifier") || undefined }) })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.access_token) throw new Error(d.msg || d.message || "pkce");
        salvarSessao(d.user || {}, d.access_token,
          { refresh: d.refresh_token || "", expiraEm: expiraEmDe(d) });
        garantirPerfil(d.user, d.access_token);
        montarAbas(); atualizarBotaoPerfil(); atualizarAcessoAdmin();
        if (abaAtual === "perfil") renderPerfil();
      })
      .catch(() => {
        try { sessionStorage.setItem("hagah-login-erro",
          "Não foi possível concluir o login com Google. Tente de novo."); } catch {}
        if (abaAtual === "perfil") renderPerfil();
      });
  }
}
if (location.hash.includes("access_token=")) {
  retornoLogin = true;
  const p = new URLSearchParams(location.hash.slice(1));
  const token = p.get("access_token");
  guarda.set("sessao", { email: "", token, refresh: p.get("refresh_token") || "",
    expiraEm: expiraEmDe({ expires_at: p.get("expires_at"), expires_in: p.get("expires_in") }) });
  history.replaceState(null, "", location.pathname);
  // Completa id/email da sessão (o fragmento só traz o token).
  const cfgG = (window.HAGAH_CONFIG || {}).supabase || {};
  if (cfgG.url && cfgG.anonKey && token) {
    fetch(cfgG.url.replace(/\/$/, "") + "/auth/v1/user", {
      headers: { apikey: cfgG.anonKey, Authorization: "Bearer " + token } })
      .then((r) => (r.ok ? r.json() : null))
      .then((u) => { if (u && u.id) { salvarSessao(u, token); garantirPerfil(u, token); montarAbas(); atualizarBotaoPerfil(); atualizarAcessoAdmin(); if (abaAtual === "perfil") renderPerfil(); } })
      .catch(() => {});
  }
}

aplicarPersonalizacao();
montarAbas();
atualizarBotaoPerfil();
atualizarAcessoAdmin();
completarSessao();
livros().then(() => abrirAba(retornoLogin ? "perfil" : "inicio")).catch(() => { $("#aba-inicio").innerHTML = "<div class='card'><p>Em breve.</p></div>"; });
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}

mostrarOnboarding(false);
