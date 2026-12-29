#!/usr/bin/env python3
"""Exporta os dados reais da Bíblia Hagah para o PWA (JSON estático).

Fontes (somente leitura):
  - ~/workspace/app-biblia/biblia.db          (SQLite)
  - ~/workspace/app-biblia/catalogo-mestre.json

Saída (padrão): <repo>/pwa/dados/
  livros.json                 66 livros (ordem, codigo, nome, abreviacao,
                              testamento, capitulos, versiculos) — nomes da BLIVRE
  blivre/<COD>.json           {codigo, nome, capitulos: [[texto v1, v2, ...], ...]}
  onbv/<COD>.json             idem (nome próprio da ONBV quando difere)
  busca-blivre.json           {formato, livros: [codigos na ordem],
                               versiculos: [[indice_livro, capitulo, versiculo,
                                             texto_normalizado_sem_acento], ...]}
  devocionais/<MM>.json       {mes, spurgeon: [...], daily_light: [...]}
                              Spurgeon PT manhã/noite (referência, título, texto,
                              autor, marcador de tradução por IA); Daily Light
                              só as referências encadeadas (sem texto).
  catalogo-resumo.json        módulos do catálogo-mestre só com
                              id, tipo, nome, versao, tamanho, licenca, selo
                              (selo = marcador; nas traduções/originais, que não
                              têm marcador, o campo canon do catálogo).
                              SEM drive_file_id, links ou qualquer ID do Drive.
  linha-tempo.json            eventos com título PT e ano (+ referências)
  lugares-resumo.json         nome PT/EN, lat/lng, nº de versículos, país
  rotas.json                  rotas com paradas e segmentos (coordenadas)
  ilustrados.json             temas e partes dos estudos ilustrados,
                              sem imagens binárias (só arquivo/legenda/crédito)
  utley-livros.json           volumes do Utley e livros cobertos

Regras: cânon de 66 livros (nenhum deuterocanônico no conteúdo exportado);
nenhuma chave/ID do Drive; JSON compacto (separadores mínimos, UTF-8).

Uso: python3 scripts/exportar-pwa.py [--db CAMINHO] [--catalogo CAMINHO]
                                     [--saida PASTA]
"""
import argparse
import json
import re
import sqlite3
import sys
import unicodedata
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
DB_PADRAO = Path.home() / "workspace/app-biblia/biblia.db"
CATALOGO_PADRAO = Path.home() / "workspace/app-biblia/catalogo-mestre.json"
SAIDA_PADRAO = REPO / "pwa/dados"

TRADUCOES = ("blivre", "onbv")
# Códigos deuterocanônicos conhecidos — nunca podem aparecer no conteúdo.
DEUTEROCANONICOS = {
    "TOB", "JDT", "1MA", "2MA", "WIS", "SIR", "BAR", "ESG", "SUS", "BEL",
    "1ES", "2ES", "MAN", "PS2", "ODA", "PSS", "3MA", "4MA",
}
# Padrões que denunciam vazamento de ID/link do Drive ou segredo.
PROIBIDOS = [
    re.compile(r"drive_file_id|pasta_drive|drive\.google|googleusercontent"),
    re.compile(r"(?i)\b(api[_-]?key|secret|senha|password|token)\b\s*[:=]"),
]


def gravar(caminho: Path, dados) -> int:
    caminho.parent.mkdir(parents=True, exist_ok=True)
    texto = json.dumps(dados, ensure_ascii=False, separators=(",", ":"))
    caminho.write_text(texto, encoding="utf-8")
    return len(texto.encode("utf-8"))


def normalizar(texto: str) -> str:
    """Minúsculas, sem acento, só letras/números/espaço (para busca)."""
    decomposto = unicodedata.normalize("NFKD", texto.lower())
    sem_acento = "".join(c for c in decomposto if not unicodedata.combining(c))
    limpo = re.sub(r"[^a-z0-9 ]+", " ", sem_acento)
    return re.sub(r"\s+", " ", limpo).strip()


