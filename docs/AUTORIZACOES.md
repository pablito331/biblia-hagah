# Autorizações — NVI, ARC, ARA, A21 (28/12/2026)

Pedido do Pablo: acrescentar NVI, ARC, ARA e A21; como é piloto, dá
tempo de pegar a autorização. **Nenhum texto dessas traduções entra no
banco/módulos antes da autorização por escrito.** O que entra agora é
só a estrutura: lugar reservado no catálogo (`aguardando_autorizacao`
no manifest) e os pedidos prontos para enviar.

## O que a pesquisa achou

### NVI — Biblica
- Citação livre sem permissão: até 500 versículos, sem livro completo,
  menos de 25% do produto, com crédito. Bíblia completa em app exige
  licença.
- **Express Licensing** (novo): app/site **100% não comercial** e **sem
  recursos de IA/ML** pode usar já, via **api.bible** (American Bible
  Society) ou **platform.youversion.com**, sem royalties (pode haver
  taxa da plataforma). Fonte: https://biblica.dev/permissions/
- Licença de Bíblia completa/NT só para **pessoa jurídica registrada**,
  não para pessoa física.
- Biblica **não permite download/redistribuição** do texto: licença é
  para exibição online e streaming de áudio. Ou seja: NVI **não pode
  virar módulo .db.gz no Drive**; entraria via API, com internet, ou
  cache limitado conforme o contrato.
- Uso com IA/ML/chatbot exige licença expressa específica.
- Caminho: formulário de permissão em biblica.com/permissions ou
  express licensing via api.bible/YouVersion Platform.

### ARC e ARA — Sociedade Bíblica do Brasil (SBB)
- © SBB (ARA ©1993, ARC ©2009). Texto completo em app exige licença
  escrita; a SBB licencia de verdade (ex.: Spresenter anunciou ARC,
  ARA, NAA e NTLH licenciadas pela SBB em out/2026).
- Contato de direitos: **direitos@sbb.org.br** (uso comercial) e
  contato@sbb.org.br. Fonte: https://www.sbb.org.br/acordo-de-licenca-de-usuario-final-eula
- Perguntar no pedido: licença para app não comercial, exibição e
  download offline no aparelho, prazo, custo e formato de entrega do
  texto (USFM/USX), créditos exigidos.

### A21 (Almeida Século 21) — Edições Vida Nova
- © 2008 Sociedade Religiosa Edições Vida Nova; proibida reprodução e
  **estocagem em banco de dados** sem autorização, salvo citações breves.
- Contato: **faleconosco@vidanova.com.br** / vidanova@vidanova.com.br.
- Mesmo pedido: app não comercial, offline, prazo, custo, formato.

## Pontos que o pedido precisa deixar claros

- Piloto **não comercial**: sem venda, assinatura, anúncio ou monetização.
- Público inicial pequeno (definir: só Pablo, família ou igreja) e
  território Brasil, idioma português.
- Cânon de 66 livros; devocionais só de fonte humana, **nenhum texto
  gerado por IA** no app (isso ajuda na conversa com a Biblica).
- O que se pede exatamente: exibir o texto completo no app; baixar para
  leitura offline no aparelho do usuário; busca dentro do texto;
  marcações/anotações do usuário sobre os versículos; créditos na tela.
- Prazo do piloto (ex.: 12 meses, renovável) e compromisso de retirar o
  texto se a licença não for renovada.
- Dados pessoais do Pablo só entram no envio com autorização dele para
  cada uso. Pessoa jurídica: se exigirem (Biblica exige para Bíblia
  completa), avaliar igreja/associação como titular.

## Rascunho — SBB (ARC e ARA)

Assunto: Pedido de licença — ARC e ARA em aplicativo bíblico não comercial (piloto)

Prezados,

Meu nome é Pablo Costa Guimarães, de Barra do Ribeiro/RS, membro da
Igreja do Evangelho Quadrangular. Estou estruturando um aplicativo de
leitura bíblica **sem fins comerciais** (sem venda, assinatura ou
publicidade), inicialmente como piloto para uso pessoal/familiar
[ajustar conforme o público decidido].

Gostaria de solicitar informações e, se possível, licença para incluir
o texto completo da **Almeida Revista e Corrigida (ARC)** e da
**Almeida Revista e Atualizada (ARA)** no aplicativo, com:
exibição do texto dos 66 livros; download para leitura offline no
aparelho do usuário; busca por palavras; marcações e anotações do
usuário; créditos da SBB exibidos no app.

Podem me informar as condições: custo (se houver) para uso não
comercial/piloto, prazo, formato de entrega do texto (USFM/USX) e
requisitos de crédito? Comprometo-me a retirar o texto ao fim do prazo
se a licença não for renovada.

Agradeço a atenção e fico à disposição.
Pablo Costa Guimarães — [telefone/email, só com autorização dele]

## Rascunho — Vida Nova (A21)

Assunto: Pedido de licença — Almeida Século 21 (A21) em aplicativo bíblico não comercial (piloto)

Mesmo texto do rascunho da SBB, trocando a tradução para **Almeida
Século 21 (A21)** e o destinatário para Edições Vida Nova
(faleconosco@vidanova.com.br).

## Rascunho — Biblica (NVI), via formulário

