# Bíblia Hagah — Estrutura

Nome escolhido pelo Pablo em 28/12/2026: **Bíblia Hagah** — *hagah*
(הגה), meditar/ruminar a Palavra (Js 1:8; Sl 1:2). Ícone: livro
aberto bem feito, nada simplista. Estilo YouVersion; Space piloto
montado para testar em 28/12/2026. ✅ = decidido por ele · ⏳ = falta
decidir

## Regras que não mudam ✅

1. **Devocional nunca é criado por IA** — "IA não tem alma". Fonte
   humana definida em 28/12/2026: **pastores postam devocionais para
   os membros da sua congregação** e haverá um **devocional geral**
   que a equipe do app vai trabalhar; autor sempre identificado. Na
   tela, enquanto não entra, só "Em breve." — sem explicar a regra.
2. **Cânon de 66 livros** (39 AT + 27 NT) — Pablo é evangélico. Lista de
   livros, planos e busca principal só com os 66. Deuterocanônicos ficam
   nos módulos **a fim de estudo**, mas **não mostrar na tela por
   enquanto** ✅ (decisão do Pablo em 28/12/2026).
3. **Só texto com licença verificada** (domínio público ou Creative
   Commons), com créditos dentro do app. NVI/ARA/ARC atual/ACF/NAA/NTLH/NVT
   só com licença das editoras.
4. **A pessoa baixa só o que decidir**: módulos separados no Drive
   (pasta "App de Bíblia — Módulos", link só leitura, link **não aparece
   na tela** do app). Catálogo em `manifest.json`.
5. Controle sem surpresa: nada baixa, sincroniza ou compartilha sozinho;
   dúvida vira decisão do Pablo.
