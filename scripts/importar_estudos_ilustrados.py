#!/usr/bin/env python3
"""Importa os estudos ilustrados (temas com imagens) para o biblia.db e
gera os módulos ramificados baixáveis em modulos-estudos/.

Temas: armadura-efesios (piloto aprovado), tabernaculo,
vestes-sumo-sacerdote, parabolas, milagres.
Fonte de cada tema: fontes/estudos-imagens/<tema>/dados.json +
imagens-manifesto.json + imagens/.

Fórmula: texto BLIVRE (CC BY 3.0 BR) + notas/verbetes Door43 pt-br
(CC BY-SA 4.0, humano nomeado) + referências cruzadas OpenBible.info
(CC BY) + Utley PT onde cobre + imagens livres conferidas item a item
(Sweet Publishing CC BY-SA 3.0, Gustave Doré domínio público, objetos
reais de museu CC BY/CC BY-SA/CC0 via Wikimedia Commons).
Nada de texto ou imagem de IA; devocional nunca por IA.

Idempotente: rodar de novo substitui os mesmos temas com o mesmo
resultado. Não apaga nenhum dado existente de outras tabelas.
Não sobe ao Drive nem mexe no app.
"""
import gzip
import hashlib
import json
import os
import shutil
import sqlite3
from datetime import datetime, timezone

BASE = os.path.expanduser("~/workspace/app-biblia")
DB = os.path.join(BASE, "biblia.db")
FONTES = os.path.join(BASE, "fontes/estudos-imagens")
MODULOS = os.path.join(BASE, "modulos-estudos")
TEMAS = ["armadura-efesios", "tabernaculo", "vestes-sumo-sacerdote",
         "parabolas", "milagres"]
MARCADOR = ("Fonte humana — BLIVRE / Door43 / OpenBible.info / "
            "imagens livres com crédito por imagem")

DDL = """
CREATE TABLE IF NOT EXISTS estudos_ilustrados(
  id TEXT PRIMARY KEY, titulo TEXT, descricao TEXT,
  fontes_json TEXT, lacunas_json TEXT, marcador TEXT,
  total_partes INTEGER, total_imagens INTEGER, atualizado_em TEXT);
CREATE TABLE IF NOT EXISTS estudos_ilustrados_partes(
  id INTEGER PRIMARY KEY, tema_id TEXT, ordem INTEGER, titulo TEXT,
  livro_codigo TEXT, capitulo INTEGER, versiculo_ini INTEGER,
  versiculo_fim INTEGER, referencia TEXT, texto_blivre TEXT,
  texto_resumido INTEGER, texto_nota TEXT, explicacao TEXT,
  notas_json TEXT, verbetes_json TEXT, veja_tambem_json TEXT,
  imagem_arquivo TEXT, imagem_legenda TEXT, imagem_credito TEXT,
  tipo_imagem TEXT, UNIQUE(tema_id, ordem));
CREATE INDEX IF NOT EXISTS idx_ei_partes_tema
  ON estudos_ilustrados_partes(tema_id, ordem);
CREATE INDEX IF NOT EXISTS idx_ei_partes_ref
  ON estudos_ilustrados_partes(livro_codigo, capitulo, versiculo_ini);
CREATE TABLE IF NOT EXISTS estudos_ilustrados_imagens(
  tema_id TEXT, arquivo TEXT, titulo_commons TEXT, autor TEXT,
  licenca TEXT, pagina TEXT, url_original TEXT, largura INTEGER,
  altura INTEGER, bytes INTEGER, sha256 TEXT, descricao TEXT,
  imagem_blob BLOB, PRIMARY KEY(tema_id, arquivo));
"""


def sha256_bytes(b):
    return hashlib.sha256(b).hexdigest()


