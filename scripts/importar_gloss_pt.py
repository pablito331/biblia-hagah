#!/usr/bin/env python3
"""Importa gloss em português do texto original para biblia.db.

Desenho confirmado pelo Pablo (28/12/2026): no cartão de cada palavra,
gloss CONTEXTUAL em português (o sentido daquele versículo); ao clicar,
todos os sentidos em português + etimologia/lemma/Strong/morfologia.

Fontes (nenhum significado gerado por IA):
- Gloss contextual AT e NT: glosas do projeto Bíblia Interlinear
  (josafams, CC BY-SA 4.0), casadas por posição no versículo conferindo
  o Strong — já vêm com prefixos/sufixos ("e no ano", "de Ciro").
  RESSALVA da fonte: alinhamento automático com a Bíblia Livre, ainda
  sem revisão humana completa; pode estar deslocado em alguns versos.
  Por que não UBS no cartão hebraico: na UBS em português muitos
  sentidos comuns estão marcados AIGenerated=True (מֶלֶךְ "rei",
  רוּחַ "espírito") e os humanos restantes são os raros ("Meleque",
  "palavras vazias") — foi o defeito visto em Esdras 1:1-2.
- Léxico hebraico (clique): todos os sentidos HUMANOS em português da
  UBS Dictionary of Biblical Hebrew (CC BY-SA 4.0) em gloss_pt +
  significado_pt. Sentidos AIGenerated=True são descartados.
- Fallback AT sem casamento posicional: sentido humano da UBS escolhido
  pela referência do versículo (LEXReferences) ou casando o gloss
  contextual em inglês do TAHOT com o gloss em inglês do sentido UBS.
- Léxico grego: glosas contextuais mais frequentes por Strong.

Idempotente; não toca em gloss_en/gloss_es.
"""
import ast
import collections
import concurrent.futures
import hashlib
import html
import json
import re
import sqlite3
import time
import urllib.request
from pathlib import Path

BASE = Path(__file__).resolve().parent
DB = BASE / "biblia.db"
UBS_PT = BASE / "fontes/ubs-open-license/dictionaries/hebrew/JSON/UBSHebrewDic-v0.9.4-pt.JSON"
UBS_EN = BASE / "fontes/ubs-open-license/dictionaries/hebrew/JSON/UBSHebrewDic-v0.9.4-en.JSON"
CACHE = BASE / "fontes/biblia-interlinear-paginas"

LIVROS_AT = ["GEN", "EXO", "LEV", "NUM", "DEU", "JOS", "JDG", "RUT", "1SA", "2SA",
             "1KI", "2KI", "1CH", "2CH", "EZR", "NEH", "EST", "JOB", "PSA", "PRO",
             "ECC", "SNG", "ISA", "JER", "LAM", "EZK", "DAN", "HOS", "JOL", "AMO",
             "OBA", "JON", "MIC", "NAM", "HAB", "ZEP", "HAG", "ZEC", "MAL"]
SLUGS = {
    "GEN": "genesis", "EXO": "exodo", "LEV": "levitico", "NUM": "numeros",
    "DEU": "deuteronomio", "JOS": "josue", "JDG": "juizes", "RUT": "rute",
    "1SA": "1-samuel", "2SA": "2-samuel", "1KI": "1-reis", "2KI": "2-reis",
    "1CH": "1-cronicas", "2CH": "2-cronicas", "EZR": "esdras", "NEH": "neemias",
    "EST": "ester", "JOB": "jo", "PSA": "salmos", "PRO": "proverbios",
    "ECC": "eclesiastes", "SNG": "canticos", "ISA": "isaias", "JER": "jeremias",
    "LAM": "lamentacoes", "EZK": "ezequiel", "DAN": "daniel", "HOS": "oseias",
    "JOL": "joel", "AMO": "amos", "OBA": "obadias", "JON": "jonas",
    "MIC": "miqueias", "NAM": "naum", "HAB": "habacuque", "ZEP": "sofonias",
    "HAG": "ageu", "ZEC": "zacarias", "MAL": "malaquias",
    "MAT": "mateus", "MRK": "marcos", "LUK": "lucas", "JHN": "joao",
    "ACT": "atos", "ROM": "romanos", "1CO": "1-corintios", "2CO": "2-corintios",
    "GAL": "galatas", "EPH": "efesios", "PHP": "filipenses", "COL": "colossenses",
    "1TH": "1-tessalonicenses", "2TH": "2-tessalonicenses", "1TI": "1-timoteo",
    "2TI": "2-timoteo", "TIT": "tito", "PHM": "filemom", "HEB": "hebreus",
    "JAS": "tiago", "1PE": "1-pedro", "2PE": "2-pedro", "1JN": "1-joao",
    "2JN": "2-joao", "3JN": "3-joao", "JUD": "judas", "REV": "apocalipse",
}