6. **Original com contexto** (Pablo, 28/12/2026): no texto, cada
   palavra mostra o significado **contextual** em português (o sentido
   daquele versículo; ex.: רוּחַ em Ed 1:1 = "espírito", não "palavras
   vazias"; מֶלֶךְ = "rei", não transliteração). Ao clicar na palavra,
   mostra **tudo** que ela significa: todos os sentidos, etimologia,
   lemma, Strong e morfologia. **Léxico tem que ficar completo**
   (Pablo, 28/12/2026): sentido traduzido/escrito por IA pode entrar
   no léxico **com marcador de fonte visível** (humano × IA sem
   revisão), nunca disfarçado de humano. Devocional por IA continua
   proibido.
7. **Cânon dos estudos: depois a gente faz** (Pablo, 28/12/2026) —
   curadoria de quais estudos ficam e quais saem do app, decisão dele
   depois de ver o material importado. Cânon bíblico padrão: 66 livros.
8. **Mapas nos estudos** (Pablo reforçou em 28/12/2026): ver no mapa
   a partir do versículo, rotas principais, linha do tempo e
   demografia com fonte — não esquecer na aba Estudo.
9. **Nada de mock nem explicação na tela** (Pablo, 28/12/2026): o que
   ainda não funciona some ou fica só "Em breve." seco — sem texto
   explicando o futuro ("aqui vai ser o versículo da YouVersion" etc.)
   e sem dado de exemplo disfarçado. Tela de app de verdade, limpa.

## O que já existe ✅

- Banco de trabalho `biblia.db`: **23 traduções** (8 PT, 3 ES, 6 EN,
  LXX, SBLGNT, Vulgata, DE/FR/IT), busca sem acento, títulos e notas.
- **Original palavra por palavra**: AT hebraico/aramaico (283.733 palavras)
  e NT grego (141.719, variantes por edição marcadas), com classe
  gramatical e morfologia em português, Strong, lemma e léxico com
  etimologia (24.597 verbetes).
- **25 módulos** `.db.gz` no Drive (~153,5 MB no total; tradução ~5 MB,
  grego original 9,8 MB, hebraico 29,9 MB).
- Lembrete em **01/01/2027**: Tradução Brasileira 1917 entra em domínio
  público; propor somar aos módulos (fonte do texto de 1917, não a
  revisão SBB 2010).

## Telas propostas (abas fixas embaixo)

**Perfil fora das abas** ✅ (28/12/2026): avatar/botão de perfil no
canto superior direito, fora da barra de abas. **5 abas embaixo** ✅:
**Início · Bíblia · Planos · Estudo · Comunidade**. Busca dentro da
aba Bíblia (e atalho na Home ⏳).

### 1. Início (Home)
- Continuar de onde parou (última leitura, um toque).
- **Sequência de dias** ✅ (28/12/2026): dias consecutivos que a pessoa
  entrou/leu, estilo YouVersion, com calendário da semana. Sem culpa:
  quebrou a sequência, recomeça sem punição nem aviso surpresa.
- **Medalhas** ✅ (28/12/2026): conquistas por leitura, planos, livros
  concluídos, sequência etc. **Medalhas de leitura e também de
  comunidade/clube** ✅ (28/12/2026): dias de leitura, livro/plano
  terminado, primeira anotação/imagem compartilhada, clube criado,
  semanas de clube cumpridas, convite aceito etc. (lista final a
  aprovar; sem ranking público nem competição).
- **Versículo do dia** ✅ (28/12/2026) — a YouVersion Platform tem
  calendário próprio de versículo do dia (endpoint
  `/v1/verse-of-the-days`, ano inteiro ou dia específico, com arte no
  idioma pedido); **decisão do Pablo (28/12/2026): usar o versículo
  do dia da YouVersion** ✅. Nunca gerado por IA.
- Plano de leitura em andamento, com progresso visível.
- Devocional do dia — só quando houver fonte humana ⏳.
- Destaques da comunidade ⏳: versículos/imagens/anotações públicas das
  conexões, sem virar rede social barulhenta.
- **Versículo do dia com curtidas e comentários** ✅ (28/12/2026):
  interação limitada estilo feed — curtir e comentar no versículo do
  dia, aparecendo na aba Comunidade; comentário mostra foto de perfil,
  nome, cidade e igreja de quem comentou (a pessoa é avisada disso
  antes de comentar). Sem mensagem privada.

### 2. Bíblia (leitura)
- Livro → capítulo → texto corrido, versículo numerado.
- Trocar de tradução sem sair do trecho.
- **Tradução padrão: NVI** ✅ (28/12/2026), via YouVersion Platform.
  Pablo queria a Bíblia toda em cache; a licença **não permite** baixar
  a NVI inteira nem guardar cópia permanente (cache só pelo prazo do
  `Cache-Control`; api.bible exige renovar em até 30 dias). Desenho:
  NVI online com cache dos capítulos lidos dentro dos termos + uma
  **BLIVRE** baixada como módulo offline de reserva ✅ (28/12/2026;
  Pablo comparou João 3:16, Salmo 23:1 etc. e escolheu o som de
  Almeida clássica),
  pra nunca ficar sem Bíblia sem internet.
- **Bonito e personalizável pra várias idades e gostos** ✅
  (28/12/2026): temas/cores, tema escuro/claro (conferir nos dois),
  **tamanho da letra** com ajuste fino e letra bem grande pra quem
  precisa, espaçamento, fonte de leitura confortável. Perfis simples
  a desenhar ⏳ (ex.: letra grande/idosos, jovem, estudo) sem travar
  ninguém num perfil.
- **Modo de leitura em áudio** ✅ (28/12/2026): o app lê o trecho em
  voz alta, acompanhando o versículo na tela, com pausa/velocidade.
  Voz do aparelho nas traduções livres; na NVI, conferir os termos
  (áudio licenciado/streaming × voz do aparelho) antes de ligar ⏳.
- Tocar num versículo: marcar (cor), favoritar, anotar, copiar,
  compartilhar como texto e **criar imagem do versículo** ✅
  (28/12/2026), com modelos bonitos e personalizáveis.
- Quando o trecho citar um lugar, opção **ver no mapa** ✅ (ideia do
  Pablo em 28/12/2026), sem sair da leitura: nome bíblico, nome atual,
  país/região de hoje e outros versículos que citam o mesmo lugar.
- **Comparar traduções lado a lado** no mesmo trecho ✅ (28/12/2026):
  versículo a versículo nas traduções baixadas/licenciadas; versículo
  ausente numa tradução aparece declarado, nunca inventado.
- Versículo que não consta numa tradução: dizer isso, nunca inventar texto.

### 3. Busca
- Por palavra/frase, sem acento, na tradução atual ou em todas as baixadas.
- Por referência ("Jo 3:16", "salmos 23") com reconhecimento rápido.
- Resultados só nos 66 livros na busca principal ✅.

### 4. Estudo (original)
- Trecho no hebraico/grego, palavra por palavra, cada palavra com a
  classe gramatical marcada (artigo, verbo, substantivo...) ✅.
- Clicar na palavra: botão/tela com **etimologia e significados** ✅,
  lemma, Strong, morfologia completa, outras ocorrências ⏳.
- Gloss palavra por palavra hoje em inglês (grego também espanhol);
  **gloss em português**: Pablo mandou procurar mais fonte livre
  (28/12/2026). Achado: **UBS Dictionary of Biblical Hebrew em
  português** (United Bible Societies, CC BY-SA 4.0, via Aquifer) cobre
  o hebraico com definições/glosas humanas; para o grego a UBS ainda
  não tem dicionário em português. Projeto **Bíblia Interlinear**
  (josafams, CC BY-SA 4.0) tem glosas em português dos 66 livros, mas
  por alinhamento automático com a Bíblia Livre e léxico ainda sem
  revisão humana — usar só com essa ressalva declarada, se ele aprovar.
  Fontes em português geradas por IA sem revisão (ex.: Homilia,
  Concordância) ficam fora. Nenhum significado gerado por IA sem ele
  mandar. **Decisão do Pablo (28/12/2026): hebraico com UBS português,
  grego com a Bíblia Interlinear declarando a ressalva na tela** ✅.
- Deuterocanônicos (BPM, WEB, LXX, Vulgata): **não mostrar por
  enquanto** ✅ (28/12/2026); módulos ficam guardados pra estudo
  futuro.

### 4.1 Mapas, rotas e linha do tempo ✅ ideia do Pablo (28/12/2026)

Ao ler, quando for oportuno, o versículo/trecho abre:

- **Mapa do lugar citado**: localização provável, nome atual, país e
  região de hoje, distância de lugares conhecidos do trecho e outros
  versículos do mesmo lugar. Identificação incerta aparece como
  incerta — nunca como certeza.
- **Rotas**: jornadas ligadas ao trecho desenhadas no mapa, parando em
  cada ponto e ligando cada parada ao versículo. Pablo decidiu em
  28/12/2026: **todas as rotas principais** ✅. Lista candidata (a
  aprovar com ele): caminho de Abraão; Êxodo e peregrinação no deserto;
  conquista e divisão da terra; exílio e retorno; ministério de Jesus
  (Galileia, Judeia e última semana em Jerusalém); as três viagens de
  Paulo e a viagem a Roma; expansão da igreja em Atos; as sete igrejas
  do Apocalipse. Rota é reconstrução a partir do texto e das
  identificações dos lugares, não GPS da época; onde o caminho exato é
  debatido, dizer isso.
- **Linha do tempo**: onde o trecho se encaixa (patriarcas, Êxodo,
  reis, exílio, Jesus, igreja primitiva...), com os acontecimentos e
  pessoas do período. Datas antigas debatidas entram como faixa/
  aproximação com fonte, nunca como ano exato inventado.
- **Demografia do lugar** ✅ (decisão do Pablo em 28/12/2026): povo que
  vivia ali na época bíblica **+ nome atual e população atual**. Número
  de habitantes só com fonte e ano identificados (candidatas: GeoNames
  CC BY e Wikidata CC0, a conferir na importação); sem fonte, não
  mostrar número. Lugar hoje desabitado/ruína diz isso, sem inventar
  população.

Fontes candidatas já achadas (licença a conferir na importação, créditos
no app): OpenBible.info Bible Geocoding (lugares, coordenadas,
identificação moderna, nível de confiança e versículos — CC BY 4.0,
com alguns pontos vindos do OpenStreetMap sob ODbL) e STEPBible TIPNR
(nomes próprios/lugares com referências — CC BY 4.0; **descrições do
TIPNR foram adaptadas de IA segundo a própria fonte: não usar essas
descrições**, só o dado estrutural). Linha do tempo/eventos: procurar
fonte humana licenciada (ex.: Theographic Bible Metadata, CC BY-SA,
a conferir) — nada de texto de estudo gerado por IA sem o Pablo mandar.
Mapa entra como módulo baixável separado ✅ dados importados em
28/12/2026 (`importar_mapas.py`: 1.342 lugares OpenBible CC BY 4.0
com confiança/incerteza, 8.742 versículos ligados, TIPNR estrutural
sem as descrições de IA, rotas principais + viagens de Paulo,
501 eventos Theographic com cronologia tradicional rotulada,
população atual Wikidata CC0 só com ano; módulo
`mapas-lugares.db.gz` 0,50 MB). Falta subir ao Drive e ligar na
tela do Estudo ⏳.

### 5. Planos
- **Todos os planos principais** ✅ (28/12/2026): Bíblia em 1 ano,
  Bíblia em 90 dias, NT em 90 dias, Salmos em 30 dias, Provérbios em
  31 dias, Evangelhos, cronológico etc. (lista final a aprovar).
  Planos são estrutura de referências, sem texto devocional de IA.
  Conferido em 28/12/2026: a YouVersion Platform **não expõe os
  planos/estudos do app deles** para terceiros (a API tem Bíblias,
  áudio, vídeos, busca/temas, imagens, versículo do dia, notas e
  marcações — sem endpoint de planos); nossos planos são montados
  por nós como estrutura de referências.
- Progresso, dia atual, atrasou/recuperar sem culpa ⏳.
- **Clube do livro bíblico** ✅ (28/12/2026): a pessoa convida outras
  pra lerem um livro da Bíblia juntos; **toda semana comentam o que
  leram** e **decidem até onde lerão na próxima semana**. Grupo com
  meta semanal combinada, progresso de cada um visível pro grupo,
  conversa da semana ligada ao trecho lido. Quem cria o clube conduz
  (define/ajusta a meta com o grupo); lembrete semanal só pra quem
  ativar notificações. Sem mensagem privada fora do grupo.
- **Convidar pra planos e estudos juntos** ✅ (28/12/2026): o mesmo
  vale pra qualquer plano de leitura e pra estudo em grupo (trecho,
  original, mapas/linha do tempo) — convite, progresso compartilhado
  e comentários do grupo no trecho.
- **Convite aberto × particular** ✅ (28/12/2026): convite aberto
  aparece no feed da Comunidade ("Pablo começou tal plano/estudo")
  com opção de **se juntar**; convite particular aparece **só pra
  quem foi convidado**.

### 6. Comunidade ✅ ideia do Pablo (28/12/2026)

- Pessoas têm **conexões** (amigos da igreja) — **não é pra enviar
  mensagem**/conversar; é pra compartilhar fé: versículos, imagens de
  versículos criadas no app, **anotações quando a pessoa deixar
  públicas** e citações.
- Anotação nasce **privada**; pública só se a pessoa marcar, uma a uma,
  e pode voltar a privada quando quiser. Nada público por padrão.
- Citação só de fonte humana identificada (autor), nunca inventada.
- Precisa de conta/perfil só pra comunidade (ler a Bíblia continua sem
  cadastro) e de moderação simples ⏳: denunciar, bloquear, remover —
  quem modera? (Pablo/pastor?)
- **Encontrar pessoas** ✅ (28/12/2026): no perfil, a pessoa coloca
  **nome, cidade e igreja onde congrega**; quem é da **mesma igreja**
  aparece como **sugestão de conexão** pros outros. Cidade é só o nome
  da cidade, nunca localização exata/GPS. Aparecer nas sugestões: **só
  se a pessoa permitir** ✅ (28/12/2026) — desligado por padrão, ela
  liga quando quiser e desliga quando quiser.
- **Igrejas cadastradas** ✅ (28/12/2026): igreja não é texto livre —
  a pessoa **procura numa lista** e escolhe a congregação. Cada igreja
  tem seu **pastor como moderador** daquela congregação (comentários,
  membros, conteúdo). Criação de igreja nova passa por aprovação
  (evitar igreja falsa/duplicada) ⏳ quem aprova e como confirma o
  pastor.
- **Feed da comunidade** ✅ (28/12/2026): o versículo do dia entra no
  feed com curtidas e comentários (foto, nome, cidade e igreja de quem
  comentou), junto das imagens/anotações públicas das conexões.
  Interação limitada: curtir/comentar sim, mensagem privada não.
- **Vídeos** ✅ (28/12/2026): vídeos licenciados (YouVersion Platform
  tem API de vídeos) podem aparecer no feed da Comunidade; se forem
  relacionados ao versículo do dia, aparecem também na aba Início e
  no feed. Curadoria: só vídeo de fonte identificada/licenciada, nada
  aleatório.
- Moderação de comentários é obrigatória nesse desenho: denunciar,
  apagar comentário próprio, moderador remove; **pastor de cada
  congregação modera a sua igreja** ✅ (28/12/2026).
- Menores: cuidado redobrado; sem mensagem privada ajuda muito.

### 7. Perfil (canto superior direito, fora das abas ✅)
- Marcações, favoritos, anotações (privadas/públicas), histórico,
  sequência de dias e medalhas.
- **Perfil público de outra pessoa** ✅ (28/12/2026): ao clicar pra ver
  o perfil de alguém, mostra medalhas, **maior tempo contínuo no app**
  (recorde de sequência), versículos marcados, anotações públicas,
  estudos/planos e livros lidos — **só o que a pessoa permitir**,
  item a item; padrão fechado.
- Imagens de versículos criadas e compartilhadas.
- Módulos baixados: ver, baixar mais, apagar do aparelho.
- Créditos e licenças de cada tradução/fonte.
- Configurações: tradução padrão (NVI ✅), letra, tema/personalização,
  voz do áudio, **notificações só se a pessoa ativar** ✅
  (28/12/2026; desligado por padrão, nada de aviso
  surpresa — lembrete de leitura só com a pessoa ligando).

## Dados da pessoa

- **Público: igreja toda** ✅ (decisão do Pablo em 28/12/2026).
- Marcações/notas/progresso: ficam no aparelho de cada pessoa, offline
  primeiro; nota de um nunca aparece no aparelho do outro.
- **Conta opcional + sincronização/backup no Supabase grátis** ✅
  (28/12/2026): mesmo servidor da comunidade; quem loga tem
  marcações/notas/progresso guardados e restaurados ao trocar de
  aparelho; quem não quer conta usa tudo local. Ler a Bíblia nunca
  exige cadastro. Anotação privada só o dono vê. Limites do grátis:
  500 MB de banco, 1 GB de arquivos, pausa após 1 semana sem uso,
  sem backup automático (backup nosso periódico). **Módulos das
  Bíblias ficam no Drive** ✅ (28/12/2026): Supabase grátis tem só
  5 GB/mês de saída, pouco pra download em massa da igreja; Drive
  não tem esse limite e um serviço pausado não derruba o outro.
  **Anti-pausa** ✅ (28/12/2026, ideia do Pablo): rotina automática do
  Binho movimentando o Supabase pra não cair por inatividade —
  diária e leve (a doc diz que poucos pedidos por dia bastam; 1x por
  semana pode não segurar), criada quando o projeto existir.
- Distribuição: **Space primeiro pra testar** ✅ (28/12/2026); depois
  APK com ícone próprio e/ou PWA (iPhone), link de instalação simples
  pra igreja; módulos baixados por cada pessoa.
- Limites das APIs licenciadas contam: api.bible Starter = 5.000
  chamadas/mês no total do app; com a igreja toda usando, a NVI via
  YouVersion Platform tende a ser a via principal e o cache no
  aparelho vira obrigatório. Igreja de **50 a 150 pessoas** ✅
  (28/12/2026): só a leitura diária de parte dela já passaria das
  5.000 chamadas/mês do api.bible sem cache forte.

## Forma do app

- **Space no Muse primeiro pra testar** ✅ (28/12/2026); depois APK
  com ícone próprio na tela inicial e PWA para iPhone, se for o caso.
- Offline de verdade: módulo baixado funciona sem internet; a tela diz
  claramente o que está no aparelho e o que falta baixar.
- Erros em português simples; estado legível numa olhada.

## Decisões pendentes (uma de cada vez, com ele)

1. Público: **igreja toda, 50 a 150 pessoas** ✅ (28/12/2026).
2. Tradução padrão: **NVI** ✅ (28/12/2026; cache só dentro dos termos
   da licença, módulo livre offline como reserva).
3. Uso principal: devocional da manhã, culto/pregação, estudo, visitas?
4. Gloss em português: **UBS no hebraico + Interlinear no grego com
   ressalva** ✅ (28/12/2026).
5. Fonte humana de devocionais (autor/origem identificados).
   Versículo do dia: **YouVersion** ✅ (28/12/2026).
6. Tela do original: como mostrar classe gramatical e o clique na palavra.
7. Deuterocanônicos: **não mostrar por enquanto** ✅ (28/12/2026).
8. Planos: todos os principais + clube/grupo ✅. Notificações: só se
   a pessoa ativar ✅. Conta opcional + sincronização no **Supabase
   grátis** ✅.
   Áudio de leitura ✅ (termos da NVI a conferir).
10. Comunidade: perfil com nome/cidade/igreja, sugestão de quem é da
    mesma igreja, aparecer só com permissão, igrejas cadastradas em
    lista e pastor moderando a própria congregação ✅. Quem aprova
    igreja nova/pastor? Medalhas: quais?
    Personalização: quais temas/perfis de idade?
9. Mapas/rotas/linha do tempo: rotas = todas as principais ✅ e
   demografia = época bíblica + nome/população atuais com fonte/ano ✅
   (28/12/2026; lista candidata de rotas na seção 4.1, a aprovar).

## Traduções licenciadas (28/12/2026)

Pablo quer também **NVI, ARC, ARA e A21** e, como é piloto, dá tempo de
pegar a autorização. Lugar reservado no catálogo
(`aguardando_autorizacao`), **sem nenhum texto** antes da licença por
escrito. Rotas e rascunhos de pedido em `AUTORIZACOES.md`: Biblica
(NVI — provável via API, sem download), SBB (ARC/ARA —
direitos@sbb.org.br) e Vida Nova (A21). Enviar só com ok dele, e dado
pessoal só com autorização para cada uso.
