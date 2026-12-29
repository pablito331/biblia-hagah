# Drive → APK — contrato de atualização do Bíblia Hagah

Decisão do Pablo (29/12/2026): **o Drive precisa ser lido e entendido pelo APK
para receber as atualizações**, sem APK novo para conteúdo. Fluxo confirmado:

```
Painel de gerenciamento (Hagah — Gerenciamento)
        │  publica (aprova, cadastra, agenda, troca)
        ▼
Google Drive — pasta "App de Bíblia — Módulos" (link só leitura, fora da tela)
        │  catalogo-mestre.json + módulos .db.gz + JSONs dinâmicos
        ▼
App Bíblia Hagah (Space hoje, APK depois) — lê, baixa o escolhido, guarda offline
```

O painel é quem escreve; o app só lê. Ninguém edita conteúdo dentro do app da
igreja. O link da pasta **nunca aparece na tela** (ocultar não torna secreto —
limite já dito ao Pablo).

## O que o APK lê primeiro: `catalogo-mestre.json`

Um único arquivo versionado na raiz da pasta do Drive
(`drive_file_id` em `dinamico/registro-drive.json`; gerado por
`gerar_catalogo_mestre.py`, idempotente). Ele unifica os manifestos antigos
(`modulos/manifest.json` das traduções e `modulos-estudos/manifest.json` dos
estudos), que continuam no Drive para compatibilidade, mas **o APK lê o mestre**.

Campos do topo: `app`, `contrato: "catalogo-mestre"`, `versao_formato`
(formato do contrato; só muda se o APK precisar de código novo para entender),
`versao_catalogo` (sobe a cada mudança de conteúdo), `gerado_em`,
`canon_padrao` (66 livros), `regra` (devocional nunca criado por IA),
`drive` (ids internos das pastas/manifestos), `dinamico`, `modulos`,
`aguardando_autorizacao` (traduções protegidas fora do catálogo).

### Módulos (129 em 29/12/2026)

Cada módulo: `id`, `tipo`, `nome`, `arquivo`, `pasta_drive`, `versao`,
`tamanho_bytes`, `sha256`, `drive_file_id`, `licenca`, `creditos`, `marcador`
(selo de fonte), mais metadados do tipo (`sigla`, `idioma`, `livros`,
`versiculos`, `secoes`, `contagens`, `leituras`, `schema_version`…) e
`embutido_no_apk` (BLIVRE e ONBV já vêm no APK; o resto baixa sob demanda).

Tipos: `traducao` 23 · `original` 2 (hebraico/grego) · `comentario` 27
(Utley) · `notas_perguntas` 66 (Door43) · `referencias_cruzadas` 1 ·
`historias` 2 · `estudo_tema` 1 (Deus e a Família) · `estudo_ilustrado` 5 ·
`mapas` 1 (v1.1, títulos da linha do tempo em PT) · `devocionais` 1
(Spurgeon + Daily Light, schema v2, indexado por data/referência/FTS).

Módulo é `.db.gz` autossuficiente (SQLite + FTS), abre sozinho offline.
Deuterocanônicos vêm marcados `fora_do_canon_padrao: true` e ficam fora da
lista principal (decisão do Pablo: não mostrar por enquanto).

### Conteúdo dinâmico leve (JSON versionado, sem APK novo)

Quatro arquivos na raiz da pasta, referenciados em `dinamico` do catálogo com
`drive_file_id`, `versao_formato`, `versao_conteudo`, `sha256` e contagem.
Cada arquivo: `{tipo, versao_formato, versao_conteudo, atualizado_em, itens[]}`.
**Todo item tem `id`, `versao`, `atualizado_em` e audiência/igreja** quando
aplicável — é assim que o app sabe o que mudou e para quem vale.

| Arquivo | Quem publica | Itens |
|---|---|---|
| `igrejas.json` | Painel (Pablo cria/edita todas; pastor só a dele) | `nome`, `cidade`, `uf`, `endereco`, `denominacao`, `pastores[{nome,titulo}]` (no máximo "Pastor titular"), `ativa`. O app lista as igrejas da cidade escolhida; pessoa é membro de uma e pode seguir outras. |
| `avisos.json` | Pastor (própria igreja) e admin (todos) | `titulo`, `texto`, `autor`, `igreja_id`, `audiencia: membros\|membros_seguidores\|todos`, `inicio`, `fim` (validade), `link`. Cartão no Início, fechável, some ao fechar ou vencer. |
| `devocionais-aprovados.json` | Painel, após aprovação | `versiculo_alvo{livro,capitulo,versiculo}`, `titulo`, `texto`, `video_youtube`, `autor`, `igreja_id`, `audiencia: congregacao\|geral`, `inicio`, `fim`. Devocional humano, sem selo de fonte (curadoria), só autor + igreja. |
| `trocas.json` | Painel (admin/equipe; pastor na igreja dele) | Troca pontual de versículo do dia/devocional: `escopo: dia\|semana`, `data` ou `inicio/fim`, `versiculo_alvo`, `devocional_id` ou `texto+autor`, `igreja_id`, `audiencia: congregacao\|geral`. |

