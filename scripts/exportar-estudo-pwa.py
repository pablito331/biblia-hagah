#!/usr/bin/env python3
"""Exporta os dados reais da aba Estudo do PWA Bíblia Hagah (sem mock).

Fonte (somente leitura): ~/workspace/app-biblia/biblia.db
Saída (padrão): <repo>/pwa/dados/
  utley/indice.json        livros cobertos + volumes extras (pesquisas,
                           tópicos especiais, seminário), com contagens
  utley/<COD>.json         texto completo do Utley por livro (todas as
                           seções: comentário, tópicos, contexto, abertura)
  utley/<extra>.json       idem para os volumes sem livro único
  historias.json           50 Histórias Bíblicas Livres, 598 quadros com
                           texto e imagem_url_original (Door43)
  temas.json               Deus e a Família: lições com texto completo
  ilustrados.json          estudos ilustrados (partes + imagens com
                           legenda/crédito/licença/autor/página)
  ilustrados-img/<tema>/   imagens redimensionadas p/ web (máx. 900px,
                           JPEG q80) a partir dos blobs do banco
  lugares-resumo.json      lugares com lat/lng, nome atual, país, região,
                           confiança e nº de versículos (superconjunto do
                           formato anterior; app.js não consome este arquivo)

Regras: cânon de 66 livros; nenhuma chave/ID/link do Drive; JSON compacto.
Uso: python3 scripts/exportar-estudo-pwa.py [--db CAMINHO] [--saida PASTA]
"""
import argparse
import io
import json
import re
import sqlite3
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
DB_PADRAO = Path.home() / "workspace/app-biblia/biblia.db"
SAIDA_PADRAO = REPO / "pwa/dados"

# Ramo do Utley -> livro ao qual a seção de abertura (livro_codigo NULL)
# pertence. Os demais ramos sem livro são volumes extras próprios.
RAMO_LIVRO = {
    "utley-genesis": "GEN", "utley-josue": "JOS", "utley-salmos-1": "PSA",
    "utley-isaias": "ISA", "utley-marcos": "MRK", "utley-atos": "ACT",
    "utley-joao": "JHN", "utley-romanos": "ROM", "utley-galatas": "GAL",
    "utley-hebreus": "HEB", "utley-apocalipse": "REV",
}
EXTRAS = {  # estudo_id -> (arquivo, título curto)
    "utley-otsurvey": ("pesquisa-at", "Pesquisa do Antigo Testamento"),
    "utley-ntsurvey": ("pesquisa-nt", "Pesquisa do Novo Testamento"),
    "utley-nt-special-topics": ("topicos-nt", "Tópicos Especiais do Novo Testamento"),
    "utley-seminar-textbook": ("seminario", "Seminário de Interpretação Bíblica"),
}
PROIBIDOS = re.compile(r"drive_file_id|pasta_drive|drive\.google|googleusercontent")


def gravar(caminho: Path, dados) -> int:
    caminho.parent.mkdir(parents=True, exist_ok=True)
    texto = json.dumps(dados, ensure_ascii=False, separators=(",", ":"))
    assert not PROIBIDOS.search(texto), f"vazamento proibido em {caminho}"
    caminho.write_text(texto, encoding="utf-8")
    return len(texto.encode("utf-8"))


