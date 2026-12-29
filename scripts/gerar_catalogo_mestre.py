#!/usr/bin/env python3
"""Gera o catalogo-mestre.json que o APK do Biblia Hagah le do Drive.

Unifica modulos/manifest.json + modulos-estudos/manifest.json num contrato
unico versionado (ver DRIVE-APK.md) e garante os JSONs dinamicos leves
(igrejas, avisos, devocionais aprovados) em dinamico/, preservando itens
existentes. IDs do Drive dos dinamicos vem de dinamico/registro-drive.json
quando existir. Idempotente: rodar de novo sem mudanca gera o mesmo arquivo
(exceto gerado_em, que so muda se o conteudo mudar).
"""
import hashlib, json, os
from datetime import datetime, timezone

BASE = os.path.dirname(os.path.abspath(__file__))
DIN = os.path.join(BASE, "dinamico")
os.makedirs(DIN, exist_ok=True)

DINAMICOS = {
    "igrejas": {
        "arquivo": "igrejas.json",
        "descricao": "Igrejas cadastradas no painel de gerenciamento; o app lista por cidade.",
        "campos_item": ["id", "versao", "atualizado_em", "nome", "cidade", "uf",
                        "endereco", "denominacao", "pastores[{nome,titulo}]", "ativa"],
    },
    "avisos": {
        "arquivo": "avisos.json",
        "descricao": "Avisos de pastores (propria igreja) e do admin (todos); cartao fechavel no Inicio, some na validade.",
        "campos_item": ["id", "versao", "atualizado_em", "titulo", "texto", "autor",
                        "igreja_id", "audiencia: membros|membros_seguidores|todos",
                        "inicio", "fim", "link"],
    },
    "devocionais_aprovados": {
        "arquivo": "devocionais-aprovados.json",
        "descricao": "Devocionais humanos aprovados/agendados (pastores e equipe); prioridade sobre o Spurgeon do dia na janela.",
        "campos_item": ["id", "versao", "atualizado_em",
                        "versiculo_alvo{livro,capitulo,versiculo}", "titulo",
                        "texto", "video_youtube", "autor", "igreja_id",
                        "audiencia: congregacao|geral", "inicio", "fim"],
    },
    "trocas": {
        "arquivo": "trocas.json",
        "descricao": "Trocas pontuais de versiculo do dia/devocional por dia ou semana. Prioridade: troca do dia > serie da semana > agendado > Spurgeon.",
        "campos_item": ["id", "versao", "atualizado_em",
                        "escopo: dia|semana", "data (dia) ou inicio/fim (semana)",
                        "versiculo_alvo{livro,capitulo,versiculo}",
                        "devocional_id ou texto+autor", "igreja_id",
                        "audiencia: congregacao|geral"],
    },
}


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for bloco in iter(lambda: f.read(1 << 20), b""):
            h.update(bloco)
    return h.hexdigest()


def tipo_estudo(mid):
    if mid.startswith("utley-"):
        return "comentario"
    if mid.startswith("door43-"):
        return "notas_perguntas"
    if mid == "referencias-cruzadas":
        return "referencias_cruzadas"
    if mid.startswith("historias-"):
        return "historias"
    return "estudo_tema"


def normalizar(m, tipo, pasta):
    arq = os.path.join(BASE, pasta, m["arquivo"])
    assert os.path.exists(arq), f"arquivo faltando: {arq}"
    real_sha = sha256(arq)
    assert real_sha == m["sha256"], f"sha diverge do manifesto: {m['id']}"
    assert os.path.getsize(arq) == m["tamanho_bytes"], f"tamanho diverge: {m['id']}"
    item = {
        "id": m["id"],
        "tipo": tipo,
        "nome": m["nome"],
        "arquivo": m["arquivo"],
        "pasta_drive": pasta,
        "versao": str(m.get("versao", "1.0")),
        "tamanho_bytes": m["tamanho_bytes"],
        "sha256": m["sha256"],
        "drive_file_id": m["drive_file_id"],
        "licenca": m.get("licenca"),
        "creditos": m.get("creditos"),
        "marcador": m.get("marcador"),
    }
    for extra in ("sigla", "idioma", "escopo", "canon", "fora_do_canon_padrao",
                  "autor", "livros", "capitulos", "versiculos", "palavras",
                  "secoes", "registros", "partes", "imagens", "contagens",
                  "leituras", "traduzidas_pt", "schema_version", "observacao"):
        if extra in m:
            item[extra] = m[extra]
    item["embutido_no_apk"] = m["id"] in ("traducao-blivre", "traducao-onbv")
    return item


