#!/usr/bin/env python3
"""Importa o texto original (hebraico/aramaico do AT e grego do NT),
palavra por palavra, para o biblia.db.

Fonte: STEPBible-Data (Tyndale House, Cambridge / STEPBible.org), CC BY 4.0
  - TAHOT: AT hebraico (Códice de Leningrado, com Qere/Ketiv marcados)
  - TAGNT: NT grego amalgamado (palavras de NA27/28, TR, SBL, Byz etc.,
    cada palavra marcada com as edições em que aparece)
  - TBESG: léxico grego breve (base Abbott-Smith, domínio público)
  - TBESH: léxico hebraico breve — importamos só gloss/morfologia; o campo
    de definições é do Abridged BDB (Online Bible) e o próprio arquivo pede
    permissão antes de usar em projeto, então ele NÃO é importado.
Léxico Strong (1890/1894, domínio público; edição digital Open Scriptures,
CC BY-SA): derivação (etimologia) e definição de cada número Strong.

Nenhum significado é gerado por IA: gloss, morfologia, etimologia e
definições vêm dessas fontes humanas, com crédito guardado no banco.
A decodificação gramatical para português (artigo, verbo, caso, tempo...)
é tradução mecânica dos códigos de morfologia das fontes.
"""
import hashlib
import json
import re
import sqlite3
from pathlib import Path

BASE = Path(__file__).resolve().parent
STEP = BASE / "fontes" / "stepbible-data"
DB = BASE / "biblia.db"

LIVRO_USFM = {
    "Gen":"GEN","Exo":"EXO","Lev":"LEV","Num":"NUM","Deu":"DEU","Jos":"JOS",
    "Jdg":"JDG","Rut":"RUT","1Sa":"1SA","2Sa":"2SA","1Ki":"1KI","2Ki":"2KI",
    "1Ch":"1CH","2Ch":"2CH","Ezr":"EZR","Neh":"NEH","Est":"EST","Job":"JOB",
    "Psa":"PSA","Pro":"PRO","Ecc":"ECC","Sng":"SNG","Isa":"ISA","Jer":"JER",
    "Lam":"LAM","Ezk":"EZK","Dan":"DAN","Hos":"HOS","Jol":"JOL","Amo":"AMO",
    "Oba":"OBA","Jon":"JON","Mic":"MIC","Nam":"NAM","Hab":"HAB","Zep":"ZEP",
    "Hag":"HAG","Zec":"ZEC","Mal":"MAL","Mat":"MAT","Mrk":"MRK","Luk":"LUK",
    "Jhn":"JHN","Act":"ACT","Rom":"ROM","1Co":"1CO","2Co":"2CO","Gal":"GAL",
    "Eph":"EPH","Php":"PHP","Col":"COL","1Th":"1TH","2Th":"2TH","1Ti":"1TI",
    "2Ti":"2TI","Tit":"TIT","Phm":"PHM","Heb":"HEB","Jas":"JAS","1Pe":"1PE",
    "2Pe":"2PE","1Jn":"1JN","2Jn":"2JN","3Jn":"3JN","Jud":"JUD","Rev":"REV",
}

REF_RE = re.compile(r"^([1-3]?[A-Za-z]{2,3})\.(\d+)\.(\d+)#(\d+)(.*)$")

# ---------- decodificação gramatical para português ----------
POS_GREGO = {
    "N":"substantivo","V":"verbo","T":"artigo","A":"adjetivo","ADV":"advérbio",
    "CONJ":"conjunção","PREP":"preposição","P":"pronome pessoal",
    "D":"pronome demonstrativo","I":"pronome interrogativo/indefinido",
    "K":"pronome correlativo","C":"pronome recíproco","R":"pronome relativo",
    "X":"pronome reflexivo","F":"pronome reflexivo","Q":"pronome correlativo/interrogativo",
    "PRT":"partícula","COND":"partícula condicional","INJ":"interjeição",
    "ARAM":"palavra aramaica","HEB":"palavra hebraica","NUI":"numeral indeclinável",
    "LI":"letra","OI":"indeclinável","S":"pronome possessivo",
}
CASO = {"N":"nominativo","G":"genitivo","D":"dativo","A":"acusativo","V":"vocativo"}
NUMERO = {"S":"singular","P":"plural"}
GENERO = {"M":"masculino","F":"feminino","N":"neutro"}
TEMPO = {"P":"presente","I":"imperfeito","F":"futuro","A":"aoristo",
         "R":"perfeito","L":"mais-que-perfeito"}
