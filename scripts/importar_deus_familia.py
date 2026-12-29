#!/usr/bin/env python3
"""Importa "Deus e a Família" (Martin Weingaertner / Aliança Cristã Evangélica
Brasileira, 2016) para o Bíblia Hagah — completa o lote 1 (aprovado 28/12/2026).

Licença (página de créditos do PDF): livre distribuição pela internet,
reprodução parcial ou total permitida, preservado o conteúdo e citada a fonte.
O roteiro cita a NVI: os blocos de passagem citada (itálico 14pt após o título
do livro/capítulo) NÃO são republicados; viram "[Leia na Bíblia: <ref>]" para
leitura nas traduções livres. Citações curtas dentro do texto do estudo ficam.
Idempotente: apaga e reinsere só as linhas fonte_id='deus-e-familia'.
Gera módulo em modulos-estudos/ e atualiza manifest.json/manifest-lote1.json.
"""
import gzip, hashlib, json, re, shutil, sqlite3, subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

BASE = Path(__file__).parent
SRC = BASE / "fontes/material-temas/lote1/deus-e-familia"
PDF = SRC / "e-book-Deus-e-a-Familia.pdf"
DB = BASE / "biblia.db"
MOD = BASE / "modulos-estudos"
AUTOR = "Martin Weingaertner"
FONTE = "Aliança Cristã Evangélica Brasileira"
MARCADOR = "Fonte humana — Martin Weingaertner / Aliança Cristã Evangélica Brasileira"
LICENCA = ("Livre distribuição pela internet; reprodução parcial ou total permitida, "
           "preservado o conteúdo e citada a fonte (© Aliança Cristã Evangélica Brasileira, 2016)")
CREDITOS = ("Deus e a Família — Roteiro de Estudos Bíblicos Sobre Família, de Martin "
            "Weingaertner, subsídios elaborados para a Aliança Cristã Evangélica "
            "Brasileira (aliancaevangelica.org.br), 2016. Livre distribuição com "
            "citação da fonte. As passagens bíblicas citadas no roteiro (NVI) não "
            "são republicadas aqui: leia-as nas traduções livres do app.")
ESTUDO = "Deus e a Família"

# ordem, título (sumário do PDF), página inicial no PDF, página final
LICAOES = [
 (0, "Deus quer o bem da família", 4, 5),
 (1, "O propósito do Criador é a união entre o homem e a mulher", 7, 9),
 (2, "Homem e mulher – iguais e diferentes?", 11, 15),
 (3, "O que causa estrago no relacionamento de um casal", 17, 21),
 (4, "O que une um casal?", 23, 29),
 (5, "Da poligamia à monogamia", 31, 35),
 (6, "Até que a morte os separe? – o divórcio", 37, 41),
 (7, "O casamento como parábola do mistério de Cristo", 43, 49),
 (8, "Filhos são herança do Senhor", 51, 55),
 (9, "Relacionamento entre pais e filhos", 57, 61),
 (10, "Ensinando e aprendendo a confiar em Deus", 63, 67),
 (11, "O lugar da disciplina", 69, 73),
 (12, "Pais fracassados e a paternidade de Deus", 75, 79),
 (13, "Filhos rebeldes e a acolhida graciosa de Deus", 81, 87),
 (14, "Abuso em dose tripla", 89, 97),
 (15, "Qual é a violência mais perigosa?", 99, 105),
]

BOOKS = ("Gênesis|Êxodo|Levítico|Números|Deuteronômio|Josué|Juízes|Rute|1 Samuel|2 Samuel|"
         "1 Reis|2 Reis|1 Crônicas|2 Crônicas|Esdras|Neemias|Ester|Jó|Salmos?|Provérbios|"
         "Eclesiastes|Cantares|Isaías|Jeremias|Lamentações|Ezequiel|Daniel|Oseias|Joel|Amós|"
         "Obadias|Jonas|Miqueias|Naum|Habacuque|Sofonias|Ageu|Zacarias|Malaquias|Mateus|Marcos|"
         "Lucas|João|Atos|Romanos|1 Coríntios|2 Coríntios|Gálatas|Efésios|Filipenses|Colossenses|"
         "1 Tessalonicenses|2 Tessalonicenses|1 Timóteo|2 Timóteo|Tito|Filemom|Hebreus|Tiago|"
         "1 Pedro|2 Pedro|1 João|2 João|3 João|Judas|Apocalipse")
