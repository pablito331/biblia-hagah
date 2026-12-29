// Bíblia Hagah PWA — casca instalável (iPhone/Android/desktop).
// Lê o catálogo e o conteúdo dinâmico do Drive pelos IDs de config.js
// (gerado no deploy a partir de Secrets/Variables; nada de segredo no código).
// A leitura completa vem do mesmo conteúdo do Space piloto/APK; aqui a base
// offline (BLIVRE+ONBV) e os módulos baixados ficam no cache do service worker.
const cfg = window.HAGAH_CONFIG || { drive: {}, baseEmbutida: [] };
const driveUrl = (id) => `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`;

async function buscarJson(id) {
  if (!id) return null;
  const r = await fetch(driveUrl(id));
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

function texto(el, valor) { if (el) el.textContent = valor; }

async function carregar() {
  const estado = document.getElementById("biblioteca-estado");
  const lista = document.getElementById("biblioteca");
  try {
    const catalogo = await buscarJson(cfg.drive.catalogoMestreId);
    if (!catalogo) {
      texto(estado, "Catálogo ainda não configurado nesta publicação.");
    } else {
      const modulos = catalogo.modulos || [];
      texto(estado, `${modulos.length} módulos no catálogo (versão ${catalogo.versao_catalogo}). Toque para baixar e guardar offline.`);
      lista.innerHTML = "";
      for (const m of modulos.slice(0, 200)) {
        const li = document.createElement("li");
        const mb = m.tamanho_bytes ? ` · ${(m.tamanho_bytes / 1048576).toFixed(1)} MB` : "";
        li.textContent = `${m.nome || m.id} (${m.tipo || "módulo"})${mb}${m.embutido_no_apk ? " · já vem no app" : ""}`;
        lista.appendChild(li);
      }
    }
  } catch {
    texto(estado, "Sem conexão agora — mostrando o que já está guardado no aparelho.");
  }

  try {
    const [igrejas, avisos] = await Promise.all([
      buscarJson(cfg.drive.igrejasId).catch(() => null),
      buscarJson(cfg.drive.avisosId).catch(() => null)
    ]);
    const caixa = document.getElementById("igrejas");
    const itens = (igrejas && igrejas.itens) || [];
    caixa.innerHTML = itens.length
      ? "<ul>" + itens.map((i) => `<li>${i.nome} — ${i.cidade}/${i.uf || ""}</li>`).join("") + "</ul>"
      : "<p>Nenhuma igreja cadastrada ainda.</p>";
    const hoje = document.getElementById("hoje");
    const vigentes = ((avisos && avisos.itens) || []).filter((a) => !a.fim || new Date(a.fim) >= new Date());
    hoje.innerHTML = vigentes.length
      ? vigentes.map((a) => `<p><strong>${a.titulo}</strong><br>${a.texto}</p>`).join("")
      : "<p>Devocional de hoje e avisos aparecem aqui.</p>";
  } catch {
    texto(document.getElementById("igrejas"), "Sem conexão agora.");
  }
}

// Instalação: iOS mostra o passo a passo; navegadores com prompt ganham botão.
const ehIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const instalado = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
if (!instalado) document.getElementById("instalar").hidden = false;
let promptInstalar = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  promptInstalar = e;
  const botao = document.getElementById("instalar-botao");
  botao.hidden = false;
  botao.onclick = async () => { await promptInstalar.prompt(); promptInstalar = null; botao.hidden = true; };
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js"));
}
carregar();