def carregar_tema(tema):
    pasta = os.path.join(FONTES, tema)
    dados = json.load(open(os.path.join(pasta, "dados.json"), encoding="utf-8"))
    manifesto = json.load(open(os.path.join(pasta, "imagens-manifesto.json"),
                               encoding="utf-8"))
    assert dados["tema_id"] == tema, (dados["tema_id"], tema)
    imagens = []
    for m in manifesto:
        caminho = os.path.join(pasta, "imagens", m["arquivo"])
        blob = open(caminho, "rb").read()
        assert sha256_bytes(blob) == m["sha256"], (tema, m["arquivo"], "sha256")
        assert len(blob) == m["bytes"], (tema, m["arquivo"], "bytes")
        imagens.append((m, blob))
    # toda imagem citada numa parte precisa existir no manifesto
    arquivos = {m["arquivo"] for m, _ in imagens}
    for p in dados["partes"]:
        if p.get("imagem"):
            nome = os.path.basename(p["imagem"])
            assert nome in arquivos, (tema, p["titulo"], nome)
    return dados, imagens


def importar(db, dados, imagens):
    tema = dados["tema_id"]
    db.execute("DELETE FROM estudos_ilustrados_partes WHERE tema_id=?", (tema,))
    db.execute("DELETE FROM estudos_ilustrados_imagens WHERE tema_id=?", (tema,))
    db.execute("DELETE FROM estudos_ilustrados WHERE id=?", (tema,))
    fontes = dados.get("fontes") or [
        "BLIVRE (CC BY 3.0 BR)",
        "Door43 translationNotes/translationWords pt-br (CC BY-SA 4.0)",
        "OpenBible.info referências cruzadas (CC BY)",
        "Wikimedia Commons (licença por imagem)",
    ]
    lacunas = dados.get("lacunas") or []
    db.execute(
        "INSERT INTO estudos_ilustrados VALUES (?,?,?,?,?,?,?,?,?)",
        (tema, dados["titulo"], dados.get("descricao"),
         json.dumps(fontes, ensure_ascii=False),
         json.dumps(lacunas, ensure_ascii=False), MARCADOR,
         len(dados["partes"]), len(imagens),
         datetime.now(timezone.utc).isoformat()))
    for p in dados["partes"]:
        db.execute(
            """INSERT INTO estudos_ilustrados_partes
               (tema_id, ordem, titulo, livro_codigo, capitulo,
                versiculo_ini, versiculo_fim, referencia, texto_blivre,
                texto_resumido, texto_nota, explicacao, notas_json,
                verbetes_json, veja_tambem_json, imagem_arquivo,
                imagem_legenda, imagem_credito, tipo_imagem)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (tema, p["ordem"], p["titulo"], p.get("livro"), p.get("capitulo"),
             p.get("versiculo_ini"), p.get("versiculo_fim"),
             p.get("referencia"), p.get("texto_blivre"),
             1 if p.get("texto_resumido") else 0,
             p.get("texto_nota") if isinstance(p.get("texto_nota"), str)
             else json.dumps(p.get("texto_nota"), ensure_ascii=False)
             if p.get("texto_nota") else None,
             p.get("explicacao") if isinstance(p.get("explicacao"), str)
             else json.dumps(p.get("explicacao"), ensure_ascii=False)
             if p.get("explicacao") else None,
             json.dumps(p.get("notas") or [], ensure_ascii=False),
             json.dumps(p.get("verbetes") or [], ensure_ascii=False),
             json.dumps(p.get("veja_tambem") or [], ensure_ascii=False),
             os.path.basename(p["imagem"]) if p.get("imagem") else None,
             p.get("legenda"), p.get("credito"), p.get("tipo_imagem")))
    for m, blob in imagens:
        db.execute(
            "INSERT INTO estudos_ilustrados_imagens VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (tema, m["arquivo"], m.get("titulo_commons"), m.get("autor"),
             m.get("licenca"), m.get("pagina"), m.get("url_original"),
             m.get("largura"), m.get("altura"), m["bytes"], m["sha256"],
             m.get("descricao"), blob))


def gerar_modulo(tema, dados, imagens):
    """Módulo .db.gz autossuficiente: meta + estudo + partes + imagens (blob)."""
    os.makedirs(MODULOS, exist_ok=True)
    tmp = os.path.join(MODULOS, f".ilustrado-{tema}.tmp.db")
    if os.path.exists(tmp):
        os.remove(tmp)
    mdb = sqlite3.connect(tmp)
    mdb.executescript(DDL)
    mdb.execute("CREATE TABLE meta(chave TEXT PRIMARY KEY, valor TEXT)")
    meta = {
        "id": f"ilustrado-{tema}",
        "nome": f"Estudo ilustrado — {dados['titulo']}",
        "autor": "BLIVRE; Door43/unfoldingWord; OpenBible.info; "
                 "autores das imagens (crédito por imagem)",
        "licenca": "BLIVRE CC BY 3.0 BR; Door43 CC BY-SA 4.0; "
                   "OpenBible.info CC BY; imagens conforme licença de cada uma",
        "creditos": "Texto BLIVRE © Diego Santos, Mario Sérgio e Marco Teles "
                    "(CC BY 3.0 BR); notas e verbetes Door43 pt-br "
                    "(CC BY-SA 4.0, tradutores humanos nomeados); referências "
                    "cruzadas OpenBible.info (CC BY); imagens com autor e "
                    "licença registrados por arquivo.",
        "marcador": MARCADOR,
    }
    mdb.executemany("INSERT INTO meta VALUES (?,?)", meta.items())
    importar(mdb, dados, imagens)
    mdb.commit()
    mdb.close()
    bruto = open(tmp, "rb").read()
    os.remove(tmp)
    comprimido = gzip.compress(bruto, compresslevel=9, mtime=0)
    arquivo = f"ilustrado-{tema}.db.gz"
    with open(os.path.join(MODULOS, arquivo), "wb") as f:
        f.write(comprimido)
    return {
        **meta,
        "arquivo": arquivo,
        "partes": len(dados["partes"]),
        "imagens": len(imagens),
        "tamanho_bytes": len(comprimido),
        "tamanho_mb": round(len(comprimido) / 1_000_000, 2),
        "sha256": sha256_bytes(comprimido),
    }


def main():
    backup = os.path.join(BASE, "biblia-antes-estudos-ilustrados.db")
    if not os.path.exists(backup):
        shutil.copy2(DB, backup)
        print("backup:", backup)
    db = sqlite3.connect(DB)
    db.executescript(DDL)
    entradas = []
    with db:
        for tema in TEMAS:
            dados, imagens = carregar_tema(tema)
            importar(db, dados, imagens)
            entrada = gerar_modulo(tema, dados, imagens)
            entradas.append(entrada)
            print(f"{tema}: {len(dados['partes'])} partes, "
                  f"{len(imagens)} imagens, módulo {entrada['tamanho_mb']} MB")
        # fontes das imagens no registro geral de fontes
        db.execute(
            "INSERT OR REPLACE INTO fontes_originais VALUES (?,?,?,?,?,?,?,?)",
            ("estudos-ilustrados-imagens",
             "Imagens dos estudos ilustrados (Wikimedia Commons)",
             "Sweet Publishing/Jim Padgett, Gustave Doré e objetos reais de "
             "museu/reconstituições, conferidas item a item; autor e licença "
             "por arquivo em estudos_ilustrados_imagens.",
             "CC BY-SA 3.0 / CC BY / CC0 / domínio público, conforme a imagem",
             "Crédito de cada imagem no manifesto do estudo e na tela.",
             "https://commons.wikimedia.org/wiki/Commons:Bible_Illustrations",
             "fontes/estudos-imagens/", None))
    # manifesto dos módulos de estudos
    caminho_manifest = os.path.join(MODULOS, "manifest.json")
    manifest = json.load(open(caminho_manifest, encoding="utf-8"))
    manifest["estudos_ilustrados"] = entradas
    with open(caminho_manifest, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    print("manifest atualizado:", caminho_manifest,
          f"({len(entradas)} estudos ilustrados)")
    # conferência rápida
    for tema in TEMAS:
        n_partes, n_imgs = db.execute(
            "SELECT (SELECT COUNT(*) FROM estudos_ilustrados_partes WHERE tema_id=?),"
            " (SELECT COUNT(*) FROM estudos_ilustrados_imagens WHERE tema_id=?)",
            (tema, tema)).fetchone()
        print(f"conferido {tema}: partes={n_partes} imagens={n_imgs}")
    print("quick_check:", db.execute("PRAGMA quick_check").fetchone()[0])
    db.close()


if __name__ == "__main__":
    main()
