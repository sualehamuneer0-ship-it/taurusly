// Renders public/index.html from src/index.template.html + the products table in Supabase.
// The template already contains the real design for every section; this script only swaps the product data
// (names, prices, photos) into the same markup, so new products look exactly like the existing ones.
//
//   node scripts/build-site.mjs                 # reads Supabase (SUPABASE_URL/SUPABASE_ANON_KEY or public/config.js)
//   node scripts/build-site.mjs --json rows.json   # offline: use a saved products array
//
// Fail-soft: if Supabase is unreachable or a section's markup is not found, that part keeps what is in the template.
import { aboutSection, faqJsonLd } from "./about.mjs";
import { generatePages } from "./pages.mjs";
let EXTRA_URLS = [];
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";

const TEMPLATE = "src/index.template.html", OUT = "public/index.html", ASSETS = "public/assets";
const args = process.argv.slice(2);
const jsonFlag = args.indexOf("--json");

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const num = (n) => Number(n).toLocaleString("en-US");
const rs = (n) => "Rs. " + num(Math.round(Number(n)));
const usd = (n) => "$" + (Math.abs(n - Math.round(n)) > 0.004 ? Number(n).toFixed(2) : Math.round(n));
const words = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

function supa() {
  let url = process.env.SUPABASE_URL, key = process.env.SUPABASE_ANON_KEY;
  if ((!url || !key) && existsSync("public/config.js")) {
    const c = readFileSync("public/config.js", "utf8");
    url ||= c.match(/SUPABASE_URL:\s*"([^"]+)"/)?.[1];
    key ||= c.match(/SUPABASE_ANON_KEY:\s*"([^"]+)"/)?.[1];
  }
  return { url, key };
}
// Approved customer reviews only (the table's RLS hides the rest). Fail-soft: no reviews if anything is missing.
async function loadReviews() {
  const rf = args.indexOf("--reviews");
  if (rf >= 0) return JSON.parse(readFileSync(args[rf + 1], "utf8"));
  try {
    const { url, key } = supa();
    if (!url || !key || /YOUR-/.test(url)) return [];
    const r = await fetch(`${url}/rest/v1/product_reviews?select=product_id,name,rating,comment,created_at,status&status=eq.approved&order=created_at.desc`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    return r.ok ? await r.json() : [];
  } catch { return []; }
}

async function loadProducts() {
  if (jsonFlag >= 0) return JSON.parse(readFileSync(args[jsonFlag + 1], "utf8"));
  let url = process.env.SUPABASE_URL, key = process.env.SUPABASE_ANON_KEY;
  if ((!url || !key) && existsSync("public/config.js")) {
    const c = readFileSync("public/config.js", "utf8");
    url ||= c.match(/SUPABASE_URL:\s*"([^"]+)"/)?.[1];
    key ||= c.match(/SUPABASE_ANON_KEY:\s*"([^"]+)"/)?.[1];
  }
  if (!url || !key || /YOUR-/.test(url)) throw new Error("Supabase settings not found");
  const r = await fetch(`${url}/rest/v1/products?select=*&is_active=eq.true&order=sort_order.asc`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  if (!r.ok) throw new Error(`Supabase answered ${r.status}`);
  return r.json();
}

