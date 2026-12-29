#!/usr/bin/env python3
"""Importa os 17 volumes PT do Dr. Bob Utley ("Você Pode Entender a Bíblia")
para o biblia.db e gera módulos ramificados baixáveis em modulos-estudos/.

Fonte: Bible Lessons International (freebiblecommentary.org). Licença da série:
distribuição gratuita permitida com crédito ao Dr. Bob Utley e referência ao
site. Marcador de fonte: "Fonte humana — Bob Utley".

Os blocos de texto citado das traduções (NASB/ARA/ARC/ACF) que abrem cada
seção NÃO são republicados: guardamos só o comentário do Utley, ligado à
referência (livro/capítulo/faixa de versículos); o versículo em si o app
mostra nas traduções livres (BLIVRE/ONBV).

Idempotente: apaga e recria só as linhas/tabelas de estudos do Utley e os
módulos em modulos-estudos/. Não toca nos demais dados do biblia.db.
Requer pdftotext (poppler) e os PDFs em fontes/estudos-drive/utley-pt/.
"""
import gzip
import hashlib
import json
import re
import shutil
import sqlite3
import subprocess
import unicodedata
from pathlib import Path

BASE = Path(__file__).resolve().parent
DB = BASE / "biblia.db"
PDFS = BASE / "fontes" / "estudos-drive" / "utley-pt"
SAIDA = BASE / "modulos-estudos"

AUTOR = "Dr. Bob Utley"
FONTE = "Bible Lessons International — freebiblecommentary.org"
LICENCA = ("Distribuição gratuita permitida com crédito ao Dr. Bob Utley "
           "e referência a freebiblecommentary.org")
MARCADOR = "Fonte humana — Bob Utley"
CREDITOS = ("Comentário de estudo de Bob Utley, Bible Lessons International "
            "(freebiblecommentary.org), série \"Você Pode Entender a Bíblia\", "
            "tradução para o português da própria série. Uso gratuito com "
            "crédito ao autor, conforme a licença da série.")

# codigo, titulo, tipo, livros [(USFM, nome, [nomes de título no PDF])]
VOLUMES = [
    ("VOL01AOT", "Gênesis 1–11", "comentario",
     [("GEN", "Gênesis", ["GÊNESIS", "GENESIS", "GÊNESES"])]),
    ("VOL03OT", "Deuteronômio", "comentario",
     [("DEU", "Deuteronômio", ["DEUTERONÔMIO"])]),
    ("VOL04OT", "Josué", "comentario",
     [("JOS", "Josué", ["JOSUÉ"])]),
    ("VOL09BOT", "Salmos — O Hinário de Israel", "comentario",
     [("PSA", "Salmos", ["SALMO", "SALMOS"])]),
    ("VOL11AOT", "Isaías 1–39 — O Profeta e Seu Tempo", "comentario",
     [("ISA", "Isaías", ["ISAÍAS"])]),
    ("VOL11BOT", "Isaías 40–66 — O Profeta e o Futuro", "comentario",
     [("ISA", "Isaías", ["ISAÍAS"])]),
    ("VOL02", "Marcos e 1–2 Pedro", "comentario",
     [("MRK", "Marcos", ["MARCOS"]),
      ("1PE", "1 Pedro", ["I PEDRO", "1 PEDRO"]),
      ("2PE", "2 Pedro", ["II PEDRO", "2 PEDRO"])]),
    ("VOL03B", "Atos", "comentario",
     [("ACT", "Atos", ["ATOS"])]),
    ("VOL04", "João e 1–3 João", "comentario",
     [("JHN", "João", ["JOÃO"]),
      ("1JN", "1 João", ["I JOÃO", "1 JOÃO"]),
      ("2JN", "2 João", ["II JOÃO", "2 JOÃO"]),
      ("3JN", "3 João", ["III JOÃO", "3 JOÃO"])]),
    ("VOL05", "Romanos", "comentario",
     [("ROM", "Romanos", ["ROMANOS"])]),
    ("VOL07", "Gálatas e 1–2 Tessalonicenses", "comentario",
     [("GAL", "Gálatas", ["GÁLATAS"]),
      ("1TH", "1 Tessalonicenses", ["I TESSALONICENSES", "1 TESSALONICENSES"]),
      ("2TH", "2 Tessalonicenses", ["II TESSALONICENSES", "2 TESSALONICENSES"])]),
    ("VOL10", "Hebreus", "comentario",
     [("HEB", "Hebreus", ["HEBREUS"])]),
    ("VOL12", "Apocalipse — Esperança em Tempos Difíceis", "comentario",
     [("REV", "Apocalipse", ["APOCALIPSE"])]),
    ("OTSurvey", "Pesquisa do Antigo Testamento", "geral", []),
    ("NTSurvey", "Pesquisa do Novo Testamento", "geral", []),
    ("NT_Special_Topics", "Tópicos Especiais do Novo Testamento", "geral", []),
    ("seminar_textbook", "Seminário de Interpretação Bíblica", "geral", []),
]