def num_strong(s):
    m = re.search(r"(\d+)", s or "")
    return int(m.group(1)) if m else None


def lista(v):
    if isinstance(v, list):
        return v
    if isinstance(v, str) and v.startswith("["):
        try:
            return ast.literal_eval(v)
        except (ValueError, SyntaxError):
            return []
    return []


def tokens_en(texto):
    """Tokens normalizados de um gloss em inglês, p/ casar sentidos."""
    texto = re.sub(r"[^a-z ]", " ", (texto or "").lower())
    fora = {"the", "a", "an", "to", "of", "in", "on", "by", "for", "with",
            "obj", "is", "are", "was", "were", "he", "she", "it", "they"}
    out = set()
    for t in texto.split():
        if t in fora or len(t) < 3:
            continue
        for suf in ("ing", "ed", "es", "s"):
            if t.endswith(suf) and len(t) - len(suf) >= 3:
                t = t[: -len(suf)]
                break
        out.add(t)
    return out


def carregar_ubs():
    """Candidatos humanos por Strong + léxico completo + contexto por referência."""
    pt = json.loads(UBS_PT.read_text(encoding="utf-8"))
    en = json.loads(UBS_EN.read_text(encoding="utf-8"))
    en_por_lexid = {}
    for e in en:
        for bf in e.get("BaseForms") or []:
            for m in bf.get("LEXMeanings") or []:
                for s in m.get("LEXSenses") or []:
                    en_por_lexid.setdefault(m["LEXID"], []).extend(
                        g for g in lista(s.get("Glosses")) if g)
    candidatos = collections.defaultdict(list)   # num -> [(gloss_pt, tokens_en, refs)]
    lexico = {}
    humanos = ia_descartados = 0
    for e in pt:
        numeros = {num_strong(c) for c in e.get("StrongCodes") or []} - {None}
        if not numeros:
            continue
        glosas_todas, definicoes = [], []
        for bf in e.get("BaseForms") or []:
            for m in bf.get("LEXMeanings") or []:
                refs = set()
                for ref in lista(m.get("LEXReferences")):
                    ref = str(ref)
                    if len(ref) >= 9 and ref[:9].isdigit() and 1 <= int(ref[:3]) <= 39:
                        refs.add((LIVROS_AT[int(ref[:3]) - 1],
                                  int(ref[3:6]), int(ref[6:9])))
                for s in m.get("LEXSenses") or []:
                    if str(s.get("AIGenerated")).lower() == "true":
                        ia_descartados += 1
                        continue
                    humanos += 1
                    glosas = [g.strip() for g in lista(s.get("Glosses")) if g and g.strip()]
                    if not glosas:
                        continue
                    for g in glosas:
                        if g not in glosas_todas:
                            glosas_todas.append(g)
                    d = (s.get("DefinitionShort") or "").strip()
                    if d and d not in definicoes:
                        definicoes.append(d)
                    toks = set()
                    for g in en_por_lexid.get(m["LEXID"], []):
                        toks |= tokens_en(g)
                    for n in numeros:
                        candidatos[n].append((glosas[0], toks, refs))
        for n in numeros:
            if glosas_todas and n not in lexico:
                lexico[n] = ("; ".join(glosas_todas), " | ".join(definicoes))
    return candidatos, lexico, humanos, ia_descartados


def escolher_ubs(candidatos, livro, cap, verso, gloss_en):
    """Sentido humano da UBS p/ o contexto: referência exata > casamento EN."""
    if not candidatos:
        return None, None
    for gloss, _toks, refs in candidatos:
        if (livro, cap, verso) in refs:
            return gloss, "ubs-contexto"
    alvo = tokens_en((gloss_en or "").split("/")[-1])
    melhor, pontos = None, 0
    for gloss, toks, _refs in candidatos:
        p = len(alvo & toks)
        if p > pontos:
            melhor, pontos = gloss, p
    if melhor:
        return melhor, "ubs-sentido-en"
    return candidatos[0][0], "ubs-verbete"


