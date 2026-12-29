#!/usr/bin/env python3
"""Gera módulos enxutos e baixáveis a partir do biblia.db completo.

Cada módulo é um SQLite próprio, compactado em .db.gz:
  - traducao-<id>.db.gz   uma tradução em português por módulo
  - original-hebraico.db.gz  AT palavra por palavra + segmentos + léxico
  - original-grego.db.gz     NT palavra por palavra + léxico
A pessoa baixa só o que decidir usar. catalogo.json descreve cada módulo
(nome, licença, créditos, tamanho, sha256); os IDs do Drive são somados
ao catálogo depois do upload (manifest.json na pasta do Drive).
"""
import gzip
import hashlib
import json
import shutil
import sqlite3
from pathlib import Path

BASE = Path(__file__).resolve().parent
DB = BASE / "biblia.db"
SAIDA = BASE / "modulos"
SAIDA.mkdir(exist_ok=True)

def novo_db(caminho):
    if caminho.exists():
        caminho.unlink()
    con = sqlite3.connect(caminho)
    con.execute(f"ATTACH '{DB}' AS origem")
    return con

def finalizar(con, caminho):
    con.commit()
    con.execute("DETACH origem")
    con.execute("VACUUM")
    con.close()
    gz = caminho.with_suffix(".db.gz")
    with open(caminho, "rb") as f_in, gzip.open(gz, "wb", compresslevel=9) as f_out:
        shutil.copyfileobj(f_in, f_out)
    caminho.unlink()
    return gz

def info_modulo(gz, **extra):
    dados = gz.read_bytes()
    return dict(arquivo=gz.name, tamanho_bytes=len(dados),
                tamanho_mb=round(len(dados) / 1048576, 2),
                sha256=hashlib.sha256(dados).hexdigest(), **extra)

def main():
    origem = sqlite3.connect(DB)
    origem.row_factory = sqlite3.Row
    catalogo = {"app": "App de Bíblia", "versao_catalogo": 1,
                "regra": "Devocional nunca é criado por IA (Pablo, 28/12/2026). "
                         "Só texto de fonte humana com licença verificada.",
                "modulos": []}

    for t in origem.execute("SELECT * FROM traducoes ORDER BY sigla"):
        caminho = SAIDA / f"traducao-{t['id']}.db"
        con = novo_db(caminho)
        con.executescript(f"""
        CREATE TABLE traducao AS SELECT * FROM origem.traducoes WHERE id='{t['id']}';
        CREATE TABLE livros AS SELECT * FROM origem.livros WHERE traducao_id='{t['id']}';
        CREATE TABLE versiculos AS SELECT livro_codigo, capitulo, versiculo, rotulo,
          texto, ordem FROM origem.versiculos WHERE traducao_id='{t['id']}';
        CREATE INDEX idx_ref ON versiculos(livro_codigo, capitulo, versiculo);
        CREATE TABLE titulos AS SELECT livro_codigo, capitulo, antes_do_versiculo,
          estilo, texto, ordem FROM origem.titulos WHERE traducao_id='{t['id']}';
        CREATE TABLE notas AS SELECT livro_codigo, capitulo, versiculo, texto, ordem
          FROM origem.notas WHERE traducao_id='{t['id']}';
        CREATE VIRTUAL TABLE versiculos_fts USING fts5(
          texto, livro_codigo UNINDEXED, capitulo UNINDEXED, versiculo UNINDEXED,
          tokenize='unicode61 remove_diacritics 2');
        INSERT INTO versiculos_fts SELECT texto, livro_codigo, capitulo, versiculo
          FROM versiculos;
        """)
        gz = finalizar(con, caminho)
        catalogo["modulos"].append(info_modulo(
            gz, id=f"traducao-{t['id']}", tipo="traducao", sigla=t["sigla"],
            nome=t["nome"], idioma=t["idioma"], escopo=t["escopo"], licenca=t["licenca"],
            creditos=t["creditos"], observacao=t["observacao"],
            livros=t["livros"], capitulos=t["capitulos"],
            versiculos=t["versiculos"]))
        print(gz.name, catalogo["modulos"][-1]["tamanho_mb"], "MB")

    for testamento, idioma, nome, descricao in [
        ("AT", "hebraico", "Original hebraico/aramaico (AT)",
         "Antigo Testamento palavra por palavra: forma, transliteração, lemma, "
         "Strong, classe gramatical e morfologia em português, gloss em inglês "
         "no contexto, segmentos (prefixos/sufixos) e léxico com etimologia."),
        ("NT", "grego", "Original grego (NT)",
         "Novo Testamento palavra por palavra: forma, transliteração, lemma, "
         "Strong, classe gramatical e morfologia em português, gloss em "
         "inglês/espanhol no contexto, variantes por edição e léxico com etimologia."),
    ]:
        caminho = SAIDA / f"original-{idioma}.db"
        con = novo_db(caminho)
        con.executescript(f"""
        CREATE TABLE palavras AS SELECT * FROM origem.palavras_originais
          WHERE testamento='{testamento}';
        CREATE INDEX idx_pal_ref ON palavras(livro_codigo, capitulo, versiculo, posicao);
        CREATE INDEX idx_pal_strong ON palavras(strong);
        CREATE TABLE lexico AS SELECT * FROM origem.lexico WHERE idioma='{idioma}';
        CREATE TABLE fontes AS SELECT * FROM origem.fontes_originais;
        """)
        if testamento == "AT":
            con.executescript("""
            CREATE TABLE segmentos AS SELECT s.* FROM origem.palavra_segmentos s
              JOIN origem.palavras_originais p ON p.id=s.palavra_id
              WHERE p.testamento='AT';
            CREATE INDEX idx_seg_palavra ON segmentos(palavra_id, ordem);
            """)
        palavras = con.execute("SELECT COUNT(*) FROM palavras").fetchone()[0]
        gz = finalizar(con, caminho)
        catalogo["modulos"].append(info_modulo(
            gz, id=f"original-{idioma}", tipo="original", nome=nome,
            descricao=descricao, licenca="CC BY 4.0 (STEPBible/Tyndale House); "
            "etimologia Strong domínio público (edição Open Scriptures CC BY-SA)",
            creditos="Data created by www.STEPBible.org based on work at Tyndale "
                     "House Cambridge (CC BY 4.0). Fonte: STEPBible.github.io/STEPBible-Data. "
                     "Léxico Strong: James Strong (1890/1894), edição Open Scriptures.",
            palavras=palavras,
            observacao="Gloss palavra por palavra em inglês"
                       + (" e espanhol" if idioma == "grego" else "")
                       + "; gloss em português aguardando decisão de fonte."))
        print(gz.name, catalogo["modulos"][-1]["tamanho_mb"], "MB")

    (SAIDA / "catalogo.json").write_text(
        json.dumps(catalogo, ensure_ascii=False, indent=2), encoding="utf-8")
    total = sum(m["tamanho_bytes"] for m in catalogo["modulos"])
    print(f"{len(catalogo['modulos'])} módulos, total {total/1048576:.1f} MB")
    print("catálogo:", SAIDA / "catalogo.json")

if __name__ == "__main__":
    main()