# ramos por livro (Salmos dividido pelos 5 Livros dos Salmos)
RAMOS_LIVRO = {
    "GEN": ("utley-genesis", "Comentário — Gênesis 1–11 (Bob Utley)"),
    "DEU": ("utley-deuteronomio", "Comentário — Deuteronômio (Bob Utley)"),
    "JOS": ("utley-josue", "Comentário — Josué (Bob Utley)"),
    "ISA": ("utley-isaias", "Comentário — Isaías (Bob Utley)"),
    "MRK": ("utley-marcos", "Comentário — Marcos (Bob Utley)"),
    "ACT": ("utley-atos", "Comentário — Atos (Bob Utley)"),
    "JHN": ("utley-joao", "Comentário — João (Bob Utley)"),
    "ROM": ("utley-romanos", "Comentário — Romanos (Bob Utley)"),
    "GAL": ("utley-galatas", "Comentário — Gálatas (Bob Utley)"),
    "1TH": ("utley-1tessalonicenses", "Comentário — 1 Tessalonicenses (Bob Utley)"),
    "2TH": ("utley-2tessalonicenses", "Comentário — 2 Tessalonicenses (Bob Utley)"),
    "HEB": ("utley-hebreus", "Comentário — Hebreus (Bob Utley)"),
    "1JN": ("utley-1joao", "Comentário — 1 João (Bob Utley)"),
    "2JN": ("utley-2joao", "Comentário — 2 João (Bob Utley)"),
    "3JN": ("utley-3joao", "Comentário — 3 João (Bob Utley)"),
    "1PE": ("utley-1pedro", "Comentário — 1 Pedro (Bob Utley)"),
    "2PE": ("utley-2pedro", "Comentário — 2 Pedro (Bob Utley)"),
    "REV": ("utley-apocalipse", "Comentário — Apocalipse (Bob Utley)"),
}
SALMOS_RAMOS = [(1, 41), (42, 72), (73, 89), (90, 106), (107, 150)]
RAMOS_GERAL = {
    "OTSurvey": ("utley-pesquisa-at", "Pesquisa do Antigo Testamento (Bob Utley)"),
    "NTSurvey": ("utley-pesquisa-nt", "Pesquisa do Novo Testamento (Bob Utley)"),
    "NT_Special_Topics": ("utley-topicos-nt", "Tópicos Especiais do NT (Bob Utley)"),
    "seminar_textbook": ("utley-seminario", "Seminário de Interpretação Bíblica (Bob Utley)"),
}


def slug(texto):
    t = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", t.lower()).strip("-")


def extrair_texto(pdf):
    p = subprocess.run(["pdftotext", str(pdf), "-"], capture_output=True)
    if p.returncode != 0 or not p.stdout:
        raise RuntimeError(f"pdftotext falhou em {pdf.name}: {p.stderr[:200]}")
    return p.stdout.decode("utf-8", errors="replace")


