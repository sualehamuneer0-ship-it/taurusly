// POST /functions/v1/publish
// Admin-only. Asks Vercel to rebuild the storefront so product changes go live (about a minute).
// The deploy hook URL (Vercel -> Settings -> Git -> Deploy Hooks, branch main) comes from the secret
// VERCEL_DEPLOY_HOOK, or from the locked table private_settings (key VERCEL_DEPLOY_HOOK).
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";

const url = Deno.env.get("SUPABASE_URL")!;
const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

Deno.serve(async (req) => {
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
});
