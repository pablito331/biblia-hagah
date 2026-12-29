#!/usr/bin/env python3
"""Importa mapas/lugares bíblicos para o Bíblia Hagah.

Fontes (evidências em fontes/mapas/LICENCAS.md):
- OpenBible.info Bible Geocoding (CC BY 4.0; geometria OSM sob ODbL):
  lugares, coordenadas, identificação moderna, confiança, versículos.
- STEPBible TIPNR (CC BY 4.0), SÓ dado estrutural — descrições foram
  criadas por IA segundo a própria fonte e são descartadas aqui:
  formas do nome no original, Strong, povo da época, área geográfica.
- Theographic Bible Metadata (CC BY-SA 4.0): eventos da linha do tempo
  (cronologia tradicional Jones/Ussher, rotulada) e viagens de Paulo.
- Wikidata (CC0): nome atual em português, país e população com ano.
- Rotas principais: curadoria de referências a partir do texto bíblico,
  coordenadas do OpenBible; reconstrução declarada, não GPS da época.

Idempotente: recria só as tabelas de mapas; não apaga dado existente.
Gera módulo baixável em modulos-estudos/mapas-lugares.db.gz e atualiza
os manifestos. Não sobe ao Drive nem mexe no app.
"""
import csv
import gzip
import hashlib
import json
import os
import re
import shutil
import sqlite3

BASE = os.path.dirname(os.path.abspath(__file__))
FONTES = os.path.join(BASE, "fontes", "mapas")
DB = os.path.join(BASE, "biblia.db")
MODULOS = os.path.join(BASE, "modulos-estudos")

# OSIS -> código USFM usado no banco (66 livros)
OSIS = {
    "Gen": "GEN", "Exod": "EXO", "Lev": "LEV", "Num": "NUM", "Deut": "DEU",
    "Josh": "JOS", "Judg": "JDG", "Ruth": "RUT", "1Sam": "1SA", "2Sam": "2SA",
    "1Kgs": "1KI", "2Kgs": "2KI", "1Chr": "1CH", "2Chr": "2CH", "Ezra": "EZR",
    "Neh": "NEH", "Esth": "EST", "Job": "JOB", "Ps": "PSA", "Prov": "PRO",
    "Eccl": "ECC", "Song": "SNG", "Isa": "ISA", "Jer": "JER", "Lam": "LAM",
    "Ezek": "EZK", "Dan": "DAN", "Hos": "HOS", "Joel": "JOL", "Amos": "AMO",
    "Obad": "OBA", "Jonah": "JON", "Mic": "MIC", "Nah": "NAM", "Hab": "HAB",
    "Zeph": "ZEP", "Hag": "HAG", "Zech": "ZEC", "Mal": "MAL", "Matt": "MAT",
    "Mark": "MRK", "Luke": "LUK", "John": "JHN", "Acts": "ACT", "Rom": "ROM",
    "1Cor": "1CO", "2Cor": "2CO", "Gal": "GAL", "Eph": "EPH", "Phil": "PHP",
    "Col": "COL", "1Thess": "1TH", "2Thess": "2TH", "1Tim": "1TI",
    "2Tim": "2TI", "Titus": "TIT", "Phlm": "PHM", "Heb": "HEB", "Jas": "JAS",
    "1Pet": "1PE", "2Pet": "2PE", "1John": "1JN", "2John": "2JN",
    "3John": "3JN", "Jude": "JUD", "Rev": "REV",
}
# Abreviações do TIPNR/Theographic -> OSIS
ABREV = {
    "Gen": "Gen", "Exo": "Exod", "Lev": "Lev", "Num": "Num", "Deu": "Deut",
    "Jos": "Josh", "Jdg": "Judg", "Rut": "Ruth", "1Sa": "1Sam", "2Sa": "2Sam",
    "1Ki": "1Kgs", "2Ki": "2Kgs", "1Ch": "1Chr", "2Ch": "2Chr", "Ezr": "Ezra",
    "Neh": "Neh", "Est": "Esth", "Job": "Job", "Psa": "Ps", "Pro": "Prov",
    "Ecc": "Eccl", "Sng": "Song", "Isa": "Isa", "Jer": "Jer", "Lam": "Lam",
    "Ezk": "Ezek", "Dan": "Dan", "Hos": "Hos", "Jol": "Joel", "Amo": "Amos",
    "Oba": "Obad", "Jon": "Jonah", "Mic": "Mic", "Nam": "Nah", "Hab": "Hab",
    "Zep": "Zeph", "Hag": "Hag", "Zec": "Zech", "Mal": "Mal", "Mat": "Matt",
    "Mrk": "Mark", "Luk": "Luke", "Jhn": "John", "Act": "Acts", "Rom": "Rom",
    "1Co": "1Cor", "2Co": "2Cor", "Gal": "Gal", "Eph": "Eph", "Php": "Phil",
    "Col": "Col", "1Th": "1Thess", "2Th": "2Thess", "1Ti": "1Tim",
    "2Ti": "2Tim", "Tit": "Titus", "Phm": "Phlm", "Heb": "Heb", "Jas": "Jas",
    "1Pe": "1Pet", "2Pe": "2Pet", "1Jn": "1John", "2Jn": "2John",
    "3Jn": "3John", "Jud": "Jude", "Rev": "Rev",
    # variantes do Theographic
    "2Kgs": "2Kgs", "1Kgs": "1Kgs", "Ps": "Ps",
}

