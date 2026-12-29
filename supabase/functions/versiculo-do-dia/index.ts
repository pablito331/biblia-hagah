// Edge Function: versículo do dia com cache diário.
// Primeira abertura do dia chama a YouVersion com a chave em secret do
// Supabase (YOUVERSION_APP_KEY); depois todo mundo lê do cache até virar
// o dia (America/Sao_Paulo). Conteúdo YouVersion nunca vai para o Drive.
import { createClient } from "jsr:@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);
const YV_KEY = Deno.env.get("YOUVERSION_APP_KEY")!;
const YV = "https://api.youversion.com";

function hojeSP(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" })
    .format(new Date());
}
function diaDoAno(d: Date): number {
  const inicio = Date.UTC(d.getUTCFullYear(), 0, 0);
  return Math.floor((d.getTime() - inicio) / 86400000);
}

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type" };
function json(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const data = hojeSP();
  const { data: cache } = await supabase
    .from("cache_versiculo_dia").select("*").eq("data", data).maybeSingle();
  if (cache) return json({ ...cache, fonte: "cache" });

  const headers = { "X-YVP-App-Key": YV_KEY, "Accept": "application/json" };
  const dia = diaDoAno(new Date());
  const votd = await fetch(
    `${YV}/v1/verse-of-the-days/${dia}?language_ranges[]=pt`, { headers },
  );
  if (!votd.ok) {
    // Falha (ex.: 429): devolve o último cache sem martelar a API.
    const { data: ultimo } = await supabase.from("cache_versiculo_dia")
      .select("*").order("data", { ascending: false }).limit(1).maybeSingle();
    return json(
      ultimo ? { ...ultimo, fonte: "cache-anterior" } : { erro: "indisponivel" },
      ultimo ? 200 : 503,
    );
  }
  const v = await votd.json();
  // TODO conferir campos na resposta real ao ligar: passage_id, image_id.
  const registro = {
    data,
    referencia: v.passage_id ?? v.reference ?? "",
    texto: v.text ?? "",
    traducao: "NVI",
    imagem_url: v.image_url ?? null,
    video: null, // vídeo relacionado: buscar no catálogo por passage_ids e rotular
  };
  await supabase.from("cache_versiculo_dia").upsert(registro);
  return json({ ...registro, fonte: "youversion" });
});
