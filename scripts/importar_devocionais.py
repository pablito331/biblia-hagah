#!/usr/bin/env python3
"""Importa devocionais humanos em domínio público para o Bíblia Hagah.

Fontes (baixadas para fontes/devocionais/):
- Charles Haddon Spurgeon, Morning and Evening (732 leituras, manhã/noite)
  CCEL, domínio público: https://ccel.org/ccel/s/spurgeon/morneve/cache/morneve.txt
- Daily Light on the Daily Path, família Bagster (732 leituras de versículos)
  CCEL, domínio público: https://ccel.org/ccel/a/anonymous/daily_light/cache/daily_light.txt

Regra do Pablo: devocional criado por IA é proibido; tradução por IA de obra
humana entra marcada ("Tradução por IA — sem revisão humana"). Nesta rodada
só a amostra de 7 leituras (semana "Deus cuida") vem traduzida, para aprovação
antes de traduzir as 732. Versículo-base é exibido na BLIVRE pelo app.

Idempotente: recria as linhas das duas fontes e o módulo devocionais.db.gz.
Não sobe nada ao Drive.
"""
import gzip
import hashlib
import json
import os
import re
import sqlite3

BASE = os.path.dirname(os.path.abspath(__file__))
DB = os.path.join(BASE, "biblia.db")
FONTES = os.path.join(BASE, "fontes", "devocionais")
MODULOS = os.path.join(BASE, "modulos-estudos")
MARCADOR = "Tradução por IA — sem revisão humana"

MESES = {m: i + 1 for i, m in enumerate(
    ["January", "February", "March", "April", "May", "June", "July",
     "August", "September", "October", "November", "December"])}

# Nome do livro em inglês (Spurgeon) -> código USFM usado no banco
LIVROS_EN = {
    "Genesis": "GEN", "Exodus": "EXO", "Leviticus": "LEV", "Numbers": "NUM",
    "Deuteronomy": "DEU", "Joshua": "JOS", "Judges": "JDG", "Ruth": "RUT",
    "1 Samuel": "1SA", "2 Samuel": "2SA", "1 Kings": "1KI", "2 Kings": "2KI",
    "1 Chronicles": "1CH", "2 Chronicles": "2CH", "Ezra": "EZR",
    "Nehemiah": "NEH", "Esther": "EST", "Job": "JOB", "Psalm": "PSA",
    "Psalms": "PSA", "Proverbs": "PRO", "Ecclesiastes": "ECC",
    "Song of Solomon": "SNG", "Canticles": "SNG", "Isaiah": "ISA",
    "Jeremiah": "JER", "Lamentations": "LAM", "Ezekiel": "EZK",
    "Daniel": "DAN", "Hosea": "HOS", "Joel": "JOL", "Amos": "AMO",
    "Obadiah": "OBA", "Jonah": "JON", "Micah": "MIC", "Nahum": "NAM",
    "Habakkuk": "HAB", "Zephaniah": "ZEP", "Haggai": "HAG",
    "Zechariah": "ZEC", "Malachi": "MAL", "Matthew": "MAT", "Mark": "MRK",
    "Luke": "LUK", "John": "JHN", "Acts": "ACT", "Romans": "ROM",
    "1 Corinthians": "1CO", "2 Corinthians": "2CO", "Galatians": "GAL",
    "Ephesians": "EPH", "Philippians": "PHP", "Colossians": "COL",
    "1 Thessalonians": "1TH", "2 Thessalonians": "2TH",
    "1 Timothy": "1TI", "2 Timothy": "2TI", "Titus": "TIT",
    "Philemon": "PHM", "Hebrews": "HEB", "James": "JAS",
    "1 Peter": "1PE", "2 Peter": "2PE", "1 John": "1JN", "2 John": "2JN",
    "3 John": "3JN", "Jude": "JUD", "Revelation": "REV",
}

