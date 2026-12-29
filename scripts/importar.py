#!/usr/bin/env python3
"""Importa traduções bíblicas em português de licença livre/domínio público
(arquivos USFX em fontes/, vindos do repositório seven1m/open-bibles)
para o banco SQLite biblia.db do App de Bíblia.

Regra do projeto (Pablo, 28/12/2026): devocional nunca é criado por IA.
Este script só importa texto bíblico de fonte humana identificada,
com licença verificada. Nenhum texto é gerado ou reescrito aqui.
"""
import hashlib
import re
import sqlite3
import unicodedata
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

BASE = Path(__file__).resolve().parent
FONTES = BASE / "fontes"
DB = BASE / "biblia.db"

OT = ["GEN","EXO","LEV","NUM","DEU","JOS","JDG","RUT","1SA","2SA","1KI","2KI",
      "1CH","2CH","EZR","NEH","EST","JOB","PSA","PRO","ECC","SNG","ISA","JER",
      "LAM","EZK","DAN","HOS","JOL","AMO","OBA","JON","MIC","NAM","HAB","ZEP",
      "HAG","ZEC","MAL"]
NT = ["MAT","MRK","LUK","JHN","ACT","ROM","1CO","2CO","GAL","EPH","PHP","COL",
      "1TH","2TH","1TI","2TI","TIT","PHM","HEB","JAS","1PE","2PE","1JN","2JN",
      "3JN","JUD","REV"]
DEUTERO = {"TOB","JDT","ESG","WIS","SIR","BAR","1MA","2MA","1ES","MAN","PS2",
           "3MA","2ES","4MA","DAG","LJE","S3Y","SUS","BEL"}

TRADUCOES = [
    dict(id="blivre", arquivo="por-blivre.usfx.xml", sigla="BLIVRE",
         nome="Bíblia Livre", ano=2018, escopo="Bíblia completa (66 livros)",
         licenca="CC BY 3.0 BR",
         licenca_url="https://creativecommons.org/licenses/by/3.0/br/",
         creditos="Bíblia Livre (BLIVRE), © Diego Santos, Mario Sérgio e Marco Teles, fevereiro de 2018. Licença Creative Commons Atribuição 3.0 Brasil. Reprodução permitida desde que devidamente mencionados fonte e autores.",
         fonte_url="https://ebible.org/details.php?id=porbr2018",
         observacao="Revisão da Almeida de 1819, edição Textus Receptus, linguagem atualizada. Atribuição obrigatória no app."),
    dict(id="onbv", arquivo="por-onbv.usfx.xml", sigla="ONBV",
         nome="Biblica® Open Nova Bíblia Viva 2007", ano=2007,
         escopo="Bíblia completa (66 livros)",
         licenca="CC BY-SA 4.0",
         licenca_url="https://creativecommons.org/licenses/by-sa/4.0/",
         creditos="Biblica® Open Nova Bíblia Viva™, Copyright © 2007, 2010 by Biblica, Inc. Obra original disponível gratuitamente em www.biblica.com e open.bible. Licença Creative Commons Atribuição-CompartilhaIgual 4.0.",
         fonte_url="https://ebible.org/details.php?id=poronbv",
         observacao="Linguagem contemporânea e clara (linha da Nova Bíblia Viva). Adaptações devem manter a mesma licença (ShareAlike)."),
    dict(id="arc1911", arquivo="por-arc1911.usfx.xml", sigla="ARC1911",
         nome="Almeida Revista e Corrigida (Lisboa, 1911)", ano=1911,
         escopo="Bíblia completa (66 livros)",
         licenca="Domínio público",
         licenca_url="",
         creditos="Almeida Revista e Corrigida, edição de Lisboa de 1911 (1ª edição de 1900), transcrição do Projeto Gutenberg nº 62383.",
         fonte_url="https://www.gutenberg.org/ebooks/62383",
         observacao="Ortografia antiga (ex.: 'creou', 'céus' com grafia da época). Não confundir com a ARC atual da SBB, que tem direitos autorais."),
    dict(id="bpm", arquivo="por-bpm.usfx.xml", sigla="BPM",
         nome="Bíblia Portuguesa Mundial", ano=2026,
         escopo="Bíblia completa + deuterocanônicos (81 livros)",
         licenca="Domínio público",
         licenca_url="",
         creditos="Bíblia Portuguesa Mundial, eBible.org (porbrbsl). Domínio público. Rascunho de tradução ainda em revisão.",
         fonte_url="https://ebible.org/details.php?id=porbrbsl",
         observacao="RASCUNHO ainda em revisão pelo eBible.org, traduzida da World English Bible (inglês), não direto do hebraico/grego. Inclui livros deuterocanônicos. Não usar como tradução padrão sem o Pablo aprovar."),
    dict(id="bdl", arquivo="por-bdl.usfx.xml", sigla="BDL",
         nome="Bíblia Desbloqueada Literal", ano=2022,
         escopo="Bíblia completa (66 livros)",
         licenca="CC BY-SA 4.0",
         licenca_url="https://creativecommons.org/licenses/by-sa/4.0/",
         creditos="Bíblia Desbloqueada Literal (Unlocked Literal Bible em português), © 2022 Wycliffe Associates / unfoldingWord. Licença Creative Commons Atribuição-CompartilhaIgual 4.0.",
         fonte_url="https://bibleineverylanguage.org/translations",
         observacao="Tradução literal feita como base para tradutores; pode soar dura na leitura corrida. Boa para estudo/comparação."),
    dict(id="blt", arquivo="por-blt.usfx.xml", sigla="BLT",
         nome="Bíblia Livre Para Todos", ano=2022,
         escopo="Novo Testamento (27 livros)",
         licenca="CC BY-SA 4.0",
         licenca_url="https://creativecommons.org/licenses/by-sa/4.0/",
         creditos="Biblia Livre Para Todos, © 2022 Free Bible Ministry, Inc. Licença Creative Commons Atribuição-CompartilhaIgual 4.0.",
         fonte_url="https://ebible.org/porblt/copr.htm",
         observacao="Só Novo Testamento, linguagem clara. Traduzida da Free Bible Version (inglês) com consulta ao hebraico/grego."),
    dict(id="tftp", arquivo="por-tftp.usfx.xml", sigla="TfTP",
         nome="A Bíblia Sagrada, Tradução para Tradutores", ano=2018,
         escopo="Novo Testamento (27 livros)",
         licenca="CC BY-SA 4.0",
         licenca_url="https://creativecommons.org/licenses/by-sa/4.0/",
         creditos="A Bíblia Sagrada, Tradução para Tradutores, © 2018 Ellis W. Deibler, Jr. Licença Creative Commons Atribuição-CompartilhaIgual 4.0.",
         fonte_url="https://ebible.org/details.php?id=portft",
         observacao="Só Novo Testamento, feita para ajudar tradutores: traz títulos 'TEMA:' explicando cada trecho. Esses títulos são ajuda de estudo, não texto bíblico — no app devem aparecer separados."),
]

