#!/usr/bin/env python3
"""Completa o léxico PT do Bíblia Hagah com marcador de fonte por sentido.

Decisão do Pablo (28/12/2026): "tem que ficar completo" — sentidos de IA
podem entrar DESDE QUE marcados claramente como IA/sem revisão humana,
separados dos sentidos humanos. Devocional continua proibido por IA;
isto é só léxico/gloss. Aprovado também importar os termos humanos do
Door43 pt-br_tw ("Blz faz", 28/12/2026).

Cria a tabela `lexico_sentidos_pt`: uma linha por sentido, cada uma com
fonte + origem + marcador pronto para a tela. Nada é misturado sem
marcador. Fontes, em ordem de prioridade de exibição:

1. Door43 translationWords PT (CC BY-SA 4.0) — humano conferido
   (nível 3). Tabela própria `termos_biblicos_pt` via
   importar_termos_pt.py; aqui os artigos viram sentidos ligados ao
   Strong, marcados "humano_conferido".
2. UBS Dictionary of Biblical Hebrew PT (CC BY-SA 4.0) — TODOS os
   sentidos: AIGenerated=False => "humano"; AIGenerated=True =>
   "ia_sem_revisao" (antes descartados; agora entram marcados).
3. UBS Dictionary of the Greek NT PT (CC BY-SA 4.0) — arquivo PT sem
   marcação AIGenerated e sem declaração de revisão => todos marcados
   "revisao_nao_confirmada" (issue aberta à UBS em 26/12/2026).
4. Léxico da Bíblia Interlinear (CC BY-SA 4.0) — IA declarada sem
   revisão humana; entra SÓ como complemento onde o Strong não tem
   nenhum sentido PT da UBS (lacuna real), marcado "ia_sem_revisao".

Idempotente: apaga e recria só `lexico_sentidos_pt` e os registros
desta importação em `fontes_originais`. Não toca em lexico.gloss_pt /
significado_pt (sentidos humanos já importados) nem em gloss contextual.
"""
import ast
import collections
import csv
import hashlib
import json
import re
import sqlite3
import subprocess
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parent
DB = BASE / "biblia.db"
UBS_HEB = BASE / "fontes/ubs-open-license/dictionaries/hebrew/JSON/UBSHebrewDic-v0.9.4-pt.JSON"
UBS_GRK = BASE / "fontes/ubs-open-license/dictionaries/greek/JSON/UBSGreekNTDic-v1.1-pt.JSON"
INTERLINEAR = BASE / "fontes/biblia-interlinear-dados/data/lexicon_pt"

MARCADORES = {
    "humano_conferido": "Fonte humana conferida",
    "humano": "Fonte humana",
    "revisao_nao_confirmada": "Revisão não confirmada",
    "ia_sem_revisao": "IA — sem revisão humana",
}
PRIORIDADE = {"humano_conferido": 1, "humano": 1,
              "revisao_nao_confirmada": 2, "ia_sem_revisao": 3}


def lista(v):
    if isinstance(v, list):
        return v
    if isinstance(v, str) and v.startswith("["):
        try:
            return ast.literal_eval(v)
        except (ValueError, SyntaxError):
            return []
    return []


def norm_strong(codigo):
    """H4428/G0026; código aramaico Axxxx da UBS vira Hxxxx (léxico AT)."""
    m = re.match(r"([HGA])0*(\d+)", codigo or "")
    if not m:
        return None
    letra = "H" if m.group(1) in "HA" else "G"
    return f"{letra}{int(m.group(2)):04d}"


def sentidos_ubs(caminho, idioma):
    """(strong_base, idioma, lemma, gloss, definicao, origem, ref) por sentido."""
    dados = json.loads(caminho.read_text(encoding="utf-8"))
    saida = []
    for e in dados:
        codigos = [norm_strong(c) for c in e.get("StrongCodes") or []]
        codigos = [c for c in codigos if c]
        if not codigos:
            continue
        for bf in e.get("BaseForms") or []:
            for m in bf.get("LEXMeanings") or []:
                for s in m.get("LEXSenses") or []:
                    glosas = [str(g).strip() for g in lista(s.get("Glosses"))
                              if g and str(g).strip()]
                    if not glosas:
                        continue
                    if idioma == "hebraico":
                        origem = ("ia_sem_revisao"
                                  if str(s.get("AIGenerated")).lower() == "true"
                                  else "humano")
                    else:
                        origem = "revisao_nao_confirmada"
                    definicao = (s.get("DefinitionShort") or "").strip()
                    for codigo in codigos:
                        saida.append((codigo, idioma, e.get("Lemma") or "",
                                      "; ".join(glosas), definicao, origem,
                                      m.get("LEXID") or ""))
    return saida


