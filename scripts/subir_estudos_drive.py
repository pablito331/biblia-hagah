#!/usr/bin/env python3
import json, subprocess, sys, os
BASE='/home/hatch/workspace/app-biblia/modulos-estudos'
MANIFEST=os.path.join(BASE,'manifest.json')
FOLDER='162K-MMoQ72Td62Oa7z7bhx2bR2ucmAjD'
CLI='/opt/hatch/bin/hatch_gws_cli'
# primeiro já subido no teste
PRE={'utley-josue.db.gz':'1X1ADJjRghjgM325udAvlHR5uP14Hn3bQ'}
m=json.load(open(MANIFEST))
falhas=[]
for i,mod in enumerate(m['modulos'],1):
    arq=mod['arquivo']
    if mod.get('drive_file_id'):
        print(i,arq,'ja registrado',flush=True); continue
    if arq in PRE:
        mod['drive_file_id']=PRE[arq]
        json.dump(m,open(MANIFEST,'w'),ensure_ascii=False,indent=2)
        print(i,arq,'teste ok',flush=True); continue
    path=os.path.join(BASE,arq)
    r=subprocess.run([CLI,'drive','+upload',path,'--parent',FOLDER],capture_output=True,text=True)
    try:
        out=json.loads(r.stdout)
        fid=out['id']
    except Exception:
        falhas.append((arq,r.returncode,r.stdout[:500],r.stderr[:500]))
        print(i,arq,'FALHA',r.returncode,r.stdout[:200],r.stderr[:200],flush=True)
        continue
    mod['drive_file_id']=fid
    json.dump(m,open(MANIFEST,'w'),ensure_ascii=False,indent=2)
    print(i,arq,'ok',flush=True)
print('FALHAS',json.dumps(falhas,ensure_ascii=False))
print('com_id',sum(1 for x in m['modulos'] if x.get('drive_file_id')),'/',len(m['modulos']))