def referencia_pt(nomes, codigo, capitulo, v_ini, v_fim):
    nome = nomes.get(codigo, codigo)
    if capitulo is None:
        return nome
    if v_ini is None:
        return f"{nome} {capitulo}"
    if v_fim and v_fim != v_ini:
        return f"{nome} {capitulo}:{v_ini}-{v_fim}"
    return f"{nome} {capitulo}:{v_ini}"


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--db", type=Path, default=DB_PADRAO)
    ap.add_argument("--catalogo", type=Path, default=CATALOGO_PADRAO)
    ap.add_argument("--saida", type=Path, default=SAIDA_PADRAO)
    args = ap.parse_args()
    saida = args.saida

    con = sqlite3.connect(f"file:{args.db}?mode=ro", uri=True)
    con.row_factory = sqlite3.Row
    resumo = []  # (arquivo, bytes, contagem)

    # ---------- livros (66) ----------
    livros = [dict(r) for r in con.execute(
        "SELECT ordem, codigo, nome, abreviacao, testamento, capitulos, versiculos"
        " FROM livros WHERE traducao_id='blivre' AND canon='protestante'"
        " ORDER BY ordem")]
    assert len(livros) == 66, f"esperados 66 livros, vieram {len(livros)}"
    codigos = [l["codigo"] for l in livros]
    assert not (set(codigos) & DEUTEROCANONICOS)
    nomes = {l["codigo"]: l["nome"] for l in livros}
    resumo.append(("livros.json", gravar(saida / "livros.json", livros),
                   f"{len(livros)} livros"))

    # ---------- texto BLIVRE / ONBV por livro ----------
    for traducao in TRADUCOES:
        nomes_trad = {r["codigo"]: r["nome"] for r in con.execute(
            "SELECT codigo, nome FROM livros WHERE traducao_id=?", (traducao,))}
        total_versos = 0
        total_bytes = 0
        for livro in livros:
            cod = livro["codigo"]
            capitulos = []
            atual = None
            for r in con.execute(
                    "SELECT capitulo, versiculo, texto FROM versiculos"
                    " WHERE traducao_id=? AND livro_codigo=?"
                    " ORDER BY capitulo, versiculo", (traducao, cod)):
                while len(capitulos) < r["capitulo"]:
                    capitulos.append([])
                versos = capitulos[r["capitulo"] - 1]
                while len(versos) < r["versiculo"] - 1:
                    versos.append("")  # lacuna de numeração, se um dia houver
                assert len(versos) == r["versiculo"] - 1, (traducao, cod, dict(r))
                versos.append(r["texto"])
                total_versos += 1
            assert len(capitulos) == livro["capitulos"], (traducao, cod)
            dados = {"codigo": cod, "nome": nomes_trad.get(cod, livro["nome"]),
                     "capitulos": capitulos}
            total_bytes += gravar(saida / traducao / f"{cod}.json", dados)
        esperado = con.execute(
            "SELECT versiculos FROM traducoes WHERE id=?", (traducao,)).fetchone()[0]
        assert total_versos == esperado, (traducao, total_versos, esperado)
        resumo.append((f"{traducao}/ ({len(livros)} arquivos)", total_bytes,
                       f"{total_versos} versículos, "
                       f"{sum(l['capitulos'] for l in livros)} capítulos"))

    # ---------- índice de busca BLIVRE ----------
    indice_livro = {cod: i for i, cod in enumerate(codigos)}
    busca = []
    for r in con.execute(
            "SELECT livro_codigo, capitulo, versiculo, texto FROM versiculos"
            " WHERE traducao_id='blivre'"):
        busca.append((indice_livro[r["livro_codigo"]], r["capitulo"],
                      r["versiculo"], normalizar(r["texto"])))
    busca.sort()
    dados_busca = {
        "formato": "versiculos: [indice em livros, capitulo, versiculo, "
                   "texto normalizado sem acento]",
        "livros": codigos,
        "versiculos": [list(v) for v in busca],
    }
    resumo.append(("busca-blivre.json",
                   gravar(saida / "busca-blivre.json", dados_busca),
                   f"{len(busca)} versículos indexados"))

    # ---------- devocionais por mês ----------
    total_spurgeon = total_daily = 0
    for mes in range(1, 13):
        spurgeon = []
        for r in con.execute(
                "SELECT dia, periodo, referencia, livro_codigo, capitulo,"
                " versiculo_inicio, versiculo_fim, titulo_pt, texto_pt, autor,"
                " obra, marcador_traducao, licenca FROM devocionais"
                " WHERE fonte_id='spurgeon-manha-noite' AND mes=?"
                " ORDER BY dia, CASE periodo WHEN 'manha' THEN 0 ELSE 1 END",
                (mes,)):
            assert r["livro_codigo"] in nomes, dict(r)
            spurgeon.append({
                "dia": r["dia"], "periodo": r["periodo"],
                "referencia": referencia_pt(nomes, r["livro_codigo"], r["capitulo"],
                                            r["versiculo_inicio"], r["versiculo_fim"]),
                "referencia_original": r["referencia"],
                "livro": r["livro_codigo"], "capitulo": r["capitulo"],
                "versiculo_inicio": r["versiculo_inicio"],
                "versiculo_fim": r["versiculo_fim"],
                "titulo": r["titulo_pt"], "texto": r["texto_pt"],
                "autor": r["autor"], "obra": r["obra"],
                "marcador_traducao": r["marcador_traducao"],
                "licenca": r["licenca"],
            })
        daily = []
        for r in con.execute(
                "SELECT dia, periodo, autor, obra, referencias_json, licenca"
                " FROM devocionais WHERE fonte_id='daily-light' AND mes=?"
                " ORDER BY dia, CASE periodo WHEN 'manha' THEN 0 ELSE 1 END", (mes,)):
            refs = json.loads(r["referencias_json"] or "[]")
            for ref in refs:
                assert ref["livro_codigo"] in nomes, ref
            daily.append({
                "dia": r["dia"], "periodo": r["periodo"],
                "autor": r["autor"], "obra": r["obra"],
                "referencias": [{
                    "livro": ref["livro_codigo"], "capitulo": ref["capitulo"],
                    "versiculo_inicio": ref["versiculo_inicio"],
                    "versiculo_fim": ref["versiculo_fim"],
                    "referencia": referencia_pt(
                        nomes, ref["livro_codigo"], ref["capitulo"],
                        ref["versiculo_inicio"], ref["versiculo_fim"]),
                } for ref in refs],
                "licenca": r["licenca"],
            })
        total_spurgeon += len(spurgeon)
        total_daily += len(daily)
        resumo.append((f"devocionais/{mes:02d}.json",
                       gravar(saida / "devocionais" / f"{mes:02d}.json",
                              {"mes": mes, "spurgeon": spurgeon,
                               "daily_light": daily}),
                       f"{len(spurgeon)} Spurgeon + {len(daily)} Daily Light"))
    assert total_spurgeon == 732 and total_daily == 732, (total_spurgeon, total_daily)

    # ---------- catálogo-resumo (sem IDs/links do Drive) ----------
    catalogo = json.loads(args.catalogo.read_text(encoding="utf-8"))
    modulos = []
    for m in catalogo["modulos"]:
        selo = m.get("marcador")
        if not selo:  # traduções e originais não têm marcador no catálogo
            selo = m.get("canon") or ""
            if m.get("fora_do_canon_padrao"):
                selo = f"{selo} (fora do cânon padrão)"
        modulos.append({
            "id": m["id"], "tipo": m["tipo"], "nome": m["nome"],
            "versao": m["versao"], "tamanho": m["tamanho_bytes"],
            "licenca": m["licenca"], "selo": selo,
        })
    resumo.append(("catalogo-resumo.json",
                   gravar(saida / "catalogo-resumo.json", modulos),
                   f"{len(modulos)} módulos"))

    # ---------- linha do tempo ----------
    eventos = []
    cronologia = marcador_tl = None
    for r in con.execute(
            "SELECT titulo_pt, titulo_en, ano_inicio, ano_rotulo, duracao,"
            " versiculos_json, lugares_json, cronologia, marcador,"
            " titulo_pt_marcador FROM eventos_linha_tempo"
            " ORDER BY ano_inicio, id"):
        cronologia, marcador_tl = r["cronologia"], r["marcador"]
        eventos.append({
            "titulo": r["titulo_pt"], "titulo_en": r["titulo_en"],
            "ano": r["ano_inicio"], "ano_rotulo": r["ano_rotulo"],
            "duracao": r["duracao"],
            "versiculos": json.loads(r["versiculos_json"] or "[]"),
            "lugares": json.loads(r["lugares_json"] or "[]"),
            "titulo_marcador": r["titulo_pt_marcador"],
        })
    resumo.append(("linha-tempo.json",
                   gravar(saida / "linha-tempo.json",
                          {"cronologia": cronologia, "marcador": marcador_tl,
                           "eventos": eventos}),
                   f"{len(eventos)} eventos"))

    # ---------- lugares (resumo) ----------
    lugares = [{
        "id": r["id"], "nome_pt": r["nome_pt"], "nome_en": r["nome_en"],
        "lat": r["latitude"], "lng": r["longitude"],
        "versiculos": r["total_versiculos"], "pais": r["pais_pt"],
    } for r in con.execute(
        "SELECT id, nome_pt, nome_en, latitude, longitude, total_versiculos,"
        " pais_pt FROM lugares ORDER BY nome_en")]
    resumo.append(("lugares-resumo.json",
                   gravar(saida / "lugares-resumo.json", lugares),
                   f"{len(lugares)} lugares "
                   f"({sum(1 for l in lugares if l['lat'] is not None)} com coordenadas, "
                   f"{sum(1 for l in lugares if l['nome_pt'])} com nome PT)"))

    # ---------- rotas ----------
    rotas = []
    total_paradas = 0
    for r in con.execute("SELECT id, nome_pt, descricao_pt, marcador,"
                         " nota_incerteza FROM rotas ORDER BY id"):
        paradas = [{
            "ordem": p["ordem"], "nome": p["nome_pt"], "lugar_id": p["lugar_id"],
            "lat": p["latitude"], "lng": p["longitude"], "livro": p["livro"],
            "capitulo": p["capitulo"], "versiculo": p["versiculo"],
        } for p in con.execute(
            "SELECT ordem, nome_pt, lugar_id, latitude, longitude, livro,"
            " capitulo, versiculo FROM rota_paradas WHERE rota_id=?"
            " ORDER BY ordem", (r["id"],))]
        segmentos = [json.loads(s["coordenadas_json"]) for s in con.execute(
            "SELECT coordenadas_json FROM rota_segmentos WHERE rota_id=?"
            " ORDER BY segmento", (r["id"],))]
        total_paradas += len(paradas)
        rotas.append({"id": r["id"], "nome": r["nome_pt"],
                      "descricao": r["descricao_pt"], "marcador": r["marcador"],
                      "nota_incerteza": r["nota_incerteza"],
                      "paradas": paradas, "segmentos": segmentos})
    # Segmentos cujo rota_id não existe na tabela rotas (no banco atual:
    # "paulo-todas", 67 segmentos) vão à parte, sem inventar vínculo.
    ids_rotas = {r["id"] for r in rotas}
    avulsos = {}
    for s_ in con.execute("SELECT rota_id, coordenadas_json FROM rota_segmentos"
                          " ORDER BY rota_id, segmento"):
        if s_["rota_id"] not in ids_rotas:
            avulsos.setdefault(s_["rota_id"], []).append(
                json.loads(s_["coordenadas_json"]))
    dados_rotas = {
        "rotas": rotas,
        "segmentos_avulsos": [
            {"rota_id": rid, "segmentos": segs,
             "nota": "segmentos no banco sem rota correspondente na tabela rotas"}
            for rid, segs in sorted(avulsos.items())],
    }
    resumo.append(("rotas.json", gravar(saida / "rotas.json", dados_rotas),
                   f"{len(rotas)} rotas, {total_paradas} paradas, "
                   f"{sum(len(v) for v in avulsos.values())} segmentos avulsos "
                   f"({', '.join(sorted(avulsos)) or 'nenhum'})"))

    # ---------- estudos ilustrados (sem imagens binárias) ----------
    temas = []
    total_partes = 0
    for t in con.execute(
            "SELECT id, titulo, descricao, fontes_json, lacunas_json, marcador,"
            " total_partes, total_imagens FROM estudos_ilustrados ORDER BY id"):
        partes = []
        for p in con.execute(
                "SELECT ordem, titulo, livro_codigo, capitulo, versiculo_ini,"
                " versiculo_fim, referencia, texto_blivre, texto_resumido,"
                " texto_nota, explicacao, notas_json, verbetes_json,"
                " veja_tambem_json, imagem_arquivo, imagem_legenda,"
                " imagem_credito, tipo_imagem FROM estudos_ilustrados_partes"
                " WHERE tema_id=? ORDER BY ordem", (t["id"],)):
            assert p["livro_codigo"] in nomes, dict(p)
            partes.append({
                "ordem": p["ordem"], "titulo": p["titulo"],
                "livro": p["livro_codigo"], "capitulo": p["capitulo"],
                "versiculo_inicio": p["versiculo_ini"],
                "versiculo_fim": p["versiculo_fim"],
                "referencia": p["referencia"] or referencia_pt(
                    nomes, p["livro_codigo"], p["capitulo"],
                    p["versiculo_ini"], p["versiculo_fim"]),
                "texto_blivre": p["texto_blivre"],
                "texto_resumido": bool(p["texto_resumido"]),
                "texto_nota": p["texto_nota"], "explicacao": p["explicacao"],
                "notas": json.loads(p["notas_json"] or "[]"),
                "verbetes": json.loads(p["verbetes_json"] or "[]"),
                "veja_tambem": json.loads(p["veja_tambem_json"] or "[]"),
                "imagem": ({"arquivo": p["imagem_arquivo"],
                            "legenda": p["imagem_legenda"],
                            "credito": p["imagem_credito"],
                            "tipo": p["tipo_imagem"]}
                           if p["imagem_arquivo"] else None),
            })
        total_partes += len(partes)
        temas.append({
            "id": t["id"], "titulo": t["titulo"], "descricao": t["descricao"],
            "fontes": json.loads(t["fontes_json"] or "[]"),
            "lacunas": json.loads(t["lacunas_json"] or "[]"),
            "marcador": t["marcador"], "total_partes": t["total_partes"],
            "total_imagens": t["total_imagens"], "partes": partes,
        })
    resumo.append(("ilustrados.json",
                   gravar(saida / "ilustrados.json", temas),
                   f"{len(temas)} temas, {total_partes} partes"))

    # ---------- Utley: livros cobertos ----------
    volumes = []
    livros_cobertos = {}
    for r in con.execute(
            "SELECT e.id, e.titulo, e.autor, e.livros, e.ordem,"
            " (SELECT count(*) FROM estudos_secoes s WHERE s.estudo_id=e.id)"
            " AS secoes FROM estudos e ORDER BY e.ordem"):
        livros_vol = json.loads(r["livros"] or "[]")
        for cod in livros_vol:
            assert cod in nomes, (r["id"], cod)
            livros_cobertos.setdefault(cod, []).append(r["id"])
        volumes.append({"id": r["id"], "titulo": r["titulo"], "autor": r["autor"],
                        "livros": livros_vol, "secoes": r["secoes"]})
    utley = {
        "volumes": volumes,
        "livros_cobertos": [
            {"codigo": cod, "nome": nomes[cod], "volumes": livros_cobertos[cod]}
            for cod in codigos if cod in livros_cobertos],
    }
    resumo.append(("utley-livros.json",
                   gravar(saida / "utley-livros.json", utley),
                   f"{len(volumes)} volumes, "
                   f"{len(utley['livros_cobertos'])} livros cobertos"))

    con.close()

    # ---------- verificação final: nada proibido nos arquivos gerados ----------
    arquivos = sorted(saida.rglob("*.json"))
    for arq in arquivos:
        texto = arq.read_text(encoding="utf-8")
        for padrao in PROIBIDOS:
            achado = padrao.search(texto)
            assert not achado, f"{arq}: padrão proibido {achado.group(0)!r}"
        json.loads(texto)  # JSON válido

    total = sum(b for _, b, _ in resumo)
    print(f"Saída: {saida}  ({len(arquivos)} arquivos JSON)")
    for nome, bytes_, contagem in resumo:
        print(f"  {nome:<28} {bytes_:>10,} bytes  {contagem}")
    print(f"  {'TOTAL':<28} {total:>10,} bytes  ({total / 1048576:.2f} MiB)")
    print("Verificações OK: 66 livros, contagens de versículos conferem com a "
          "tabela traducoes, sem deuterocanônicos, sem IDs/links do Drive, "
          "JSON válido em todos os arquivos.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