# Abreviações do Daily Light (KJV) -> código USFM
ABREV_DL = {
    "GEN": "GEN", "EX": "EXO", "EXO": "EXO", "LEV": "LEV", "NUM": "NUM",
    "DEUT": "DEU", "JOSH": "JOS", "JUDG": "JDG", "RUTH": "RUT",
    "I SAM": "1SA", "II SAM": "2SA", "I KINGS": "1KI", "II KINGS": "2KI",
    "I CHRON": "1CH", "II CHRON": "2CH", "EZRA": "EZR", "NEH": "NEH",
    "ESTH": "EST", "JOB": "JOB", "PS": "PSA", "PSA": "PSA", "PROV": "PRO",
    "ECCL": "ECC", "CANT": "SNG", "ISA": "ISA", "JER": "JER",
    "LAM": "LAM", "EZEK": "EZK", "DAN": "DAN", "HOS": "HOS",
    "JOEL": "JOL", "AMOS": "AMO", "OBAD": "OBA", "JONAH": "JON",
    "MIC": "MIC", "NAH": "NAM", "HAB": "HAB", "ZEPH": "ZEP",
    "HAG": "HAG", "ZECH": "ZEC", "MAL": "MAL", "MATT": "MAT",
    "MARK": "MRK", "LUKE": "LUK", "JOHN": "JHN", "ACTS": "ACT",
    "ROM": "ROM", "I COR": "1CO", "II COR": "2CO", "GAL": "GAL",
    "EPH": "EPH", "PHI": "PHP", "PHIL": "PHP", "COL": "COL",
    "I THESS": "1TH", "II THESS": "2TH", "I THES": "1TH", "II THES": "2TH",
    "I TIM": "1TI", "II TIM": "2TI", "PSALM": "PSA", "SONG": "SNG",
    "TITUS": "TIT", "PHILEM": "PHM", "HEB": "HEB", "JAS": "JAS",
    "I PET": "1PE", "II PET": "2PE", "I JOHN": "1JN", "II JOHN": "2JN",
    "III JOHN": "3JN", "JUDE": "JUD", "REV": "REV",
}


def limpar(texto):
    texto = re.sub(r"\[\d+\]", "", texto)
    texto = texto.replace("_____", "")
    paragrafos = []
    for bloco in re.split(r"\n\s*\n", texto):
        linhas = [l.strip() for l in bloco.splitlines() if l.strip()]
        linhas = [l for l in linhas if set(l) != {"_"}]
        if linhas:
            paragrafos.append(" ".join(linhas))
    return "\n\n".join(paragrafos).strip()


def parse_referencia(ref):
    """'1 Peter 5:7' / 'Psalm 23:4-6' / 'Jude 20' (capítulo único)"""
    ref = ref.strip()
    m = re.match(r"^(.+?)\s+(\d+):(\d+)(?:\s*[-,]\s*(\d+))?$", ref)
    if m:
        livro, cap, v1, v2 = m.groups()
        return (LIVROS_EN.get(livro.strip()), int(cap), int(v1),
                int(v2) if v2 else int(v1))
    m = re.match(r"^(Jude|Philemon|Obadiah|2 John|3 John)\s+(\d+)$", ref)
    if m:  # livros de um capítulo só: o número é o versículo
        return LIVROS_EN[m.group(1)], 1, int(m.group(2)), int(m.group(2))
    return None, None, None, None