def linhas_com_pagina(texto):
    """[(pagina, linha)] — página 1-based pelo form feed do pdftotext."""
    out = []
    for i, pagina in enumerate(texto.split("\f"), start=1):
        for linha in pagina.splitlines():
            out.append((i, linha.rstrip()))
    return out


def limpar_paragrafos(linhas):
    """Junta linhas em parágrafos; descarta número de página solto."""
    paras, atual = [], []
    for linha in linhas:
        s = linha.strip()
        if re.fullmatch(r"\d{1,4}", s):  # número da página impressa
            continue
        if not s:
            if atual:
                paras.append(" ".join(atual))
                atual = []
            continue
        atual.append(s)
    if atual:
        paras.append(" ".join(atual))
    texto = "\n\n".join(paras)
    texto = re.sub(r"[ \t]+", " ", texto)
    return texto.strip()


RE_TEXTO = re.compile(
    r"TEXTO:\s*(?:(?P<livro>[A-Za-zÀ-ÿ0-9 ]+?)\s*:?\s+)?"
    r"(?P<cap>\d{1,3})[.:](?P<v1>\d{1,3})[a-z]?"
    r"(?:\s*[-–]\s*(?:(?P<cap2>\d{1,3})[.:])?(?P<v2>\d{1,3})[a-z]?)?\s*$")
RE_NOTA = re.compile(r"^\d{1,3}[.:]\d{1,3}\s")


def nome_para_livro(nome, livros):
    if not nome:
        return None
    n = re.sub(r"\s+", " ", nome.strip().upper())
    for usfm, _nome, titulos in livros:
        if n in titulos:
            return usfm
    return None


def parse_comentario(linhas, livros):
    """Seções: abertura, introdução por livro, contexto do capítulo e
    comentário por faixa de versículos (sem o bloco citado da tradução)."""
    nomes = {}
    for usfm, nome, titulos in livros:
        for t in titulos:
            nomes[t] = (usfm, nome)
    re_cap = re.compile(
        r"^(" + "|".join(re.escape(t) for t in sorted(nomes, key=len, reverse=True)) +
        r")\s+(\d{1,3})(?:\s*[-–:].*)?$")
    secoes = []
    atual = None  # dict da seção em coleta
    livro_atual, cap_atual = (livros[0][0] if livros else None), None
    nome_atual = livros[0][1] if livros else None
    citacao = False  # dentro do bloco citado da tradução (descartar)

    def fechar():
        nonlocal atual
        if atual is None:
            return
        texto = limpar_paragrafos(atual.pop("linhas"))
        if len(texto) >= 40:
            atual["texto"] = texto
            secoes.append(atual)
        atual = None

    def abrir(tipo, titulo, pagina, livro=None, cap=None, v1=None, v2=None):
        nonlocal atual
        fechar()
        atual = dict(tipo=tipo, titulo=titulo, livro_codigo=livro,
                     capitulo=cap, versiculo_inicio=v1, versiculo_fim=v2,
                     pagina_inicio=pagina, pagina_fim=pagina, linhas=[])

    abrir("abertura", "Abertura do volume", 1)
    for pagina, linha in linhas:
        s = linha.strip()
        m_cap = re_cap.match(s.upper()) if s and len(s) < 40 else None
        m_txt = RE_TEXTO.search(s) if "TEXTO:" in s else None
        m_intro = re.match(r"INTRODUÇÃO (?:A|AO|À|ÀS) (.+)$", s.upper()) if s else None
        if m_intro and nome_para_livro(m_intro.group(1), livros):
            livro_atual = nome_para_livro(m_intro.group(1), livros)
            nome_atual = dict((u, n) for u, n, _ in livros)[livro_atual]
            cap_atual = None
            citacao = False
            abrir("introducao", f"Introdução a {nome_atual}", pagina, livro_atual)
            continue
        if s.upper() in nomes and not m_txt:
            # título só do livro (II João, III João): capítulo único
            livro_atual, nome_atual = nomes[s.upper()]
            cap_atual = 1
            citacao = False
            abrir("capitulo_contexto", f"{nome_atual} — contexto",
                  pagina, livro_atual, 1)
            continue
        if re.match(r"(TÓPICO ESPECIAL|APÊNDICE)\b", s.upper()) and atual is not None \
                and atual["tipo"] != "abertura":
            citacao = False
            abrir("topico", s[:120], pagina, livro_atual, cap_atual)
            atual["linhas"].append(linha)
            continue
        if m_cap and not m_txt:
            livro_atual, nome_atual = nomes[m_cap.group(1)]
            cap_atual = int(m_cap.group(2))
            citacao = False
            abrir("capitulo_contexto", f"{nome_atual} {cap_atual} — contexto",
                  pagina, livro_atual, cap_atual)
            continue
        if m_txt:
            livro_txt = nome_para_livro(m_txt.group("livro"), livros)
            if livro_txt:
                livro_atual = livro_txt
                nome_atual = dict((u, n) for u, n, _ in livros)[livro_atual]
            cap = int(m_txt.group("cap"))
            v1 = int(m_txt.group("v1"))
            v2 = int(m_txt.group("v2")) if m_txt.group("v2") else v1
            cap_atual = cap
            citacao = True
            faixa = f"{cap}:{v1}" if v1 == v2 else f"{cap}:{v1}–{v2}"
            abrir("comentario", f"{nome_atual} {faixa}", pagina,
                  livro_atual, cap, v1, v2)
            continue
        if atual is None:
            abrir("abertura", "Abertura do volume", pagina)
        atual["pagina_fim"] = pagina
        if citacao:
            # bloco citado da tradução: descartar até começar o comentário
            if RE_NOTA.match(s) or s.startswith("▣") or s.startswith("TÓPICO ESPECIAL"):
                citacao = False
            else:
                continue
        atual["linhas"].append(linha)
    fechar()
    return secoes


