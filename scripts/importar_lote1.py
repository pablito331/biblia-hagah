#!/usr/bin/env python3
"""Importa o lote 1 de material livre para o Bíblia Hagah (aprovado 28/12/2026).
1) OpenBible referências cruzadas (CC BY) 2) Door43 pt-br_tn/tq (CC BY-SA 4.0)
3) Histórias Bíblicas Livres (texto CC BY-SA 4.0, imagens Sweet CC BY-SA 3.0)
4) Deus e a Família: BLOQUEADO (Cloudflare) — tabela criada, sem conteúdo inventado.
Idempotente: apaga e reinsere só as linhas deste lote. Gera módulos em modulos-estudos/.
"""
import gzip, hashlib, json, os, shutil, sqlite3, zipfile
from pathlib import Path

BASE = Path(__file__).parent
LOTE = BASE / "fontes/material-temas/lote1"
DB = BASE / "biblia.db"
MOD = BASE / "modulos-estudos"
MOD.mkdir(exist_ok=True)

FONTES = [
 ("openbible-crossrefs","OpenBible.info — Referências Cruzadas",
  "Pares de referências versículo→versículo com votos; sem texto bíblico.",
  "CC BY 4.0 (cabeçalho do arquivo: CC-BY; conferir href na página oficial antes de publicar)",
  "Referências cruzadas de OpenBible.info (openbible.info), dados principalmente do Treasury of Scripture Knowledge (domínio público), CC BY.",
  "https://www.openbible.info/labs/cross-references/","cross-references.zip"),
 ("door43-pt-br-tn","Door43 pt-br_tn — Notas de Tradução",
  "Notas explicativas por trecho, português humano, 251 contribuidores nomeados, checking_level 3. Só NT.",
  "CC BY-SA 4.0","Door43 World Missions Community e contribuidores nomeados. Original work available at https://door43.org/.",
  "https://git.door43.org/Door43-Catalog/pt-br_tn","notas.jsonl"),
 ("door43-pt-br-tq","Door43 pt-br_tq — Perguntas de Compreensão",
  "Perguntas/respostas por trecho, português humano, 297 contribuidores nomeados, checking_level 2. 66 livros.",
  "CC BY-SA 4.0","Door43 World Missions Community e contribuidores nomeados. Original work available at https://door43.org/.",
  "https://git.door43.org/Door43-Catalog/pt-br_tq","perguntas.jsonl"),
 ("obs-pt-br","Histórias Bíblicas Livres (Open Bible Stories PT-BR)",
  "50 histórias ilustradas, 598 quadros.",
  "Texto CC BY-SA 4.0; ilustrações © Sweet Publishing CC BY-SA 3.0",
  "Histórias Bíblicas Livres (Open Bible Stories) — Door43 World Missions Community / unfoldingWord, CC BY-SA 4.0. Ilustrações © Sweet Publishing (www.sweetpublishing.com), CC BY-SA 3.0.",
  "https://git.door43.org/Door43-Catalog/pt-br_obs","historias.jsonl"),
 ("deus-e-familia","Deus e a Família — Martin Weingaertner",
  "PENDENTE: PDF oficial bloqueado por verificação de robô (Cloudflare) em 28/12/2026; baixar pelo navegador real. 15 lições confirmadas no sumário.",
  "Livre distribuição pela internet; reprodução parcial ou total permitida, preservado o conteúdo e citada a fonte (© Aliança Cristã Evangélica Brasileira, 2016)",
  "Martin Weingaertner / Aliança Cristã Evangélica Brasileira (aliancaevangelica.org.br).",
  "https://aliancaevangelica.org.br/recursos/","e-book-Deus-e-a-Familia.pdf (não baixado)"),
]
MARC = {"openbible-crossrefs":"Fonte humana — OpenBible.info",
 "door43-pt-br-tn":"Fonte humana — Door43 (notas)","door43-pt-br-tq":"Fonte humana — Door43 (perguntas)",
 "obs-pt-br":"Fonte humana — Histórias Bíblicas Livres","deus-e-familia":"Fonte humana — Martin Weingaertner"}

def sha(p): 
    h=hashlib.sha256()
    with open(p,'rb') as f:
        for b in iter(lambda:f.read(1<<20),b''): h.update(b)
    return h.hexdigest()

