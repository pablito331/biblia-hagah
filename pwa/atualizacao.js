// Bíblia Hagah — atualização somente quando a pessoa pede.
 // Correção do Pablo (29/12/2026): abrir o PWA nunca força download de APK
 // nem mostra prompt de atualização. A verificação só roda por ação manual
 // no Perfil; baixar Android é opção discreta e escolhida pela pessoa.
// O app lê versao.json (gerado no release, ver .github/workflows/release.yml),
// compara com a versão instalada e, se houver nova, mostra card fechável
// "Nova versão disponível" com o que mudou. Botão Atualizar:
// - PWA: troca o service worker (skipWaiting) e recarrega já na versão nova.
// - APK (dentro do WebView Android): baixa o .apk novo e abre o instalador
//   do Android; a pessoa confirma — sem root. Ver android/.../Atualizador.java.
// - Conteúdo/módulos do Drive: atualizam pelo catálogo, sem APK novo
//   (docs/DRIVE-APK.md); este card é só para versão do app.
// Sem mock: se versao.json não responder ou a versão for a mesma, nada aparece.
(function () {
  "use strict";
  const cfg = window.HAGAH_CONFIG || {};
  // Versão desta cópia do app; o workflow de release injeta a real no deploy.
  const VERSAO_ATUAL = cfg.versaoApp || "0.1.0";
  const URL_VERSAO = cfg.urlVersao || "./versao.json";
  const CHAVE_DISPENSA = "hagah-atualizacao-dispensada";

  function comparar(a, b) { // >0 se a > b (semver simples x.y.z)
    const pa = String(a).split(".").map((n) => parseInt(n, 10) || 0);
    const pb = String(b).split(".").map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
    return 0;
  }

  function mostrarCard(info) {
    if (document.getElementById("card-atualizacao")) return;
    const card = document.createElement("section");
    card.id = "card-atualizacao";
    card.setAttribute("role", "status");
    const titulo = document.createElement("h2");
    titulo.textContent = "Nova versão disponível";
    const texto = document.createElement("p");
    texto.textContent = `Versão ${info.versao}` + (info.o_que_mudou ? ` — ${info.o_que_mudou}` : "");
    const atualizar = document.createElement("button");
    atualizar.textContent = "Atualizar";
    const depois = document.createElement("button");
    depois.textContent = "Depois";
    depois.className = "secundario";
    depois.onclick = () => {
      try { localStorage.setItem(CHAVE_DISPENSA, info.versao); } catch {}
      card.remove(); // volta só quando sair versão ainda mais nova
    };
    atualizar.onclick = () => aplicar(info, atualizar);
    card.append(titulo, texto, atualizar, depois);
    const main = document.querySelector("main");
    if (main) main.prepend(card); else document.body.prepend(card);
  }

  async function aplicar(info, botao) {
    botao.disabled = true;
    botao.textContent = "Atualizando…";
    // APK: ponte nativa baixa o .apk e abre o instalador do Android.
    if (window.HagahAndroid && typeof window.HagahAndroid.baixarEInstalar === "function" && info.apk_url) {
      window.HagahAndroid.baixarEInstalar(info.apk_url);
      botao.textContent = "Baixando… confirme a instalação quando o Android pedir.";
      return;
    }
    // PWA: service worker novo assume e a página recarrega na versão nova.
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update();
        const novo = reg.installing || reg.waiting;
        if (novo) {
          novo.postMessage({ tipo: "PULAR_ESPERA" });
          await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }));
        }
      }
    } catch {}
    location.reload();
  }

  async function verificar() {
    try {
      const r = await fetch(URL_VERSAO, { cache: "no-store" });
      if (!r.ok) return;
      const info = await r.json();
      if (!info || !info.versao) return;
      if (comparar(info.versao, VERSAO_ATUAL) <= 0) return;
      let dispensada = null;
      try { dispensada = localStorage.getItem(CHAVE_DISPENSA); } catch {}
      if (dispensada && comparar(info.versao, dispensada) <= 0) return;
      mostrarCard(info);
    } catch { /* offline: sem card, sem erro na tela */ }
  }

  // Sem verificação automática ao abrir e sem card/prompt forçado.
  window.HagahAtualizacao = { verificar, versaoAtual: VERSAO_ATUAL };
})();
