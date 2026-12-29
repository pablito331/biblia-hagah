#!/usr/bin/env python3
"""Soma mais versões ao biblia.db (pedido do Pablo em 28/12/2026:
"acha mais versões da Bíblia").

Entram só versões com licença verificada na fonte:
- PT: NVA (CC BY-SA, via Projeto Euaggelion / biblia.publica)
- ES/EN/DE/FR/IT e clássicas (LXX grega, Vulgata latina, SBLGNT):
  USFX do eBible.org, licença conferida no copr.htm de cada pacote.
Nenhum texto é gerado ou reescrito; só importado da fonte humana.
"""
import hashlib
import json
import sqlite3
import zipfile
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

from importar import OT, NT, DEUTERO, parse_livro

BASE = Path(__file__).resolve().parent
DB = BASE / "biblia.db"
EBIBLE = BASE / "fontes" / "ebible"

PD = "Domínio público"
CCSA = "CC BY-SA 4.0"
URL_SA = "https://creativecommons.org/licenses/by-sa/4.0/"

# id, arquivo zip eBible, sigla, nome, idioma, ano, escopo, licença, créditos, obs
EBIBLE_VERSOES = [
    ("rv1909", "spaRV1909", "RVR1909", "Santa Biblia — Reina-Valera 1909", "es", 1909,
     "Bíblia completa (66 livros)", PD, "Reina-Valera 1909, domínio público, via eBible.org.", "Espanhol clássico."),
    ("onbv-es", "spaonbv", "ONBV-ES", "Biblica® Open Nueva Biblia Viva 2008", "es", 2008,
     "Bíblia completa (66 livros)", CCSA, "Biblica® Open Nueva Biblia Viva, Copyright © 2006, 2008 by Biblica, Inc. CC BY-SA 4.0, via eBible.org.", "Espanhol, linguagem clara. A fonte junta alguns versículos no mesmo número (29.102 registros), texto completo."),
    ("vbl", "spavbl", "VBL", "Versión Biblia Libre", "es", 2025,
     "Bíblia completa (66 livros)", CCSA, "Versión Biblia Libre, © 2025 Jonathan Gallagher. CC BY-SA 4.0, via eBible.org.", "Espanhol, linguagem clara."),
    ("kjv", "eng-kjv2006", "KJV", "King James Version", "en", 1611,
     "Bíblia completa (66 livros)", PD, "King James Version, domínio público fora do Reino Unido, via eBible.org.", "Inglês clássico."),
    ("web", "engwebp", "WEB", "World English Bible (Updated)", "en", 2020,
     "Bíblia completa + deuterocanônicos (81 livros)", PD, "World English Bible, domínio público (nome é marca do eBible.org), via eBible.org.", "Inglês moderno; o pacote traz também os deuterocanônicos."),
    ("bsb", "engbsb", "BSB", "Berean Standard Bible", "en", 2016,
     "Bíblia completa (66 livros)", PD, "Berean Standard Bible, domínio público, via eBible.org.", "Inglês moderno, texto crítico."),
    ("asv", "eng-asv", "ASV", "American Standard Version", "en", 1901,
     "Bíblia completa (66 livros)", PD, "American Standard Version (1901), domínio público, via eBible.org.", "Inglês clássico literal."),
    ("ylt", "engylt", "YLT", "Young's Literal Translation", "en", 1898,
     "Bíblia completa (66 livros)", PD, "Young's Literal Translation, domínio público, via eBible.org.", "Inglês bem literal, ordem das palavras do original."),
    ("fbv", "engfbv", "FBV", "Free Bible Version", "en", 2018,
     "Bíblia completa (66 livros)", CCSA, "Free Bible Version, © 2018 Dr. Jonathan Gallagher. CC BY-SA 4.0, via eBible.org.", "Inglês claro; é a base da BLT em português."),
    ("lxx", "grclxx", "LXX", "Septuaginta (grego)", "el", -250,
     "Antigo Testamento grego + deuterocanônicos", PD, "Septuaginta, domínio público, via eBible.org.", "AT em grego, a Bíblia citada pelos apóstolos; numeração de Salmos diferente."),
    ("sblgnt", "grcsbl", "SBLGNT", "SBL Greek New Testament", "el", 2010,
     "Novo Testamento grego (27 livros)", "CC BY 4.0",
     "SBL Greek New Testament, © 2010 Society of Biblical Literature and Logos Bible Software. CC BY 4.0, via eBible.org.", "NT em grego, texto crítico."),
    ("vulgata", "latVUC", "VULG", "Vulgata Clementina (latim)", "la", 1598,
     "Bíblia completa + deuterocanônicos", PD, "Vulgata Clementina (1598), domínio público, via eBible.org.", "Latim; base da tradução de Figueiredo."),
    ("luther1912", "deu1912", "LUT1912", "Lutherbibel 1912", "de", 1912,
     "Bíblia completa (66 livros)", PD, "Lutherbibel 1912, domínio público, via eBible.org.", "Alemão."),
    ("segond1910", "fraLSG", "LSG1910", "Louis Segond 1910", "fr", 1910,
     "Bíblia completa (66 livros)", PD, "Louis Segond 1910, domínio público, via eBible.org.", "Francês."),
    ("riveduta1927", "ita1927", "RIV1927", "Riveduta Bibbia 1927", "it", 1927,
     "Bíblia completa (66 livros)", PD, "Riveduta Bibbia 1927 (Luzzi), domínio público, via eBible.org.", "Italiano."),
]