NAO_INCLUIDAS = [
    ("NVI — Nova Versão Internacional", "Direitos da Biblica; texto completo em app exige licença."),
    ("ARA — Almeida Revista e Atualizada", "Direitos da Sociedade Bíblica do Brasil (SBB)."),
    ("ARC atual — Almeida Revista e Corrigida (edições atuais)", "Direitos da SBB. Só a edição antiga de 1911 é domínio público (incluída como ARC1911)."),
    ("ACF — Almeida Corrigida Fiel", "Direitos da Sociedade Bíblica Trinitariana do Brasil; permite citações limitadas, não a Bíblia completa navegável."),
    ("NAA — Nova Almeida Atualizada", "Direitos da SBB."),
    ("NTLH — Nova Tradução na Linguagem de Hoje", "Direitos da SBB."),
    ("NVT — Nova Versão Transformadora", "Direitos da editora Mundo Cristão."),
    ("AS21, KJA/KJF, A Mensagem, VFL, O Livro", "Traduções modernas com direitos das respectivas editoras."),
    ("TB — Tradução Brasileira, edição SBB 2010", "A edição de 2010 é © SBB. O texto original de 1917 é considerado domínio público, mas ainda não achamos uma fonte estruturada limpa e conferida dele; fica como candidata para depois."),
    ("Bíblia do Padre Matos Soares (1956)", "Cânon católico (73 livros) e licença da edição digital ainda a verificar; não incluída sem conferência."),
]

EXCLUIR_TEXTO = {"f", "s", "h", "toc", "cl", "id", "ide", "languageCode",
                 "rem", "ip", "iot", "io", "iex", "im", "imi", "ipq", "imq",
                 "ipr", "iq", "ib", "ili", "imte", "is", "ms", "mr", "r",
                 "d", "sp", "sts", "cat", "fig", "esb", "ex", "sidebar"}


