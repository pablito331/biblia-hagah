// Edge Function: vídeos licenciados da YouVersion (catálogo em português).
//
// A chave (secret YOUVERSION_APP_KEY do Supabase) fica só no servidor: o
// cliente chama esta função e recebe título/capa/duração/stream HLS/
// passage_ids já organizados em prateleiras. Conteúdo YouVersion nunca vai
// para o Drive nem para dentro do APK — só exibição via API licenciada
// (acordo de conteúdo extra-bíblico aceito na conta, 29/12/2026).
//
// API (developers.youversion.com/api/videos):
//   GET https://api.youversion.com/v1/videos?language_ranges[]=pt
//     header X-YVP-App-Key + Accept-Language: pt-BR; pagina com
//     page_size (1–99) e next_page_token; 204 = sem licença/sem vídeo pt.
//   GET /v1/videos/{video_id} — detalhe; o id muda a cada resposta, por
//     isso o cliente pede ?id= na hora de tocar e recebe stream fresco.
//   Campos: title, description, thumbnail{url} (CDN, sem chave),
//     runtime (segundos), orientation, share_url, passage_ids (USFM,
//     ex.: "JHN.3.16"), language_tag, playback_sources[{url,format}]
//     (vídeo completo é HLS), playback_preview_sources (clipe curto).
//
// Uso pelo app:
//   GET /functions/v1/videos                 → catálogo + prateleiras
//   GET /functions/v1/videos?prateleira=jesus-evangelhos
//   GET /functions/v1/videos?passagem=JHN.3  → vídeos da passagem
//   GET /functions/v1/videos?busca=graça
//   GET /functions/v1/videos?id=<id>         → um vídeo, stream fresco
//
// Cache: memória do isolate + tabela cache_videos (migration 0003), 1 h
// fresco; se a YouVersion falhar, devolve o cache velho em vez de erro.
import { createClient } from "jsr:@supabase/supabase-js@2";

const YV = "https://api.youversion.com";
const TTL_MS = 60 * 60 * 1000; // 1 h: id/stream da YouVersion não são eternos
const MAX_PAGINAS = 30; // 30 × 99 = 2.970 vídeos; catálogo pt é bem menor

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
};
function json(corpo: unknown, status = 200, cacheSeg = 0) {
  const headers: Record<string, string> = {
    ...CORS,
    "Content-Type": "application/json",
  };
  if (cacheSeg > 0) {
    headers["Cache-Control"] =
      `public, max-age=300, s-maxage=${cacheSeg}, stale-while-revalidate=3600`;
  }
  return new Response(JSON.stringify(corpo), { status, headers });
}

// ---- prateleiras ---------------------------------------------------------
const LIVROS_AT = [
  "GEN", "EXO", "LEV", "NUM", "DEU", "JOS", "JDG", "RUT", "1SA", "2SA",
  "1KI", "2KI", "1CH", "2CH", "EZR", "NEH", "EST", "JOB", "PSA", "PRO",
  "ECC", "SNG", "ISA", "JER", "LAM", "EZK", "DAN", "HOS", "JOL", "AMO",
  "OBA", "JON", "MIC", "NAM", "HAB", "ZEP", "HAG", "ZEC", "MAL",
];
const LIVROS_NT = [
  "MAT", "MRK", "LUK", "JHN", "ACT", "ROM", "1CO", "2CO", "GAL", "EPH",
  "PHP", "COL", "1TH", "2TH", "1TI", "2TI", "TIT", "PHM", "HEB", "JAS",
  "1PE", "2PE", "1JN", "2JN", "3JN", "JUD", "REV",
];
const EVANGELHOS = ["MAT", "MRK", "LUK", "JHN", "ACT"];
const ORDEM_LIVRO = new Map(
  [...LIVROS_AT, ...LIVROS_NT].map((c, i) => [c, i]),
);

export const PRATELEIRAS = [
  { id: "visoes-gerais-at", titulo: "Visões gerais — Antigo Testamento" },
  { id: "visoes-gerais-nt", titulo: "Visões gerais — Novo Testamento" },
  { id: "temas", titulo: "Temas" },
  { id: "jesus-evangelhos", titulo: "Jesus e os Evangelhos" },
  { id: "historias", titulo: "Histórias" },
  { id: "curtinhos", titulo: "Curtinhos" },
];

const semAcento = (t: string) =>
  t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

type Video = {
  id: string;
  titulo: string;
  descricao: string | null;
  capa: string | null;
  duracao_seg: number | null;
  stream_hls: string | null;
  preview: string | null;
  passage_ids: string[];
  idioma: string | null;
  orientacao: string | null;
  share_url: string | null;
  prateleiras: string[];
};