def js(valor):
    if not valor:
        return None
    try:
        return json.loads(valor)
    except (ValueError, TypeError):
        return valor


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--db", type=Path, default=DB_PADRAO)
    ap.add_argument("--saida", type=Path, default=SAIDA_PADRAO)
    args = ap.parse_args()
    saida = args.saida
    con = sqlite3.connect(f"file:{args.db}?mode=ro", uri=True)
    con.row_factory = sqlite3.Row
    resumo = []

    nomes = {r["codigo"]: r["nome"] for r in con.execute(
        "SELECT codigo, nome FROM livros WHERE traducao_id='blivre'"
        " AND canon='protestante'")}
    assert len(nomes) == 66

    # ---------- Utley: texto completo por livro + volumes extras ----------
    estudos = {r["id"]: dict(r) for r in con.execute("SELECT * FROM estudos")}
    secoes = [dict(r) for r in con.execute(
        "SELECT * FROM estudos_secoes ORDER BY ordem, id")]
    assert len(secoes) == 4231, len(secoes)

    por_arquivo = {}  # arquivo -> {meta..., secoes: []}
    for s in secoes:
        if s["livro_codigo"]:
            arquivo, codigo = s["livro_codigo"], s["livro_codigo"]
        elif s["ramo"] in RAMO_LIVRO:
            codigo = RAMO_LIVRO[s["ramo"]]
            arquivo = codigo
        else:
            arquivo, codigo = EXTRAS[s["estudo_id"]][0], None
        grupo = por_arquivo.setdefault(arquivo, {
            "codigo": codigo, "volumes": [], "secoes": []})
        titulo_vol = estudos[s["estudo_id"]]["titulo"]
        if titulo_vol not in grupo["volumes"]:
            grupo["volumes"].append(titulo_vol)
        grupo["secoes"].append({
            "id": s["id"], "capitulo": s["capitulo"],
            "versiculo_inicio": s["versiculo_inicio"],
            "versiculo_fim": s["versiculo_fim"], "tipo": s["tipo"],
            "titulo": s["titulo"], "texto": s["texto"],
            "volume": titulo_vol,
        })

    utley_meta = next(iter(estudos.values()))
    base_meta = {"autor": utley_meta["autor"], "fonte": utley_meta["fonte"],
                 "licenca": utley_meta["licenca"], "marcador": utley_meta["marcador"]}
    indice_livros, indice_extras, total_bytes = [], [], 0
    ordem_livros = [r["codigo"] for r in con.execute(
        "SELECT codigo FROM livros WHERE traducao_id='blivre'"
        " AND canon='protestante' ORDER BY ordem")]
    for arquivo in sorted(por_arquivo,
                          key=lambda a: (ordem_livros.index(a)
                                         if a in ordem_livros else 99, a)):
        grupo = por_arquivo[arquivo]
        codigo = grupo["codigo"]
        nome = nomes[codigo] if codigo else EXTRAS[
            next(k for k, v in EXTRAS.items() if v[0] == arquivo)][1]
        capitulos = sorted({s["capitulo"] for s in grupo["secoes"]
                            if s["capitulo"] is not None})
        dados = {"codigo": codigo, "nome": nome, **base_meta,
                 "volumes": grupo["volumes"], "capitulos": capitulos,
                 "secoes": grupo["secoes"]}
        nbytes = gravar(saida / "utley" / f"{arquivo}.json", dados)
        total_bytes += nbytes
        entrada = {"codigo": codigo, "nome": nome, "arquivo": f"{arquivo}.json",
                   "volumes": grupo["volumes"], "secoes": len(grupo["secoes"]),
                   "capitulos": capitulos, "bytes": nbytes}
        (indice_livros if codigo else indice_extras).append(entrada)
    indice = {**base_meta, "total_secoes": len(secoes),
              "livros": indice_livros, "extras": indice_extras}
    resumo.append(("utley/indice.json",
                   gravar(saida / "utley/indice.json", indice),
                   f"{len(indice_livros)} livros + {len(indice_extras)} extras, "
                   f"{len(secoes)} seções"))
    resumo.append(("utley/*.json (soma)", total_bytes,
                   f"{len(por_arquivo)} arquivos de texto completo"))

    # ---------- Histórias Bíblicas Livres ----------
    historias = []
    for h in con.execute("SELECT * FROM historias ORDER BY numero"):
        quadros = [{"ordem": q["ordem"], "texto": q["texto"],
                    "imagem_url": q["imagem_url_original"]}
                   for q in con.execute(
                       "SELECT * FROM historias_quadros"
                       " WHERE historia_numero=? ORDER BY ordem", (h["numero"],))]
        historias.append({
            "numero": h["numero"], "titulo": h["titulo"],
            "referencia": h["referencia_biblica"], "marcador": h["marcador"],
            "licenca": h["licenca"], "creditos": h["creditos"],
            "quadros": quadros})
    total_quadros = sum(len(h["quadros"]) for h in historias)
    assert len(historias) == 50 and total_quadros == 598, (len(historias), total_quadros)
    resumo.append(("historias.json",
                   gravar(saida / "historias.json", {"historias": historias}),
                   f"50 histórias, {total_quadros} quadros"))

    # ---------- Temas: Deus e a Família ----------
    temas = {}
    for t in con.execute("SELECT * FROM estudos_tema ORDER BY ordem"):
        tema = temas.setdefault(t["estudo"], {
            "id": re.sub(r"[^a-z0-9]+", "-",
                         t["estudo"].lower().encode("ascii", "ignore").decode()
                         ).strip("-"),
            "titulo": t["estudo"], "autor": t["autor"],
            "marcador": t["marcador"], "licenca": t["licenca"],
            "creditos": t["creditos"], "licoes": []})
        tema["licoes"].append({"ordem": t["ordem"], "titulo": t["titulo"],
                               "texto": t["texto"]})
    lista_temas = list(temas.values())
    resumo.append(("temas.json",
                   gravar(saida / "temas.json", {"temas": lista_temas}),
                   "; ".join(f"{t['titulo']}: {len(t['licoes'])} lições"
                             for t in lista_temas)))

    # ---------- Ilustrados: imagens redimensionadas + JSON ----------
    from PIL import Image, ImageOps
    imagens = {}  # (tema_id, arquivo) -> meta exportada
    total_img_bytes = 0
    for img in con.execute("SELECT * FROM estudos_ilustrados_imagens"):
        nome_arq = Path(img["arquivo"]).stem + ".jpg"
        destino = saida / "ilustrados-img" / img["tema_id"] / nome_arq
        destino.parent.mkdir(parents=True, exist_ok=True)
        with Image.open(io.BytesIO(img["imagem_blob"])) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
            im.thumbnail((900, 900), Image.LANCZOS)
            im.save(destino, "JPEG", quality=80, optimize=True)
            largura, altura = im.size
        total_img_bytes += destino.stat().st_size
        imagens[(img["tema_id"], img["arquivo"])] = {
            "arquivo": nome_arq,
            "src": f"ilustrados-img/{img['tema_id']}/{nome_arq}",
            "titulo_commons": img["titulo_commons"], "autor": img["autor"],
            "licenca": img["licenca"], "pagina": img["pagina"],
            "url_original": img["url_original"],
            "largura": largura, "altura": altura,
            "descricao": img["descricao"]}
    assert len(imagens) == 68, len(imagens)
    resumo.append(("ilustrados-img/ (soma)", total_img_bytes,
                   "68 imagens ≤900px JPEG q80"))

    ilustrados = []
    for tema in con.execute("SELECT * FROM estudos_ilustrados"):
        partes = []
        for p in con.execute(
                "SELECT * FROM estudos_ilustrados_partes WHERE tema_id=?"
                " ORDER BY ordem", (tema["id"],)):
            imagem = None
            if p["imagem_arquivo"]:
                meta = dict(imagens[(tema["id"], p["imagem_arquivo"])])
                meta["legenda"] = p["imagem_legenda"]
                meta["credito"] = p["imagem_credito"]
                imagem = meta
            partes.append({
                "ordem": p["ordem"], "titulo": p["titulo"],
                "livro": p["livro_codigo"], "capitulo": p["capitulo"],
                "versiculo_inicio": p["versiculo_ini"],
                "versiculo_fim": p["versiculo_fim"],
                "referencia": p["referencia"],
                "texto_blivre": p["texto_blivre"],
                "texto_resumido": bool(p["texto_resumido"]),
                "texto_nota": p["texto_nota"], "explicacao": p["explicacao"],
                "notas": js(p["notas_json"]) or [],
                "verbetes": js(p["verbetes_json"]) or [],
                "veja_tambem": js(p["veja_tambem_json"]) or [],
                "imagem": imagem})
        ilustrados.append({
            "id": tema["id"], "titulo": tema["titulo"],
            "descricao": tema["descricao"],
            "fontes": js(tema["fontes_json"]) or [],
            "lacunas": js(tema["lacunas_json"]) or [],
            "marcador": tema["marcador"],
            "total_partes": tema["total_partes"],
            "total_imagens": tema["total_imagens"],
            "partes": partes,
            "imagens": [v for (tid, _), v in sorted(imagens.items())
                        if tid == tema["id"]]})
    resumo.append(("ilustrados.json",
                   gravar(saida / "ilustrados.json", ilustrados),
                   f"{len(ilustrados)} temas, "
                   f"{sum(len(t['partes']) for t in ilustrados)} partes, "
                   "68 imagens com legenda/crédito/licença"))

    # ---------- Lugares (mapas): superconjunto do resumo anterior ----------
    lugares = []
    for l in con.execute("SELECT * FROM lugares ORDER BY nome_en"):
        regiao = l["area_geografica"]
        if regiao and set(regiao) <= set("> "):
            regiao = None
        lugares.append({
            "id": l["id"], "nome_pt": l["nome_pt"], "nome_en": l["nome_en"],
            "lat": l["latitude"], "lng": l["longitude"],
            "nome_atual": l["nome_atual_pt"] or l["nome_atual_en"],
            "pais": l["pais_pt"], "regiao": regiao,
            "confianca": l["confianca_rotulo"],
            "versiculos": l["total_versiculos"],
            "marcador": l["marcador"]})
    resumo.append(("lugares-resumo.json",
                   gravar(saida / "lugares-resumo.json", lugares),
                   f"{len(lugares)} lugares, "
                   f"{sum(1 for l in lugares if l['lat'] is not None)} com lat/lng"))

    for arquivo, nbytes, contagem in resumo:
        print(f"{arquivo:28s} {nbytes:>10,} bytes  {contagem}")


if __name__ == "__main__":
    main()