def limpar(texto):
    return re.sub(r"\s+", " ", texto).strip()


def sem_acento(texto):
    return "".join(c for c in unicodedata.normalize("NFD", texto.lower())
                   if unicodedata.category(c) != "Mn")


def parse_livro(book_el):
    """Retorna (nome, abreviacao, versiculos, titulos, notas).
    versiculos: lista de dicts; titulos/notas com posição na sequência."""
    nome, abrev = "", ""
    versiculos, titulos, notas = [], [], []
    estado = {"capitulo": 0, "versiculo": None, "rotulo": "", "buf": [],
              "ordem": 0, "excluido": 0, "nota_buf": None, "titulo_buf": None,
              "titulo_estilo": ""}

    def fechar_versiculo():
        if estado["versiculo"] is not None:
            texto = limpar("".join(estado["buf"]))
            versiculos.append(dict(capitulo=estado["capitulo"],
                                   versiculo=estado["versiculo"],
                                   rotulo=estado["rotulo"], texto=texto,
                                   ordem=estado["ordem"]))
            estado["ordem"] += 1
        estado["versiculo"] = None
        estado["buf"] = []

    def texto_no(no):
        # texto de um nó excluído (título/nota), sem os filhos excluídos internos
        return limpar("".join(no.itertext()))

    def andar(no):
        nonlocal nome, abrev
        tag = no.tag.split("}")[-1]
        if tag == "h" and not nome:
            nome = texto_no(no)
        elif tag == "toc" and no.get("level") == "3" and not abrev:
            abrev = texto_no(no)
        elif tag == "c":
            fechar_versiculo()
            try:
                estado["capitulo"] = int(no.get("id", "0"))
            except ValueError:
                estado["capitulo"] = 0
        elif tag == "v":
            fechar_versiculo()
            rotulo = no.get("id", "")
            m = re.match(r"(\d+)", rotulo)
            estado["versiculo"] = int(m.group(1)) if m else 0
            estado["rotulo"] = rotulo
            estado["buf"] = [no.tail] if no.tail else []
        elif tag == "ve":
            fechar_versiculo()
        elif tag == "f":
            notas.append(dict(capitulo=estado["capitulo"],
                              versiculo=estado["versiculo"] or 0,
                              texto=texto_no(no), ordem=estado["ordem"]))
            estado["excluido"] += 1
            if no.tail and estado["versiculo"] is not None and estado["excluido"] == 1:
                estado["buf"].append(no.tail)
            estado["excluido"] -= 1
            return
        elif tag == "s":
            titulos.append(dict(capitulo=estado["capitulo"],
                                antes_do_versiculo=(estado["versiculo"] or 0) + (0 if estado["versiculo"] else 1),
                                estilo=no.get("style", ""), texto=texto_no(no),
                                ordem=estado["ordem"]))
            if no.tail and estado["versiculo"] is not None:
                estado["buf"].append(no.tail)
            return
        elif tag in EXCLUIR_TEXTO:
            if no.tail and estado["versiculo"] is not None and estado["excluido"] == 0:
                estado["buf"].append(no.tail)
            return

        if no.text and estado["versiculo"] is not None and estado["excluido"] == 0:
            estado["buf"].append(no.text)
        for filho in no:
            andar(filho)
        if no.tail and estado["versiculo"] is not None and estado["excluido"] == 0:
            # o tail de <v>/<ve>/<c> já é tratado pelo fluxo do pai; aqui só
            # entra texto corrido depois de tags inline (it, add, wj...)
            if tag not in ("v", "ve", "c", "book"):
                estado["buf"].append(no.tail)

    andar(book_el)
    fechar_versiculo()
    return nome, abrev, versiculos, titulos, notas


