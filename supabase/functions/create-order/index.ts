// POST /functions/v1/create-order
// Validates the bag, re-prices every line from the products table (the client price is never trusted)
// and stores one order per currency.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, json } from "./cors.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const str = (v: unknown, min: number, max: number) => {
  const s = typeof v === "string" ? v.trim() : "";
  return s.length >= min && s.length <= max ? s : null;
};
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;


// Per-visitor rate limit (counters live in public.rate_limits via rl_hit()). Fails open if the check itself errors.
const clientIp = (req: Request) =>
  (req.headers.get("x-forwarded-for")?.split(",")[0] ?? req.headers.get("cf-connecting-ip") ?? "unknown").trim() || "unknown";
async function allowed(key: string, limit: number, windowSecs: number): Promise<boolean> {
  try {
    const { data, error } = await db.rpc("rl_hit", { p_key: key, p_limit: limit, p_window: windowSecs });
    return error ? true : data !== false;
  } catch { return true; }
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  if (!(await allowed("order:" + clientIp(req), 6, 600))) return json({ error: "Too many orders from this connection. Please try again in a few minutes." }, 429);
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }

  if (body.website) return json({ ok: true }); // honeypot: bots fill this in

  const customer = {
    customer_name: str(body.name, 2, 100),
    email: str(body.email, 5, 254),
    phone: str(body.phone, 7, 25),
    address: str(body.address, 5, 300),
    city: str(body.city, 2, 80),
    notes: body.notes ? str(body.notes, 1, 500) : null,
  };
  if (!customer.customer_name || !customer.email || !EMAIL.test(customer.email) ||
      !customer.phone || !customer.address || !customer.city) {
    return json({ error: "Please complete name, valid email, phone, address and city." }, 422);
  }

  const lines = Array.isArray(body.items) ? body.items.slice(0, 50) : [];
  if (!lines.length) return json({ error: "Your bag is empty." }, 422);

  const { data: products, error: pErr } = await db.from("products").select("*").eq("is_active", true);
  if (pErr) return json({ error: "Catalog unavailable" }, 500);

  // product id = longest product slug that prefixes the bag key ("la-black-Black / tan-M")
  const resolve = (item: any) => {
    const hint = typeof item.product_id === "string" ? item.product_id : String(item.key ?? "");
    return products!
      .filter((p) => hint === p.id || hint.startsWith(p.id + "-"))
      .sort((a, b) => b.id.length - a.id.length)[0];
  };

  const groups = new Map<string, { rows: any[]; subtotal: number }>();
  for (const item of lines) {
    const p = resolve(item);
    const qty = Math.trunc(Number(item.qty));
    const size = typeof item.size === "string" ? item.size : "";
    if (!p) return json({ error: `Unknown product: ${String(item.name ?? item.key).slice(0, 60)}` }, 422);
    if (!(qty >= 1 && qty <= 20)) return json({ error: "Invalid quantity." }, 422);
    if (!p.sizes.includes(size)) return json({ error: `Size ${size || "?"} is not available for ${p.name}.` }, 422);

    const g = groups.get(p.currency) ?? { rows: [], subtotal: 0 };
    g.rows.push({
      product_id: p.id,
      name: item.custom ? `${p.name} (custom)` : p.name,
      size,
      color: typeof item.color === "string" ? item.color.slice(0, 60) : null,
      qty,
      unit_price: p.price,
      customization: item.custom && typeof item.custom === "object" ? item.custom : null,
    });
    g.subtotal += Number(p.price) * qty;
    groups.set(p.currency, g);
  }

  let placed = 0;
  for (const [currency, g] of groups) {
    const shipping_fee = 0; // free shipping for now; change here once rates are decided
    const total = g.subtotal + shipping_fee;
    const { data: order, error } = await db.from("orders")
      .insert({ ...customer, currency, subtotal: g.subtotal, shipping_fee, total, payment_method: "cod" })
      .select("id, order_no").single();
    if (error || !order) return json({ error: "Could not place the order. Please try again." }, 500);

    const { error: iErr } = await db.from("order_items").insert(g.rows.map((r) => ({ ...r, order_id: order.id })));
    if (iErr) {
      await db.from("orders").delete().eq("id", order.id); // don't leave an empty order behind
      return json({ error: "Could not place the order. Please try again." }, 500);
    }
    placed++;
  }
  return json({ ok: true, placed });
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