VOZ = {"A":"ativo","M":"médio","P":"passivo","D":"médio depoente",
       "O":"passivo depoente","N":"médio/passivo depoente","E":"médio ou passivo",
       "Q":"passivo depoente","X":"sem voz definida"}
MODO = {"I":"indicativo","S":"subjuntivo","O":"optativo","M":"imperativo",
        "N":"infinitivo","P":"particípio"}

def decodifica_grego(codigo):
    """Ex.: V-AAI-3S -> (verbo, 'verbo · aoristo ativo indicativo · 3ª pessoa do singular')"""
    if not codigo:
        return "", ""
    partes = codigo.split("-")
    pos = partes[0]
    classe = POS_GREGO.get(pos, pos)
    detalhes = [classe]
    resto = "-".join(partes[1:])
    if pos == "V" and resto:
        m = re.match(r"^(2?)([PIFARL])([AMPDOENQX])([ISOMNP])(?:-(.*))?$", resto)
        if m:
            segundo, tempo, voz, modo, fim = m.groups()
            detalhes.append(f"{TEMPO.get(tempo,tempo)}{' (2º)' if segundo else ''} "
                            f"{VOZ.get(voz,voz)} {MODO.get(modo,modo)}")
            if fim:
                if modo == "P" and len(fim) >= 3:
                    detalhes.append(" · ".join(x for x in [
                        CASO.get(fim[0]), NUMERO.get(fim[1]), GENERO.get(fim[2])] if x))
                elif len(fim) >= 2 and fim[0].isdigit():
                    detalhes.append(f"{fim[0]}ª pessoa do {NUMERO.get(fim[1], fim[1])}")
            return classe, " · ".join(detalhes)
    # nominais e demais: caso-número-gênero, com sufixos tipo -T (título/nome)
    m = re.match(r"^([NGDAV])([SP])([MFN])(?:-(.*))?$", resto)
    if m:
        caso, num, gen, sufixo = m.groups()
        detalhes.append(" · ".join([CASO[caso], NUMERO[num], GENERO[gen]]))
        if sufixo:
            detalhes.append({"T":"nome/título","L":"lugar","P":"pessoa"}.get(sufixo, sufixo))
        return classe, " · ".join(detalhes)
    if resto:
        detalhes.append({"N":"negação","I":"interrogativa","C":"comparativo",
                         "S":"superlativo","T":"título"}.get(resto, resto))
        if pos == "PRT" and resto == "N":
            classe = "partícula de negação"
    return classe, " · ".join(detalhes)

POS_HEBRAICO = {
    "V":"verbo","N":"substantivo","A":"adjetivo","R":"preposição",
    "C":"conjunção","D":"advérbio","T":"partícula","P":"pronome",
    "S":"sufixo pronominal",
}
PARTICULA = {"d":"artigo definido","o":"marcador de objeto direto",
             "n":"negação","i":"partícula interrogativa","j":"interjeição",
             "m":"partícula demonstrativa","a":"partícula afirmativa",
             "e":"partícula exortativa","r":"partícula relativa"}
TRONCO = {"q":"Qal","N":"Nifal","p":"Piel","P":"Pual","h":"Hifil","H":"Hofal",
          "t":"Hitpael","o":"Polel","O":"Polal","r":"Hitpolel","m":"Poel",
          "M":"Poal","k":"Palel","K":"Pulal","Q":"Qal passivo","l":"Pilpel",
          "L":"Polpal","f":"Hitpalpel","D":"Nitpael","j":"Pealal","i":"Pilel",
          "u":"Hotpaal","c":"Tifil","v":"Histafel","w":"Nistafel","y":"Nitpalel",
          "z":"Hitpoel","G":"Hitpaal","a":"Af'el (aramaico)","e":"Etpe'el (aramaico)",
          "b":"Pa'el (aramaico)","s":"Sap'el (aramaico)","g":"Hitpa'el (aramaico)"}
CONJUGACAO = {"p":"perfeito","i":"imperfeito","w":"wayyiqtol (narrativo)",
              "v":"imperativo","a":"infinitivo absoluto","c":"infinitivo construto",
              "r":"particípio ativo","s":"particípio passivo","h":"coortativo",
              "j":"jussivo","u":"imperfeito com sufixo"}