def sentidos_interlinear(cobertos):
    """Só lacuna: Strong sem nenhum sentido PT da UBS."""
    saida, total = [], 0
    for arq in sorted(INTERLINEAR.glob("lex*.tsv")):
        for row in csv.DictReader(arq.open(encoding="utf-8"), delimiter="\t"):
            total += 1
            codigo = norm_strong(row["key"])
            significado = (row.get("meaning") or "").strip()
            if not codigo or not significado or codigo in cobertos:
                continue
            idioma = "hebraico" if codigo.startswith("H") else "grego"
            saida.append((codigo, idioma, "", significado,
                          (row.get("origin") or "").strip(),
                          "ia_sem_revisao", arq.name))
    return saida, total


def main():
    # 1) Door43: tabela própria (script já existente, idempotente)
    subprocess.run([sys.executable, str(BASE / "importar_termos_pt.py")],
                   check=True)

    con = sqlite3.connect(DB)
    con.execute("PRAGMA journal_mode=WAL")

    antes = dict(con.execute(
        "SELECT idioma, SUM(gloss_pt IS NOT NULL AND gloss_pt<>'') "
        "FROM lexico GROUP BY idioma").fetchall())

    heb = sentidos_ubs(UBS_HEB, "hebraico")
    grk = sentidos_ubs(UBS_GRK, "grego")
    cobertos = {s[0] for s in heb + grk}
    inter, inter_total = sentidos_interlinear(cobertos)

    # Door43 como sentidos ligados ao Strong
    door = []
    for titulo, strongs, definicao in con.execute(
            "SELECT titulo, strongs, definicao_pt FROM termos_biblicos_pt"):
        for codigo in (strongs or "").split(","):
            codigo = norm_strong(codigo.strip())
            if codigo and titulo:
                idioma = "hebraico" if codigo.startswith("H") else "grego"
                door.append((codigo, idioma, "", titulo, definicao or "",
                             "humano_conferido", "door43-pt-br-tw"))
    # marcador também na tabela de termos
    cols = {r[1] for r in con.execute("PRAGMA table_info(termos_biblicos_pt)")}
    for col in ("origem", "marcador_pt"):
        if col not in cols:
            con.execute(f"ALTER TABLE termos_biblicos_pt ADD COLUMN {col} TEXT")
    con.execute("UPDATE termos_biblicos_pt SET origem='humano_conferido', "
                "marcador_pt=?", (MARCADORES["humano_conferido"],))

    # dedupe exato mantendo a primeira ocorrência (ordem = prioridade)
    vistos, linhas = set(), []
    for fonte_id, lote in (("termos-pt-door43", door),
                           ("lexico-pt-ubs-hebraico", heb),
                           ("lexico-pt-ubs-grego", grk),
                           ("lexico-pt-interlinear-ia", inter)):
        for strong, idioma, lemma, gloss, definicao, origem, ref in lote:
            chave = (strong, gloss, definicao, fonte_id)
            if chave in vistos:
                continue
            vistos.add(chave)
            linhas.append((strong, idioma, lemma, gloss, definicao,
                           fonte_id, origem, MARCADORES[origem],
                           PRIORIDADE[origem], ref))

    con.execute("DROP TABLE IF EXISTS lexico_sentidos_pt")
    con.execute(
        """CREATE TABLE lexico_sentidos_pt(
             id INTEGER PRIMARY KEY,
             strong_base TEXT NOT NULL, idioma TEXT, lemma TEXT,
             gloss_pt TEXT, definicao_pt TEXT,
             fonte_id TEXT NOT NULL, origem TEXT NOT NULL,
             marcador_pt TEXT NOT NULL, prioridade INTEGER NOT NULL,
             referencia_fonte TEXT)""")
    con.executemany(
        "INSERT INTO lexico_sentidos_pt (strong_base, idioma, lemma, gloss_pt,"
        " definicao_pt, fonte_id, origem, marcador_pt, prioridade,"
        " referencia_fonte) VALUES (?,?,?,?,?,?,?,?,?,?)", linhas)
    con.execute("CREATE INDEX idx_sentidos_strong ON lexico_sentidos_pt"
                "(strong_base, prioridade, id)")

    fontes = [
        ("lexico-pt-ubs-hebraico",
         "UBS Dictionary of Biblical Hebrew (português) — todos os sentidos",
         "Todos os sentidos PT por Strong com marcador por sentido: "
         "AIGenerated=False = humano; AIGenerated=True = IA sem revisão "
         "humana (decisão do Pablo em 28/12/2026: completo, mas marcado "
         "e separado dos humanos).",
         "CC BY-SA 4.0",
         "UBS Dictionary of Biblical Hebrew © United Bible Societies, 2023 "
         "(adaptado do Semantic Dictionary of Biblical Hebrew). CC BY-SA 4.0.",
         "https://github.com/ubsicap/ubs-open-license/tree/main/dictionaries/hebrew",
         UBS_HEB.name, hashlib.sha256(UBS_HEB.read_bytes()).hexdigest()),
        ("lexico-pt-ubs-grego",
         "UBS Dictionary of the Greek NT (português)",
         "Sentidos PT por Strong. O arquivo PT não traz marcação "
         "AIGenerated nem declaração de revisão humana (README da UBS "
         "não lista português; issue aberta em 26/12/2026) — todos os "
         "sentidos marcados 'revisao_nao_confirmada'.",
         "CC BY-SA 4.0",
         "UBS Dictionary of the Greek New Testament © United Bible "
         "Societies (adaptado do Greek-English Lexicon of Louw & Nida). "
         "CC BY-SA 4.0.",
         "https://github.com/ubsicap/ubs-open-license/tree/main/dictionaries/greek",
         UBS_GRK.name, hashlib.sha256(UBS_GRK.read_bytes()).hexdigest()),
        ("lexico-pt-interlinear-ia",
         "Bíblia Interlinear — léxico em português (IA sem revisão)",
         "Origem e significado PT por Strong, escritos por IA a partir "
         "de fontes abertas e ainda sem revisão humana (declaração do "
         "próprio projeto). Importado só como complemento onde o Strong "
         "não tem sentido PT da UBS, sempre marcado 'ia_sem_revisao'.",
         "CC BY-SA 4.0",
         "Projeto Bíblia Interlinear (josafams) — léxico em português, "
         "CC BY-SA 4.0.",
         "https://github.com/josafams/biblia-interlinear",
         "fontes/biblia-interlinear-dados/data/lexicon_pt/", ""),
    ]
    con.executemany(
        "INSERT INTO fontes_originais VALUES (?,?,?,?,?,?,?,?) "
        "ON CONFLICT(id) DO UPDATE SET nome=excluded.nome, "
        "descricao=excluded.descricao, licenca=excluded.licenca, "
        "creditos=excluded.creditos, fonte_url=excluded.fonte_url, "
        "arquivo=excluded.arquivo, sha256=excluded.sha256", fontes)
    con.commit()

    stats = {"lexico_gloss_pt_antes": antes,
             "interlinear_verbetes_fonte": inter_total,
             "interlinear_importados_lacuna": len(inter)}
    for fonte_id, origem, n, strongs in con.execute(
            "SELECT fonte_id, origem, COUNT(*), COUNT(DISTINCT strong_base) "
            "FROM lexico_sentidos_pt GROUP BY fonte_id, origem "
            "ORDER BY prioridade, fonte_id"):
        stats[f"{fonte_id}/{origem}"] = {"sentidos": n, "strongs": strongs}
    for idioma in ("hebraico", "grego"):
        total, com = con.execute(
            "SELECT COUNT(DISTINCT strong_base), "
            "COUNT(DISTINCT CASE WHEN strong_base IN "
            "(SELECT strong_base FROM lexico_sentidos_pt) "
            "THEN strong_base END) FROM lexico WHERE idioma=?",
            (idioma,)).fetchone()
        stats[f"cobertura_{idioma}"] = {"strongs_lexico": total,
                                        "com_sentido_pt": com}
    print(json.dumps(stats, ensure_ascii=False, indent=1))
    for codigo in ("H4428", "H7307", "G2316", "G0026"):
        print(f"\n== {codigo} ==")
        for gloss, origem, fonte_id in con.execute(
                "SELECT gloss_pt, origem, fonte_id FROM lexico_sentidos_pt "
                "WHERE strong_base=? ORDER BY prioridade, id", (codigo,)):
            print(f"  [{origem} · {fonte_id}] {gloss[:110]}")
    con.close()


if __name__ == "__main__":
    main()
