// POST /functions/v1/publish
// Admin-only. Asks Vercel to rebuild the storefront so product changes go live (about a minute).
// The deploy hook URL comes from the secret VERCEL_DEPLOY_HOOK, or from the locked table private_settings.
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const url = Deno.env.get("SUPABASE_URL")!;
const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Sign in first" }, 401);
  const { data: u, error: ue } = await db.auth.getUser(token);
  if (ue || !u?.user) return json({ error: "Sign in first" }, 401);
  const { data: adm } = await db.from("admins").select("user_id").eq("user_id", u.user.id).maybeSingle();
  if (!adm) return json({ error: "Not an admin" }, 403);

  let hook = Deno.env.get("VERCEL_DEPLOY_HOOK") || "";
  if (!hook) {
    const { data: s } = await db.from("private_settings").select("value").eq("key", "VERCEL_DEPLOY_HOOK").maybeSingle();
    hook = s?.value || "";
  }
  if (!hook) return json({ error: "not_configured" }, 503);
  try {
    const r = await fetch(hook, { method: "POST" });
    if (!r.ok) return json({ error: "Vercel refused the rebuild (" + r.status + ")" }, 502);
  } catch (_e) {
    return json({ error: "Could not reach Vercel" }, 502);
  }
  return json({ ok: true });
};

// CORS: only the real site may call these from a browser. Extra origins can be added with the ALLOWED_ORIGINS secret (comma separated).
const ALLOWED = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://taurusly.com,https://www.taurusly.com").split(",").map((s) => s.trim()).filter(Boolean);
Deno.serve(async (req: Request) => {
  const res = await handler(req);
  const origin = req.headers.get("origin") ?? "";
  res.headers.set("Access-Control-Allow-Origin", ALLOWED.includes(origin) ? origin : ALLOWED[0]);
  res.headers.append("Vary", "Origin");
  return res;
});