GENERO_H = {"m":"masculino","f":"feminino","b":"comum (m/f)","c":"comum"}
NUMERO_H = {"s":"singular","p":"plural","d":"dual"}
ESTADO_H = {"a":"absoluto","c":"construto","d":"determinado"}

def decodifica_segmento_hebraico(seg):
    """Um segmento do código, ex.: Ncfsa, Vqp3ms, Td, R, C, Pp3ms."""
    if not seg:
        return "", ""
    pos = seg[0]
    classe = POS_HEBRAICO.get(pos, pos)
    resto = seg[1:]
    detalhes = [classe]
    if pos == "T" and resto:
        classe = PARTICULA.get(resto[0], "partícula")
        return classe, classe
    if pos == "V" and len(resto) >= 2:
        detalhes.append(f"{TRONCO.get(resto[0], resto[0])} {CONJUGACAO.get(resto[1], resto[1])}")
        fim = resto[2:]
        m = re.match(r"^([123])([mf])([sp])$", fim)
        if m:
            detalhes.append(f"{m.group(1)}ª pessoa do {NUMERO_H[m.group(3)]} {GENERO_H[m.group(2)]}")
        elif fim:
            m2 = re.match(r"^([mfb])([spd])([acd])?$", fim)
            if m2:
                detalhes.append(" ".join(x for x in [GENERO_H.get(m2.group(1)),
                    NUMERO_H.get(m2.group(2)), ESTADO_H.get(m2.group(3) or "")] if x))
        return classe, " · ".join(detalhes)
    if pos in ("N", "A") and resto:
        tipo = {"c":"comum","p":"próprio","g":"gentílico"}.get(resto[0], "")
        if tipo:
            detalhes.append(tipo)
        m = re.search(r"([mfb])([spd])([acd])$", resto)
        if m:
            detalhes.append(" ".join([GENERO_H[m.group(1)], NUMERO_H[m.group(2)],
                                      ESTADO_H[m.group(3)]]))
        return classe, " · ".join(detalhes)
    if pos == "P" and resto:
        tipo = {"p":"pessoal","d":"demonstrativo","i":"interrogativo",
                "r":"relativo","f":"indefinido"}.get(resto[0], "")
        if tipo:
            detalhes.append(tipo)
            classe = f"pronome {tipo}"
        m = re.search(r"([123])([mfbc])([sp])$", resto)
        if m:
            detalhes.append(f"{m.group(1)}ª pessoa do {NUMERO_H[m.group(3)]}")
        return classe, " · ".join(detalhes)
    if pos == "S" and resto:
        m = re.search(r"([123])([mfbc])([sp])$", resto)
        if m:
            detalhes.append(f"{m.group(1)}ª pessoa do {NUMERO_H[m.group(3)]} {GENERO_H.get(m.group(2),'')}")
        return classe, " · ".join(detalhes)
    return classe, " · ".join(detalhes)

def decodifica_hebraico(codigo):
    """Ex.: HR/Ncfsa -> classe principal + descrição de todos os segmentos."""
    if not codigo:
        return "", ""
    corpo = codigo[1:] if codigo[0] in "HA" else codigo  # H=hebraico, A=aramaico
    segmentos = corpo.split("/")
    descricoes, classes = [], []
    for seg in segmentos:
        classe, desc = decodifica_segmento_hebraico(seg)
        classes.append(classe)
        descricoes.append(desc)
    # classe principal: último segmento de conteúdo (prefixos vêm antes,
    # sufixo pronominal vem depois e não é a classe da palavra)
    principal = ""
    for seg, classe in zip(segmentos, classes):
        if seg[:1] != "S":
            principal = classe
    if not principal and classes:
        principal = classes[-1]
    return principal, " + ".join(descricoes)

# ---------- leitura dos arquivos STEP ----------
def linhas_dados(caminho):
    with open(caminho, encoding="utf-8-sig") as f:
        for linha in f:
            linha = linha.rstrip("\n")
            if REF_RE.match(linha):
                yield linha.split("\t")

def sha256(caminho):
    return hashlib.sha256(Path(caminho).read_bytes()).hexdigest()