def parse_ref(r):
    livro,cap,ver = r.split('.'); return livro,int(cap),int(ver)

def main():
    bak = BASE/"biblia-antes-lote1.db"
    if not bak.exists(): shutil.copy2(DB,bak)
    con = sqlite3.connect(DB); con.execute("PRAGMA journal_mode=WAL")
    cur = con.cursor()
    cur.executescript("""
    CREATE TABLE IF NOT EXISTS referencias_cruzadas(
      id INTEGER PRIMARY KEY, de_livro TEXT, de_capitulo INTEGER, de_versiculo INTEGER,
      para_livro TEXT, para_capitulo INTEGER, para_versiculo INTEGER,
      para_fim_capitulo INTEGER, para_fim_versiculo INTEGER, votos INTEGER,
      fonte_id TEXT, marcador TEXT);
    CREATE INDEX IF NOT EXISTS idx_refcruz_de ON referencias_cruzadas(de_livro,de_capitulo,de_versiculo,votos DESC);
    CREATE TABLE IF NOT EXISTS notas_versiculo(
      id INTEGER PRIMARY KEY, livro_codigo TEXT, capitulo INTEGER, versiculo INTEGER,
      versiculo_fim INTEGER, titulo TEXT, texto TEXT, escopo TEXT, id_original TEXT,
      contem_trecho_ingles INTEGER, fonte_id TEXT, marcador TEXT);
    CREATE INDEX IF NOT EXISTS idx_notas_ref ON notas_versiculo(livro_codigo,capitulo,versiculo);
    CREATE TABLE IF NOT EXISTS perguntas_versiculo(
      id INTEGER PRIMARY KEY, livro_codigo TEXT, capitulo INTEGER, versiculo INTEGER,
      versiculo_fim INTEGER, pergunta TEXT, resposta TEXT, id_original TEXT,
      fonte_id TEXT, marcador TEXT);
    CREATE INDEX IF NOT EXISTS idx_perg_ref ON perguntas_versiculo(livro_codigo,capitulo,versiculo);
    CREATE TABLE IF NOT EXISTS historias(
      numero INTEGER PRIMARY KEY, titulo TEXT, referencia_biblica TEXT,
      fonte_id TEXT, marcador TEXT, licenca TEXT, creditos TEXT);
    CREATE TABLE IF NOT EXISTS historias_quadros(
      historia_numero INTEGER, ordem INTEGER, texto TEXT, imagem TEXT, imagem_url_original TEXT,
      PRIMARY KEY(historia_numero,ordem));
    CREATE TABLE IF NOT EXISTS estudos_tema(
      id INTEGER PRIMARY KEY, estudo TEXT, ordem INTEGER, titulo TEXT, texto TEXT,
      autor TEXT, fonte_id TEXT, marcador TEXT, licenca TEXT, creditos TEXT);
    """)
    for fid,nome,desc,lic,cred,url,arq in FONTES:
        cur.execute("INSERT OR REPLACE INTO fontes_originais VALUES (?,?,?,?,?,?,?,?)",
                    (fid,nome,desc,lic,cred,url,arq,None))
    # 1 referências
    cur.execute("DELETE FROM referencias_cruzadas WHERE fonte_id='openbible-crossrefs'")
    rows=[]
    for line in open(LOTE/"openbible/referencias.jsonl",encoding="utf-8"):
        r=json.loads(line); dl,dc,dv=parse_ref(r["de"]); pl,pc,pv=parse_ref(r["para"])
        fc=fv=None
        if r.get("para_fim"): _,fc,fv=parse_ref(r["para_fim"])
        rows.append((dl,dc,dv,pl,pc,pv,fc,fv,r["votos"],"openbible-crossrefs",MARC["openbible-crossrefs"]))
    cur.executemany("INSERT INTO referencias_cruzadas(de_livro,de_capitulo,de_versiculo,para_livro,para_capitulo,para_versiculo,para_fim_capitulo,para_fim_versiculo,votos,fonte_id,marcador) VALUES (?,?,?,?,?,?,?,?,?,?,?)",rows)
    print("referencias",len(rows))
    # 2 door43
    cur.execute("DELETE FROM notas_versiculo WHERE fonte_id='door43-pt-br-tn'")
    rows=[]
    for line in open(LOTE/"door43/notas.jsonl",encoding="utf-8"):
        r=json.loads(line)
        rows.append((r["livro_codigo"],r["capitulo"],r["versiculo"],r.get("versiculo_fim_inferido"),
          r.get("titulo_quote_original"),r["texto_pt"],r.get("escopo"),r["id_original"],
          1 if r.get("contem_trecho_ingles") else 0,"door43-pt-br-tn",MARC["door43-pt-br-tn"]))
    cur.executemany("INSERT INTO notas_versiculo(livro_codigo,capitulo,versiculo,versiculo_fim,titulo,texto,escopo,id_original,contem_trecho_ingles,fonte_id,marcador) VALUES (?,?,?,?,?,?,?,?,?,?,?)",rows)
    print("notas",len(rows))
    cur.execute("DELETE FROM perguntas_versiculo WHERE fonte_id='door43-pt-br-tq'")
    rows=[]
    for line in open(LOTE/"door43/perguntas.jsonl",encoding="utf-8"):
        r=json.loads(line)
        rows.append((r["livro_codigo"],r["capitulo"],r["versiculo"],r.get("versiculo_fim_inferido"),
          r["pergunta_pt"],r["resposta_pt"],r["id_original"],"door43-pt-br-tq",MARC["door43-pt-br-tq"]))
    cur.executemany("INSERT INTO perguntas_versiculo(livro_codigo,capitulo,versiculo,versiculo_fim,pergunta,resposta,id_original,fonte_id,marcador) VALUES (?,?,?,?,?,?,?,?,?)",rows)
    print("perguntas",len(rows))
    # 3 histórias
    cur.execute("DELETE FROM historias WHERE fonte_id='obs-pt-br'"); cur.execute("DELETE FROM historias_quadros")
    nh=nq=0
    for line in open(LOTE/"obs/historias.jsonl",encoding="utf-8"):
        r=json.loads(line); nh+=1
        cur.execute("INSERT INTO historias VALUES (?,?,?,?,?,?,?)",(r["numero"],r["titulo"],r["referencia_biblica"],
          "obs-pt-br",MARC["obs-pt-br"],"Texto CC BY-SA 4.0; ilustrações © Sweet Publishing CC BY-SA 3.0",
          "Histórias Bíblicas Livres — Door43/unfoldingWord, CC BY-SA 4.0. Ilustrações © Sweet Publishing, CC BY-SA 3.0."))
        for q in r["quadros"]:
            nq+=1; cur.execute("INSERT INTO historias_quadros VALUES (?,?,?,?,?)",
              (r["numero"],q["ordem"],q["texto"],q.get("imagem"),q.get("imagem_url_original")))
    print("historias",nh,"quadros",nq)
    con.commit()

    # módulos
    def modulo(mid,nome,autor,lic,cred,marc,livros,tabelas_sql):
        tmp=MOD/f"{mid}.db"; 
        if tmp.exists(): tmp.unlink()
        m=sqlite3.connect(tmp)
        m.execute("CREATE TABLE meta(chave TEXT PRIMARY KEY, valor TEXT)")
        for k,v in [("id",mid),("nome",nome),("autor",autor),("licenca",lic),("creditos",cred),("marcador",marc)]:
            m.execute("INSERT INTO meta VALUES (?,?)",(k,v))
        total=0
        for tabela,sql,params in tabelas_sql:
            cols=[d[0] for d in con.execute(sql+" LIMIT 0",params).description]
            m.execute(f"CREATE TABLE {tabela}({','.join(c+' TEXT' for c in cols)})")
            dados=con.execute(sql,params).fetchall(); total+=len(dados)
            m.executemany(f"INSERT INTO {tabela} VALUES ({','.join('?'*len(cols))})",dados)
        m.commit(); m.close()
        gz=MOD/f"{mid}.db.gz"
        with open(tmp,'rb') as fi, gzip.open(gz,'wb',compresslevel=9) as fo: shutil.copyfileobj(fi,fo)
        tmp.unlink()
        return {"id":mid,"arquivo":gz.name,"nome":nome,"autor":autor,"licenca":lic,"creditos":cred,
                "marcador":marc,"livros":livros,"registros":total,"tamanho_bytes":gz.stat().st_size,
                "tamanho_mb":round(gz.stat().st_size/1e6,2),"sha256":sha(gz)}
    mods=[]
    mods.append(modulo("referencias-cruzadas","Referências cruzadas (OpenBible.info)","OpenBible.info",
      FONTES[0][3],FONTES[0][4],MARC["openbible-crossrefs"],[],
      [("referencias_cruzadas","SELECT * FROM referencias_cruzadas",())]))
    livros=[r[0] for r in con.execute("SELECT codigo FROM livros WHERE traducao_id='blivre' ORDER BY ordem")]
    nomes=dict(con.execute("SELECT codigo,nome FROM livros WHERE traducao_id='blivre'"))
    for lv in livros:
        n=con.execute("SELECT (SELECT count(*) FROM notas_versiculo WHERE livro_codigo=?)+(SELECT count(*) FROM perguntas_versiculo WHERE livro_codigo=?)",(lv,lv)).fetchone()[0]
        if not n: continue
        mods.append(modulo(f"door43-{lv.lower()}",f"Notas e perguntas — {nomes[lv]} (Door43)",
          "Door43 World Missions Community e contribuidores nomeados","CC BY-SA 4.0",
          "Door43 pt-br_tn/pt-br_tq. Original work available at https://door43.org/.",
          "Fonte humana — Door43",[lv],
          [("notas_versiculo","SELECT * FROM notas_versiculo WHERE livro_codigo=?",(lv,)),
           ("perguntas_versiculo","SELECT * FROM perguntas_versiculo WHERE livro_codigo=?",(lv,))]))
    mods.append(modulo("historias-biblicas-livres","Histórias Bíblicas Livres (texto)","Door43 World Missions Community / unfoldingWord",
      "Texto CC BY-SA 4.0; ilustrações © Sweet Publishing CC BY-SA 3.0",FONTES[3][4],MARC["obs-pt-br"],[],
      [("historias","SELECT * FROM historias",()),("historias_quadros","SELECT * FROM historias_quadros",())]))
    # imagens zip
    zpath=MOD/"historias-imagens.zip"
    with zipfile.ZipFile(zpath,'w',zipfile.ZIP_STORED) as z:
        for p in sorted((LOTE/"obs/imagens").rglob("*.jpg")):
            z.write(p,p.relative_to(LOTE/"obs"))
        z.writestr("CREDITOS.txt","Ilustrações © Sweet Publishing (www.sweetpublishing.com), CC BY-SA 3.0. Histórias Bíblicas Livres — Door43/unfoldingWord.\n")
    mods.append({"id":"historias-imagens","arquivo":zpath.name,"nome":"Histórias Bíblicas Livres (ilustrações)",
      "autor":"Sweet Publishing","licenca":"CC BY-SA 3.0","creditos":"Ilustrações © Sweet Publishing, CC BY-SA 3.0.",
      "marcador":MARC["obs-pt-br"],"livros":[],"registros":598,"tamanho_bytes":zpath.stat().st_size,
      "tamanho_mb":round(zpath.stat().st_size/1e6,2),"sha256":sha(zpath)})
    # manifest: preserva Utley, substitui lote1
    mpath=MOD/"manifest.json"
    man=json.loads(mpath.read_text(encoding="utf-8")) if mpath.exists() else {"app":"Bíblia Hagah","modulos":[]}
    ids={m["id"] for m in mods}
    man["modulos"]=[m for m in man.get("modulos",[]) if m["id"] not in ids]+mods
    man["lote1"]={"aprovado":"2026-12-28","pendente":"Deus e a Família — PDF oficial bloqueado por Cloudflare; baixar pelo navegador real",
                  "modulos":[m["id"] for m in mods]}
    mpath.write_text(json.dumps(man,ensure_ascii=False,indent=2),encoding="utf-8")
    (MOD/"manifest-lote1.json").write_text(json.dumps({"app":"Bíblia Hagah","lote":1,"modulos":mods,
      "pendente":man["lote1"]["pendente"]},ensure_ascii=False,indent=2),encoding="utf-8")
    print("modulos",len(mods),"total_mb",round(sum(m['tamanho_bytes'] for m in mods)/1e6,2))
    con.close()

if __name__=="__main__": main()