def parse_spurgeon():
    texto = open(os.path.join(FONTES, "spurgeon-morneve.txt"),
                 encoding="utf-8", errors="replace").read()
    partes = re.split(r"\n(?=(?:Morning|Evening), )", texto)
    leituras = []
    for parte in partes:
        m = re.match(r"(Morning|Evening), ([A-Za-z]+) (\d+)\n", parte)
        if not m:
            continue
        periodo = "manha" if m.group(1) == "Morning" else "noite"
        mes, dia = MESES[m.group(2)], int(m.group(3))
        corpo = parte[m.end():]
        corpo = re.sub(r"\[\d+\]Go [Tt]o (Morning|Evening) Reading", "", corpo)
        blocos = [b.strip() for b in re.split(r"\n\s*\n", corpo) if b.strip()]
        # blocos[0] = versículo citado; blocos[1] = referência; resto = texto
        versiculo_en = limpar(blocos[0]).strip('"')
        referencia = limpar(blocos[1])
        texto_en = limpar("\n\n".join(blocos[2:]))
        codigo, cap, v1, v2 = parse_referencia(referencia)
        leituras.append(dict(
            fonte_id="spurgeon-manha-noite",
            autor="Charles Haddon Spurgeon",
            obra="Morning and Evening (Manhã e Noite)",
            data_mes_dia=f"{mes:02d}-{dia:02d}", mes=mes, dia=dia,
            periodo=periodo, referencia=referencia, livro_codigo=codigo,
            capitulo=cap, versiculo_inicio=v1, versiculo_fim=v2,
            versiculo_texto_en=versiculo_en, texto_original_en=texto_en,
            texto_pt=None, titulo_pt=None, marcador_traducao=None,
            semana_tema=None, semana_dia=None, referencias_json=None,
            licenca="Domínio público (CCEL: Public Domain — Copy Freely)",
            creditos="Charles Haddon Spurgeon, Morning and Evening: Daily "
                     "Readings. Texto original em domínio público via "
                     "Christian Classics Ethereal Library (CCEL).",
            fonte_url="https://www.ccel.org/s/spurgeon/morn_eve/morn_eve.html",
        ))
    return leituras


def parse_daily_light():
    texto = open(os.path.join(FONTES, "daily-light.txt"),
                 encoding="utf-8", errors="replace").read()
    padrao = re.compile(
        r"^   (JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|"
        r"OCTOBER|NOVEMBER|DECEMBER) (\d+) (MORNING|EVENING)$", re.M)
    marcas = list(padrao.finditer(texto))
    leituras = []
    ref_re = re.compile(
        r"(I{1,3}\s)?([A-Za-z][A-Za-z ]{1,9}?)\.?\s+(\d+):(\d+)"
        r"(?:\s*[-,]\s*(\d+))?")
    for i, m in enumerate(marcas):
        mes = MESES[m.group(1).capitalize()]
        dia = int(m.group(2))
        periodo = "manha" if m.group(3) == "MORNING" else "noite"
        fim = marcas[i + 1].start() if i + 1 < len(marcas) else len(texto)
        corpo = texto[m.end():fim]
        # referências encadeadas ficam no último bloco do texto
        blocos = [b for b in re.split(r"\n\s*\n", corpo) if b.strip()]
        bloco_refs = blocos[-1] if blocos else ""
        refs = []
        for rm in ref_re.finditer(bloco_refs):
            abrev = ((rm.group(1) or "") + rm.group(2)).strip().upper()
            codigo = ABREV_DL.get(abrev)
            if codigo:
                refs.append(dict(livro_codigo=codigo,
                                 capitulo=int(rm.group(3)),
                                 versiculo_inicio=int(rm.group(4)),
                                 versiculo_fim=int(rm.group(5) or rm.group(4))))
        primeira = refs[0] if refs else {}
        leituras.append(dict(
            fonte_id="daily-light",
            autor="Família Bagster (compilação)",
            obra="Daily Light on the Daily Path (Luz Diária)",
            data_mes_dia=f"{mes:02d}-{dia:02d}", mes=mes, dia=dia,
            periodo=periodo,
            referencia=None,
            livro_codigo=primeira.get("livro_codigo"),
            capitulo=primeira.get("capitulo"),
            versiculo_inicio=primeira.get("versiculo_inicio"),
            versiculo_fim=primeira.get("versiculo_fim"),
            versiculo_texto_en=None,
            texto_original_en=limpar(corpo),
            texto_pt=None, titulo_pt=None, marcador_traducao=None,
            semana_tema=None, semana_dia=None,
            referencias_json=json.dumps(refs, ensure_ascii=False),
            licenca="Domínio público (CCEL: Public Domain)",
            creditos="Daily Light on the Daily Path, compilação da família "
                     "Bagster (c. 1875), domínio público via CCEL. Só "
                     "versículos encadeados; exibição na BLIVRE/ONBV.",
            fonte_url="https://ccel.org/ccel/a/anonymous/daily_light/",
        ))
    return leituras