MARCADOR_OPENBIBLE = "Fonte humana — OpenBible.info (CC BY 4.0)"
MARCADOR_TIPNR = "Fonte humana — STEPBible TIPNR, dado estrutural (CC BY 4.0)"
MARCADOR_THEOGRAPHIC = "Fonte humana — Theographic (CC BY-SA 4.0)"
MARCADOR_WIKIDATA = "Wikidata (CC0)"
MARCADOR_ROTA = "Reconstrução a partir do texto bíblico; coordenadas OpenBible.info"


def parse_ref(ref):
    """'Josh.10.1' ou 'Jos.10.1' -> (codigo_usfm, capitulo, versiculo) ou None."""
    m = re.match(r"^([1-3]?[A-Za-z]+)\.(\d+)\.(\d+)", ref.strip())
    if not m:
        return None
    livro, cap, vers = m.group(1), int(m.group(2)), int(m.group(3))
    osis = livro if livro in OSIS else ABREV.get(livro)
    if not osis or osis not in OSIS:
        return None
    return OSIS[osis], cap, vers


def rotulo_confianca(score):
    if score is None:
        return "sem identificação moderna", 1
    if score >= 500:
        return "identificação com confiança alta", 0
    if score >= 100:
        return "identificação provável, mas incerta", 1
    return "identificação incerta", 1


def limpar_descricao(texto):
    if not texto:
        return None
    texto = re.sub(r"</?(modern|ancient)[^>]*>", "", texto)
    return texto.strip() or None