NVA_ORDEM = [("gn","GEN"),("ex","EXO"),("lv","LEV"),("nm","NUM"),("dt","DEU"),
    ("js","JOS"),("jz","JDG"),("rt","RUT"),("1sm","1SA"),("2sm","2SA"),
    ("1rs","1KI"),("2rs","2KI"),("1cr","1CH"),("2cr","2CH"),("ed","EZR"),
    ("ne","NEH"),("et","EST"),("job","JOB"),("sl","PSA"),("pv","PRO"),
    ("ec","ECC"),("ct","SNG"),("is","ISA"),("jr","JER"),("lm","LAM"),
    ("ez","EZK"),("dn","DAN"),("os","HOS"),("jl","JOL"),("am","AMO"),
    ("ob","OBA"),("jn","JON"),("mq","MIC"),("na","NAM"),("hc","HAB"),
    ("sf","ZEP"),("ag","HAG"),("zc","ZEC"),("ml","MAL"),("mt","MAT"),
    ("mc","MRK"),("lc","LUK"),("jo","JHN"),("at","ACT"),("rm","ROM"),
    ("1co","1CO"),("2co","2CO"),("gl","GAL"),("ef","EPH"),("fp","PHP"),
    ("cl","COL"),("1ts","1TH"),("2ts","2TH"),("1tm","1TI"),("2tm","2TI"),
    ("tt","TIT"),("fm","PHM"),("hb","HEB"),("tg","JAS"),("1pe","1PE"),
    ("2pe","2PE"),("1jo","1JN"),("2jo","2JN"),("3jo","3JN"),("jd","JUD"),
    ("ap","REV")]

NAO_INCLUIDAS_NOVAS = [
    ("TB — Tradução Brasileira (1917)", "Último tradutor (Hugh C. Tucker) morreu em 1956: pelo prazo de vida+70, o texto original de 1917 cai em domínio público em 01/01/2027. A edição que circula (SBB 2010) é revisão nova, protegida. Revisitar em janeiro/2027 com fonte do texto de 1917."),
    ("Bíblia do Padre Matos Soares (1956)", "Tradutor morreu em 1957: domínio público só em 01/01/2028 (vida+70). Repositórios que já a liberam como CC/CC0 estão adiantados; não usar até lá sem permissão."),
    ("Figueiredo (1821) e Almeida original (1819)", "Domínio público certo, mas por enquanto só há OCR de site (abibliasagrada.netlify.app, codiceaberto.net/Wikisource) sem fonte estruturada conferida. Candidatas para digitalização própria depois."),
    ("AA — Almeida Revisada, Imprensa Bíblica (1967)", "Direitos da JUERP/Imprensa Bíblica Brasileira."),
    ("NT Almeida 1819 Atualizada", "CC BY-NC-ND 3.0: não comercial e sem derivações — não serve para módulo redistribuível do app."),
]


def canon_de(codigo):
    if codigo in OT:
        return "AT", "protestante"
    if codigo in NT:
        return "NT", "protestante"
    if codigo in DEUTERO:
        return "AT", "deuterocanonico"
    return "", "outro"


