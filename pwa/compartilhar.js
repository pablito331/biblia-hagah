// Compartilhar versículo do dia, devocional e combo (cartão em imagem).
// Web Share API com arquivo quando disponível; fallback: baixar imagem / copiar texto.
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
  async function cartao({ titulo, versiculo, referencia, devocional, autor, selo }) {
    const c = document.createElement("canvas"); c.width = 1080; c.height = 1350;
    const ctx = c.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, 0, 1350);
    g.addColorStop(0, "#2e3d1e"); g.addColorStop(1, "#556b2f");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1350);
    ctx.fillStyle = "#f7f3ea"; ctx.textAlign = "center";
    ctx.font = "700 44px Georgia, serif";
    ctx.fillText(titulo || "Bíblia Hagah", 540, 110);
    ctx.font = "32px Georgia, serif"; ctx.fillStyle = "#e8dfc8";
    ctx.fillText("הגה · meditar na Palavra", 540, 160);
    let y = 260;
    if (versiculo) {
      ctx.fillStyle = "#fffdf7"; ctx.font = "italic 52px Georgia, serif";
      // Com devocional junto (combo), o versículo ocupa menos linhas para
      // autor e selo não caírem fora do cartão (1350px).
      const maxLinhas = devocional ? 5 : 11;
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
      const maxDev = Math.max(1, Math.floor((1350 - reserva - y) / 52));
      for (const l of quebrar(ctx, trecho, 880).slice(0, maxDev)) { ctx.fillText(l, 540, y); y += 52; }
      if (autor) { ctx.font = "italic 34px Georgia, serif"; ctx.fillStyle = "#e8dfc8"; ctx.fillText("— " + autor, 540, y + 16); y += 60; }
      if (selo) { ctx.font = "26px sans-serif"; ctx.fillText(selo, 540, y + 10); }
    }
    return new Promise((res) => c.toBlob(res, "image/png"));
  }
  async function compartilhar({ titulo, texto, imagem }) {
    const arquivo = imagem ? new File([imagem], "hagah.png", { type: "image/png" }) : null;
    if (arquivo && navigator.canShare && navigator.canShare({ files: [arquivo] })) {
      try { await navigator.share({ title: titulo, text: texto, files: [arquivo] }); return "compartilhado"; } catch { return "cancelado"; }
    }
    if (navigator.share) { try { await navigator.share({ title: titulo, text: texto }); return "compartilhado"; } catch { return "cancelado"; } }
    if (imagem) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(imagem); a.download = "hagah.png"; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
    if (navigator.clipboard && texto) await navigator.clipboard.writeText(texto).catch(() => {});
    return "baixado";
  }
  window.HagahCompartilhar = {
    versiculo: async (texto, referencia, anotacao, tituloCartao) => compartilhar({
      titulo: (tituloCartao || "Versículo do dia") + " — Bíblia Hagah",
      texto: `${texto} — ${referencia}${anotacao ? "\n\nMinha anotação: " + anotacao : ""}`,
      imagem: await cartao({ titulo: tituloCartao || "Versículo do dia", versiculo: texto, referencia,
        devocional: anotacao ? "Minha anotação: " + anotacao : "" }) }),
    devocional: async ({ titulo, texto, autor, selo, referencia }) => compartilhar({
      titulo: (titulo || "Devocional") + " — Bíblia Hagah",
      texto: `${titulo ? titulo + "\n" : ""}${texto}\n— ${autor || ""}${selo ? "\n" + selo : ""}`,
      imagem: await cartao({ titulo: titulo || "Devocional de hoje", devocional: texto, autor, selo, referencia }) }),
    estudo: async ({ titulo, texto, autor, selo, anotacao }) => compartilhar({
      titulo: (titulo || "Estudo") + " — Bíblia Hagah",
      texto: `${titulo || "Estudo"}\n${texto || ""}${autor ? "\nFonte: " + autor : ""}${selo ? "\n" + selo : ""}${anotacao ? "\n\nMinha anotação: " + anotacao : ""}`,
      imagem: await cartao({ titulo: titulo || "Estudo", devocional: (texto || "") + (anotacao ? "\n\nMinha anotação: " + anotacao : ""), autor, selo }) }),
    combo: async ({ versiculo, referencia, titulo, texto, autor, selo }) => compartilhar({
      titulo: "Versículo e devocional — Bíblia Hagah",
      texto: `${versiculo} — ${referencia}\n\n${titulo ? titulo + "\n" : ""}${texto}\n— ${autor || ""}${selo ? "\n" + selo : ""}`,
      imagem: await cartao({ titulo: "Versículo e devocional", versiculo, referencia, devocional: texto, autor, selo }) }),
  };
})();