# ---------------------------------------------------------------- rotas
# Curadoria de referências: (nome_pt, nome_openbible, livro, cap, vers)
# Cada parada é citada no versículo indicado. Reconstrução declarada.
ROTAS = [
    ("abraao", "Caminho de Abraão",
     "De Ur dos caldeus a Canaã e ao Egito, e a volta (Gênesis 11–22).", [
         ("Ur dos caldeus", "Ur 1", "GEN", 11, 31),
         ("Harã", "Haran", "GEN", 11, 31),
         ("Siquém", "Shechem", "GEN", 12, 6),
         ("Betel", "Bethel 1", "GEN", 12, 8),
         ("Egito", "Egypt", "GEN", 12, 10),
         ("Hebrom", "Hebron", "GEN", 13, 18),
         ("Dã", "Dan", "GEN", 14, 14),
         ("Salém", "Salem", "GEN", 14, 18),
         ("Berseba", "Beersheba 1", "GEN", 21, 33),
         ("Monte Moriá", "Moriah", "GEN", 22, 2),
     ]),
    ("exodo", "Êxodo e peregrinação no deserto",
     "Do Egito ao monte Sinai e às campinas de Moabe (Êxodo–Deuteronômio; lista de Números 33).", [
         ("Ramessés", "Rameses", "EXO", 12, 37),
         ("Sucote", "Succoth 2", "EXO", 12, 37),
         ("Etã", "Etham", "EXO", 13, 20),
         ("Pi-Hairote", "Pi-hahiroth", "EXO", 14, 2),
         ("Mara", "Marah", "EXO", 15, 23),
         ("Elim", "Elim", "EXO", 15, 27),
         ("Refidim", "Rephidim", "EXO", 17, 1),
         ("Monte Sinai", "Mount Sinai", "EXO", 19, 11),
         ("Cades-Barneia", "Kadesh-barnea", "NUM", 13, 26),
         ("Monte Hor", "Mount Hor 1", "NUM", 20, 22),
         ("Campinas de Moabe", "Moab 1", "NUM", 22, 1),
         ("Monte Nebo", "Mount Nebo", "DEU", 34, 1),
     ]),
    ("conquista", "Conquista e divisão da terra",
     "Travessia do Jordão, campanhas de Josué e o tabernáculo em Siló (Josué).", [
         ("Gilgal", "Gilgal 1", "JOS", 4, 19),
         ("Jericó", "Jericho 1", "JOS", 6, 1),
         ("Ai", "Ai 1", "JOS", 7, 2),
         ("Gibeão", "Gibeon", "JOS", 9, 3),
         ("Hebrom", "Hebron", "JOS", 10, 36),
         ("Hazor", "Hazor 1", "JOS", 11, 10),
         ("Siló", "Shiloh", "JOS", 18, 1),
         ("Siquém", "Shechem", "JOS", 24, 1),
     ]),
    ("exilio-retorno", "Exílio e retorno",
     "De Jerusalém à Babilônia (2 Reis 25) e o retorno com Esdras (Esdras 7–8).", [
         ("Jerusalém", "Jerusalem", "2KI", 25, 1),
         ("Ribla", "Riblah 1", "2KI", 25, 6),
         ("Babilônia", "Babylon 1", "2KI", 25, 7),
         ("Rio Aava", "Ahava", "EZR", 8, 15),
         ("Jerusalém (retorno)", "Jerusalem", "EZR", 8, 32),
     ]),
    ("ministerio-jesus", "Ministério de Jesus",
     "Nascimento, Galileia, caminho para Jerusalém e a última semana (Evangelhos).", [
         ("Belém", "Bethlehem 1", "MAT", 2, 1),
         ("Nazaré", "Nazareth", "LUK", 2, 39),
         ("Rio Jordão (batismo)", "Jordan", "MAT", 3, 13),
         ("Cafarnaum", "Capernaum", "MAT", 4, 13),
         ("Mar da Galileia", "Sea of Galilee", "MAT", 4, 18),
         ("Cesareia de Filipe", "Caesarea Philippi", "MAT", 16, 13),
         ("Jericó", "Jericho 2", "LUK", 19, 1),
         ("Betânia", "Bethany 1", "JHN", 12, 1),
         ("Jerusalém", "Jerusalem", "MAT", 21, 10),
         ("Getsêmani", "Gethsemane", "MAT", 26, 36),
         ("Gólgota", "Golgotha", "MAT", 27, 33),
     ]),
    ("atos-expansao", "Expansão da igreja em Atos",
     "De Jerusalém a Roma, no rumo de Atos 1:8.", [
         ("Jerusalém", "Jerusalem", "ACT", 2, 1),
         ("Samaria", "Samaria 2", "ACT", 8, 5),
         ("Cesareia", "Caesarea", "ACT", 10, 1),
         ("Antioquia", "Antioch 1", "ACT", 11, 19),
         ("Éfeso", "Ephesus", "ACT", 19, 1),
         ("Corinto", "Corinth", "ACT", 18, 1),
         ("Roma", "Rome", "ACT", 28, 16),
     ]),
    ("sete-igrejas", "Sete igrejas do Apocalipse",
     "As igrejas das cartas de Apocalipse 2–3, na Ásia Menor.", [
         ("Éfeso", "Ephesus", "REV", 2, 1),
         ("Esmirna", "Smyrna", "REV", 2, 8),
         ("Pérgamo", "Pergamum", "REV", 2, 12),
         ("Tiatira", "Thyatira", "REV", 2, 18),
         ("Sardes", "Sardis", "REV", 3, 1),
         ("Filadélfia", "Philadelphia", "REV", 3, 7),
         ("Laodiceia", "Laodicea", "REV", 3, 14),
     ]),
]