def main():
    spurgeon = parse_spurgeon()
    daily = parse_daily_light()
    assert len(spurgeon) == 732, len(spurgeon)
    assert len(daily) == 732, len(daily)
    sem_ref = [l for l in spurgeon if not l["livro_codigo"]]
    print(f"Spurgeon: {len(spurgeon)} leituras, sem referência mapeada: "
          f"{len(sem_ref)} {[l['referencia'] for l in sem_ref]}")
    print(f"Daily Light: {len(daily)} leituras, com referências: "
          f"{sum(1 for l in daily if json.loads(l['referencias_json']))}")

    # amostra traduzida (semana temática) para aprovação
    amostra = json.load(open(os.path.join(
        FONTES, "amostra-semana-deus-cuida.json"), encoding="utf-8"))
    por_chave = {(l["data_mes_dia"], l["periodo"]): l for l in spurgeon}
    for item in amostra["itens"]:
        leitura = por_chave[(item["data_mes_dia"], item["periodo"])]
        assert leitura["referencia"] == item["referencia"], item
        leitura["texto_pt"] = item["texto_pt"]
        leitura["titulo_pt"] = item["titulo_pt"]
        leitura["marcador_traducao"] = MARCADOR
        leitura["semana_tema"] = amostra["semana_tema"]
        leitura["semana_dia"] = item["semana_dia"]

    con = sqlite3.connect(DB)
    cur = con.cursor()
    cur.execute("""CREATE TABLE IF NOT EXISTS devocionais(
        id INTEGER PRIMARY KEY, fonte_id TEXT, autor TEXT, obra TEXT,
        data_mes_dia TEXT, mes INTEGER, dia INTEGER, periodo TEXT,
        referencia TEXT, livro_codigo TEXT, capitulo INTEGER,
        versiculo_inicio INTEGER, versiculo_fim INTEGER,
        versiculo_texto_en TEXT, texto_original_en TEXT, texto_pt TEXT,
        titulo_pt TEXT, marcador_traducao TEXT, semana_tema TEXT,
        semana_dia INTEGER, referencias_json TEXT, licenca TEXT,
        creditos TEXT, fonte_url TEXT,
        UNIQUE(fonte_id, data_mes_dia, periodo))""")
    cur.execute("DELETE FROM devocionais WHERE fonte_id IN "
                "('spurgeon-manha-noite','daily-light')")
    colunas = ["fonte_id", "autor", "obra", "data_mes_dia", "mes", "dia",
               "periodo", "referencia", "livro_codigo", "capitulo",
               "versiculo_inicio", "versiculo_fim", "versiculo_texto_en",
               "texto_original_en", "texto_pt", "titulo_pt",
               "marcador_traducao", "semana_tema", "semana_dia",
               "referencias_json", "licenca", "creditos", "fonte_url"]
    cur.executemany(
        f"INSERT INTO devocionais({','.join(colunas)}) "
        f"VALUES({','.join('?' * len(colunas))})",
        [[l[c] for c in colunas] for l in spurgeon + daily])
    for fonte in [
        ("spurgeon-manha-noite", "Spurgeon — Morning and Evening",
         "732 leituras devocionais datadas (manhã/noite), cada uma sobre um "
         "versículo. Amostra de 7 traduzida por IA marcada para aprovação.",
         "Domínio público (CCEL: Public Domain — Copy Freely)",
         "Charles Haddon Spurgeon (1834–1892), Morning and Evening: Daily "
         "Readings, via Christian Classics Ethereal Library (CCEL).",
         "https://www.ccel.org/s/spurgeon/morn_eve/morn_eve.html",
         "fontes/devocionais/spurgeon-morneve.txt"),
        ("daily-light", "Daily Light on the Daily Path",
         "732 leituras datadas só de versículos encadeados por tema, sem "
         "comentário. Referências importadas; exibição na BLIVRE/ONBV.",
         "Domínio público (CCEL: Public Domain)",
         "Compilação da família Bagster (c. 1875), via CCEL.",
         "https://ccel.org/ccel/a/anonymous/daily_light/",
         "fontes/devocionais/daily-light.txt"),
    ]:
        caminho = os.path.join(BASE, fonte[6])
        sha = hashlib.sha256(open(caminho, "rb").read()).hexdigest()
        cur.execute("INSERT OR REPLACE INTO fontes_originais"
                    "(id,nome,descricao,licenca,creditos,fonte_url,arquivo,"
                    "sha256) VALUES(?,?,?,?,?,?,?,?)", (*fonte, sha))
    con.commit()

    # módulo ramificado devocionais.db.gz (sem subir ao Drive)
    modulo = os.path.join(MODULOS, "devocionais.db")
    if os.path.exists(modulo):
        os.remove(modulo)
    mcon = sqlite3.connect(modulo)
    schema = cur.execute("SELECT sql FROM sqlite_master WHERE type='table' "
                         "AND name='devocionais'").fetchone()[0]
    mcon.execute(schema)
    linhas = cur.execute("SELECT * FROM devocionais ORDER BY fonte_id, "
                         "data_mes_dia, periodo").fetchall()
    mcon.executemany(
        f"INSERT INTO devocionais VALUES({','.join('?' * len(linhas[0]))})",
        linhas)
    mcon.execute("CREATE TABLE meta(chave TEXT PRIMARY KEY, valor TEXT)")
    mcon.executemany("INSERT INTO meta VALUES(?,?)", [
        ("nome", "Devocionais — Spurgeon e Daily Light"),
        ("marcador", "Fonte humana — Charles Haddon Spurgeon / família "
                     "Bagster; tradução por IA marcada onde houver"),
        ("licenca", "Domínio público (CCEL)"),
        ("leituras", str(len(linhas))),
        ("traduzidas_pt", str(sum(1 for l in linhas if l[15]))),
    ])
    mcon.commit()
    mcon.close()
    dados = open(modulo, "rb").read()
    gz = os.path.join(MODULOS, "devocionais.db.gz")
    with open(gz, "wb") as f:
        f.write(gzip.compress(dados, mtime=0))
    os.remove(modulo)
    tamanho = os.path.getsize(gz)
    sha = hashlib.sha256(open(gz, "rb").read()).hexdigest()

    manifest_path = os.path.join(MODULOS, "manifest.json")
    manifest = json.load(open(manifest_path, encoding="utf-8"))
    manifest["devocionais"] = [{
        "id": "devocionais",
        "arquivo": "devocionais.db.gz",
        "nome": "Devocionais — Spurgeon (Manhã e Noite) e Daily Light",
        "autor": "Charles Haddon Spurgeon; família Bagster (compilação)",
        "licenca": "Domínio público (CCEL: Public Domain)",
        "creditos": "Charles Haddon Spurgeon, Morning and Evening: Daily "
                    "Readings, e Daily Light on the Daily Path (família "
                    "Bagster), textos originais em domínio público via "
                    "Christian Classics Ethereal Library (CCEL). Tradução "
                    "para português por IA, marcada, sem revisão humana.",
        "marcador": "Fonte humana — Spurgeon / Daily Light; tradução por "
                    "IA — sem revisão humana",
        "leituras": len(linhas),
        "traduzidas_pt": sum(1 for l in linhas if l[15]),
        "tamanho_bytes": tamanho,
        "tamanho_mb": round(tamanho / 1e6, 2),
        "sha256": sha,
    }]
    json.dump(manifest, open(manifest_path, "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    con.close()
    print(f"Módulo devocionais.db.gz: {tamanho} bytes, sha256 {sha[:12]}…")
    print("OK")


if __name__ == "__main__":
    main()
