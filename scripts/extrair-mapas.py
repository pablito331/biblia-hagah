import sqlite3, json, gzip, collections

db = sqlite3.connect('file:/home/hatch/workspace/app-biblia/biblia.db?mode=ro', uri=True)
db.row_factory = sqlite3.Row
cols = [r[1] for r in db.execute("pragma table_info('livros')")]
if 'ordem' in cols:
    ordem = {r['codigo']: r['ordem'] for r in db.execute('select codigo, ordem from livros')}
else:
    ordem = {r[0]: i for i, r in enumerate(db.execute('select codigo from livros'))}

lugares = []
por_id = {}
for r in db.execute('select * from lugares'):
    row = [r['id'], r['nome_en'], r['nome_pt'], json.loads(r['tipos'] or '[]'),
           r['latitude'], r['longitude'], r['nome_atual_en'], r['nome_atual_pt'],
           r['pais_pt'], r['confianca_rotulo'], r['incerto'], r['populacao_atual'],
           r['populacao_ano'], r['total_versiculos'], r['marcador'], r['url_fonte']]
    lugares.append(row)
    por_id[r['id']] = row

por_versiculo = collections.defaultdict(list)
vers_do_lugar = collections.defaultdict(set)
for lv in db.execute('select lugar_id, livro, capitulo, versiculo from lugar_versiculos'):
    if lv['lugar_id'] not in por_id:
        continue
    chave = f"{lv['livro']}:{lv['capitulo']}:{lv['versiculo']}"
    if lv['lugar_id'] not in por_versiculo[chave]:
        por_versiculo[chave].append(lv['lugar_id'])
    vers_do_lugar[lv['lugar_id']].add((lv['livro'], lv['capitulo'], lv['versiculo']))
for ids in por_versiculo.values():
    ids.sort(key=lambda i: (por_id[i][10], -por_id[i][13]))
vers_do_lugar = {k: sorted([list(v) for v in vs], key=lambda v: (ordem.get(v[0], 99), v[1], v[2]))
                 for k, vs in vers_do_lugar.items()}

rotas = []
for r in db.execute('select * from rotas'):
    paradas = []
    for p in db.execute('select * from rota_paradas where rota_id=? order by ordem', (r['id'],)):
        nome = p['nome_pt']
        # Rotas curadas já trazem o nome bíblico em português; nas do
        # Theographic (inglês), usa o nome em português do lugar, se houver.
        if r['fonte_id'] == 'theographic' and p['lugar_id'] and p['lugar_id'] in por_id and por_id[p['lugar_id']][2]:
            nome = por_id[p['lugar_id']][2]
        paradas.append([p['ordem'], nome, p['lugar_id'], p['latitude'], p['longitude'],
                        p['livro'], p['capitulo'], p['versiculo']])
    rotas.append({'id': r['id'], 'nome': r['nome_pt'], 'descricao': r['descricao_pt'],
                  'marcador': r['marcador'], 'nota': r['nota_incerteza'], 'paradas': paradas})

OSIS = {'Gen': 'GEN', 'Exod': 'EXO', 'Lev': 'LEV', 'Num': 'NUM', 'Deut': 'DEU', 'Josh': 'JOS',
        'Judg': 'JDG', 'Ruth': 'RUT', '1Sam': '1SA', '2Sam': '2SA', '1Kgs': '1KI', '2Kgs': '2KI',
        '1Chr': '1CH', '2Chr': '2CH', 'Ezra': 'EZR', 'Neh': 'NEH', 'Esth': 'EST', 'Job': 'JOB',
        'Ps': 'PSA', 'Prov': 'PRO', 'Eccl': 'ECC', 'Song': 'SNG', 'Isa': 'ISA', 'Jer': 'JER',
        'Lam': 'LAM', 'Ezek': 'EZK', 'Dan': 'DAN', 'Hos': 'HOS', 'Joel': 'JOL', 'Amos': 'AMO',
        'Obad': 'OBA', 'Jonah': 'JON', 'Mic': 'MIC', 'Nah': 'NAM', 'Hab': 'HAB', 'Zeph': 'ZEP',
        'Hag': 'HAG', 'Zech': 'ZEC', 'Mal': 'MAL', 'Matt': 'MAT', 'Mark': 'MRK', 'Luke': 'LUK',
        'John': 'JHN', 'Acts': 'ACT', 'Rom': 'ROM', '1Cor': '1CO', '2Cor': '2CO', 'Gal': 'GAL',
        'Eph': 'EPH', 'Phil': 'PHP', 'Col': 'COL', '1Thess': '1TH', '2Thess': '2TH', '1Tim': '1TI',
        '2Tim': '2TI', 'Titus': 'TIT', 'Phlm': 'PHM', 'Heb': 'HEB', 'Jas': 'JAS', '1Pet': '1PE',
        '2Pet': '2PE', '1John': '1JN', '2John': '2JN', '3John': '3JN', 'Jude': 'JUD', 'Rev': 'REV'}
eventos = []
for e in db.execute('select * from eventos_linha_tempo order by ano_inicio, id'):
    refs = []
    for ref in json.loads(e['versiculos_json'] or '[]'):
        partes = ref.split('.')
        assert partes[0] in OSIS, ref
        refs.append([OSIS[partes[0]], int(partes[1]), int(partes[2])])
    eventos.append([e['id'], e['titulo_en'], e['ano_rotulo'], e['duracao'], e['parte_de'],
                    e['notas_en'], refs[:3], len(refs), e['cronologia'], e['marcador']])

dados = {'lugares': lugares, 'porVersiculo': dict(por_versiculo),
         'versiculosDoLugar': vers_do_lugar, 'rotas': rotas, 'eventos': eventos}
raw = json.dumps(dados, ensure_ascii=False, separators=(',', ':')).encode()
comp = gzip.compress(raw, 9)
out = '/home/hatch/workspace/ts-spaces/app-de-biblia/server/data/estudos/mapas.json.gz'
with open(out, 'wb') as f:
    f.write(comp)
print('lugares', len(lugares), 'versiculos c/ lugar', len(por_versiculo),
      'rotas', len(rotas), 'paradas', sum(len(r['paradas']) for r in rotas),
      'eventos', len(eventos), 'raw KB', len(raw) // 1024, 'gz KB', len(comp) // 1024)
print('LUK 2:4 ->', [por_id[i][2] or por_id[i][1] for i in por_versiculo['LUK:2:4']])
print('Jerusalem versiculos', len(vers_do_lugar['a15257a']))