function livrosDe(passageIds: string[]): string[] {
  return [...new Set(passageIds.map((p) => p.split(".")[0].toUpperCase()))]
    .filter((c) => ORDEM_LIVRO.has(c));
}

// Classificação por passagem + título + duração. Um vídeo pode estar em
// mais de uma prateleira (ex.: curtinho de Jesus). Sem sinal claro, cai em
// Temas — nunca some do catálogo.
function classificar(v: Omit<Video, "prateleiras">): string[] {
  const titulo = semAcento(v.titulo + " " + (v.descricao ?? ""));
  const livros = livrosDe(v.passage_ids);
  const prateleiras: string[] = [];

  const visaoGeral = /visao geral|resumo (do|de) livro|overview|o livro de|introducao a|guia de leitura/
    .test(titulo);
  if (visaoGeral && livros.some((l) => LIVROS_AT.includes(l))) {
    prateleiras.push("visoes-gerais-at");
  }
  if (visaoGeral && livros.some((l) => LIVROS_NT.includes(l))) {
    prateleiras.push("visoes-gerais-nt");
  }
  if (
    livros.some((l) => EVANGELHOS.includes(l)) ||
    /\bjesus\b|cristo|evangelho|messias|ressurreicao|crucificacao|nascimento de jesus|parabola/
      .test(titulo)
  ) {
    prateleiras.push("jesus-evangelhos");
  }
  if (/historia|narrativa|a vida de|quem foi/.test(titulo)) {
    prateleiras.push("historias");
  }
  const tematico = /tema|explicado|o que e|por que|significado|palavra|conceito/
    .test(titulo) || livros.length === 0 || livros.length > 2;
  if (tematico) prateleiras.push("temas");
  if (v.duracao_seg != null && v.duracao_seg > 0 && v.duracao_seg <= 180) {
    prateleiras.push("curtinhos");
  }
  if (!prateleiras.length) prateleiras.push("temas");
  return prateleiras;
}

// deno-lint-ignore no-explicit-any
function normalizar(bruto: any): Video | null {
  if (!bruto || !bruto.id) return null;
  // Só português na tela: a preferência explícita não cai para inglês,
  // mas conferimos o language_tag mesmo assim.
  const idioma = bruto.language_tag ?? null;
  if (idioma && !semAcento(String(idioma)).startsWith("pt")) return null;
  const fontes = Array.isArray(bruto.playback_sources)
    ? bruto.playback_sources
    : [];
  const previews = Array.isArray(bruto.playback_preview_sources)
    ? bruto.playback_preview_sources
    : [];
  const base = {
    id: String(bruto.id),
    titulo: String(bruto.title ?? "").trim() || "Vídeo",
    descricao: bruto.description ?? null,
    capa: bruto.thumbnail?.url ?? bruto.thumbnail_url ?? null,
    duracao_seg: typeof bruto.runtime === "number" ? bruto.runtime : null,
    stream_hls: fontes.find((f: { format?: string }) => f.format === "hls")
      ?.url ?? fontes[0]?.url ?? null,
    preview: previews[0]?.url ?? null,
    passage_ids: Array.isArray(bruto.passage_ids)
      ? bruto.passage_ids.map(String)
      : bruto.passage_id
      ? [String(bruto.passage_id)]
      : [],
    idioma,
    orientacao: bruto.orientation ?? null,
    share_url: bruto.share_url ?? null,
  };
  return { ...base, prateleiras: classificar(base) };
}

function ordenar(videos: Video[]): Video[] {
  const chave = (v: Video) => {
    const livros = livrosDe(v.passage_ids);
    return livros.length ? Math.min(...livros.map((l) => ORDEM_LIVRO.get(l)!)) : 999;
  };
  return videos.sort((a, b) =>
    chave(a) - chave(b) || a.titulo.localeCompare(b.titulo, "pt-BR")
  );
}

// ---- YouVersion ----------------------------------------------------------
function headersYV(chave: string) {
  return {
    "X-YVP-App-Key": chave,
    "Accept": "application/json",
    "Accept-Language": "pt-BR, pt",
  };
}

async function buscarCatalogo(chave: string): Promise<Video[]> {
  const videos: Video[] = [];
  const vistos = new Set<string>();
  let token: string | null = null;
  for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
    const params = new URLSearchParams({ page_size: "99" });
    params.append("language_ranges[]", "pt");
    if (token) params.set("page_token", token);
    const r = await fetch(`${YV}/v1/videos?${params}`, {
      headers: headersYV(chave),
    });
    if (r.status === 204) break; // sem licença ou nenhum vídeo em pt
    if (!r.ok) throw new Error(`youversion ${r.status}`);
    const dados = await r.json();
    const lista = dados.data ?? dados.videos ?? dados.items ??
      (Array.isArray(dados) ? dados : []);
    for (const bruto of lista) {
      const v = normalizar(bruto);
      if (!v) continue;
      // O id muda a cada resposta; deduplica pelo conteúdo.
      const chaveDedup = `${v.titulo}|${v.passage_ids.join(",")}|${v.duracao_seg}`;
      if (vistos.has(chaveDedup)) continue;
      vistos.add(chaveDedup);
      videos.push(v);
    }
    token = dados.next_page_token ?? null;
    if (!token) break;
  }
  return ordenar(videos);
}