def parse_geral(linhas):
    """Volumes gerais: uma seção por página, título da primeira linha
    quando ela parece título; sem inventar estrutura."""
    paginas = {}
    for pagina, linha in linhas:
        paginas.setdefault(pagina, []).append(linha)
    secoes = []
    for pagina in sorted(paginas):
        texto = limpar_paragrafos(paginas[pagina])
        if len(texto) < 40:
            continue
        primeira = next((l.strip() for l in paginas[pagina] if l.strip()), "")
        if (len(primeira) >= 8 and len(primeira) <= 90
                and primeira.upper() == primeira
                and not re.search(r"\.{4,}", primeira)):
            titulo = primeira.title()
        else:
            titulo = f"Página {pagina}"
        secoes.append(dict(tipo="pagina", titulo=titulo, livro_codigo=None,
                           capitulo=None, versiculo_inicio=None,
                           versiculo_fim=None, pagina_inicio=pagina,
                           pagina_fim=pagina, texto=texto))
    return secoes


def ramo_da_secao(codigo_volume, secao):
    if codigo_volume in RAMOS_GERAL:
        return RAMOS_GERAL[codigo_volume][0]
    livro = secao["livro_codigo"]
    if livro == "PSA":
        cap = secao["capitulo"] or 1
        for i, (a, b) in enumerate(SALMOS_RAMOS, start=1):
            if a <= cap <= b:
                return f"utley-salmos-{i}"
        return "utley-salmos-5"
    if livro in RAMOS_LIVRO:
        return RAMOS_LIVRO[livro][0]
    # abertura sem livro: vai para o ramo do primeiro livro do volume
    vol = next(v for v in VOLUMES if v[0] == codigo_volume)
    if vol[3]:
        primeiro = vol[3][0][0]
        if primeiro == "PSA":
            return "utley-salmos-1"
        return RAMOS_LIVRO[primeiro][0]
    return RAMOS_GERAL[codigo_volume][0]


