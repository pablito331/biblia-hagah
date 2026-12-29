#!/usr/bin/env python3
"""Importa o translationWords em português (Door43) para biblia.db.

Fonte humana: Door43 World Missions Community, tradução pt-br do
unfoldingWord Translation Words (v6), conferência nível 3, tradutores
nomeados no manifest.yaml. Licença CC BY-SA 4.0.
https://git.door43.org/Door43-Catalog/pt-br_tw

Cria a tabela termos_biblicos_pt (um artigo por termo, com os códigos
Strong do artigo) sem apagar nada do existente. Idempotente: pode rodar
de novo que substitui só as linhas desta fonte.
"""
import re
import sqlite3
from pathlib import Path

BASE = Path(__file__).resolve().parent
FONTE = BASE / "fontes/door43-pt-br-tw/bible"
DB = BASE / "biblia.db"


def parse(md: Path):
    texto = md.read_text(encoding="utf-8", errors="replace")
    titulo = ""
    m = re.search(r"^#\s+(.+)$", texto, re.M)
    if m:
        titulo = m.group(1).strip()
    strongs = []
    m = re.search(r"Strong'?s?:\s*([HG0-9,\s]+)", texto)
    if m:
        strongs = re.findall(r"[HG]\d{3,4}", m.group(1))
    # definição: seção "Definição" até a próxima seção
    definicao = ""
    m = re.search(r"##\s*Defini[çc][ãa]o\s*\n(.*?)(?=\n##\s|\Z)", texto, re.S | re.I)
    if m:
        definicao = re.sub(r"\s+", " ", m.group(1)).strip()
    return titulo, strongs, definicao, texto.strip()


def main():
    con = sqlite3.connect(DB)
    con.execute(
        """CREATE TABLE IF NOT EXISTS termos_biblicos_pt(
             arquivo TEXT PRIMARY KEY, titulo TEXT, strongs TEXT,
             definicao_pt TEXT, artigo_md TEXT, fonte TEXT)"""
    )
    con.execute("DELETE FROM termos_biblicos_pt WHERE fonte='door43-pt-br-tw'")
    n = com_strong = 0
    for md in sorted(FONTE.rglob("*.md")):
        titulo, strongs, definicao, artigo = parse(md)
        if not titulo and not definicao:
            continue
        con.execute(
            "INSERT OR REPLACE INTO termos_biblicos_pt VALUES (?,?,?,?,?,?)",
            (str(md.relative_to(FONTE)), titulo, ",".join(strongs),
             definicao, artigo, "door43-pt-br-tw"),
        )
        n += 1
        com_strong += bool(strongs)
    con.execute(
        """INSERT OR REPLACE INTO fontes_originais
           (id, nome, descricao, licenca, creditos, fonte_url, arquivo, sha256)
           VALUES (?,?,?,?,?,?,?,?)""",
        ("termos-pt-door43",
         "translationWords em português (Door43)",
         "Léxico básico de termos bíblicos importantes: definição e "
         "sugestões de tradução em português, com códigos Strong. "
         "Tradução humana conferida (nível 3) do unfoldingWord "
         "Translation Words v6.",
         "CC BY-SA 4.0",
         "Door43 World Missions Community; tradutores nomeados no "
         "manifest.yaml da fonte. Original work available at "
         "https://door43.org/.",
         "https://git.door43.org/Door43-Catalog/pt-br_tw",
         "fontes/door43-pt-br-tw/", ""),
    )
    con.commit()
    print(f"termos importados: {n} (com Strong: {com_strong})")
    for st in ("H4428", "H7307", "G2316", "G0026"):
        rows = con.execute(
            "SELECT titulo, substr(definicao_pt,1,120) FROM termos_biblicos_pt "
            "WHERE strongs LIKE ?", (f"%{st}%",)).fetchall()
        print(st, rows[:3])
    con.close()


if __name__ == "__main__":
    main()
