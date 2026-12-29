# Bíblia Hagah

App de Bíblia para a igreja: leitura (66 livros), original hebraico/grego palavra por palavra,
estudos, mapas, vídeos licenciados, devocionais humanos e comunidade.

- **Space piloto**: Bíblia Hagah (teste) + Hagah — Gerenciamento (painel separado).
- **Conteúdo dinâmico**: módulos e JSONs no Google Drive, lidos pelo app/APK via
  `catalogo-mestre.json` (ver `docs/DRIVE-APK.md`). APK novo só para formato novo.
- **Devocionais**: somente fonte humana (pastores/equipe e clássicos em domínio público,
  tradução marcada). Devocional criado por IA é proibido neste projeto.
- **Segredos**: chaves de API nunca neste repositório; ficam no servidor/cofre.

## Estrutura
- `scripts/` — importação e geração de módulos (Python)
- `docs/` — estrutura, contrato Drive↔APK, autorizações
- `catalogo-mestre.json`, `manifestos/`, `dinamico/` — catálogo e conteúdo dinâmico
- `android/` — esqueleto do APK; build debug pelo GitHub Actions (`.github/workflows/apk.yml`)
- `pwa/` — PWA instalável (iPhone/Android/desktop), publicado pelo GitHub Pages
  (`.github/workflows/pages.yml`)

## PWA no iPhone
1. Abrir o endereço do GitHub Pages do projeto no **Safari**.
2. Tocar em **Compartilhar** → **Adicionar à Tela de Início** → **Adicionar**.
3. O Hagah abre como aplicativo, com ícone próprio (livro aberto), em tela cheia.

O PWA lê o catálogo e o conteúdo dinâmico (igrejas, avisos, devocionais aprovados,
trocas) do Drive pelos IDs injetados no deploy a partir de Secrets/Variables
(`pwa/config.js` é gerado na publicação e fica fora do Git; ver `SECRETS.md`).
Service worker guarda offline a casca do app, o último catálogo/dinâmico e os
módulos baixados; a base BLIVRE+ONBV entra no pré-cache quando empacotada.

Limites do iOS: instalação só pelo Safari (sem loja), notificações push só em
iOS 16.4+ e com o PWA instalado, e o Safari pode apagar cache de site pouco
usado — abrir o app de vez em quando mantém o conteúdo guardado.