PASSAGE = re.compile(rf"^({BOOKS})\s+(\d+(?:\.\d+(?:-\d+(?:\.\d+)?)?)?)$")
VERSE = re.compile(r"(?:^|[\s.,;…”])(\d{1,3})(?=[A-Za-zÁÉÍÓÚÂÊÔÃÕÇáéíóúâêôãõç“‘]|\s[A-Za-zÁÉÍÓÚÂÊÔÃÕÇáéíóúâêôãõç“‘])")
SECTION = re.compile(r"^\d{1,2}\.\d\s")
NOTES = []

def sha(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()

def segments():
    """Segmentos (página, família, tamanho, texto) via pdftohtml -xml."""
    out = SRC / "familia-xml"
    subprocess.run(["pdftohtml", "-xml", "-i", str(PDF), str(out)],
                   check=True, capture_output=True)
    root = ET.parse(str(out) + ".xml").getroot()
    fonts, pages = {}, list(root.iter("page"))
    for page in pages:
        for fs in page.iter("fontspec"):
            fonts[fs.get("id")] = (fs.get("family") or "", fs.get("size") or "")
    segs = []
    for pi, page in enumerate(pages, 1):
        for el in page.iter("text"):
            s = "".join(el.itertext()).strip()
            if s:
                fam, size = fonts.get(el.get("font"), ("", ""))
                segs.append([pi, fam, size, s])
    (out.with_suffix(".xml")).unlink(missing_ok=True)
    return segs

def reference(book, spec, passage_text):
    """Referência legível a partir do título e dos números de versículo citados."""
    if "." in spec:  # faixa explícita no título: 21.18-21, 19.1-20.7, 4.1-20
        return f"{book} {spec.replace('.', ':', 1)}"
    verses = [int(v) for v in VERSE.findall(passage_text)]
    verses = [v for v in verses if 1 <= v <= 176]
    if not verses:
        return f"{book} {spec}"
    first, last = verses[0], verses[-1]
    return f"{book} {spec}:{first}" if first == last else f"{book} {spec}:{first}-{last}"

def lesson_text(segs, p_ini, p_fim):
    items = [s for s in segs if p_ini <= s[0] <= p_fim]
    out, i, refs, prev_size = [], 0, [], ""
    while i < len(items):
        page, fam, size, s = items[i]
        if s == str(page) or s.startswith(("Foto:", "Fotos:")) or size in ("30", "9"):
            i += 1
            continue
        m = PASSAGE.match(s)
        if m and size == "14":  # bloco de passagem citada (NVI): não republicar
            j, parts = i + 1, []
            while j < len(items):
                p2, f2, z2, s2 = items[j]
                if s2 == str(p2) or s2.startswith(("Foto:", "Fotos:")):
                    j += 1
                    continue
                if "MESBGF" in f2 and z2 == "14":
                    parts.append(s2)
                    j += 1
                    continue
                break
            ref = reference(m.group(1), m.group(2), " ".join(parts))
            refs.append(ref)
            out.append(f"\n\n[Leia na Bíblia: {ref}]\n\n")
            prev_size = ""
            i = j
            continue
        if size == "12":  # nota de rodapé
            NOTES.append(s)
            i += 1
            continue
        if size == "21" and prev_size != "21":
            out.append("\n\n" + s)
        elif s.startswith(("Questionamento final", "Oração:")):
            out.append("\n\n" + s)
        else:
            out.append(" " + s)
        prev_size = size
        i += 1
    text = "".join(out)
    text = re.sub(r"(\w)-\s+([a-záéíóúâêôãõç])", r"\1\2", text)  # hifenização
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    return text, refs

def main():
    assert PDF.exists(), f"PDF não encontrado: {PDF}"
    segs = segments()
    rows = []
    for ordem, titulo, p_ini, p_fim in LICAOES:
        texto, refs = lesson_text(segs, p_ini, p_fim)
        rows.append({"ordem": ordem, "titulo": titulo, "texto": texto,
                     "referencias": refs, "paginas": [p_ini, p_fim]})
        print(ordem, titulo, "| chars", len(texto), "| refs", refs)
    with open(SRC / "licoes.jsonl", "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")

    bak = BASE / "biblia-antes-deus-familia.db"
    if not bak.exists():
        shutil.copy2(DB, bak)
    con = sqlite3.connect(DB)
    con.execute("PRAGMA journal_mode=WAL")
    cur = con.cursor()
    cur.execute("""CREATE TABLE IF NOT EXISTS estudos_tema(
      id INTEGER PRIMARY KEY, estudo TEXT, ordem INTEGER, titulo TEXT, texto TEXT,
      autor TEXT, fonte_id TEXT, marcador TEXT, licenca TEXT, creditos TEXT)""")
    cur.execute("INSERT OR REPLACE INTO fontes_originais VALUES (?,?,?,?,?,?,?,?)",
                ("deus-e-familia", "Deus e a Família — Martin Weingaertner",
                 "Roteiro de estudos bíblicos sobre família: introdução + 15 lições. "
                 "Passagens citadas (NVI) substituídas por referência para leitura "
                 "nas traduções livres.",
                 LICENCA, CREDITOS,
                 "https://aliancaevangelica.org.br/recursos/",
                 PDF.name, None))
    cur.execute("DELETE FROM estudos_tema WHERE fonte_id='deus-e-familia'")
    cur.executemany(
        "INSERT INTO estudos_tema(estudo,ordem,titulo,texto,autor,fonte_id,marcador,licenca,creditos)"
        " VALUES (?,?,?,?,?,?,?,?,?)",
        [(ESTUDO, r["ordem"], r["titulo"], r["texto"], AUTOR, "deus-e-familia",
          MARCADOR, LICENCA, CREDITOS) for r in rows])
    con.commit()
    n = cur.execute("SELECT count(*) FROM estudos_tema WHERE fonte_id='deus-e-familia'").fetchone()[0]
    print("estudos_tema deus-e-familia:", n)

    # módulo ramificado
    MOD.mkdir(exist_ok=True)
    mid = "deus-e-familia"
    tmp = MOD / f"{mid}.db"
    tmp.unlink(missing_ok=True)
    m = sqlite3.connect(tmp)
    m.execute("CREATE TABLE meta(chave TEXT PRIMARY KEY, valor TEXT)")
    for k, v in [("id", mid), ("nome", "Deus e a Família (Martin Weingaertner)"),
                 ("autor", AUTOR), ("fonte", FONTE), ("licenca", LICENCA),
                 ("creditos", CREDITOS), ("marcador", MARCADOR)]:
        m.execute("INSERT INTO meta VALUES (?,?)", (k, v))
    cols = [d[0] for d in con.execute(
        "SELECT * FROM estudos_tema WHERE fonte_id='deus-e-familia' LIMIT 0").description]
    m.execute(f"CREATE TABLE estudos_tema({','.join(c + ' TEXT' for c in cols)})")
    dados = con.execute(
        "SELECT * FROM estudos_tema WHERE fonte_id='deus-e-familia' ORDER BY ordem").fetchall()
    m.executemany(f"INSERT INTO estudos_tema VALUES ({','.join('?' * len(cols))})", dados)
    m.commit()
    m.close()
    gz = MOD / f"{mid}.db.gz"
    with open(tmp, "rb") as fi, open(gz, "wb") as raw, \
            gzip.GzipFile(filename="", mode="wb", compresslevel=9, fileobj=raw, mtime=0) as fo:
        shutil.copyfileobj(fi, fo)
    tmp.unlink()
    entry = {"id": mid, "arquivo": gz.name, "nome": "Deus e a Família (Martin Weingaertner)",
             "autor": AUTOR, "fonte": FONTE, "licenca": LICENCA, "creditos": CREDITOS,
             "marcador": MARCADOR, "livros": [], "registros": len(dados),
             "tamanho_bytes": gz.stat().st_size,
             "tamanho_mb": round(gz.stat().st_size / 1e6, 2), "sha256": sha(gz)}
    print("modulo", entry["arquivo"], entry["tamanho_bytes"], entry["sha256"])

    for fname in ("manifest.json", "manifest-lote1.json"):
        p = MOD / fname
        man = json.loads(p.read_text(encoding="utf-8"))
        man["modulos"] = [x for x in man.get("modulos", []) if x["id"] != mid] + [entry]
        if fname == "manifest.json" and "lote1" in man:
            man["lote1"]["pendente"] = None
            if mid not in man["lote1"].get("modulos", []):
                man["lote1"]["modulos"].append(mid)
        if fname == "manifest-lote1.json":
            man["pendente"] = None
        p.write_text(json.dumps(man, ensure_ascii=False, indent=2), encoding="utf-8")
        print(fname, "modulos", len(man["modulos"]))
    con.close()

if __name__ == "__main__":
    main()