def gravar(cur, meta, livros_dados, agora):
    """livros_dados: [(codigo, nome, abrev, [(cap, ver, rotulo, texto)], titulos, notas)]"""
    tid = meta["id"]
    for tabela in ("versiculos", "versiculos_fts", "titulos", "notas", "livros"):
        cur.execute(f"DELETE FROM {tabela} WHERE traducao_id=?", (tid,))
    cur.execute("DELETE FROM traducoes WHERE id=?", (tid,))
    livros_dados = [l for l in livros_dados if l[3]]  # fora prefácio/glossário vazios
    total_cap, total_ver = set(), 0
    for ordem, (codigo, nome, abrev, vers, tits, notas) in enumerate(livros_dados, 1):
        testamento, canon = canon_de(codigo)
        caps = {v[0] for v in vers}
        total_cap |= {(codigo, c) for c in caps}
        total_ver += len(vers)
        cur.execute("INSERT INTO livros VALUES (?,?,?,?,?,?,?,?,?)",
                    (tid, ordem, codigo, nome, abrev, testamento, canon,
                     len(caps), len(vers)))
        cur.executemany("INSERT OR REPLACE INTO versiculos VALUES (?,?,?,?,?,?,?)",
                        [(tid, codigo, c, v, r, t, i)
                         for i, (c, v, r, t) in enumerate(vers)])
        cur.executemany("INSERT INTO versiculos_fts VALUES (?,?,?,?,?)",
                        [(t, tid, codigo, c, v) for (c, v, r, t) in vers])
        cur.executemany("INSERT INTO titulos VALUES (?,?,?,?,?,?,?)",
                        [(tid, codigo, x["capitulo"], x["antes_do_versiculo"],
                          x["estilo"], x["texto"], x["ordem"])
                         for x in tits if x["texto"]])
        cur.executemany("INSERT INTO notas VALUES (?,?,?,?,?,?)",
                        [(tid, codigo, x["capitulo"], x["versiculo"], x["texto"],
                          x["ordem"]) for x in notas if x["texto"]])
    cur.execute("INSERT INTO traducoes VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (tid, meta["sigla"], meta["nome"], meta["idioma"], meta["ano"],
                 meta["escopo"], meta["licenca"], meta.get("licenca_url", ""),
                 meta["creditos"], meta["fonte_url"], meta["arquivo"],
                 meta["sha256"], meta["observacao"], len(livros_dados),
                 len(total_cap), total_ver, agora))
    print(f"{meta['sigla']:9} livros={len(livros_dados)} capitulos={len(total_cap)} versiculos={total_ver}")


def main():
    con = sqlite3.connect(DB)
    cur = con.cursor()
    agora = datetime.now(timezone.utc).isoformat(timespec="seconds")

    for (tid, ebid, sigla, nome, idioma, ano, escopo, licenca, creditos, obs) in EBIBLE_VERSOES:
        zip_path = EBIBLE / f"{ebid}.zip"
        with zipfile.ZipFile(zip_path) as z:
            nome_xml = [n for n in z.namelist() if n.endswith("_usfx.xml")][0]
            raiz = ET.fromstring(z.read(nome_xml))
        livros_dados = []
        for book_el in raiz.iter("book"):
            codigo = book_el.get("id", "")
            nome_livro, abrev, vers, tits, notas = parse_livro(book_el)
            livros_dados.append((codigo, nome_livro, abrev,
                                 [(v["capitulo"], v["versiculo"], v["rotulo"],
                                   v["texto"]) for v in vers], tits, notas))
        gravar(cur, dict(id=tid, sigla=sigla, nome=nome, idioma=idioma, ano=ano,
                         escopo=escopo, licenca=licenca,
                         licenca_url=URL_SA if "BY-SA" in licenca else
                         ("https://creativecommons.org/licenses/by/4.0/"
                          if licenca == "CC BY 4.0" else ""),
                         creditos=creditos,
                         fonte_url=f"https://ebible.org/details.php?id={ebid}",
                         arquivo=f"ebible/{ebid}.zip",
                         sha256=hashlib.sha256(zip_path.read_bytes()).hexdigest(),
                         observacao=obs), livros_dados, agora)

    # NVA em português (JSON do biblia.publica)
    pasta = BASE / "fontes" / "biblia-publica" / "versoes" / "nva" / "json"
    livros_dados = []
    for abrev_pt, codigo in NVA_ORDEM:
        dados = json.loads((pasta / f"nva-{abrev_pt}.json").read_text(encoding="utf-8"))
        vers = [(cap["number"], v["number"], str(v["number"]), v["text"].strip())
                for cap in dados["chapters"] for v in cap["verses"]]
        livros_dados.append((codigo, dados["name"], abrev_pt.upper(), vers, [], []))
    gravar(cur, dict(id="nva", sigla="NVA", nome="Nova Bíblia de Acesso Livre",
                     idioma="pt-BR", ano=2025, escopo="Bíblia completa (66 livros)",
                     licenca=CCSA, licenca_url=URL_SA,
                     creditos="Nova Bíblia de Acesso Livre (NVA), CC BY-SA 4.0, fonte Door43 (alexandre_brazil), organizada pelo Projeto Euaggelion (biblia.publica).",
                     fonte_url="https://github.com/Projeto-Euaggelion/biblia.publica",
                     arquivo="biblia-publica/versoes/nva/json",
                     sha256="",
                     observacao="Português, 66 livros. A fonte registra alguns versículos com marcador faltando/duplicado (ex.: Jr 23:36 omitido na fonte); conferir antes de virar padrão."),
           livros_dados, agora)

    for nome, motivo in NAO_INCLUIDAS_NOVAS:
        cur.execute("DELETE FROM traducoes_nao_incluidas WHERE nome LIKE ?",
                    (nome.split(" (")[0] + "%",))
        cur.execute("INSERT INTO traducoes_nao_incluidas VALUES (?,?)", (nome, motivo))
    con.commit()
    total = cur.execute("SELECT COUNT(*) FROM traducoes").fetchone()[0]
    con.close()
    print("traduções no banco:", total)


if __name__ == "__main__":
    main()