def garantir_dinamicos():
    registro_path = os.path.join(DIN, "registro-drive.json")
    registro = json.load(open(registro_path)) if os.path.exists(registro_path) else {}
    saida = {}
    for chave, meta in DINAMICOS.items():
        path = os.path.join(DIN, meta["arquivo"])
        if os.path.exists(path):
            doc = json.load(open(path))
        else:
            doc = {"tipo": chave, "versao_formato": 1, "versao_conteudo": 1,
                   "atualizado_em": None, "itens": []}
            with open(path, "w") as f:
                json.dump(doc, f, ensure_ascii=False, indent=2)
        saida[chave] = {
            "arquivo": meta["arquivo"],
            "descricao": meta["descricao"],
            "campos_item": meta["campos_item"],
            "versao_formato": doc["versao_formato"],
            "versao_conteudo": doc["versao_conteudo"],
            "itens": len(doc["itens"]),
            "sha256": sha256(path),
            "tamanho_bytes": os.path.getsize(path),
            "drive_file_id": registro.get(chave),
        }
    return saida


def main():
    traducoes = json.load(open(os.path.join(BASE, "modulos/manifest.json")))
    estudos = json.load(open(os.path.join(BASE, "modulos-estudos/manifest.json")))

    modulos = [normalizar(m, m["tipo"], "modulos") for m in traducoes["modulos"]]
    modulos += [normalizar(m, tipo_estudo(m["id"]), "modulos-estudos")
                for m in estudos["modulos"]]
    modulos += [normalizar(m, "mapas", "modulos-estudos") for m in estudos["mapas"]]
    modulos += [normalizar(m, "estudo_ilustrado", "modulos-estudos")
                for m in estudos["estudos_ilustrados"]]
    modulos += [normalizar(m, "devocionais", "modulos-estudos")
                for m in estudos["devocionais"]]
    # mapas regenerado com titulos PT em 29/12/2026 = versao nova do modulo
    for m in modulos:
        if m["id"] == "mapas-lugares":
            m["versao"] = "1.1"
    modulos.sort(key=lambda m: (m["tipo"], m["id"]))
    assert len({m["id"] for m in modulos}) == len(modulos), "id duplicado"

    catalogo = {
        "app": "Bíblia Hagah",
        "contrato": "catalogo-mestre",
        "versao_formato": 1,
        "versao_catalogo": 1,
        "gerado_em": None,  # preenchido abaixo so se o conteudo mudar
        "canon_padrao": traducoes["canon_padrao"],
        "regra": traducoes["regra"],
        "drive": {
            "pasta_modulos_id": traducoes["pasta_drive_id"],
            "pasta_estudos_id": estudos["drive_pasta_estudos_id"],
            "manifest_traducoes_drive_file_id": os.environ.get("DRIVE_MANIFEST_TRADUCOES_ID",""),
            "manifest_estudos_drive_file_id": estudos["manifest_estudos_drive_file_id"],
            "observacao": "IDs internos do app; nunca mostrar link da pasta na tela.",
        },
        "dinamico": garantir_dinamicos(),
        "modulos": modulos,
        "aguardando_autorizacao": traducoes["aguardando_autorizacao"],
    }

    destino = os.path.join(BASE, "catalogo-mestre.json")
    anterior = None
    if os.path.exists(destino):
        anterior = json.load(open(destino))
    ignorar = ("gerado_em", "versao_catalogo")
    if anterior and {k: v for k, v in anterior.items() if k not in ignorar} == \
            {k: v for k, v in catalogo.items() if k not in ignorar}:
        catalogo["gerado_em"] = anterior["gerado_em"]
        catalogo["versao_catalogo"] = anterior["versao_catalogo"]
    else:
        if anterior:
            catalogo["versao_catalogo"] = anterior["versao_catalogo"] + 1
        catalogo["gerado_em"] = datetime.now(timezone.utc).isoformat()
    with open(destino, "w") as f:
        json.dump(catalogo, f, ensure_ascii=False, indent=2)

    from collections import Counter
    print("modulos", len(modulos), dict(Counter(m["tipo"] for m in modulos)))
    print("versao_catalogo", catalogo["versao_catalogo"],
          "sha256", sha256(destino), "bytes", os.path.getsize(destino))
    print("dinamico", {k: (v["itens"], bool(v["drive_file_id"]))
                       for k, v in catalogo["dinamico"].items()})


if __name__ == "__main__":
    main()
