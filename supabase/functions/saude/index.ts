// Edge Function: saúde/keepalive. Ping leve do app e da rotina diária
// (GitHub Actions keepalive.yml) para o projeto Free não pausar por
// inatividade. Não devolve dado nenhum, só confirma que está de pé.
import { createClient } from "jsr:@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type" };
function json(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const { error } = await supabase
    .from("cache_versiculo_dia").select("data").limit(1);
  return json(
    { ok: !error, servico: "biblia-hagah", em: new Date().toISOString() },
    error ? 503 : 200,
  );
});
