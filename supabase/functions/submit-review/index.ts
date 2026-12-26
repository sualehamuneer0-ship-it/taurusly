// POST /functions/v1/submit-review
// Stores a customer review as "pending". Nothing is shown on the site until the owner approves it in /admin.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, json } from "./cors.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const clientIp = (req: Request) =>
  (req.headers.get("x-forwarded-for")?.split(",")[0] ?? req.headers.get("cf-connecting-ip") ?? "unknown").trim() || "unknown";
async function allowed(key: string, limit: number, windowSecs: number): Promise<boolean> {
  try {
    const { data, error } = await db.rpc("rl_hit", { p_key: key, p_limit: limit, p_window: windowSecs });
    return error ? true : data !== false;
  } catch { return true; }
}
const clean = (v: unknown, min: number, max: number) => {
  const s = typeof v === "string" ? v.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim() : "";
  return s.length >= min && s.length <= max ? s : null;
};

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!(await allowed("review:" + clientIp(req), 3, 3600))) return json({ error: "Too many reviews from this connection. Please try again later." }, 429);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  if (body.website) return json({ ok: true }); // honeypot

  const name = clean(body.name, 2, 60);
  const comment = clean(body.comment, 5, 1000);
  const rating = Number(body.rating);
  const product_id = typeof body.product_id === "string" ? body.product_id.slice(0, 100) : "";
  if (!name || !comment || !Number.isInteger(rating) || rating < 1 || rating > 5 || !product_id)
    return json({ error: "Please enter your name, a rating from 1 to 5 and a short review." }, 400);

  const { data: p } = await db.from("products").select("id").eq("id", product_id).eq("is_active", true).maybeSingle();
  if (!p) return json({ error: "Unknown product." }, 400);

  const { error } = await db.from("product_reviews").insert({ product_id, name, rating, comment, status: "pending" });
  if (error) return json({ error: "Could not save your review. Please try again." }, 500);
  return json({ ok: true });
};

const ALLOWED = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://taurusly.com,https://www.taurusly.com").split(",").map((s) => s.trim()).filter(Boolean);
Deno.serve(async (req: Request) => {
  const res = await handler(req);
  const origin = req.headers.get("origin") ?? "";
  res.headers.set("Access-Control-Allow-Origin", ALLOWED.includes(origin) ? origin : ALLOWED[0]);
  res.headers.set("Vary", "Origin");
  return res;
});
