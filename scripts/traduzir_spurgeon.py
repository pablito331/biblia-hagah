#!/usr/bin/env python3
"""Aplica as traduções PT das 732 leituras do Spurgeon e regenera o módulo.

Traduções em fontes/devocionais/traducao/saida/lote-*.json (725 novas;
as 7 da amostra "Deus cuida" já estavam no banco e são mantidas).
Cada leitura marcada "Tradução por IA — sem revisão humana".
Módulo autossuficiente para o APK offline: índices por data/período,
referência, autor/obra, semana temática; FTS5 sem acento; meta versionada.
Idempotente.
"""
import gzip, hashlib, json, os, re, sqlite3, time

BASE = os.path.dirname(os.path.abspath(__file__))
DB = os.path.join(BASE, "biblia.db")
SAIDA = os.path.join(BASE, "fontes", "devocionais", "traducao", "saida")
MODULOS = os.path.join(BASE, "modulos-estudos")
MARCADOR = "Tradução por IA — sem revisão humana"
SCHEMA_VERSION = "2"

MESES = ("Janeiro|Fevereiro|Março|Abril|Maio|Junho|Julho|Agosto|"
         "Setembro|Outubro|Novembro|Dezembro")
NAV = re.compile(r"\n*(?:" + MESES + r")\s*/?\s*\n?\s*1[º°]?\s*[,/].*$", re.S)


def limpar(texto):
    return NAV.sub("", texto).strip()


def indexar(con):
    con.executescript("""
    CREATE INDEX IF NOT EXISTS idx_dev_data
      ON devocionais(mes, dia, periodo);
    CREATE INDEX IF NOT EXISTS idx_dev_data_mes_dia
      ON devocionais(data_mes_dia, periodo);
    CREATE INDEX IF NOT EXISTS idx_dev_referencia
      ON devocionais(livro_codigo, capitulo, versiculo_inicio, versiculo_fim);
    CREATE INDEX IF NOT EXISTS idx_dev_autor_obra
      ON devocionais(autor, obra);
    CREATE INDEX IF NOT EXISTS idx_dev_fonte
      ON devocionais(fonte_id, data_mes_dia, periodo);
    CREATE INDEX IF NOT EXISTS idx_dev_semana
      ON devocionais(semana_tema, semana_dia);
    DROP TABLE IF EXISTS devocionais_fts;
    CREATE VIRTUAL TABLE devocionais_fts USING fts5(
      titulo_pt, referencia, livro_codigo, autor, texto_pt,
      tokenize='unicode61 remove_diacritics 2');
    INSERT INTO devocionais_fts(rowid, titulo_pt, referencia, livro_codigo,
      autor, texto_pt)
    SELECT id, coalesce(titulo_pt,''), coalesce(referencia,''),
      coalesce(livro_codigo,''), autor, coalesce(texto_pt,'')
    FROM devocionais;
    """)
    con.commit()


def main():
    traducoes = {}
    for nome in sorted(os.listdir(SAIDA)):
        if nome.endswith(".json"):
            traducoes.update(json.load(open(os.path.join(SAIDA, nome),
                                            encoding="utf-8")))
    assert len(traducoes) == 725, len(traducoes)
    con = sqlite3.connect(DB)
    cur = con.cursor()
    for id_, texto in traducoes.items():
        cur.execute("UPDATE devocionais SET texto_pt=?, marcador_traducao=? "
                    "WHERE id=? AND fonte_id='spurgeon-manha-noite'",
                    (limpar(texto), MARCADOR, int(id_)))
    # id 732: original trazia os índices do livro grudados no fim
    en = cur.execute("SELECT texto_original_en FROM devocionais WHERE id=732"
                     ).fetchone()[0]
    corte = en.find("Index of Scripture")
    if corte > 3000:
        cur.execute("UPDATE devocionais SET texto_original_en=? WHERE id=732",
                    (en[:corte].strip(),))
    con.commit()
    n_pt = cur.execute("SELECT count(*) FROM devocionais WHERE "
                       "fonte_id='spurgeon-manha-noite' AND texto_pt IS NOT NULL"
                       ).fetchone()[0]
    assert n_pt == 732, n_pt
    indexar(con)
    assert cur.execute("PRAGMA quick_check").fetchone()[0] == "ok"

    # módulo autossuficiente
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
    indexar(mcon)
    mcon.execute("CREATE TABLE meta(chave TEXT PRIMARY KEY, valor TEXT)")
    mcon.executemany("INSERT INTO meta VALUES(?,?)", [
        ("nome", "Devocionais — Spurgeon (Manhã e Noite) e Daily Light"),
        ("schema_version", SCHEMA_VERSION),
        ("versao", "2.0"),
        ("autor", "Charles Haddon Spurgeon; família Bagster (compilação)"),
        ("licenca", "Domínio público (CCEL: Public Domain)"),
        ("marcador", "Fonte humana — Spurgeon / Daily Light; "
                     "tradução por IA — sem revisão humana"),
        ("marcador_traducao", MARCADOR),
        ("leituras", str(len(linhas))),
        ("spurgeon_leituras", "732"),
        ("spurgeon_traduzidas_pt", "732"),
        ("daily_light_leituras", "732"),
        ("indices", "data(mes,dia,periodo); referencia(livro_codigo,"
                    "capitulo,versiculo_inicio,versiculo_fim); autor/obra; "
                    "fonte; semana_tema; FTS5 devocionais_fts sem acento"),
    ])
    mcon.commit()
    assert mcon.execute("PRAGMA quick_check").fetchone()[0] == "ok"

    # consultas de exemplo com tempo medido, no módulo sozinho
    hoje = time.strftime("%m-%d")
    exemplos = [
        ("por data de hoje (%s)" % hoje,
         "SELECT id,periodo,referencia FROM devocionais WHERE data_mes_dia=? "
         "AND fonte_id='spurgeon-manha-noite'", (hoje,)),
        ("por referência Filipenses 1:6 (capítulo)",
         "SELECT id,data_mes_dia,periodo,referencia FROM devocionais WHERE "
         "livro_codigo='PHP' AND capitulo=1", ()),
        ("busca FTS 'ansiedade'",
         "SELECT rowid FROM devocionais_fts WHERE devocionais_fts MATCH "
         "'ansiedade' LIMIT 5", ()),
        ("busca FTS 'coracao' sem acento",
         "SELECT rowid FROM devocionais_fts WHERE devocionais_fts MATCH "
         "'coracao' LIMIT 5", ()),
    ]
    for rotulo, sql, args in exemplos:
        t0 = time.perf_counter()
        res = mcon.execute(sql, args).fetchall()
        ms = (time.perf_counter() - t0) * 1000
        print(f"{rotulo}: {len(res)} resultado(s) em {ms:.2f} ms -> {res[:3]}")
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
    anterior = (manifest.get("devocionais") or [{}])[0]
    entrada = {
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
        "schema_version": SCHEMA_VERSION,
        "versao": "2.0",
        "leituras": len(linhas),
        "traduzidas_pt": 732,
        "tamanho_bytes": tamanho,
        "tamanho_mb": round(tamanho / 1e6, 2),
        "sha256": sha,
    }
    if anterior.get("drive_file_id"):
        entrada["drive_file_id"] = anterior["drive_file_id"]
    manifest["devocionais"] = [entrada]
    json.dump(manifest, open(manifest_path, "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    con.close()
    print(f"Spurgeon traduzidas: {n_pt}/732; módulo {tamanho} bytes "
          f"({tamanho/1e6:.2f} MB), sha256 {sha[:12]}…")
    print("OK")


if __name__ == "__main__":
    main()
