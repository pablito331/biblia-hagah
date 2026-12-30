// Compartilhar versículo do dia, devocional, estudo e combo (cartão em
// imagem). Folha de opções: compartilhar do aparelho (Web Share com
// arquivo), Facebook, Instagram Story, Instagram Feed, baixar imagem e
// copiar texto. Nada é postado automaticamente: cada opção abre o
// compositor/app da rede ou baixa a imagem, e a pessoa confirma lá.
// - Facebook: abre o compositor oficial (sharer) com o texto; a imagem
//   é baixada para anexar, pois o sharer web não recebe arquivo.
// - Graça de hoje: publica a imagem/texto no próprio Hagah por 24h.
// - Instagram: não há postagem web oficial; gera a imagem no formato
//   certo (Story 1080x1920, Feed 1080x1350), copia a legenda e abre o
//   Instagram para a pessoa publicar. No celular, "Compartilhar" do
//   aparelho também deixa escolher Instagram Story/Feed direto.
(function () {
  function quebrar(ctx, texto, largura) {
    const palavras = String(texto || "").split(/\s+/); const linhas = []; let atual = "";
    for (const p of palavras) {
      const teste = atual ? atual + " " + p : p;
      if (ctx.measureText(teste).width > largura && atual) { linhas.push(atual); atual = p; }
      else atual = teste;
    }
    if (atual) linhas.push(atual);
    return linhas;
  }
  // formato: "feed" 1080x1350 (padrão) ou "story" 1080x1920.
  async function cartao({ titulo, versiculo, referencia, devocional, autor, selo }, formato) {
    const altura = formato === "story" ? 1920 : 1350;
    const c = document.createElement("canvas"); c.width = 1080; c.height = altura;
    const ctx = c.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, 0, altura);
    g.addColorStop(0, "#2e3d1e"); g.addColorStop(1, "#556b2f");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, altura);
    ctx.fillStyle = "#f7f3ea"; ctx.textAlign = "center";
    const topo = formato === "story" ? 300 : 110;
    ctx.font = "700 44px Georgia, serif";
    ctx.fillText(titulo || "Bíblia Hagah", 540, topo);
    ctx.font = "32px Georgia, serif"; ctx.fillStyle = "#e8dfc8";
    ctx.fillText("הגה · meditar na Palavra", 540, topo + 50);
    let y = topo + 150;
    if (versiculo) {
      ctx.fillStyle = "#fffdf7"; ctx.font = "italic 52px Georgia, serif";
      const maxLinhas = devocional ? 5 : (formato === "story" ? 16 : 11);
      const linhas = quebrar(ctx, "“" + versiculo + "”", 880);
      for (const l of linhas.slice(0, maxLinhas)) { ctx.fillText(l, 540, y); y += 68; }
      if (linhas.length > maxLinhas) { ctx.fillText("…", 540, y); y += 68; }
      if (referencia) { ctx.font = "700 38px Georgia, serif"; ctx.fillStyle = "#e8dfc8"; ctx.fillText(referencia, 540, y + 10); y += 90; }
    }
    if (devocional) {
      y += 30; ctx.strokeStyle = "rgba(247,243,234,.5)"; ctx.beginPath();
      ctx.moveTo(240, y); ctx.lineTo(840, y); ctx.stroke(); y += 70;
      ctx.fillStyle = "#fffdf7"; ctx.font = "38px Georgia, serif";
      const trecho = devocional.length > 520 ? devocional.slice(0, 520).trim() + "…" : devocional;
      const reserva = (autor ? 76 : 0) + (selo ? 46 : 0) + 40;
      const maxDev = Math.max(1, Math.floor((altura - reserva - y) / 52));
      for (const l of quebrar(ctx, trecho, 880).slice(0, maxDev)) { ctx.fillText(l, 540, y); y += 52; }
      if (autor) { ctx.font = "italic 34px Georgia, serif"; ctx.fillStyle = "#e8dfc8"; ctx.fillText("— " + autor, 540, y + 16); y += 60; }
      if (selo) { ctx.font = "26px sans-serif"; ctx.fillText(selo, 540, y + 10); }
    }
    return new Promise((res) => c.toBlob(res, "image/png"));
  }

  function baixar(imagem, nome) {
    if (!imagem) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(imagem);
    a.download = nome || "hagah.png";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function copiar(texto) {
    if (navigator.clipboard && texto) {
      try { await navigator.clipboard.writeText(texto); return true; } catch { return false; }
    }
    return false;
  }
  // No PC (Windows), o compartilhamento nativo pode travar a tela.
  // Lá, só Facebook/Instagram/baixar/copiar. No celular, mantém o
  // compartilhamento do aparelho.
  function ehAparelhoMovel() {
    if (navigator.userAgentData && navigator.userAgentData.mobile) return true;
    if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "")) return true;
    return !!(window.matchMedia && matchMedia("(pointer: coarse)").matches &&
      Math.min(screen.width || 9999, screen.height || 9999) <= 820);
  }
  async function webShare({ titulo, texto, imagem }) {
    if (!ehAparelhoMovel()) {
      baixar(imagem); await copiar(texto);
      return "baixado";
    }
    const arquivo = imagem ? new File([imagem], "hagah.png", { type: "image/png" }) : null;
    if (arquivo && navigator.canShare && navigator.canShare({ files: [arquivo] })) {
      try { await navigator.share({ title: titulo, text: texto, files: [arquivo] }); return "compartilhado"; }
      catch { return "cancelado"; }
    }
    if (navigator.share) {
      try { await navigator.share({ title: titulo, text: texto }); return "compartilhado"; }
      catch { return "cancelado"; }
    }
    baixar(imagem); await copiar(texto);
    return "baixado";
  }

  // Folha de opções. gerarImagem(formato) devolve o cartão no tamanho
  // certo; sem ele, usa a imagem pronta (feed).
  function folha({ titulo, texto, imagem, gerarImagem, graca }) {
    return new Promise((resolve) => {
      const fundo = document.createElement("div");
      fundo.setAttribute("role", "dialog");
      fundo.setAttribute("aria-label", "Compartilhar");
      fundo.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;" +
        "display:flex;align-items:flex-end;justify-content:center";
      const caixa = document.createElement("div");
      caixa.style.cssText = "background:var(--fundo,#fff);color:var(--texto,#222);width:100%;" +
        "max-width:520px;border-radius:16px 16px 0 0;padding:18px;display:grid;gap:10px;" +
        "max-height:88vh;overflow:auto";
      const h = document.createElement("strong");
      h.textContent = "Compartilhar";
      h.style.fontSize = "18px";
      caixa.appendChild(h);
      const nota = document.createElement("p");
      nota.className = "muted";
      nota.textContent = "Você confirma a postagem na rede social. Nada é publicado sozinho.";
      caixa.appendChild(nota);
      const status = document.createElement("p");
      status.className = "muted"; status.setAttribute("role", "status");

      const fechar = (resultado) => { fundo.remove(); resolve(resultado); };
      fundo.addEventListener("click", (e) => { if (e.target === fundo) fechar("cancelado"); });

      async function imagemDe(formato) {
        if (gerarImagem) return gerarImagem(formato);
        return imagem;
      }
      function opcao(rotulo, acao) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "secundario"; b.textContent = rotulo;
        b.style.minHeight = "48px"; b.style.textAlign = "left";
        b.onclick = async () => {
          b.disabled = true;
          try { await acao(); } catch { status.textContent = "Não consegui agora. Tente de novo."; }
          b.disabled = false;
        };
        caixa.appendChild(b);
        return b;
      }

      async function publicarGraca() {
        const supa = window.HagahSupabase;
        const sessao = supa && supa.sessao ? supa.sessao() : null;
        if (!supa || !sessao || !sessao.id || !sessao.token) {
          status.textContent = "Entre no Perfil para publicar na Graça de hoje.";
          return;
        }
        const cfg = supa.config && supa.config();
        if (!cfg) { status.textContent = "Não consegui publicar agora."; return; }
        status.textContent = "Publicando na Graça de hoje…";
        const dados = graca || {};
        const blob = await imagemDe("feed");
        let midiaUrl = null, midiaCaminho = null;
        if (blob) {
          const ext = (blob.type || "").includes("jpeg") ? "jpg" : "png";
          midiaCaminho = sessao.id + "/" + Date.now() + "-compartilhar." + ext;
          const up = await fetch(cfg.url + "/storage/v1/object/gracas-hoje/" + midiaCaminho, {
            method: "POST",
            headers: { apikey: cfg.anon, Authorization: "Bearer " + sessao.token,
              "Content-Type": blob.type || "image/png" },
            body: blob,
          });
          if (!up.ok) throw new Error("upload");
          midiaUrl = cfg.url + "/storage/v1/object/public/gracas-hoje/" + midiaCaminho;
        }
        await supa.rest("POST", "/rest/v1/perfis", { id: sessao.id },
          { prefer: "resolution=ignore-duplicates,return=minimal" });
        const perfil = await supa.rest("GET",
          "/rest/v1/perfis?select=igreja_id&id=eq." + encodeURIComponent(sessao.id));
        const igrejaId = perfil.ok && perfil.dados && perfil.dados[0]
          ? perfil.dados[0].igreja_id : null;
        const r = await supa.rest("POST", "/rest/v1/gracas_hoje", {
          perfil_id: sessao.id,
          igreja_id: igrejaId || null,
          tipo: blob ? "foto" : (dados.tipo || "versiculo"),
          texto: String(dados.texto || texto || titulo || "").slice(0, 2000) || null,
          referencia: dados.referencia || null,
          midia_url: midiaUrl,
          midia_caminho: midiaCaminho,
        }, { prefer: "return=minimal" });
        if (!r.ok) throw new Error("graca");
        status.textContent = "Publicado na Graça de hoje por 24 horas.";
      }

      opcao("✨ Graça de hoje", publicarGraca);
      if (ehAparelhoMovel() && navigator.share) {
        opcao("📤 Compartilhar (aparelho)", async () => {
          const r = await webShare({ titulo, texto, imagem: await imagemDe("feed") });
          if (r !== "cancelado") fechar(r);
        });
      }
      opcao("📘 Facebook", async () => {
        // Baixa o cartão para anexar e abre o compositor oficial com o texto.
        baixar(await imagemDe("feed"), "hagah-facebook.png");
        await copiar(texto);
        const url = "https://www.facebook.com/sharer/sharer.php?u=" +
          encodeURIComponent(location.href) + "&quote=" + encodeURIComponent(texto || "");
        window.open(url, "_blank", "noopener");
        status.textContent = "Imagem baixada e texto copiado. No Facebook, anexe a imagem e confirme.";
      });
      opcao("📸 Instagram — Story", async () => {
        baixar(await imagemDe("story"), "hagah-story.png");
        await copiar(texto);
        window.open("https://www.instagram.com/", "_blank", "noopener");
        status.textContent = "Imagem de Story baixada e legenda copiada. Publique no Instagram quando quiser.";
      });
      opcao("🖼️ Instagram — Feed", async () => {
        baixar(await imagemDe("feed"), "hagah-feed.png");
        await copiar(texto);
        window.open("https://www.instagram.com/", "_blank", "noopener");
        status.textContent = "Imagem de Feed baixada e legenda copiada. Publique no Instagram quando quiser.";
      });
      opcao("⬇️ Baixar imagem", async () => {
        baixar(await imagemDe("feed"));
        status.textContent = "Imagem baixada.";
      });
      opcao("📋 Copiar texto", async () => {
        status.textContent = await copiar(texto) ? "Texto copiado." : "Não consegui copiar neste aparelho.";
      });
      const cancelar = document.createElement("button");
      cancelar.type = "button"; cancelar.className = "secundario";
      cancelar.textContent = "Cancelar"; cancelar.style.minHeight = "48px";
      cancelar.onclick = () => fechar("cancelado");
      caixa.appendChild(status);
      caixa.appendChild(cancelar);
      fundo.appendChild(caixa);
      document.body.appendChild(fundo);
      cancelar.focus();
    });
  }

  function compartilhar(dados) {
    if (typeof document === "undefined" || !document.body) return webShare(dados);
    return folha(dados);
  }
  function comCartao(titulo, texto, dadosCartao, graca) {
    return compartilhar({
      titulo, texto, graca,
      gerarImagem: (formato) => cartao(dadosCartao, formato),
    });
  }

  window.HagahCompartilhar = {
    generico: compartilhar,
    versiculo: (texto, referencia, anotacao, tituloCartao, imagemUrl) => compartilhar({
      titulo: (tituloCartao || "Versículo do dia") + " — Bíblia Hagah",
      texto: `${texto} — ${referencia}${imagemUrl ? "\nImagem: YouVersion" : ""}${anotacao ? "\n\nMinha anotação: " + anotacao : ""}`,
      graca: { tipo: "versiculo", texto, referencia },
      gerarImagem: async (formato) => {
        // Baixa/compartilha a própria imagem exibida (cache do navegador);
        // se a origem bloquear, cai no cartão nosso.
        if (imagemUrl && !anotacao) {
          try {
            const r = await fetch(imagemUrl, { cache: "force-cache" });
            if (r.ok) { const b = await r.blob(); if (b && b.size) return b; }
          } catch {}
        }
        return cartao({ titulo: tituloCartao || "Versículo do dia", versiculo: texto, referencia,
          devocional: anotacao ? "Minha anotação: " + anotacao : "" }, formato);
      },
    }),
    devocional: ({ titulo, texto, autor, selo, referencia }) => comCartao(
      (titulo || "Devocional") + " — Bíblia Hagah",
      `${titulo ? titulo + "\n" : ""}${texto}\n— ${autor || ""}${selo ? "\n" + selo : ""}`,
      { titulo: titulo || "Devocional de hoje", devocional: texto, autor, selo, referencia },
      { tipo: "estudo", texto, referencia }),
    estudo: ({ titulo, texto, autor, selo, anotacao }) => comCartao(
      (titulo || "Estudo") + " — Bíblia Hagah",
      `${titulo || "Estudo"}\n${texto || ""}${autor ? "\nFonte: " + autor : ""}${selo ? "\n" + selo : ""}${anotacao ? "\n\nMinha anotação: " + anotacao : ""}`,
      { titulo: titulo || "Estudo",
        devocional: (texto || "") + (anotacao ? "\n\nMinha anotação: " + anotacao : ""),
        autor, selo },
      { tipo: "estudo", texto: (texto || "") + (anotacao ? "\n\nMinha anotação: " + anotacao : "") }),
    combo: ({ versiculo, referencia, titulo, texto, autor, selo }) => comCartao(
      "Versículo e devocional — Bíblia Hagah",
      `${versiculo} — ${referencia}\n\n${titulo ? titulo + "\n" : ""}${texto}\n— ${autor || ""}${selo ? "\n" + selo : ""}`,
      { titulo: "Versículo e devocional", versiculo, referencia, devocional: texto, autor, selo },
      { tipo: "versiculo", texto: versiculo + "\n\n" + texto, referencia }),
  };
})();
