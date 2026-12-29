# App de Bíblia — banco de dados

Projeto do Pablo (28/12/2026), estilo YouVersion, conversa própria no Muse.

## Regras do projeto

- **Devocional nunca é criado por IA** — "IA não tem alma" (Pablo, 28/12/2026).
  Devocionais virão de fonte humana real, ainda a escolher, com autor e fonte.
- Só entra texto bíblico com licença verificada: domínio público ou licença
  livre (Creative Commons), sempre com créditos guardados no banco.
- Estudo no original: hebraico (AT) e grego (NT) palavra por palavra, com
  classe gramatical (artigo, verbo etc.); clicar na palavra mostra etimologia
  e significados. A tela disso será desenhada depois, com o Pablo.

## O que tem no `biblia.db` (SQLite)

- `traducoes` — cada tradução com sigla, nome, ano, escopo, licença, créditos
  obrigatórios, fonte, hash do arquivo-fonte e observações.
- `livros` — livros de cada tradução (ordem, código USFM, nome, abreviação,
  testamento, cânon: protestante/deuterocanônico).
- `versiculos` — texto versículo a versículo.
- `versiculos_fts` — busca de texto completo (FTS5, ignora acentos).
- `titulos` — títulos de seção das fontes (na TfTP incluem os "TEMA:",
  que são ajuda de estudo, não texto bíblico).
- `notas` — notas de rodapé das fontes.
- `traducoes_nao_incluidas` — traduções conhecidas que NÃO entraram e o porquê.

## Traduções em português incluídas (28/12/2026)

| Sigla | Tradução | Escopo | Licença |
|---|---|---|---|
| BLIVRE | Bíblia Livre (2018) | 66 livros | CC BY 3.0 BR |
| ONBV | Biblica® Open Nova Bíblia Viva (2007) | 66 livros | CC BY-SA 4.0 |
| ARC1911 | Almeida Revista e Corrigida, Lisboa 1911 | 66 livros | Domínio público |
| BPM | Bíblia Portuguesa Mundial (eBible, rascunho em revisão) | 81 livros c/ deuterocanônicos | Domínio público |
| BDL | Bíblia Desbloqueada Literal (2022) | 66 livros | CC BY-SA 4.0 |
| BLT | Bíblia Livre Para Todos (2022) | Novo Testamento | CC BY-SA 4.0 |
| TfTP | Tradução para Tradutores (2018) | Novo Testamento | CC BY-SA 4.0 |