**Prioridade do devocional/versículo do dia no app:**
troca do dia > série da semana (troca `escopo: semana` / semana temática) >
devocional aprovado agendado na janela > Spurgeon do dia (módulo).
Versículo do dia da YouVersion continua na Comunidade (API licenciada, cache
do dia no servidor) — **conteúdo da YouVersion nunca vai para o Drive**.

## Como o APK baixa, cacheia e atualiza

1. **Primeira abertura / abrir o app com internet**: baixa só o
   `catalogo-mestre.json` (pequeno). Se `versao_catalogo` é a mesma guardada,
   nada mais baixa.
2. **Dinâmicos**: para cada arquivo em `dinamico`, se `versao_conteudo` ou
   `sha256` mudou, baixa o JSON e substitui o cache local. Igrejas, avisos,
   devocionais aprovados e trocas atualizam **sem APK novo**.
3. **Módulos**: a Biblioteca mostra o catálogo (nome, tipo, tamanho, selo).
   Baixa só o que a pessoa escolher; confere `tamanho_bytes` e **`sha256`**
   antes de instalar — hash diferente, descarta e avisa em português simples.
4. **Versão nova de módulo**: `versao` maior no catálogo → app avisa
   "atualização disponível" naquele módulo; baixa e troca o arquivo mantendo
   o mesmo `id` (dados da pessoa não moram no módulo).
5. **Offline**: tudo que já baixou funciona sem internet (módulos, dinâmicos
   em cache, base embutida BLIVRE+ONBV). Sem internet e sem cache, mostra só
   a base embutida, sem erro feio.
6. **Integridade/origem**: o app só aceita módulo cujo `sha256` bate com o
   catálogo; o catálogo é o único ponto de confiança. Publicar = subir o
   arquivo novo no Drive **mantendo o mesmo `drive_file_id`** (update no
   lugar), regenerar o catálogo (`gerar_catalogo_mestre.py`) e atualizar o
   `catalogo-mestre.json` no Drive também no lugar. Permissões da pasta não
   mudam.

## O que exige APK novo

Só **tipo de conteúdo totalmente novo** ou mudança de formato:
`versao_formato` maior que a que o APK entende (ex.: um tipo de módulo que a
tela não sabe abrir, campo obrigatório novo). Conteúdo novo dos tipos
existentes — tradução, estudo, devocional, mapa, igreja, aviso, troca —
entra só pelo Drive.

## Publicação a partir do painel (passo a passo)

1. Painel aprova/cadastra/agenda → gera o JSON dinâmico atualizado
   (`versao_conteudo` +1, `atualizado_em` de cada item mexido).
2. Sobe o JSON no Drive **no lugar** (mesmo `drive_file_id`).
3. Regenera o catálogo-mestre e atualiza no Drive no lugar.
4. App lê na próxima abertura com internet e aplica. Sem pressa e sem
   martelar: uma leitura do catálogo por abertura basta.

Nesta fase (29/12/2026) os quatro dinâmicos estão publicados **vazios**
(0 itens, formato pronto) e a sincronização painel → Drive entra quando o
Pablo autorizar ligar os dois; o contrato acima é o que os dois lados seguem.

## Auditoria de 29/12/2026

- Manifestos locais = manifestos no Drive (traduções e estudos, conferidos
  lendo de volta).
- 129 módulos, todos com `drive_file_id`, tamanho e `sha256` batendo com o
  arquivo local; nenhum id duplicado; nenhum arquivo órfão nas pastas.
- Única divergência achada e corrigida: `mapas-lugares` local (509.322 bytes,
  títulos PT) estava mais novo que o do Drive (502.218) — atualizado no
  lugar, mesmo id, virou versão 1.1 no catálogo.
- Catálogo-mestre v5 e os 4 dinâmicos lidos de volta do Drive e conferidos
  iguais ao local.
