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
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type" };
function json(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}
function hojeSP(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}
function diaDoAnoSP(): number {
  const [a, m, d] = hojeSP().split("-").map(Number);
  return Math.floor((Date.UTC(a, m - 1, d) - Date.UTC(a, 0, 0)) / 86400000);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const data = hojeSP();
  const { data: cache } = await supabase
    .from("cache_versiculo_dia").select("*").eq("data", data).maybeSingle();
  if (cache && cache.texto) return json({ ...cache, fonte: "cache" });

  const headers = { "X-YVP-App-Key": YV_KEY, "Accept": "application/json" };
  const votd = await fetch(
    `${YV}/v1/verse-of-the-days/${diaDoAnoSP()}?language_ranges[]=pt`, { headers },
  );
  if (!votd.ok) {
    const { data: ultimo } = await supabase.from("cache_versiculo_dia")
      .select("*").neq("texto", "").order("data", { ascending: false }).limit(1).maybeSingle();
    return json(
      ultimo ? { ...ultimo, fonte: "cache-anterior" } : { erro: "indisponivel" },
      ultimo ? 200 : 503,
    );
  }
  const v = await votd.json();
  const passageId = v.passage_id ?? v.reference ?? "";

  // Texto na NVI (licenciada): acha a Bíblia pt NVI e busca a passagem.
  let texto = v.text ?? "";
  let traducao = "NVI";
  if (!texto && passageId) {
    try {
      const lista = await (await fetch(
        `${YV}/v1/bibles?language_ranges[]=pt`, { headers },
      )).json();
      const biblias = lista.data ?? lista.bibles ?? lista ?? [];
      const nvi = biblias.find((b: any) =>
        String(b.abbreviation ?? b.abbreviation_local ?? "").toUpperCase().includes("NVI")) ?? biblias[0];
      if (nvi) {
        traducao = nvi.abbreviation_local ?? nvi.abbreviation ?? "NVI";
        const passagem = await (await fetch(
          `${YV}/v1/bibles/${nvi.id}/passages/${encodeURIComponent(passageId)}`, { headers },
        )).json();
        texto = passagem.content ?? passagem.text ?? "";
      }
    } catch { /* segue sem texto: app esconde o cartão, sem mock */ }
  }

  // Imagem do dia, quando a YouVersion manda image_id.
  let imagemUrl = v.image_url ?? null;
  if (!imagemUrl && v.image_id) {
    try {
      const img = await (await fetch(`${YV}/v1/images/${v.image_id}`, { headers })).json();
      imagemUrl = img.url ?? img.image_url ?? img.data?.url ?? null;
    } catch { /* sem imagem */ }
  }

  const registro = {
    data,
    referencia: passageId,
    texto,
    traducao,
    imagem_url: imagemUrl,
    video: null,
  };
  if (texto) await supabase.from("cache_versiculo_dia").upsert(registro);
  return json({ ...registro, fonte: "youversion" });
});