Project: non-commercial Bible reading app (pilot), Brazil, Portuguese.
Request: license for the complete **Nova Versão Internacional (NVI)**
text for in-app display. No sales, subscriptions, ads or monetization.
No AI-generated devotional content; devotionals come only from human
sources. We understand Biblica licenses full text to registered legal
entities and for online display/streaming rather than download; please
advise whether Express Licensing via api.bible or YouVersion Platform
applies, or what entity/terms are required. Offline caching limits and
required copyright acknowledgment: please specify.

## Estado

- [x] Público definido pelo Pablo em 28/12/2026: **igreja toda**
      (piloto não comercial; informar às editoras se perguntarem)
- [x] Pedido enviado à SBB (direitos@sbb.org.br) em 28/12/2026, com ok dele
- [x] Pedido enviado à Vida Nova (faleconosco@vidanova.com.br) em 28/12/2026, com ok dele
- [x] YouVersion Platform: conta de desenvolvedor criada em 28/12/2026
      com autorização dele (login via Google; Individual, Non Profit,
      estágio "Early prototypes"; sem opt-in de comunicações, sem plano
      pago/cartão). Aplicativo "App de Bíblia (piloto)" registrado com
      as declarações não comercial/sem publicidade/sem IA; App Key
      gerada no portal (não guardar em arquivo comum nem em chat).
      Licenças ativas sem custo: Biblica Fast-track v2 (69 Bíblias —
      cobre NBV-P, NVI, ptNVI e OL) aceita em 28/12/2026, e Public
      Domain/Creative Commons v1 (360 Bíblias, inclui BLT), já ativa.
      Versões em português no diretório: BLT, NBV-P, NVI, ptNVI (BR) e
      OL (PT). **ARC, ARA, NAA, NTLH, A21, ACF e NVT não estão lá** —
      seguem dependendo dos pedidos diretos às editoras.
- [x] api.bible: conta criada e verificada em 28/12/2026, plano
      **Starter US$ 0/mês** confirmado no painel (5.000 chamadas/mês,
      0–1 mil usuários, não comercial; sem cartão). Licenças a US$ 0:
      Biblica Global Bible Bundle (não-inglês), que cobre **NVI em
      português e NVI em espanhol**, + **NIV em inglês** — as três
      pedidas, dentro do limite. Chave de API só no painel/cofre.
- [ ] Respostas da SBB/Vida Nova e condições registradas aqui
- [ ] Só então importar texto, gerar módulo (se a licença permitir
      download) ou ligar via API (se for só exibição online)

## API (api.bible / YouVersion Platform) — 28/12/2026

Sim, o app consegue acessar: ele pede o capítulo à API com uma chave
própria e mostra na tela, com cache que precisa ser renovado a cada
30 dias. Não é download da Bíblia inteira nem módulo no Drive.

- **api.bible** (American Bible Society): cadastro em api.bible/sign-up;
  plano **Starter grátis**, não comercial, até **5.000 chamadas/mês** e
  até **3 Bíblias licenciadas** à escolha (a NVI pode ser uma delas).
  Exige mostrar o crédito/copyright, link pra api.bible e o rastreio
  FUMS (trecho de código que avisa a editora que o texto foi exibido,
  sem dado pessoal). Máximo de 500 versículos por pedido, nunca um
  livro inteiro de uma vez. Cache permitido com renovação em 30 dias.
- **YouVersion Platform**: conta de desenvolvedor grátis em
  platform.youversion.com, chave do app e aceite da licença de cada
  versão no portal; a NVI em português existe no catálogo deles
  (versão 129 no bible.com), disponibilidade da licença a confirmar no
  portal depois do cadastro.
- Condição do Express Licensing da Biblica: app **não comercial** e
  **sem recursos de IA/ML**. Nosso desenho ajuda (devocional só humano,
  estudo original determinístico), mas isso vira regra do app se a NVI
  entrar por essa via.
- Cadastro usa dado pessoal do Pablo: só com autorização dele para esse
  uso; a chave fica guardada no cofre seguro, nunca no código público.

## Outras APIs (28/12/2026)

- **YouVersion Platform** (platform.youversion.com): gratuita, não
  comercial, leitor incorporável e SDKs. Cadastro feito em 28/12/2026
  (ver Estado): as cinco em português são BLT, NBV-P, NVI, ptNVI e OL,
  todas da Biblica/Free Bible Ministry — **não** inclui ARC/ARA/NAA/
  NTLH/A21, que seguem pelos pedidos diretos.
- **Bible Brain** (Faith Comes By Hearing): texto e principalmente
  **áudio** em ~2.700 idiomas, chave gratuita, conteúdo sempre grátis
  para o usuário; licença limitada/revogável. Candidata para o áudio.
- **ESV API** (Crossway): só ESV em inglês, grátis não comercial, com
  limites diários; IA não pode processar o texto.
- **Free Use Bible API** (AO Lab) e **fetch.bible**: sem chave, muitas
  línguas, só traduções abertas — conferir a licença de cada uma.
  Servem para ampliar línguas nos módulos, não para tradução protegida.
- **Digital Bible Library (DBL)**: só para organizações com conta e
  licenças próprias; não é porta para pessoa física/piloto.
- **Com Ele**: foco PT, mas gira em torno de IA (Theo) e devocionais —
  conflita com a regra do Pablo; não usar para devocional.