def main():
    backup = os.path.join(BASE, "biblia-antes-mapas.db")
    if not os.path.exists(backup):
        shutil.copy2(DB, backup)
        print("backup:", backup)

    ancient = [json.loads(l) for l in
               open(os.path.join(FONTES, "openbible-geocoding/data/ancient.jsonl"))]
    modern = {m["id"]: m for m in map(json.loads, open(
        os.path.join(FONTES, "openbible-geocoding/data/modern.jsonl")))}
    wikidata = json.load(open(os.path.join(FONTES, "wikidata-lugares.json")))
    paises = json.load(open(os.path.join(FONTES, "wikidata-paises.json")))

    con = sqlite3.connect(DB)
    con.execute("PRAGMA synchronous=OFF")
    con.execute("PRAGMA temp_store=MEMORY")
    cur = con.cursor()
    for t in ("lugares", "lugar_identificacoes", "lugar_versiculos",
              "lugar_nomes", "rotas", "rota_paradas", "rota_segmentos",
              "eventos_linha_tempo"):
        cur.execute(f"DROP TABLE IF EXISTS {t}")
    cur.executescript("""
    CREATE TABLE lugares (
        id TEXT PRIMARY KEY,               -- id do OpenBible Geocoding
        nome_en TEXT NOT NULL,
        nome_pt TEXT,                      -- rótulo pt do Wikidata, se houver
        tipos TEXT,                        -- JSON: settlement, river, region...
        latitude REAL, longitude REAL,     -- melhor identificação moderna
        nome_atual_en TEXT, nome_atual_pt TEXT,
        pais_pt TEXT, pais_en TEXT,
        confianca_score INTEGER,           -- 0-1000 (OpenBible)
        confianca_rotulo TEXT NOT NULL,
        incerto INTEGER NOT NULL,          -- 1 = identificação incerta
        wikidata_qid TEXT,
        populacao_atual INTEGER, populacao_ano INTEGER,
        populacao_fonte TEXT,
        povo_epoca TEXT,                   -- TIPNR: people living there
        area_geografica TEXT,              -- TIPNR
        fundador_origem TEXT,              -- TIPNR
        geometria_credito TEXT,            -- ex.: osm (ODbL)
        total_versiculos INTEGER NOT NULL,
        fonte_id TEXT NOT NULL, marcador TEXT NOT NULL,
        url_fonte TEXT
    );
    CREATE TABLE lugar_identificacoes (
        lugar_id TEXT NOT NULL, nome_atual_en TEXT, modern_id TEXT,
        latitude REAL, longitude REAL, score INTEGER,
        descricao_en TEXT, fonte_id TEXT NOT NULL, marcador TEXT NOT NULL
    );
    CREATE TABLE lugar_versiculos (
        lugar_id TEXT NOT NULL, livro TEXT NOT NULL,
        capitulo INTEGER NOT NULL, versiculo INTEGER NOT NULL,
        ref_osis TEXT NOT NULL, fonte_id TEXT NOT NULL
    );
    CREATE INDEX idx_lugar_vers ON lugar_versiculos(livro, capitulo, versiculo);
    CREATE INDEX idx_lugar_vers_lugar ON lugar_versiculos(lugar_id);
    CREATE TABLE lugar_nomes (
        lugar_id TEXT, nome_en TEXT NOT NULL, significancia TEXT,
        nome_original TEXT, strong TEXT, nome_traduzido_en TEXT,
        total_refs INTEGER, fonte_id TEXT NOT NULL, marcador TEXT NOT NULL
    );
    CREATE TABLE rotas (
        id TEXT PRIMARY KEY, nome_pt TEXT NOT NULL, descricao_pt TEXT,
        fonte_id TEXT NOT NULL, marcador TEXT NOT NULL, nota_incerteza TEXT
    );
    CREATE TABLE rota_paradas (
        rota_id TEXT NOT NULL, ordem INTEGER NOT NULL,
        nome_pt TEXT NOT NULL, lugar_id TEXT,
        latitude REAL, longitude REAL,
        livro TEXT, capitulo INTEGER, versiculo INTEGER, ref_osis TEXT,
        fonte_id TEXT NOT NULL, marcador TEXT NOT NULL
    );
    CREATE TABLE rota_segmentos (
        rota_id TEXT NOT NULL, segmento INTEGER NOT NULL,
        coordenadas_json TEXT NOT NULL,  -- [[lon,lat],...] GeoJSON
        fonte_id TEXT NOT NULL, marcador TEXT NOT NULL
    );
    CREATE TABLE eventos_linha_tempo (
        id INTEGER PRIMARY KEY, titulo_en TEXT NOT NULL,
        ano_inicio INTEGER,              -- ano astronômico (0 = 1 a.C.)
        ano_rotulo TEXT,                 -- ex.: 1491 a.C. / 30 d.C.
        duracao TEXT, parte_de TEXT, notas_en TEXT,
        versiculos_json TEXT, lugares_json TEXT,
        cronologia TEXT NOT NULL, fonte_id TEXT NOT NULL,
        marcador TEXT NOT NULL
    );
    """)

    # ---------------- TIPNR (estrutural) ----------------
    tipnr_path = os.path.join(
        FONTES, "stepbible/Proper Nouns",
        "TIPNR - Translators Individualised Proper Names with all "
        "References - STEPBible.org CC BY.txt")
    tipnr_por_openbible = {}   # nome openbible -> dict do registro
    tipnr_nomes = []           # (openbible, significancia, original, strong, traduzido, refs)
    secao = None
    atual = None
    for linha in open(tipnr_path, encoding="utf-8"):
        linha = linha.rstrip("\n")
        if linha.startswith("$=========="):
            secao = linha.replace("$==========", "").strip()
            atual = None
            continue
        if secao not in ("PLACE", "PLACE+PERSON"):
            continue
        if not linha.strip() or linha.startswith(("‖", "=", "@", "– Total")):
            continue
        campos = linha.split("\t")
        if linha.startswith("– "):
            if atual is None or len(campos) < 5:
                continue
            sig = campos[0][2:].strip()
            m = re.match(r"([^«=]+)«([^=]+)=(.*)", campos[2].strip())
            strong = m.group(2).strip() if m else None
            original = m.group(3).strip() if m else None
            refs = [r for r in re.split(r";\s*", campos[4].strip()) if r]
            tipnr_nomes.append((atual, sig, original, strong,
                                campos[3].strip() or None, len(refs)))
        elif "@" in campos[0] and "=" in campos[0]:
            # cabeçalho: UniqueName=uStrong, OpenBible name=Near, Founder,
            # People living there, GoogleMap, Palopenmaps, Geographical area
            nome_ob = campos[1].strip().replace("_", " ") if len(campos) > 1 else ""
            atual = nome_ob or None
            if nome_ob and nome_ob not in tipnr_por_openbible:
                tipnr_por_openbible[nome_ob] = {
                    "fundador": campos[2].strip() or None if len(campos) > 2 else None,
                    "povo": campos[3].strip() or None if len(campos) > 3 else None,
                    "area": campos[6].strip() or None if len(campos) > 6 else None,
                }
    print(f"TIPNR lugares: {len(tipnr_por_openbible)}, formas de nome: {len(tipnr_nomes)}")

    # ---------------- lugares (OpenBible + Wikidata + TIPNR) ----------------
    por_nome = {}
    n_vers = n_ident = 0
    for a in ancient:
        extra = json.loads(a["extra"]) if a.get("extra") else {}
        osises = extra.get("osises", [])
        assoc = a.get("modern_associations") or {}
        melhor_id, melhor = None, None
        if assoc:
            melhor_id, melhor = max(assoc.items(), key=lambda kv: kv[1]["score"])
        score = melhor["score"] if melhor else None
        rotulo, incerto = rotulo_confianca(score)
        lat = lon = None
        nome_atual_en = None
        if melhor_id and melhor_id in modern:
            nome_atual_en = modern[melhor_id]["friendly_id"]
            if modern[melhor_id].get("lonlat"):
                lon_s, lat_s = modern[melhor_id]["lonlat"].split(",")
                lon, lat = float(lon_s), float(lat_s)
        qid = (a.get("linked_data") or {}).get("s7cc8b2", {}).get("id")
        if qid and not qid.startswith("Q"):
            qid = None
        nome_pt = nome_atual_pt = pais_pt = pais_en = None
        pop = pop_ano = None
        if qid and qid in wikidata:
            ent = wikidata[qid]
            nome_pt = ent.get("labels", {}).get("pt", {}).get("value")
            nome_atual_pt = nome_pt
            claims = ent.get("claims", {})
            candidatos = []
            for c in claims.get("P17", []):
                dv = c["mainsnak"].get("datavalue")
                if not dv or c.get("qualifiers", {}).get("P582"):
                    continue  # país histórico com data de fim não é o atual
                inicio = -9999
                for q in c.get("qualifiers", {}).get("P580", []):
                    qdv = q.get("datavalue")
                    if qdv:
                        m = re.match(r"([+-]?\d+)-", qdv["value"]["time"])
                        if m:
                            inicio = int(m.group(1))
                candidatos.append((c.get("rank") == "preferred", inicio,
                                   dv["value"]["id"]))
            if candidatos:
                candidatos.sort(reverse=True)
                lab = paises.get(candidatos[0][2], {})
                pais_pt, pais_en = lab.get("pt"), lab.get("en")
            melhor_pop = None
            for c in claims.get("P1082", []):
                dv = c["mainsnak"].get("datavalue")
                if not dv:
                    continue
                ano = None
                for q in c.get("qualifiers", {}).get("P585", []):
                    qdv = q.get("datavalue")
                    if qdv:
                        m = re.match(r"([+-]?\d+)-", qdv["value"]["time"])
                        if m:
                            ano = int(m.group(1))
                if ano is None:
                    continue  # sem ano não entra número
                valor = int(float(dv["value"]["amount"]))
                if melhor_pop is None or ano > melhor_pop[1]:
                    melhor_pop = (valor, ano)
            if melhor_pop:
                pop, pop_ano = melhor_pop
        tip = tipnr_por_openbible.get(a["friendly_id"], {})
        cur.execute(
            "INSERT INTO lugares VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (a["id"], a["friendly_id"], nome_pt,
             json.dumps(a.get("types", []), ensure_ascii=False),
             lat, lon, nome_atual_en, nome_atual_pt, pais_pt, pais_en,
             score, rotulo, incerto, qid, pop, pop_ano,
             MARCADOR_WIKIDATA if pop else None,
             tip.get("povo"), tip.get("area"), tip.get("fundador"),
             a.get("geometry_credit"), len(osises),
             "openbible-geocoding", MARCADOR_OPENBIBLE,
             f"https://www.openbible.info/geo/ancient/{a['id']}/{a['url_slug']}"))
        por_nome[a["friendly_id"]] = a["id"]
        for mid, info in assoc.items():
            mlat = mlon = None
            if mid in modern and modern[mid].get("lonlat"):
                lon_s, lat_s = modern[mid]["lonlat"].split(",")
                mlon, mlat = float(lon_s), float(lat_s)
            cur.execute("INSERT INTO lugar_identificacoes VALUES (?,?,?,?,?,?,?,?,?)",
                        (a["id"], info.get("name"), mid, mlat, mlon,
                         info.get("score"), None,
                         "openbible-geocoding", MARCADOR_OPENBIBLE))
            n_ident += 1
        vistos = set()
        for ref in osises:
            p = parse_ref(ref)
            if p and (p, ref) not in vistos:
                vistos.add((p, ref))
                cur.execute("INSERT INTO lugar_versiculos VALUES (?,?,?,?,?,?)",
                            (a["id"], p[0], p[1], p[2], ref, "openbible-geocoding"))
                n_vers += 1
    print(f"lugares: {len(ancient)}, identificações: {n_ident}, versículos ligados: {n_vers}")

    # formas do nome (TIPNR), ligadas pelo nome OpenBible quando existe
    n_nomes = 0
    for nome_ob, sig, original, strong, traduzido, total in tipnr_nomes:
        cur.execute("INSERT INTO lugar_nomes VALUES (?,?,?,?,?,?,?,?,?)",
                    (por_nome.get(nome_ob), nome_ob, sig, original, strong,
                     traduzido, total, "stepbible-tipnr", MARCADOR_TIPNR))
        n_nomes += 1
    print(f"formas de nome TIPNR: {n_nomes} "
          f"({sum(1 for n in tipnr_nomes if n[0] in por_nome)} ligadas a lugar)")

    # ---------------- rotas curadas ----------------
    coords = {r[0]: (r[1], r[2]) for r in
              cur.execute("SELECT id, latitude, longitude FROM lugares")}
    nota_rota = ("Rota é reconstrução a partir do texto e das identificações "
                 "dos lugares, não o caminho exato da época; trechos e "
                 "identificações incertas estão marcados.")
    for rota_id, nome, desc, paradas in ROTAS:
        cur.execute("INSERT INTO rotas VALUES (?,?,?,?,?,?)",
                    (rota_id, nome, desc, "curadoria-referencias",
                     MARCADOR_ROTA, nota_rota))
        for i, (nome_pt, nome_ob, livro, cap, vers) in enumerate(paradas, 1):
            lugar_id = por_nome.get(nome_ob)
            lat, lon = coords.get(lugar_id, (None, None))
            cur.execute("INSERT INTO rota_paradas VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                        (rota_id, i, nome_pt, lugar_id, lat, lon,
                         livro, cap, vers, f"{livro}.{cap}.{vers}",
                         "curadoria-referencias", MARCADOR_ROTA))
            if not lugar_id:
                print(f"  AVISO rota {rota_id}: '{nome_ob}' sem lugar OpenBible")

    # ---------------- viagens de Paulo (Theographic) ----------------
    geo = json.load(open(os.path.join(FONTES, "theographic/geo/pauls_journeys_all.geojson")))
    jornadas = [("paulo-1", "Primeira viagem de Paulo", "first"),
                ("paulo-2", "Segunda viagem de Paulo", "second"),
                ("paulo-3", "Terceira viagem de Paulo", "third"),
                ("paulo-roma", "Viagem de Paulo a Roma", "rome")]
    for rota_id, nome, chave in jornadas:
        cur.execute("INSERT INTO rotas VALUES (?,?,?,?,?,?)",
                    (rota_id, nome,
                     "Paradas e referências do Theographic Bible Metadata.",
                     "theographic", MARCADOR_THEOGRAPHIC, nota_rota))
        paradas = []
        for f in geo["features"]:
            if f["geometry"]["type"] != "Point":
                continue
            ref = f["properties"].get(chave)
            if not ref:
                continue
            p = parse_ref(ref.split("-")[0])
            paradas.append((p, f))
        paradas.sort(key=lambda pf: (pf[0] or ("ZZZ", 999, 999)))
        for i, (p, f) in enumerate(paradas, 1):
            lon, lat = f["geometry"]["coordinates"][:2]
            nome_en = f["properties"]["Place Name"]
            cur.execute("INSERT INTO rota_paradas VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                        (rota_id, i, nome_en, por_nome.get(nome_en), lat, lon,
                         p[0] if p else None, p[1] if p else None,
                         p[2] if p else None, f["properties"][chave],
                         "theographic", MARCADOR_THEOGRAPHIC))
        print(f"{rota_id}: {len(paradas)} paradas")
    n_seg = 0
    for f in geo["features"]:
        if f["geometry"]["type"] == "LineString":
            cur.execute("INSERT INTO rota_segmentos VALUES (?,?,?,?,?)",
                        ("paulo-todas", f["properties"].get("route_id"),
                         json.dumps(f["geometry"]["coordinates"]),
                         "theographic", MARCADOR_THEOGRAPHIC))
            n_seg += 1
    print(f"segmentos das viagens de Paulo: {n_seg}")

    # ---------------- linha do tempo (Theographic) ----------------
    cronologia = ("cronologia tradicional (Floyd Nolen Jones, linha de "
                  "Ussher) — datas debatidas, não consenso")
    n_ev = 0
    with open(os.path.join(FONTES, "theographic/CSV/Events.csv"),
              encoding="utf-8-sig") as fh:
        for row in csv.DictReader(fh):
            ano = None
            rotulo_ano = None
            m = re.match(r"(-?\d+)", (row["startDate"] or "").strip())
            if m:
                ano = int(m.group(1))
                rotulo_ano = f"{1 - ano} a.C." if ano <= 0 else f"{ano} d.C."
            vers = [v for v in (row["verses"] or "").split(",") if v]
            lugares_ev = [v for v in (row["locations"] or "").split(",") if v]
            cur.execute("INSERT INTO eventos_linha_tempo VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                        (int(row["eventID"]), row["title"], ano, rotulo_ano,
                         row["duration"] or None, row["partOf"] or None,
                         row["notes"] or None,
                         json.dumps(vers, ensure_ascii=False),
                         json.dumps(lugares_ev, ensure_ascii=False),
                         cronologia, "theographic", MARCADOR_THEOGRAPHIC))
            n_ev += 1
    print(f"eventos da linha do tempo: {n_ev}")

    # ---------------- fontes ----------------
    fontes = [
        ("openbible-geocoding", "OpenBible.info — Bible Geocoding Data",
         "Lugares bíblicos, coordenadas, identificação moderna, confiança e versículos (1.342 lugares).",
         "CC BY 4.0 (geometria OpenStreetMap sob ODbL 1.0)",
         "OpenBible.info Bible Geocoding Data (CC BY 4.0); dados de geometria © OpenStreetMap contributors (ODbL).",
         "https://github.com/openbibleinfo/Bible-Geocoding-Data",
         "fontes/mapas/openbible-geocoding/data/ancient.jsonl"),
        ("stepbible-tipnr", "STEPBible TIPNR — nomes próprios (dado estrutural)",
         "Formas do nome no original, Strong, povo da época e área geográfica. Descrições criadas por IA foram descartadas.",
         "CC BY 4.0",
         "STEP Bible (www.STEPBible.org), Tyndale House Cambridge, CC BY 4.0.",
         "https://github.com/STEPBible/STEPBible-Data",
         "fontes/mapas/stepbible/Proper Nouns/"),
        ("theographic", "Theographic Bible Metadata",
         "Eventos da linha do tempo (cronologia tradicional Jones/Ussher) e viagens de Paulo.",
         "CC BY-SA 4.0",
         "Theographic Bible Metadata (CC BY-SA 4.0), com crédito às fontes originais do projeto.",
         "https://github.com/robertrouse/theographic-bible-metadata",
         "fontes/mapas/theographic/"),
        ("wikidata-lugares", "Wikidata — nome atual, país e população",
         "Rótulos em português, país e população atual com ano, via QIDs do OpenBible.",
         "CC0",
         "Wikidata (CC0).",
         "https://www.wikidata.org",
         "fontes/mapas/wikidata-lugares.json"),
    ]
    for fid, nome, desc, lic, cred, url, arq in fontes:
        caminho = os.path.join(BASE, arq)
        sha = None
        if os.path.isfile(caminho):
            sha = hashlib.sha256(open(caminho, "rb").read()).hexdigest()
        cur.execute("INSERT OR REPLACE INTO fontes_originais VALUES (?,?,?,?,?,?,?,?)",
                    (fid, nome, desc, lic, cred, url, arq, sha))
    con.commit()

    # ---------------- módulo baixável ----------------
    os.makedirs(MODULOS, exist_ok=True)
    tmp = os.path.join(MODULOS, "_mapas-lugares.tmp.db")
    if os.path.exists(tmp):
        os.remove(tmp)
    mod = sqlite3.connect(tmp)
    tabelas = ["lugares", "lugar_identificacoes", "lugar_versiculos",
               "lugar_nomes", "rotas", "rota_paradas", "rota_segmentos",
               "eventos_linha_tempo"]
    for t in tabelas:
        ddl = cur.execute(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name=?",
            (t,)).fetchone()[0]
        mod.execute(ddl)
        cols = [r[1] for r in cur.execute(f"PRAGMA table_info({t})")]
        linhas = cur.execute(f"SELECT * FROM {t}").fetchall()
        mod.executemany(
            f"INSERT INTO {t} VALUES ({','.join('?' * len(cols))})", linhas)
    mod.execute("""CREATE TABLE metadados (chave TEXT PRIMARY KEY, valor TEXT)""")
    meta = {
        "nome": "Mapas e lugares bíblicos",
        "fontes": "OpenBible.info Geocoding (CC BY 4.0; OSM ODbL); "
                  "STEPBible TIPNR estrutural (CC BY 4.0); "
                  "Theographic (CC BY-SA 4.0); Wikidata (CC0)",
        "creditos": "OpenBible.info (CC BY 4.0); © OpenStreetMap contributors "
                    "(ODbL); STEP Bible, www.STEPBible.org (CC BY 4.0); "
                    "Theographic Bible Metadata (CC BY-SA 4.0); Wikidata (CC0).",
        "marcador": "Fonte humana — OpenBible.info / STEPBible / Theographic; "
                    "identificação incerta marcada; datas da linha do tempo "
                    "são cronologia tradicional debatida.",
        "licenca": "CC BY 4.0 / CC BY-SA 4.0 / CC0 conforme a fonte de cada registro",
    }
    mod.executemany("INSERT INTO metadados VALUES (?,?)", meta.items())
    mod.commit()
    mod.close()
    destino = os.path.join(MODULOS, "mapas-lugares.db.gz")
    with open(tmp, "rb") as fin, gzip.open(destino, "wb", compresslevel=9) as fout:
        shutil.copyfileobj(fin, fout)
    os.remove(tmp)
    tamanho = os.path.getsize(destino)
    sha = hashlib.sha256(open(destino, "rb").read()).hexdigest()
    contagens = {t: cur.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
                 for t in tabelas}
    entrada = {
        "id": "mapas-lugares", "arquivo": "mapas-lugares.db.gz",
        "nome": "Mapas e lugares bíblicos (rotas e linha do tempo)",
        "autor": "OpenBible.info; STEPBible; Theographic; Wikidata",
        "licenca": meta["licenca"], "creditos": meta["creditos"],
        "marcador": meta["marcador"], "contagens": contagens,
        "tamanho_bytes": tamanho, "tamanho_mb": round(tamanho / 1e6, 2),
        "sha256": sha,
    }
    for nome_manifesto in ("manifest.json", "manifest-mapas.json"):
        caminho = os.path.join(MODULOS, nome_manifesto)
        manifesto = {}
        if nome_manifesto == "manifest.json" and os.path.exists(caminho):
            manifesto = json.load(open(caminho))
        manifesto["mapas"] = [entrada]
        json.dump(manifesto, open(caminho, "w"), ensure_ascii=False, indent=1)
    print(f"módulo: {destino} {tamanho/1e6:.2f} MB sha256={sha[:16]}...")
    print("contagens:", contagens)

    # ---------------- verificação ----------------
    print("\n--- exemplos ---")
    for nome in ("Jerusalem", "Bethlehem 1", "Nazareth", "Damascus"):
        r = cur.execute(
            "SELECT nome_en, nome_pt, latitude, longitude, nome_atual_en, "
            "pais_pt, confianca_score, confianca_rotulo, populacao_atual, "
            "populacao_ano, povo_epoca, total_versiculos FROM lugares "
            "WHERE nome_en=?", (nome,)).fetchone()
        print(r)
    print("rota paulo-1 paradas:",
          cur.execute("SELECT COUNT(*) FROM rota_paradas WHERE rota_id='paulo-1'").fetchone()[0])
    print("lugares incertos:",
          cur.execute("SELECT COUNT(*) FROM lugares WHERE incerto=1").fetchone()[0],
          "| sem coordenada:",
          cur.execute("SELECT COUNT(*) FROM lugares WHERE latitude IS NULL").fetchone()[0],
          "| com população+ano:",
          cur.execute("SELECT COUNT(*) FROM lugares WHERE populacao_atual IS NOT NULL").fetchone()[0],
          "| com nome_pt:",
          cur.execute("SELECT COUNT(*) FROM lugares WHERE nome_pt IS NOT NULL").fetchone()[0])
    print("quick_check:", cur.execute("PRAGMA quick_check").fetchone()[0])
    con.close()


if __name__ == "__main__":
    main()