Fontes USFX em `fontes/`, vindas do repositório
[seven1m/open-bibles](https://github.com/seven1m/open-bibles)
(só traduções de domínio público/licença livre), conferidas contra
eBible.org e os avisos de licença de cada tradução.

Versículos vazios em algumas traduções (ex.: Mateus 17:21 na BDL/BLT) são
versículos que não constam nos manuscritos mais antigos usados por aquela
tradução — o número existe, o texto não. Não é erro de importação.

## Não incluídas (direitos autorais)

NVI, ARA, ARC atual, ACF, NAA, NTLH, NVT e outras modernas pertencem às
editoras/sociedades bíblicas; carregar o texto completo num app exige licença
delas. Detalhe na tabela `traducoes_nao_incluidas`. Se um dia o Pablo quiser
uma delas, o caminho é pedir autorização à editora.

## Texto original para estudo (hebraico/grego palavra por palavra)

Tabelas: `palavras_originais`, `palavra_segmentos` (prefixos/sufixos do
hebraico separados), `lexico` e `fontes_originais`.

- **AT**: 283.733 palavras em hebraico/aramaico (TAHOT/STEPBible, CC BY 4.0,
  Códice de Leningrado), cada uma com forma, transliteração, gloss em inglês
  no contexto, Strong estendido, lemma e morfologia já decodificada em
  português (classe: artigo, verbo, substantivo...; tronco/tempo, pessoa,
  gênero, número, estado).
- **NT**: 141.719 palavras em grego (TAGNT/STEPBible, CC BY 4.0);
  137.590 estão no texto NA28 (`no_texto_principal=1`) e o resto são
  variantes de outras edições (TR, Bizantino etc.), marcadas em `edicoes` —
  dá pra mostrar, por exemplo, as palavras que só o Textus Receptus tem.
  Gloss em inglês e espanhol por contexto.
- **Léxico**: 24.597 verbetes com lemma, transliteração, gloss, significado
  (grego: Abbott-Smith) e **etimologia/derivação + definição do Strong**
  (domínio público, edição Open Scriptures). O campo de definições hebraicas
  do Abridged BDB não foi importado: o próprio arquivo pede permissão do
  Online Bible antes de usar em projeto.
- **Gloss em português** (`importar_gloss_pt.py`, 28/12/2026): no cartão de
  cada palavra, `gloss_pt` é **contextual** (sentido daquele versículo, com
  prefixos/sufixos: "e no ano", "de Ciro", "rei", "espírito" em Esdras 1:1),
  das glosas do projeto **Bíblia Interlinear** (josafams, CC BY-SA 4.0),
  casadas por posição conferindo o Strong. Ressalva da fonte: alinhamento
  automático com a Bíblia Livre, ainda sem revisão humana completa.
  Cobertura: AT 282.780/283.733 e NT 140.023/141.719 palavras com gloss;
  `gloss_pt_fonte` registra a origem de cada uma (interlinear-posicao,
  interlinear-strong, ubs-contexto/sentido-en/verbete, gramatical).
- **Léxico em português** (clique na palavra): `lexico.gloss_pt` +
  `significado_pt` com todos os sentidos **humanos** da **UBS Dictionary of
  Biblical Hebrew** em português (© United Bible Societies, CC BY-SA 4.0)
  no hebraico, e glosas contextuais frequentes do Interlinear no grego.
- **Léxico completo com marcador de fonte** (`importar_lexico_completo.py`,
  28/12/2026): decisão do Pablo — "tem que ficar completo"; sentidos de IA
  entram **marcados e separados** dos humanos (devocional continua proibido
  por IA; isto é só léxico). Tabela `lexico_sentidos_pt`, uma linha por
  sentido, cada uma com `fonte_id`, `origem`, `marcador_pt` (texto pronto
  p/ tela) e `prioridade` de exibição:
  1. **Door43 translationWords PT** (CC BY-SA 4.0, humano conferido nível 3)
     em `termos_biblicos_pt` (1.019 artigos), marcados
     `humano_conferido`. Atenção: os artigos PT não trazem código Strong
     (o original inglês traz); a ligação artigo↔Strong ainda não foi feita.
  2. **UBS hebraico PT**: todos os sentidos — `AIGenerated=False` =
     `humano`, `AIGenerated=True` = `ia_sem_revisao` (ex.: מֶלֶךְ "rei;
     soberano" marcado IA, ao lado de "Meleque" humano; רוּחַ "espírito"
     marcado IA).
  3. **UBS grego PT**: arquivo sem marcação AIGenerated e sem declaração de
     revisão (README da UBS não lista português; issue aberta em
     26/12/2026) — todos marcados `revisao_nao_confirmada`.
  4. **Léxico da Bíblia Interlinear** (IA declarada, sem revisão): só como
     complemento onde o Strong não tem sentido PT da UBS, marcado
     `ia_sem_revisao`.
  Na tela: mostrar humanos primeiro; sentidos `ia_sem_revisao` e
  `revisao_nao_confirmada` sempre com o marcador visível, nunca misturados
  sem identificação. Créditos completos em `fontes_originais`.

O banco de trabalho tem ~249 MB com tudo (7 traduções + original + léxico +
busca). Para o app no celular, a implantação vai gerar módulos enxutos
(ex.: uma tradução + original baixável), decisão para a fase da tela.

## Como reimportar

```bash
python3 importar.py           # recria biblia.db a partir de fontes/*.usfx.xml
python3 importar_original.py  # soma hebraico/grego + léxico ao biblia.db
python3 importar_mais.py      # soma as 16 versões adicionais
python3 importar_gloss_pt.py  # gloss contextual PT + léxico PT (UBS/Interlinear)
python3 importar_lexico_completo.py  # léxico completo c/ marcador por sentido + termos Door43
```

## Módulos no Google Drive (28/12/2026)

Pasta **"App de Bíblia — Módulos"** no Drive do Pablo, compartilhada
por link só leitura com aprovação dele em 28/12/2026 (listagem pública
conferida sem login; link não deve aparecer na tela do app). Dentro: 9 módulos `.db.gz` gerados por
`gerar_modulos.py` — 7 traduções (1,4–6,3 MB cada), original grego
(9,8 MB), original hebraico (29,9 MB) — mais `manifest.json`
(catálogo com licença, créditos, tamanho, sha256 e ID de cada arquivo
no Drive) e `LEIA-ME.txt`. Total ~70,5 MB. A pessoa/app baixa só o
módulo que decidir.

## Mais versões (28/12/2026, pedido do Pablo)

Banco agora com **23 traduções** e **25 módulos** no Drive (~153,5 MB no
total, baixa só o que decidir). Novas, licença conferida na fonte
(`importar_mais.py`):

- **PT: NVA** — Nova Bíblia de Acesso Livre, 66 livros, CC BY-SA
  (Door43 via Projeto Euaggelion/biblia.publica). Fonte registra alguns
  versículos omitidos/duplicados; conferir antes de virar padrão.
- **ES:** Reina-Valera 1909 (DP), Open Nueva Biblia Viva (CC BY-SA,
  versículos juntados na fonte), Versión Biblia Libre (CC BY-SA).
- **EN:** KJV, WEB (+deuterocanônicos), BSB, ASV, YLT (DP) e Free Bible
  Version (CC BY-SA).
- **Clássicas:** Septuaginta grega (AT+deuterocanônicos, DP), SBLGNT
  (NT grego, CC BY), Vulgata Clementina latina (73 livros, DP).
- **DE/FR/IT:** Luther 1912, Louis Segond 1910, Riveduta 1927 (DP).

Quase lá, com data: **Tradução Brasileira 1917** cai em domínio público
em **01/01/2027** (último tradutor, Tucker, morreu em 1956; a edição
SBB 2010 continua protegida) e **Matos Soares** em **01/01/2028**
(morreu em 1957) — repositórios que já liberam são adiantados.
**Figueiredo 1821** e **Almeida original 1819** são domínio público,
mas hoje só há OCR de site sem fonte estruturada conferida.

## Cânon: 66 livros (28/12/2026)

Pablo é evangélico e crê nos **66 livros** (39 AT + 27 NT). O app usa
esse cânon como padrão: lista de livros, planos e busca principal só
com os 66. Módulos que trazem deuterocanônicos (BPM, WEB, LXX,
Vulgata) ficam marcados no manifest (`fora_do_canon_padrao`) e fora da
lista principal; manter ou tirar da pasta é decisão dele.
Decisão de 28/12/2026: pode deixar os deuterocanônicos **a fim de
estudo**, marcados e fora da lista principal; como apresentar isso na
tela ele ainda não sabe — decidir com ele ao desenhar o app.

## Estudos — Bob Utley em português (28/12/2026)

17 volumes da série "Você Pode Entender a Bíblia" (Dr. Bob Utley / Bible
Lessons International, freebiblecommentary.org), aprovados pelo Pablo.
Licença da série: distribuição gratuita com crédito ao autor e referência
ao site; marcador "Fonte humana — Bob Utley". PDFs em
`fontes/estudos-drive/utley-pt/` (11 da pasta do Pablo + 6 do site oficial;
inventário em `fontes/estudos-drive/INVENTARIO.md`).

`importar_utley.py` (idempotente) cria `estudos`, `estudos_secoes` e
`estudos_secoes_fts` no `biblia.db`: comentário por livro/capítulo/faixa de
versículos, introdução, contexto do capítulo e tópicos especiais; volumes
gerais (Pesquisas AT/NT, Tópicos do NT, Seminário) por página. Os blocos
citados NASB/ARA/ARC/ACF NÃO são republicados — só o comentário, ligado à
referência; o versículo o app mostra na BLIVRE/ONBV.

Módulos ramificados em `modulos-estudos/` (27 ramos `.db.gz` +
`manifest.json` com tamanho/SHA-256/licença/créditos): um por livro
(Salmos dividido pelos 5 Livros dos Salmos) e um por volume geral.
Ainda NÃO subidos ao Drive nem ligados no app.

Limitações da edição PT: alguns volumes são parciais — Gênesis só caps.
1–6, Josué só cap. 1, Apocalipse só caps. 1–11; João 1 e 2–3 João sem
marcador de faixa (ficam como contexto do capítulo). Tradução antiga, com
erros ocasionais; tabelas de divisão de parágrafos viram texto corrido.

## Material livre — lote 1 (28/12/2026)

Aprovado pelo Pablo: 1) referências cruzadas OpenBible.info (CC BY);
2) notas/perguntas Door43 pt-br_tn/tq (CC BY-SA 4.0); 3) Histórias
Bíblicas Livres (texto CC BY-SA 4.0, ilustrações Sweet CC BY-SA 3.0);
4) "Deus e a Família", de Martin Weingaertner / Aliança Cristã
Evangélica Brasileira (2016) — livre distribuição pela internet,
reprodução parcial ou total permitida com citação da fonte; marcador
"Fonte humana — Martin Weingaertner / Aliança Cristã Evangélica
Brasileira". Introdução + 15 lições em `estudos_tema`
(`importar_deus_familia.py`, idempotente; PDF oficial e evidência de
licença em `fontes/material-temas/lote1/deus-e-familia/`). Os blocos de
passagem citada no roteiro (NVI) NÃO são republicados: viram
"[Leia na Bíblia: <referência>]" para leitura nas traduções livres;
citações curtas dentro do texto do estudo foram mantidas.
Módulos em `modulos-estudos/` (`manifest.json`/`manifest-lote1.json`).
Ainda NÃO subidos ao Drive nem ligados no app.