async function buscarUm(chave: string, id: string): Promise<Video | null> {
  const r = await fetch(`${YV}/v1/videos/${encodeURIComponent(id)}`, {
    headers: headersYV(chave),
  });
  if (r.status === 404 || r.status === 204) return null;
  if (!r.ok) throw new Error(`youversion ${r.status}`);
  const dados = await r.json();
  return normalizar(dados.data ?? dados);
}

// ---- cache (memória + tabela cache_videos, se a migration já rodou) -----
type Catalogo = { buscado_em: string; videos: Video[] };
let memoria: Catalogo | null = null;

function clienteSupabase() {
  const url = Deno.env.get("SUPABASE_URL");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  return url && service ? createClient(url, service) : null;
}

async function lerCacheBanco(): Promise<Catalogo | null> {
  try {
    const supabase = clienteSupabase();
    if (!supabase) return null;
    const { data } = await supabase.from("cache_videos")
      .select("dados, buscado_em").eq("chave", "pt").maybeSingle();
    if (!data?.dados?.videos) return null;
    return { buscado_em: data.buscado_em, videos: data.dados.videos };
  } catch {
    return null; // tabela ainda não criada: segue só com memória
  }
}

async function gravarCacheBanco(catalogo: Catalogo) {
  try {
    const supabase = clienteSupabase();
    if (!supabase) return;
    await supabase.from("cache_videos").upsert({
      chave: "pt",
      dados: { videos: catalogo.videos },
      buscado_em: catalogo.buscado_em,
    });
  } catch { /* cache é otimização, não requisito */ }
}

async function catalogo(chave: string): Promise<{ catalogo: Catalogo; fonte: string }> {
  const fresco = (c: Catalogo | null) =>
    c && Date.now() - Date.parse(c.buscado_em) < TTL_MS;
  if (fresco(memoria)) return { catalogo: memoria!, fonte: "cache" };
  const banco = await lerCacheBanco();
  if (fresco(banco)) {
    memoria = banco;
    return { catalogo: banco!, fonte: "cache" };
  }
  try {
    const videos = await buscarCatalogo(chave);
    memoria = { buscado_em: new Date().toISOString(), videos };
    await gravarCacheBanco(memoria);
    return { catalogo: memoria, fonte: "youversion" };
  } catch (e) {
    const velho = memoria ?? banco;
    if (velho) return { catalogo: velho, fonte: "cache-anterior" };
    throw e;
  }
}

// ---- handler -------------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const chave = Deno.env.get("YOUVERSION_APP_KEY");
  if (!chave) {
    return json({ erro: "YOUVERSION_APP_KEY não configurada no servidor" }, 503);
  }
  const params = new URL(req.url).searchParams;

  try {
    // Um vídeo com stream fresco, na hora de tocar.
    const id = params.get("id");
    if (id) {
      const video = await buscarUm(chave, id);
      if (!video) return json({ erro: "vídeo não encontrado" }, 404);
      return json({ video }, 200, 300);
    }

    const { catalogo: cat, fonte } = await catalogo(chave);
    let videos = cat.videos;

    const passagem = params.get("passagem");
    if (passagem) {
      const alvo = passagem.toUpperCase();
      videos = videos.filter((v) =>
        v.passage_ids.some((p) =>
          p.toUpperCase() === alvo || p.toUpperCase().startsWith(alvo + ".") ||
          alvo.startsWith(p.toUpperCase() + ".")
        )
      );
    }
    const busca = params.get("busca");
    if (busca) {
      const q = semAcento(busca);
      videos = videos.filter((v) =>
        semAcento(v.titulo + " " + (v.descricao ?? "")).includes(q)
      );
    }
    const prateleira = params.get("prateleira");
    if (prateleira) {
      videos = videos.filter((v) => v.prateleiras.includes(prateleira));
    }

    return json({
      fonte,
      buscado_em: cat.buscado_em,
      total: videos.length,
      prateleiras: PRATELEIRAS.map((p) => ({
        ...p,
        videos: videos.filter((v) => v.prateleiras.includes(p.id)),
      })).filter((p) => p.videos.length),
      videos,
    }, 200, 3600);
  } catch {
    return json({ erro: "vídeos indisponíveis no momento" }, 502);
  }
});