def main():
    backup = BASE / "biblia-antes-utley.db"
    if not backup.exists():
        shutil.copy2(DB, backup)
    con = sqlite3.connect(DB)
    con.executescript("""
    DROP TABLE IF EXISTS estudos_secoes_fts;
    DROP TABLE IF EXISTS estudos_secoes;
    DROP TABLE IF EXISTS estudos;
    CREATE TABLE estudos (
      id TEXT PRIMARY KEY, titulo TEXT NOT NULL, autor TEXT NOT NULL,
      fonte TEXT NOT NULL, licenca TEXT NOT NULL, creditos TEXT NOT NULL,
      marcador TEXT NOT NULL, tipo TEXT NOT NULL, arquivo_pdf TEXT,
      sha256_pdf TEXT, paginas INTEGER, livros TEXT, ordem INTEGER);
    CREATE TABLE estudos_secoes (
      id INTEGER PRIMARY KEY, estudo_id TEXT NOT NULL REFERENCES estudos(id),
      ramo TEXT NOT NULL, livro_codigo TEXT, capitulo INTEGER,
      versiculo_inicio INTEGER, versiculo_fim INTEGER, tipo TEXT NOT NULL,
      titulo TEXT NOT NULL, texto TEXT NOT NULL,
      pagina_inicio INTEGER, pagina_fim INTEGER, ordem INTEGER);
    CREATE INDEX idx_estudos_secoes_ref
      ON estudos_secoes(livro_codigo, capitulo, versiculo_inicio);
    CREATE INDEX idx_estudos_secoes_ramo ON estudos_secoes(ramo, ordem);
    CREATE VIRTUAL TABLE estudos_secoes_fts USING fts5(
      titulo, texto, secao_id UNINDEXED,
      tokenize='unicode61 remove_diacritics 2');
    """)
    ordem_global = 0
    resumo = []
    for ordem, (codigo, titulo, tipo, livros) in enumerate(VOLUMES, start=1):
        pdf = PDFS / f"{codigo}_portuguese.pdf"
        if not pdf.exists():
            raise SystemExit(f"PDF faltando: {pdf}")
        dados = pdf.read_bytes()
        texto = extrair_texto(pdf)
        linhas = linhas_com_pagina(texto)
        paginas = texto.count("\f") + 1
        secoes = (parse_comentario(linhas, livros) if tipo == "comentario"
                  else parse_geral(linhas))
        estudo_id = f"utley-{slug(codigo)}"
        con.execute(
            "INSERT INTO estudos VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (estudo_id, titulo, AUTOR, FONTE, LICENCA, CREDITOS, MARCADOR,
             tipo, pdf.name, hashlib.sha256(dados).hexdigest(), paginas,
             json.dumps([u for u, _, _ in livros]), ordem))
        for s in secoes:
            ordem_global += 1
            cur = con.execute(
                "INSERT INTO estudos_secoes (estudo_id, ramo, livro_codigo,"
                " capitulo, versiculo_inicio, versiculo_fim, tipo, titulo,"
                " texto, pagina_inicio, pagina_fim, ordem)"
                " VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                (estudo_id, ramo_da_secao(codigo, s), s["livro_codigo"],
                 s["capitulo"], s["versiculo_inicio"], s["versiculo_fim"],
                 s["tipo"], s["titulo"], s["texto"], s["pagina_inicio"],
                 s["pagina_fim"], ordem_global))
            con.execute("INSERT INTO estudos_secoes_fts VALUES (?,?,?)",
                        (s["titulo"], s["texto"], cur.lastrowid))
        por_tipo = {}
        for s in secoes:
            por_tipo[s["tipo"]] = por_tipo.get(s["tipo"], 0) + 1
        resumo.append((codigo, titulo, paginas, len(secoes), por_tipo))
        print(f"{codigo}: {paginas} págs, {len(secoes)} seções {por_tipo}")
    con.commit()

    # ---- módulos ramificados ----
    SAIDA.mkdir(exist_ok=True)
    for antigo in SAIDA.glob("*.db.gz"):
        antigo.unlink()
    ramos = {}
    for ramo, nome in list(RAMOS_LIVRO.values()) + list(RAMOS_GERAL.values()):
        ramos[ramo] = nome
    for i, (a, b) in enumerate(SALMOS_RAMOS, start=1):
        ramos[f"utley-salmos-{i}"] = f"Comentário — Salmos {a}–{b} (Bob Utley)"
    manifest = {"app": "Bíblia Hagah", "colecao": "Estudos — Bob Utley",
                "autor": AUTOR, "fonte": FONTE, "licenca": LICENCA,
                "creditos": CREDITOS, "marcador": MARCADOR, "modulos": []}
    for ramo in sorted(ramos):
        n = con.execute("SELECT COUNT(*) FROM estudos_secoes WHERE ramo=?",
                        (ramo,)).fetchone()[0]
        if n == 0:
            print(f"ramo vazio, pulando: {ramo}")
            continue
        caminho = SAIDA / f"{ramo}.db"
        if caminho.exists():
            caminho.unlink()
        m = sqlite3.connect(caminho)
        m.execute(f"ATTACH '{DB}' AS origem")
        m.executescript(f"""
        CREATE TABLE metadados AS SELECT '{ramo}' AS ramo,
          '{ramos[ramo]}' AS nome, '{AUTOR}' AS autor, '{FONTE}' AS fonte,
          '{LICENCA}' AS licenca, '{MARCADOR}' AS marcador;
        CREATE TABLE estudos AS SELECT * FROM origem.estudos WHERE id IN
          (SELECT DISTINCT estudo_id FROM origem.estudos_secoes WHERE ramo='{ramo}');
        CREATE TABLE estudos_secoes AS SELECT * FROM origem.estudos_secoes
          WHERE ramo='{ramo}';
        CREATE INDEX idx_ref ON estudos_secoes(livro_codigo, capitulo, versiculo_inicio);
        CREATE VIRTUAL TABLE estudos_secoes_fts USING fts5(
          titulo, texto, secao_id UNINDEXED,
          tokenize='unicode61 remove_diacritics 2');
        INSERT INTO estudos_secoes_fts SELECT titulo, texto, id FROM estudos_secoes;
        """)
        m.commit()
        m.execute("DETACH origem")
        m.execute("VACUUM")
        m.close()
        gz = caminho.with_suffix(".db.gz")
        with open(caminho, "rb") as f_in, gzip.open(gz, "wb", compresslevel=9) as f_out:
            shutil.copyfileobj(f_in, f_out)
        caminho.unlink()
        dados = gz.read_bytes()
        livros_ramo = [r[0] for r in con.execute(
            "SELECT DISTINCT livro_codigo FROM estudos_secoes"
            " WHERE ramo=? AND livro_codigo IS NOT NULL ORDER BY 1", (ramo,))]
        manifest["modulos"].append(dict(
            id=ramo, arquivo=gz.name, nome=ramos[ramo], autor=AUTOR,
            licenca=LICENCA, creditos=CREDITOS, marcador=MARCADOR,
            livros=livros_ramo, secoes=n,
            tamanho_bytes=len(dados),
            tamanho_mb=round(len(dados) / 1048576, 2),
            sha256=hashlib.sha256(dados).hexdigest()))
        print(f"{ramo}: {n} seções, {len(dados)/1048576:.2f} MB")
    (SAIDA / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    total = sum(m["tamanho_bytes"] for m in manifest["modulos"])
    print(f"\n{len(manifest['modulos'])} ramos, total {total/1048576:.2f} MB")
    con.close()


if __name__ == "__main__":
    main()