## Mapas, rotas e linha do tempo (28/12/2026)

Importado por `importar_mapas.py` (idempotente; evidências de licença em
`fontes/mapas/LICENCAS.md`):

- `lugares` (1.342) + `lugar_identificacoes` (4.314) +
  `lugar_versiculos` (8.742 ligações lugar↔versículo nos 66 livros):
  OpenBible.info Bible Geocoding, CC BY 4.0 (geometria OSM sob ODbL).
  Confiança 0–1000 por identificação; 592 lugares marcados
  `incerto=1`, 7 sem coordenada — incerteza declarada, nunca certeza.
- Nome atual em português, país atual e população atual **com ano**
  (só 65 lugares têm população datada) via Wikidata, CC0; 377 lugares
  com nome em português. País é o registro atual do Wikidata (com
  fonte), inclusive em área disputada.
- `lugar_nomes` (1.508 formas): STEPBible TIPNR, CC BY 4.0, **só dado
  estrutural** (original, Strong, área geográfica em 588 lugares).
  As descrições do TIPNR foram criadas por IA segundo a própria fonte
  e foram descartadas. O campo "povo da época" da fonte é quase vazio
  (1 lugar) — demografia antiga é lacuna declarada, sem número inventado.
- `rotas` (11) + `rota_paradas` (123) + `rota_segmentos` (67): Abraão,
  Êxodo, conquista/divisão, exílio/retorno, ministério de Jesus,
  expansão em Atos e sete igrejas como curadoria de referências
  (reconstrução declarada); as 3 viagens de Paulo + Roma do
  Theographic (CC BY-SA 4.0), com segmentos desenhados.
