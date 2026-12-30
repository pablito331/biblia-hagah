// Service worker do Bíblia Hagah (PWA iPhone/Android/desktop).
// Estratégias:
// - App shell (HTML/CSS/JS/ícones/manifest): cache-first, atualiza em segundo plano.
// - Catálogo do Drive e JSON dinâmico (igrejas/avisos/devocionais/trocas):
//   stale-while-revalidate — abre offline com o último conteúdo e atualiza quando há rede.
// - Módulos baixados (.db.gz: traduções/estudos/devocionais): cache-first permanente
//   até a versão mudar no catálogo (o app confere o SHA-256 antes de usar).
// - Base embutida (BLIVRE+ONBV, quando empacotada em base/): pré-cache na instalação.
const VERSAO = "hagah-pwa-v42";
const SHELL = `${VERSAO}-shell`;
const DINAMICO = `${VERSAO}-dinamico`;
const MODULOS = `${VERSAO}-modulos`;

const ARQUIVOS_SHELL = [
  "./", "./index.html", "./app.js", "./supabase.js", "./estudo.js", "./comunidade.js", "./compartilhar.js", "./biblioteca.js", "./admin.js", "./atualizacao.js", "./dados/livros.json", "./estilo.css",
  "./manifest.webmanifest", "./config.js",
  "./icons/icon-192.png", "./icons/icon-512.png",
  "./icons/apple-touch-icon.png"
];
// Quando a base for empacotada, listar aqui: "./base/blivre.db.gz", "./base/onbv.db.gz"
const BASE_EMBUTIDA = [];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    // Um arquivo ausente (ex.: config.js fora do deploy) não pode derrubar
    // a instalação inteira: cache.addAll é tudo-ou-nada.
    await Promise.allSettled(ARQUIVOS_SHELL.filter(Boolean).map((u) => cache.add(u)));
    if (BASE_EMBUTIDA.length) {
      const modulos = await caches.open(MODULOS);
      await modulos.addAll(BASE_EMBUTIDA);
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const nomes = await caches.keys();
    await Promise.all(nomes.filter((n) => !n.startsWith(VERSAO)).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

// Atualização manual (atualizacao.js): botão Atualizar manda pular a espera.
self.addEventListener("message", (e) => {
  if (e.data && e.data.tipo === "PULAR_ESPERA") self.skipWaiting();
});

const ehDinamico = (url) =>
  /catalogo-mestre|igrejas\.json|avisos\.json|devocionais-aprovados\.json|trocas\.json|versao\.json/.test(url.pathname) ||
  url.hostname.endsWith("googleapis.com") || url.hostname.endsWith("googleusercontent.com");
const ehModulo = (url) => url.pathname.endsWith(".db.gz");

self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  // Supabase/YouVersion: sempre rede, nunca cache do shell.
  if (url.origin !== self.location.origin && !ehDinamico(url)) return;

  if (ehModulo(url)) {
    e.respondWith((async () => {
      const cache = await caches.open(MODULOS);
      const guardado = await cache.match(request);
      if (guardado) return guardado;
      const resposta = await fetch(request);
      if (resposta.ok) cache.put(request, resposta.clone());
      return resposta;
    })());
    return;
  }

  if (ehDinamico(url)) {
    e.respondWith((async () => {
      const cache = await caches.open(DINAMICO);
      const guardado = await cache.match(request);
      const rede = fetch(request).then((resposta) => {
        if (resposta.ok) cache.put(request, resposta.clone());
        return resposta;
      }).catch(() => guardado);
      return guardado || rede;
    })());
    return;
  }

  e.respondWith((async () => {
    const cache = await caches.open(SHELL);
    const guardado = await cache.match(request, { ignoreSearch: true });
    // Shell (HTML/JS/CSS/config): rede primeiro. Cache-first aqui fazia o
    // retorno do login Google rodar o app.js da versão anterior — cada
    // correção de sessão chegava um login atrasada. Offline, cai no cache.
    const ehShell = request.mode === "navigate" ||
      /\.(?:html|js|css|webmanifest)$/.test(url.pathname) ||
      url.pathname.endsWith("/");
    const rede = fetch(request).then((resposta) => {
      if (resposta.ok && url.origin === self.location.origin) cache.put(request, resposta.clone());
      return resposta;
    }).catch(() => guardado || cache.match("./index.html"));
    return ehShell ? rede : (guardado || rede);
  })());
});

self.addEventListener("push", (e) => {
  let dados = {}; try { dados = e.data ? e.data.json() : {}; } catch {}
  e.waitUntil(self.registration.showNotification(dados.titulo || "Bíblia Hagah", {
    body: dados.texto || "Você tem uma novidade na Comunidade.",
    icon: "icons/icon-192.png", badge: "icons/icon-192.png",
    data: { url: dados.url || "./#comunidade" }
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then((janelas)=>{
    for (const j of janelas) if ("focus" in j) return j.focus();
    return clients.openWindow((e.notification.data && e.notification.data.url) || "./");
  }));
});