def baixar_pagina(slug, capitulo):
    CACHE.mkdir(parents=True, exist_ok=True)
    arq = CACHE / f"{slug}-{capitulo}.html"
    if arq.exists() and arq.stat().st_size > 1000:
        return arq.read_text(encoding="utf-8", errors="replace")
    url = f"https://josafams.github.io/biblia-interlinear/biblia/{slug}/{capitulo}/"
    req = urllib.request.Request(
        url, headers={"User-Agent": "Mozilla/5.0 (Bíblia Hagah; gloss CC BY-SA)"})
    for tentativa in range(6):
        try:
            texto = urllib.request.urlopen(req, timeout=60).read().decode("utf-8", "replace")
            break
        except Exception:
            if tentativa == 5:
                raise
            time.sleep(2 ** tentativa)
    arq.write_text(texto, encoding="utf-8")
    return texto


RE_VERSO = re.compile(r'<section class="v" id="v(\d+)">(.*?)</section>', re.S)
RE_PALAVRA = re.compile(
    r'<a class="w" href="[^"]*lexico/[HG](\d+)/"><b>(.*?)</b>(?:<i[^>]*>(.*?)</i>)?</a>', re.S)


def limpar(t):
    return html.unescape(re.sub(r"<[^>]+>", "", t or "")).strip()


def glosas_interlinear(cap_por_livro):
    tarefas = [(livro, cap) for livro, caps in cap_por_livro.items()
               for cap in range(1, caps + 1)]
    resultado, falhas = {}, []

    def trabalho(t):
        livro, cap = t
        try:
            pagina = baixar_pagina(SLUGS[livro], cap)
        except Exception as exc:  # capítulo sem página: fica p/ fallback
            return livro, cap, {}, str(exc)
        versos = {}
        for num, corpo in RE_VERSO.findall(pagina):
            palavras = [(int(s), limpar(g)) for s, _f, g in RE_PALAVRA.findall(corpo)]
            if palavras:
                versos[int(num)] = palavras
        return livro, cap, versos, None

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
        for livro, cap, versos, erro in ex.map(trabalho, tarefas):
            if erro:
                falhas.append(f"{livro} {cap}: {erro}")
            for verso, palavras in versos.items():
                resultado[(livro, cap, verso)] = palavras
    return resultado, falhas


def alinhar(nossos_strongs, deles):
    """LCS por Strong; retorna {idx_nosso: gloss}."""
    n, m = len(nossos_strongs), len(deles)
    dp = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n - 1, -1, -1):
        for j in range(m - 1, -1, -1):
            dp[i][j] = (dp[i + 1][j + 1] + 1 if nossos_strongs[i] == deles[j][0]
                        else max(dp[i + 1][j], dp[i][j + 1]))
    pares, i, j = {}, 0, 0
    while i < n and j < m:
        if nossos_strongs[i] == deles[j][0]:
            if deles[j][1]:
                pares[i] = deles[j][1]
            i += 1
            j += 1
        elif dp[i + 1][j] >= dp[i][j + 1]:
            i += 1
        else:
            j += 1
    return pares


def garantir_colunas(con):
    cols = {r[1] for r in con.execute("PRAGMA table_info(palavras_originais)")}
    if "gloss_pt_fonte" not in cols:
        con.execute("ALTER TABLE palavras_originais ADD COLUMN gloss_pt_fonte TEXT")
    cols = {r[1] for r in con.execute("PRAGMA table_info(lexico)")}
    for c in ("gloss_pt", "significado_pt"):
        if c not in cols:
            con.execute(f"ALTER TABLE lexico ADD COLUMN {c} TEXT")


def aplicar(con, atualizacoes):
    con.execute("DELETE FROM tmp_gloss")
    con.executemany("INSERT INTO tmp_gloss VALUES (?,?,?)", atualizacoes)
    con.execute(
        "UPDATE palavras_originais SET "
        "gloss_pt=(SELECT gloss FROM tmp_gloss WHERE pid=palavras_originais.id), "
        "gloss_pt_fonte=(SELECT fonte FROM tmp_gloss WHERE pid=palavras_originais.id) "
        "WHERE id IN (SELECT pid FROM tmp_gloss)")


PREP_PT = {"to": "a", "for": "para", "in": "em", "of": "de", "on": "sobre",
           "from": "de", "with": "com", "by": "por", "against": "contra"}