- `eventos_linha_tempo` (501): Theographic, CC BY-SA 4.0, títulos em
  inglês e **cronologia tradicional Jones/Ussher rotulada como datas
  debatidas** (Êxodo 1491 a.C., crucificação 30 d.C.).
- Módulo baixável `modulos-estudos/mapas-lugares.db.gz` (0,50 MB) +
  entrada `mapas` no `manifest.json`/`manifest-mapas.json`.
  Ainda NÃO subido ao Drive nem ligado no app.

## Estudos ilustrados — temas com imagens (28/12/2026)

Piloto da Armadura de Efésios aprovado pelo Pablo e fórmula replicada
nos temas 2–5. Importado por `importar_estudos_ilustrados.py`
(idempotente, rodou 2× com o mesmo resultado; backup
`biblia-antes-estudos-ilustrados.db`):

- Tabelas `estudos_ilustrados` (5 temas), `estudos_ilustrados_partes`
  (69 partes ligadas a livro/capítulo/faixa de versículos) e
  `estudos_ilustrados_imagens` (68 imagens com autor/licença/página do
  Commons/sha256 e o blob da imagem).
- Temas: Armadura de Deus (8 partes, 7 imagens), Tabernáculo e móveis
  (11, 12), Vestes do sumo sacerdote (10, 12), Parábolas de Jesus
  (20, 17), Milagres de Jesus (20, 20).