// Uploaded photos live in Supabase Storage. Copy them next to the site so the 3D viewer (which reads pixels)
// and the CDN treat them as same-origin files.
const dl = new Map();
async function local(u) {
  if (!u || typeof u !== "string") return u;
  if (!/^https?:\/\//.test(u)) return u;
  if (dl.has(u)) return dl.get(u);
  const p = (async () => {
    const r = await fetch(u);
    if (!r.ok) throw new Error(`image ${r.status}: ${u}`);
    const type = r.headers.get("content-type") || "";
    const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : type.includes("gif") ? "gif" : "jpg";
    const name = `assets/u-${createHash("sha1").update(u).digest("hex").slice(0, 12)}.${ext}`;
    mkdirSync(ASSETS, { recursive: true });
    writeFileSync("public/" + name, Buffer.from(await r.arrayBuffer()));
    return name;
  })();
  dl.set(u, p);
  return p;
}
const img = async (row, ...keys) => { for (const k of keys) { const v = row.images?.[k]; if (v) return local(v); } return ""; };

const scriptText = (html, id) => { const a = html.indexOf(`id="${id}"`); if (a < 0) return null; const b = html.indexOf("</script>", a); return { a, b, text: html.slice(a, b) }; };

// ── rail hoodies (PKR product pages) ──
async function rail(html, rows) {
  const list = [];
  for (const r of rows) {
    const front = await img(r, "front", "main");
    // optional colour options: spec.colorways = [{name,hex}, {name,hex,front,side,back}]; the first is the default photo set
    const cws = Array.isArray(r.spec?.colorways) && r.spec.colorways.length > 1
      ? await Promise.all(r.spec.colorways.map(async (c) => ({ name: c.name, hex: c.hex, front: await local(c.front), side: await local(c.side), back: await local(c.back) })))
      : null;
    const cwTxt = cws ? `, colorways:${JSON.stringify(cws)}` : "";
    list.push(`{ name:${JSON.stringify(r.name)}, price:${JSON.stringify("PKR " + num(r.price))}, hanger:true, front:${JSON.stringify(front)}, side:${JSON.stringify((await img(r, "side")) || front)}, back:${JSON.stringify((await img(r, "back")) || front)}, realHanger:true${cwTxt} }`);
  }
  const re = /const PRODUCTS = \[[\s\S]*?\];(\s*window\.__TLR_PRODUCTS)/;
  if (!re.test(html)) throw new Error("PRODUCTS array not found");
  return html.replace(re, (_, tail) => `const PRODUCTS = [${list.join(",")}];${tail}`);
}

// ── main hoodie / zip carousel (the `fa` array in the React bundle) ──
async function showcase(html, rows) {
  const start = html.indexOf('fa=[{"id":"');
  if (start < 0) throw new Error("fa array not found");
  let i = start + 3, depth = 0, inStr = false, esc2 = false;
  for (; i < html.length; i++) {
    const c = html[i];
    if (inStr) { if (esc2) esc2 = false; else if (c === "\\") esc2 = true; else if (c === '"') inStr = false; }
    else if (c === '"') inStr = true; else if (c === "[") depth++; else if (c === "]" && --depth === 0) break;
  }
  const list = [];
  for (const r of rows) {
    const s = { ...(r.spec || {}) };
    for (const [k, im] of [["img", "front"], ["back", "back"], ["side", "side"], ["edge", "edge"]]) {
      const v = await img(r, im) || await local(s[k]);
      if (v) s[k] = v; else delete s[k];
    }
    if (s.colorways) s.colorways = await Promise.all(s.colorways.map(async (c) => ({ ...c, img: await local(c.img), back: await local(c.back) })));
    list.push({ id: r.id, name: r.name, type: r.type || "hoodie", kind: r.kind || "Hoodie", price: Number(r.price), colors: r.colors || {}, desc: r.description || "", pal: r.spec?.pal || [], sizes: r.sizes, spec: s });
  }
  return html.slice(0, start + 3) + JSON.stringify(list) + html.slice(i + 1);
}

// Replace everything from the first card to the end of the last card (cards may have whitespace between them).
function spliceCards(t, cards, out) {
  const a = t.indexOf(cards[0]), last = cards[cards.length - 1], b = t.lastIndexOf(last) + last.length;
  if (a < 0 || b <= a) throw new Error("could not locate the card list");
  return t.slice(0, a) + out.join("\n") + t.slice(b);
}

// The three card sections work on the text of their embedded page (t) and return the new text.
// ── accessories: the first card is the prototype ──
async function accessories(t, rows) {
  const cards = t.match(/<article class="card">[\s\S]*?<\/article>/g);
  if (!cards) throw new Error("accessory cards not found");
  const proto = cards[0], oldName = proto.match(/<div class="nm">([^<]+)<\/div>/)[1];
  const out = [];
  for (const r of rows) {
    const src = await img(r, "main", "front");
    out.push(proto.split(oldName).join(esc(r.name))
      .replace(/<div class="pr">[^<]*<\/div>/, `<div class="pr">Rs. ${num(r.price)}</div>`)
      .replace(/(<div class="ph"><img src=")[^"]*(")/, (_, x, y) => x + src + y));
  }
  return spliceCards(t, cards, out);
}

// ── beauty best-sellers ──
async function beauty(t, rows) {
  const cards = t.match(/<li class="bcard">[\s\S]*?<\/li>/g);
  if (!cards) throw new Error("beauty cards not found");
  const proto = cards[0], oldName = proto.match(/<h3>([^<]+)<\/h3>/)[1];
  const out = [];
  for (const r of rows) {
    const src = await img(r, "main", "front");
    out.push(proto.split(oldName).join(esc(r.name))
      .replace(/<p class="bprice">[\s\S]*?<\/p>/, `<p class="bprice"><b>${rs(r.price)}</b>${r.spec?.compare_at ? `<s>${rs(r.spec.compare_at)}</s>` : ""}</p>`)
      .replace(/(<img class="pic" src=")[^"]*(")/, (_, x, y) => x + src + y));
  }
  return spliceCards(t, cards, out);
}

// ── fragrance: bottle drawings unless a photo is supplied ──
async function fragrance(t, rows) {
  const arts = t.match(/<article class="pc"[\s\S]*?<\/article>/g);
  if (!arts) throw new Error("fragrance cards not found");
  const out = [];
  for (const [n, r] of rows.entries()) {
    const src = await img(r, "main", "front");
    let a = arts[(r.spec?.bottle ?? n) % arts.length]
      .replace(/data-p="\d+"/, `data-p="${Math.round(r.price)}"`)
      .replace(/<span class="tag">[^<]*<\/span>/, `<span class="tag">${esc(r.spec?.tag || "Unisex")}</span>`)
      .replace(/<h3>[^<]*<\/h3>/, `<h3>${esc(r.name)}</h3>`)
      .replace(/<p class="pp">[^<]*<\/p>/, `<p class="pp">Rs. ${num(r.price)}</p>`);
    if (src) a = a.replace(/<div class="pi">[\s\S]*?<\/div>/, `<div class="pi"><img src="${src}" alt="${esc(r.name)}" style="width:100%;height:100%;object-fit:contain"></div>`);
    out.push(a);
  }
  return spliceCards(t, arts, out);
}

// ── footwear showcase (arrays inside the page's script) ──
async function footwear(t, rows) {
  const srcs = [];
  for (const r of rows) srcs.push(await img(r, "front", "main"));
  const reS = /var SRC=\[[^\]]*\];/, reD = /var D=\[[\s\S]*?\];(?=\s*var hero)/;
  if (!reS.test(t) || !reD.test(t)) throw new Error("footwear arrays not found");
  const D = rows.map((r) => { const [a, ...b] = r.name.split(" "); return `{a:${JSON.stringify(a)},b:${JSON.stringify(b.join(" "))},s:${JSON.stringify(r.spec?.subtitle || "")},p:${JSON.stringify(rs(r.price))},c:${JSON.stringify(r.spec?.accent || "#ff5a3c")}}`; });
  return t.replace(reS, () => `var SRC=${JSON.stringify(srcs)};`).replace(reD, () => `var D=[${D.join(",")}];`)
    .replace(/Three pairs from the Taurusly line/, `${words[rows.length] || rows.length} pair${rows.length === 1 ? "" : "s"} from the Taurusly line`);
}

// ── SEO: site address, structured data (JSON-LD), sitemap.xml and robots.txt ──
// SITE_URL is set in Vercel to https://taurusly.com; this is the fallback.
const SITE = (process.env.SITE_URL || "https://taurusly.com").replace(/\/+$/, "");
// Real store policy (owner-confirmed): 7-day returns at the customer's cost; Pakistan-only delivery, PKR 200 flat, 5 to 7 days.
const RETURN_POLICY = { "@type": "MerchantReturnPolicy", applicableCountry: "PK", returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow", merchantReturnDays: 7, returnMethod: "https://schema.org/ReturnByMail", returnFees: "https://schema.org/ReturnShippingFees", returnShippingFeesAmount: { "@type": "MonetaryAmount", value: 200, currency: "PKR" } };
const SHIPPING = { "@type": "OfferShippingDetails", shippingRate: { "@type": "MonetaryAmount", value: 200, currency: "PKR" }, shippingDestination: { "@type": "DefinedRegion", addressCountry: "PK" }, deliveryTime: { "@type": "ShippingDeliveryTime", handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 1, unitCode: "DAY" }, transitTime: { "@type": "QuantitativeValue", minValue: 5, maxValue: 7, unitCode: "DAY" } } };

function seo(html, products) {
  html = html.replaceAll("__SITE_URL__", SITE);
  try {
    const abs = (u) => (/^https?:/.test(u) ? u : SITE + "/" + String(u).replace(/^\//, ""));
    const items = products.filter((p) => p.is_active !== false && !p.spec?.twin && (p.images?.main || p.images?.front)).map((p) => {
      const im = p.images?.main || p.images?.front;
      return { "@type": "Product", name: p.name, ...(p.kind ? { category: p.kind } : {}), ...(im ? { image: abs(im) } : {}), ...(p.description ? { description: p.description } : {}), brand: { "@type": "Brand", name: "Taurusly" },
        offers: { "@type": "Offer", price: Number(p.price).toFixed(2), priceCurrency: p.currency, availability: "https://schema.org/InStock", url: SITE + "/", hasMerchantReturnPolicy: RETURN_POLICY, shippingDetails: SHIPPING } };
    });
    const ld = { "@context": "https://schema.org", "@graph": [
      { "@type": "Organization", "@id": SITE + "/#org", name: "Taurusly", url: SITE + "/", logo: SITE + "/og-image.jpg", sameAs: ["https://www.tiktok.com/@tauruslyofficial"], founder: { "@type": "Person", name: "Hunain Bin Khalid", jobTitle: "CEO and Owner" }, employee: { "@type": "Person", name: "Hunain Bin Khalid", jobTitle: "CEO" }, email: "tauruslyofficial@gmail.com", contactPoint: { "@type": "ContactPoint", telephone: "+92-327-5874358", email: "tauruslyofficial@gmail.com", contactType: "customer service", areaServed: "PK", availableLanguage: ["en"] } },
      faqJsonLd(),
      { "@type": "WebSite", "@id": SITE + "/#site", name: "Taurusly", url: SITE + "/", publisher: { "@id": SITE + "/#org" } },
      { "@type": "ItemList", name: "Taurusly products", itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, item: it })) } ] };
    const tag = '<script type="application/ld+json">' + JSON.stringify(ld).replace(/</g, "\\u003c") + "</script>\n";
    if (!html.includes("application/ld+json")) html = html.replace("</head>", () => tag + "</head>");
    writeFileSync("public/sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${SITE}/</loc><lastmod>${new Date().toISOString().slice(0, 10)}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>\n${EXTRA_URLS.map((u) => `  <url><loc>${u.loc}</loc><lastmod>${new Date().toISOString().slice(0, 10)}</lastmod><priority>${u.priority}</priority></url>\n`).join("")}</urlset>\n`);
    writeFileSync("public/robots.txt", `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /admin-orders\n\nSitemap: ${SITE}/sitemap.xml\n`);
  } catch (e) { console.warn("build-site: seo extras skipped:", e.message); }
  return html;
}

const textSections = { accessories: ["acc-src", accessories], beauty: ["bty-src", beauty], fragrance: ["fr-src", fragrance], footwear: ["fw-src", footwear] };
const wholeSections = { rail, catalog: showcase };

async function main() {
  let html = readFileSync(TEMPLATE, "utf8"), products;
  try { products = await loadProducts(); } catch (e) { console.warn("build-site: keeping the existing page:", e.message); return; }
  const pick = (c) => products.filter((p) => p.collection === c && p.is_active !== false);
  const jobs = [...Object.entries(wholeSections).map(([c, fn]) => [c, null, fn]), ...Object.entries(textSections).map(([c, [id, fn]]) => [c, id, fn])];
  for (const [collection, id, fn] of jobs) {
    const rows = pick(collection);
    if (!rows.length) { console.log(`build-site: ${collection}: no products in database, keeping template`); continue; }
    try {
      html = id ? await swapAsync(html, id, (t) => fn(t, rows)) : await fn(html, rows);
      console.log(`build-site: ${collection}: ${rows.length} product(s)`);
    } catch (e) { console.warn(`build-site: ${collection}: kept template (${e.message})`); }
  }
  html = html.replace("<!--TL_ABOUT-->", () => aboutSection(products));
  try { EXTRA_URLS = generatePages(products, { SITE, RETURN_POLICY, SHIPPING, reviews: await loadReviews(), supabaseUrl: supa().url }); } catch (e) { console.warn("build-site: section/product pages skipped:", e.message); }
  html = seo(html, products);
  writeFileSync(OUT, html);
  console.log(`build-site: wrote ${OUT} (${(html.length / 1024).toFixed(0)} KB)`);
}
async function swapAsync(html, id, fn) { const s = scriptText(html, id); if (!s) throw new Error(`#${id} not found`); return html.slice(0, s.a) + (await fn(s.text)) + html.slice(s.b); }
main().catch((e) => { console.warn("build-site failed, keeping existing page:", e.message); });