PRON_PT = {"me": "mim", "him": "ele", "her": "ela", "them": "eles",
           "you": "você", "us": "nós", "it": "isso", "yourself": "você mesmo",
           "mine": "meu", "ourselves": "nós mesmos", "himself": "ele mesmo",
           "herself": "ela mesma", "themselves": "eles mesmos"}


def gloss_gramatical(gloss_en):
    """Pronomes/preposições soltos que a fonte não glosa: tabela gramatical fixa."""
    g = re.sub(r"[<>;,.]", " ", (gloss_en or "").lower()).replace("/", " ")
    partes = [p for p in g.split() if p != "the"]
    if partes in (["said"], ["he", "said"], ["she", "said"]):
        return "disse"
    if partes == ["to", "be"]:
        return "ser"
    if len(partes) == 1 and partes[0] in PRON_PT:
        return PRON_PT[partes[0]]
    if len(partes) == 2 and partes[0] in PREP_PT and partes[1] in PRON_PT:
        return f"{PREP_PT[partes[0]]} {PRON_PT[partes[1]]}"
    return None


def main():
    con = sqlite3.connect(DB)
    con.execute("PRAGMA journal_mode=WAL")
    con.execute("PRAGMA synchronous=NORMAL")
    garantir_colunas(con)
    con.execute("CREATE TEMP TABLE tmp_gloss(gloss TEXT, fonte TEXT, pid INTEGER)")
    con.execute("CREATE INDEX idx_tmp_gloss_pid ON tmp_gloss(pid)")
    con.execute("UPDATE palavras_originais SET gloss_pt=NULL, gloss_pt_fonte=NULL")
    con.execute("UPDATE lexico SET gloss_pt=NULL, significado_pt=NULL")
    stats = collections.Counter()

    candidatos, lex_ubs, humanos, ia = carregar_ubs()
    stats["ubs_sentidos_humanos"] = humanos
    stats["ubs_sentidos_ia_descartados"] = ia
    print("UBS carregada", flush=True)

    cap_por_livro = {livro: maxcap for livro, maxcap in con.execute(
        "SELECT livro_codigo, MAX(capitulo) FROM palavras_originais GROUP BY livro_codigo")}
    deles, falhas = glosas_interlinear(cap_por_livro)
    stats["interlinear_versos"] = len(deles)
    stats["interlinear_palavras"] = sum(len(v) for v in deles.values())
    stats["interlinear_capitulos_falha"] = len(falhas)
    print("Interlinear baixado", flush=True)

    # palavras por versículo (AT inteiro; NT só texto principal p/ posição)
    por_verso = collections.defaultdict(list)
    variantes = []
    for pid, test, livro, cap, verso, strong, gloss_en, principal in con.execute(
            "SELECT id, testamento, livro_codigo, capitulo, versiculo, strong, "
            "gloss_en, no_texto_principal FROM palavras_originais "
            "ORDER BY livro_codigo, capitulo, versiculo, posicao"):
        item = (pid, num_strong(strong), gloss_en)
        if test == "NT" and principal != 1:
            variantes.append(item)
        else:
            por_verso[(test, livro, cap, verso)].append(item)

    atualizacoes = []
    pendentes = []
    frequencia = collections.defaultdict(collections.Counter)
    for (test, livro, cap, verso), palavras in por_verso.items():
        fonte = deles.get((livro, cap, verso))
        pares = alinhar([s for _p, s, _g in palavras], fonte) if fonte else {}
        for idx, (pid, strong_n, gloss_en) in enumerate(palavras):
            if idx in pares:
                atualizacoes.append((pares[idx], "interlinear-posicao", pid))
                frequencia[(test, strong_n)][pares[idx]] += 1
                stats[f"{test}_posicao"] += 1
            elif test == "AT":
                gloss, fonte_gloss = escolher_ubs(
                    candidatos.get(strong_n, []), livro, cap, verso, gloss_en)
                if gloss:
                    atualizacoes.append((gloss, fonte_gloss, pid))
                    stats[f"AT_{fonte_gloss}"] += 1
                else:
                    pendentes.append((pid, test, strong_n, gloss_en))
            else:
                pendentes.append((pid, test, strong_n, gloss_en))
    # variantes gregas: gloss contextual mais frequente do mesmo Strong
    for pid, strong_n, _g in variantes:
        freq = frequencia.get(("NT", strong_n))
        if freq:
            atualizacoes.append((freq.most_common(1)[0][0], "interlinear-strong", pid))
            stats["NT_variante_strong"] += 1
        else:
            stats["NT_variante_sem_gloss"] += 1
    # sem casamento posicional: gloss contextual mais frequente do Strong
    for pid, test, strong_n, gloss_en in pendentes:
        freq = frequencia.get((test, strong_n))
        if freq:
            atualizacoes.append((freq.most_common(1)[0][0], "interlinear-strong", pid))
            stats[f"{test}_fallback_strong"] += 1
        elif gloss_gramatical(gloss_en):
            atualizacoes.append((gloss_gramatical(gloss_en), "gramatical", pid))
            stats[f"{test}_gramatical"] += 1
        else:
            stats[f"{test}_sem_gloss"] += 1
    aplicar(con, atualizacoes)
    print("gloss_pt aplicado", flush=True)

    # léxico: hebraico = sentidos humanos UBS; grego = frequentes do Interlinear
    for strong_est, strong_base, idioma in con.execute(
            "SELECT strong_estendido, strong_base, idioma FROM lexico"):
        n = num_strong(strong_base or strong_est)
        if idioma == "hebraico" and n in lex_ubs:
            con.execute("UPDATE lexico SET gloss_pt=?, significado_pt=? "
                        "WHERE strong_estendido=?", (*lex_ubs[n], strong_est))
            stats["lexico_hebraico_ubs"] += 1
        elif idioma == "grego" and ("NT", n) in frequencia:
            glosas = "; ".join(g for g, _ in frequencia[("NT", n)].most_common(8))
            con.execute("UPDATE lexico SET gloss_pt=? WHERE strong_estendido=?",
                        (glosas, strong_est))
            stats["lexico_grego"] += 1

    sha_ubs = hashlib.sha256(UBS_PT.read_bytes()).hexdigest()
    fontes = [
        ("gloss-pt-interlinear", "Bíblia Interlinear — glosas contextuais em português",
         "Gloss contextual em português palavra por palavra (AT e NT), casado "
         "por posição no versículo conferindo o Strong, já com prefixos/"
         "sufixos. RESSALVA da fonte: alinhamento automático com a Bíblia "
         "Livre, ainda sem revisão humana completa; pode estar deslocado "
         "em alguns versículos.",
         "CC BY-SA 4.0",
         "Projeto Bíblia Interlinear (josafams) — glosas em português, CC BY-SA 4.0.",
         "https://github.com/josafams/biblia-interlinear",
         "páginas HTML dos capítulos (cache em fontes/biblia-interlinear-paginas/)", ""),
        ("gloss-pt-ubs-hebraico", "UBS Dictionary of Biblical Hebrew (português)",
         "Todos os sentidos humanos em português por Strong (léxico/clique) "
         "e fallback do gloss hebraico. Sentidos marcados AIGenerated=True "
         "na fonte foram descartados; nenhum significado gerado por IA "
         "foi importado.",
         "CC BY-SA 4.0",
         "UBS Dictionary of Biblical Hebrew © United Bible Societies, 2023 "
         "(adaptado do Semantic Dictionary of Biblical Hebrew). CC BY-SA 4.0.",
         "https://github.com/ubsicap/ubs-open-license/tree/main/dictionaries/hebrew",
         UBS_PT.name, sha_ubs),
    ]
    con.executemany(
        "INSERT INTO fontes_originais VALUES (?,?,?,?,?,?,?,?) "
        "ON CONFLICT(id) DO UPDATE SET nome=excluded.nome, descricao=excluded.descricao, "
        "licenca=excluded.licenca, creditos=excluded.creditos, fonte_url=excluded.fonte_url, "
        "arquivo=excluded.arquivo, sha256=excluded.sha256", fontes)
    con.commit()

    for test in ("AT", "NT"):
        total, com = con.execute(
            "SELECT COUNT(*), SUM(gloss_pt IS NOT NULL AND gloss_pt<>'') "
            "FROM palavras_originais WHERE testamento=?", (test,)).fetchone()
        stats[f"{test}_total"] = total
        stats[f"{test}_com_gloss_pt"] = com
    if falhas:
        print("Falhas de capítulo:", falhas[:10], flush=True)
    print(json.dumps(dict(stats), ensure_ascii=False, indent=1))
    con.close()


if __name__ == "__main__":
    main()