- Fórmula: texto BLIVRE (CC BY 3.0 BR) + notas/verbetes Door43 pt-br
  (CC BY-SA 4.0, humano nomeado) + referências cruzadas OpenBible.info
  (CC BY) + Utley PT onde cobre + imagens livres conferidas item a
  item (Sweet Publishing CC BY-SA 3.0 originais do Commons, Gustave
  Doré e gravuras antigas em domínio público, objetos reais de museu
  CC BY/CC BY-SA/CC0). Nada de texto ou imagem de IA — um candidato
  com autor "ChatGPT" foi detectado e descartado no tabernáculo.
- Fontes de cada tema em `fontes/estudos-imagens/<tema>/`
  (ESTUDO.md, dados.json, imagens-manifesto.json, imagens/).
- Módulos ramificados em `modulos-estudos/ilustrado-<tema>.db.gz`
  (texto + imagens no mesmo arquivo, 1,63–2,90 MB cada, 11,74 MB no
  total) + entrada `estudos_ilustrados` no `manifest.json`.
  Ainda NÃO subidos ao Drive nem ligados no app.
- Lacunas declaradas: 4 partes sem imagem (Oração em Ef 6:18; rede,
  dez virgens e talentos nas parábolas — sem cena Sweet/Doré livre);
  5 imagens de parábolas são só relacionadas (declarado na legenda);
  notas Door43 só cobrem o NT (tabernáculo/vestes usam verbetes +
  Utley); Urim/Tumim sem forma descrita em Êxodo (imagem esquemática).

## Devocionais (29/12/2026)

- Tabela `devocionais` (`importar_devocionais.py`, idempotente): Spurgeon
  *Morning and Evening* (732 leituras datadas manhã/noite, domínio público
  CCEL) + *Daily Light* família Bagster (732 leituras de versículos
  encadeados, domínio público CCEL; referências em `referencias_json`,
  exibição na BLIVRE/ONBV).
- Tradução por IA de obra humana entra marcada ("Tradução por IA — sem
  revisão humana"); devocional criado por IA continua proibido. Amostra
  semana "Deus cuida" aprovada pelo Pablo em 29/12/2026 ("pode traduzir");
  **732/732 leituras do Spurgeon traduzidas** (`traduzir_spurgeon.py`,
  lotes em `fontes/devocionais/traducao/`).
- Módulo autossuficiente `modulos-estudos/devocionais.db.gz` (2,93 MB,
  schema v2): índices por data/período, referência, autor/obra, semana
  temática + FTS5 sem acento; abre sozinho no APK offline. Subido ao
  Drive (subpasta Estudos), `drive_file_id` no `manifest.json` e
  `manifest-estudos.json` atualizado mantendo o id.
- Mais fontes e licenças: `fontes/devocionais/MAIS-FONTES.md`.