def main():
    if DB.exists():
        DB.unlink()
    con = sqlite3.connect(DB)
    cur = con.cursor()
    cur.executescript("""
    CREATE TABLE traducoes(
      id TEXT PRIMARY KEY, sigla TEXT, nome TEXT, idioma TEXT, ano INTEGER,
      escopo TEXT, licenca TEXT, licenca_url TEXT, creditos TEXT,
      fonte_url TEXT, fonte_arquivo TEXT, fonte_sha256 TEXT, observacao TEXT,
      livros INTEGER, capitulos INTEGER, versiculos INTEGER, importado_em TEXT);
    CREATE TABLE livros(
      traducao_id TEXT, ordem INTEGER, codigo TEXT, nome TEXT, abreviacao TEXT,
      testamento TEXT, canon TEXT, capitulos INTEGER, versiculos INTEGER,
      PRIMARY KEY(traducao_id, codigo));
    CREATE TABLE versiculos(
      traducao_id TEXT, livro_codigo TEXT, capitulo INTEGER, versiculo INTEGER,
      rotulo TEXT, texto TEXT, ordem INTEGER,
      PRIMARY KEY(traducao_id, livro_codigo, capitulo, versiculo, rotulo));
    CREATE INDEX idx_vers_ref ON versiculos(traducao_id, livro_codigo, capitulo, versiculo);
    CREATE TABLE titulos(
      traducao_id TEXT, livro_codigo TEXT, capitulo INTEGER,
      antes_do_versiculo INTEGER, estilo TEXT, texto TEXT, ordem INTEGER);
    CREATE TABLE notas(
      traducao_id TEXT, livro_codigo TEXT, capitulo INTEGER, versiculo INTEGER,
      texto TEXT, ordem INTEGER);
    CREATE TABLE traducoes_nao_incluidas(nome TEXT, motivo TEXT);
    CREATE VIRTUAL TABLE versiculos_fts USING fts5(
      texto, traducao_id UNINDEXED, livro_codigo UNINDEXED,
      capitulo UNINDEXED, versiculo UNINDEXED,
      tokenize='unicode61 remove_diacritics 2');
    """)
    agora = datetime.now(timezone.utc).isoformat(timespec="seconds")

    for t in TRADUCOES:
        caminho = FONTES / t["arquivo"]
        sha = hashlib.sha256(caminho.read_bytes()).hexdigest()
        raiz = ET.parse(caminho).getroot()
        total_cap, total_ver, ordem_livro = set(), 0, 0
        livros_info = []
        for book_el in raiz.iter("book"):
            codigo = book_el.get("id", "")
            nome, abrev, vers, tits, notas = parse_livro(book_el)
            ordem_livro += 1
            if codigo in OT:
                testamento, canon = "AT", "protestante"
            elif codigo in NT:
                testamento, canon = "NT", "protestante"
            elif codigo in DEUTERO:
                testamento, canon = "AT", "deuterocanonico"
            else:
                testamento, canon = "", "outro"
            caps = {v["capitulo"] for v in vers}
            total_cap |= {(codigo, c) for c in caps}
            total_ver += len(vers)
            livros_info.append((t["id"], ordem_livro, codigo, nome, abrev,
                                testamento, canon, len(caps), len(vers)))
            cur.executemany(
                "INSERT OR REPLACE INTO versiculos VALUES (?,?,?,?,?,?,?)",
                [(t["id"], codigo, v["capitulo"], v["versiculo"], v["rotulo"],
                  v["texto"], v["ordem"]) for v in vers])
            cur.executemany(
                "INSERT INTO versiculos_fts VALUES (?,?,?,?,?)",
                [(v["texto"], t["id"], codigo, v["capitulo"],
                  v["versiculo"]) for v in vers])
            cur.executemany(
                "INSERT INTO titulos VALUES (?,?,?,?,?,?,?)",
                [(t["id"], codigo, x["capitulo"], x["antes_do_versiculo"],
                  x["estilo"], x["texto"], x["ordem"]) for x in tits if x["texto"]])
            cur.executemany(
                "INSERT INTO notas VALUES (?,?,?,?,?,?)",
                [(t["id"], codigo, x["capitulo"], x["versiculo"], x["texto"],
                  x["ordem"]) for x in notas if x["texto"]])
        cur.executemany("INSERT INTO livros VALUES (?,?,?,?,?,?,?,?,?)", livros_info)
        cur.execute(
            "INSERT INTO traducoes VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (t["id"], t["sigla"], t["nome"], "pt-BR", t["ano"], t["escopo"],
             t["licenca"], t["licenca_url"], t["creditos"], t["fonte_url"],
             t["arquivo"], sha, t["observacao"], len(livros_info),
             len(total_cap), total_ver, agora))
        print(f"{t['sigla']:8} livros={len(livros_info)} capitulos={len(total_cap)} versiculos={total_ver}")

    cur.executemany("INSERT INTO traducoes_nao_incluidas VALUES (?,?)", NAO_INCLUIDAS)
    con.commit()
    con.close()
    print("OK", DB, DB.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
