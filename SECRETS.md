# Secrets (GitHub → Settings → Secrets and variables → Actions)

Criar estes nomes, sem nunca colar valores no código:

- `YOUVERSION_APP_KEY` — chave da YouVersion (uso no servidor/cache; não embutir no APK)
- `API_BIBLE_KEY` — chave da api.bible (reserva, servidor)
- `DRIVE_PASTA_MODULOS_ID` — id da pasta de módulos no Drive
- `DRIVE_CATALOGO_MESTRE_ID` — id do catalogo-mestre.json no Drive
- `DRIVE_MANIFEST_TRADUCOES_ID` — id do manifest de traduções
- `DRIVE_MANIFEST_ESTUDOS_ID` — id do manifest de estudos
- `DRIVE_IGREJAS_ID`, `DRIVE_AVISOS_ID`, `DRIVE_DEVOCIONAIS_APROVADOS_ID`, `DRIVE_TROCAS_ID` — ids dos JSON dinâmicos
- `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` — assinatura do APK de release (quando houver)