def main():
    con = sqlite3.connect(DB)
    cur = con.cursor()
    cur.executescript("""
    DROP TABLE IF EXISTS palavras_originais;
    DROP TABLE IF EXISTS palavra_segmentos;
    DROP TABLE IF EXISTS lexico;
    DROP TABLE IF EXISTS fontes_originais;
    CREATE TABLE fontes_originais(
      id TEXT PRIMARY KEY, nome TEXT, descricao TEXT, licenca TEXT,
      creditos TEXT, fonte_url TEXT, arquivo TEXT, sha256 TEXT);
    CREATE TABLE palavras_originais(
      id INTEGER PRIMARY KEY, testamento TEXT, idioma TEXT,
      livro_codigo TEXT, capitulo INTEGER, versiculo INTEGER, posicao INTEGER,
      referencia_step TEXT, forma TEXT, transliteracao TEXT,
      gloss_en TEXT, gloss_es TEXT, gloss_pt TEXT,
      strong TEXT, strong_estendido TEXT, lemma TEXT, gloss_lemma_en TEXT,
      morfologia_codigo TEXT, classe_pt TEXT, morfologia_pt TEXT,
      edicoes TEXT, no_texto_principal INTEGER,
      variantes_significado TEXT, variantes_ortografia TEXT, fonte_id TEXT);
    CREATE INDEX idx_pal_ref ON palavras_originais(livro_codigo, capitulo, versiculo, posicao);
    CREATE INDEX idx_pal_strong ON palavras_originais(strong);
    CREATE TABLE palavra_segmentos(
      palavra_id INTEGER, ordem INTEGER, forma TEXT, strong TEXT,
      lemma TEXT, gloss_en TEXT, morfologia_codigo TEXT,
      classe_pt TEXT, morfologia_pt TEXT);
    CREATE TABLE lexico(
      strong_estendido TEXT PRIMARY KEY, strong_base TEXT, idioma TEXT,
      lemma TEXT, transliteracao TEXT, morfologia_lexical TEXT,
      gloss_en TEXT, significado_en TEXT, derivacao_en TEXT,
      definicao_strong_en TEXT, traducoes_kjv TEXT, fonte TEXT);
    """)

    credito_step = ("Data created by www.STEPBible.org based on work at Tyndale House "
                    "Cambridge (CC BY 4.0). Fonte: STEPBible.github.io/STEPBible-Data")
    fontes = []

    # ----- AT hebraico/aramaico (TAHOT) -----
    arquivos_tahot = sorted((STEP / "Translators Amalgamated OT+NT").glob("TAHOT*.txt"))
    total_at = 0
    for arq in arquivos_tahot:
        fontes.append((f"tahot-{arq.stem.split()[1].lower()}", "TAHOT — AT hebraico (STEPBible)",
                       "Texto hebraico/aramaico palavra por palavra, Códice de Leningrado, "
                       "com Strong estendido, morfologia ETCBC e gloss em inglês por contexto.",
                       "CC BY 4.0", credito_step,
                       "https://github.com/STEPBible/STEPBible-Data", arq.name, sha256(arq)))
        for cols in linhas_dados(arq):
            cols += [""] * (12 - len(cols))
            ref, forma, translit, gloss, dstrongs, gramatica = cols[:6]
            var_sig, var_ort = cols[6], cols[7]
            expandido = cols[11]
            m = REF_RE.match(ref)
            livro_step, cap, ver, pos, sufixo = m.groups()
            idioma = "aramaico" if gramatica.startswith("A") else "hebraico"
            classe, morf_pt = decodifica_hebraico(gramatica)
            # Strong principal: o que vem entre chaves {H7225G}
            mp = re.search(r"\{([HA]\d+[A-Za-z]?)\}", dstrongs)
            strong_ext = mp.group(1) if mp else ""
            strong_base = re.sub(r"([HA]\d+)[A-Za-z]$", r"\1", strong_ext)
            # lemma/gloss do segmento principal, do campo expandido
            lemma = gloss_lemma = ""
            if strong_ext:
                ml = re.search(re.escape("{" + strong_ext + "=") + r"([^=}/]+)=([^}]*)", expandido)
                if ml:
                    lemma, gloss_lemma = ml.group(1), ml.group(2)
            cur.execute(
                "INSERT INTO palavras_originais(testamento,idioma,livro_codigo,capitulo,"
                "versiculo,posicao,referencia_step,forma,transliteracao,gloss_en,gloss_es,"
                "gloss_pt,strong,strong_estendido,lemma,gloss_lemma_en,morfologia_codigo,"
                "classe_pt,morfologia_pt,edicoes,no_texto_principal,variantes_significado,"
                "variantes_ortografia,fonte_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                ("AT", idioma, LIVRO_USFM.get(livro_step, livro_step.upper()),
                 int(cap), int(ver), int(pos), ref, forma.replace("/", ""),
                 translit.replace(".", ""), gloss, "", None,
                 strong_base, strong_ext, lemma, gloss_lemma, gramatica,
                 classe, morf_pt, sufixo.lstrip("="),
                 1, var_sig, var_ort, fontes[-1][0]))
            palavra_id = cur.lastrowid
            total_at += 1
            # segmentos (prefixos/sufixos): forma, morfologia e tags expandidas
            formas = forma.split("/")
            codigos = (gramatica[1:] if gramatica[:1] in "HA" else gramatica).split("/")
            tags = re.findall(r"([HA]\d+[A-Za-z]?)=([^=/{}]+)=([^/{}]*)", expandido)
            for i, forma_seg in enumerate(formas):
                codigo_seg = codigos[i] if i < len(codigos) else ""
                classe_seg, desc_seg = decodifica_segmento_hebraico(codigo_seg)
                strong_seg = lemma_seg = gloss_seg = ""
                if i < len(tags):
                    strong_seg, lemma_seg, gloss_seg = tags[i]
                cur.execute("INSERT INTO palavra_segmentos VALUES (?,?,?,?,?,?,?,?,?)",
                            (palavra_id, i + 1, forma_seg, strong_seg, lemma_seg,
                             gloss_seg, codigo_seg, classe_seg, desc_seg))

    # ----- NT grego (TAGNT) -----
    arquivos_tagnt = sorted((STEP / "Translators Amalgamated OT+NT").glob("TAGNT*.txt"))
    total_nt = total_nt_principal = 0
    for arq in arquivos_tagnt:
        fontes.append((f"tagnt-{arq.stem.split()[1].lower()}", "TAGNT — NT grego (STEPBible)",
                       "Texto grego palavra por palavra amalgamando NA27/28, TR, SBL, Byz e "
                       "outras edições; cada palavra marcada com as edições em que aparece, "
                       "com Strong, morfologia e gloss em inglês/espanhol por contexto.",
                       "CC BY 4.0", credito_step,
                       "https://github.com/STEPBible/STEPBible-Data", arq.name, sha256(arq)))
        for cols in linhas_dados(arq):
            cols += [""] * (13 - len(cols))
            ref, forma_translit, gloss, strong_gram, lemma_gloss, edicoes = cols[:6]
            var_sig, var_ort, gloss_es = cols[6], cols[7], cols[8]
            m = REF_RE.match(ref)
            livro_step, cap, ver, pos, sufixo = m.groups()
            mf = re.match(r"^(.*?)\s*\(([^)]*)\)\s*$", forma_translit)
            forma, translit = (mf.group(1), mf.group(2)) if mf else (forma_translit, "")
            strong_ext, _, gramatica = strong_gram.partition("=")
            strong_base = re.sub(r"(G\d+)[A-Za-z]$", r"\1", strong_ext)
            lemma, _, gloss_lemma = lemma_gloss.partition("=")
            classe, morf_pt = decodifica_grego(gramatica)
            principal = 1 if "NA28" in edicoes else 0
            total_nt_principal += principal
            cur.execute(
                "INSERT INTO palavras_originais(testamento,idioma,livro_codigo,capitulo,"
                "versiculo,posicao,referencia_step,forma,transliteracao,gloss_en,gloss_es,"
                "gloss_pt,strong,strong_estendido,lemma,gloss_lemma_en,morfologia_codigo,"
                "classe_pt,morfologia_pt,edicoes,no_texto_principal,variantes_significado,"
                "variantes_ortografia,fonte_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                ("NT", "grego", LIVRO_USFM.get(livro_step, livro_step.upper()),
                 int(cap), int(ver), int(pos), ref, forma, translit, gloss,
                 gloss_es, None, strong_base, strong_ext, lemma, gloss_lemma,
                 gramatica, classe, morf_pt, edicoes, principal,
                 var_sig, var_ort, fontes[-1][0]))
            total_nt += 1

    # ----- Léxico: TBESG (grego, com significado) + TBESH (hebraico, sem o
    # campo de definições do Abridged BDB) + Strong (etimologia/definição) -----
    def le_strong_js(caminho, variavel):
        texto = Path(caminho).read_text(encoding="utf-8")
        inicio = texto.index("{", texto.index(variavel))
        return json.loads(texto[inicio:texto.rindex("}") + 1])

    strong_h = le_strong_js(BASE / "fontes" / "strongs-hebrew-dictionary.js",
                            "strongsHebrewDictionary")
    strong_g = le_strong_js(BASE / "fontes" / "strongs-greek-dictionary.js",
                            "strongsGreekDictionary")
    fontes.append(("strongs-openscriptures", "Dicionários Strong (Open Scriptures)",
                   "James Strong, 1890/1894 (domínio público); edição digital Open "
                   "Scriptures (CC BY-SA). Derivação = etimologia de cada palavra.",
                   "CC BY-SA (edição digital); texto de Strong em domínio público",
                   "Open Scriptures — github.com/openscriptures/strongs",
                   "https://github.com/openscriptures/strongs",
                   "strongs-hebrew-dictionary.js + strongs-greek-dictionary.js", ""))

    total_lex = 0
    for nome_arq, idioma, strong_dict, com_significado in [
        ("TBESH - Translators Brief lexicon of Extended Strongs for Hebrew - STEPBible.org CC BY.txt",
         "hebraico", strong_h, False),
        ("TBESG - Translators Brief lexicon of Extended Strongs for Greek - STEPBible.org CC BY.txt",
         "grego", strong_g, True),
    ]:
        arq = STEP / "Lexicons" / nome_arq
        fontes.append((f"lexico-{idioma}", f"Léxico breve STEPBible ({idioma})",
                       "TBESH/TBESG: lemma, transliteração, morfologia lexical e gloss."
                       + (" Significado da base Abbott-Smith (domínio público)." if com_significado
                          else " Sem o campo de definições (Abridged BDB/Online Bible, pede permissão)."),
                       "CC BY 4.0", credito_step,
                       "https://github.com/STEPBible/STEPBible-Data", arq.name, sha256(arq)))
        with open(arq, encoding="utf-8-sig") as f:
            for linha in f:
                cols = linha.rstrip("\n").split("\t")
                if len(cols) < 7 or not re.match(r"^[HG]\d+$", cols[0]):
                    continue
                estrong, dstrong, _ustrong, lemma, translit, morf, gloss = cols[:7]
                significado = cols[7] if com_significado and len(cols) > 7 else ""
                # dStrong vem como "H7225G =" ou "H7225H = a Meaning of"
                md = re.match(r"^([HG]\d+[A-Za-z]?)", dstrong)
                strong_ext = md.group(1) if md else estrong
                base = strong_dict.get(estrong) or strong_dict.get(re.sub(r"^([HG])0+", r"\1", estrong), {})
                cur.execute(
                    "INSERT OR REPLACE INTO lexico VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                    (strong_ext, estrong, idioma, lemma, translit, morf, gloss,
                     significado, base.get("derivation", ""),
                     base.get("strongs_def", ""), base.get("kjv_def", ""),
                     f"STEPBible {nome_arq[:5]} + Strong/Open Scriptures"))
                total_lex += 1
    # entradas Strong que não estão no léxico breve
    for idioma, dicionario in [("hebraico", strong_h), ("grego", strong_g)]:
        for numero, e in dicionario.items():
            cur.execute(
                "INSERT OR IGNORE INTO lexico VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                (numero, numero, idioma, e.get("lemma", ""), e.get("xlit", ""), "",
                 "", "", e.get("derivation", ""), e.get("strongs_def", ""),
                 e.get("kjv_def", ""), "Strong/Open Scriptures"))
            total_lex += cur.rowcount

    cur.executemany("INSERT OR REPLACE INTO fontes_originais VALUES (?,?,?,?,?,?,?,?)", fontes)
    con.commit()
    print(f"AT hebraico/aramaico: {total_at} palavras")
    print(f"NT grego: {total_nt} palavras ({total_nt_principal} no texto NA28; "
          f"o resto são variantes de outras edições, marcadas)")
    print(f"Léxico: {total_lex} verbetes")
    con.close()
    print("OK", DB, DB.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
