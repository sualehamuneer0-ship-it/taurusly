// Static, crawlable pages generated at build time from the products table:
//   /hoodies, /footwear, /fragrance, /beauty, /accessories   (one per collection group that has active products)
//   /products/<id>                                           (one per active product)
// The storefront itself stays a single app on "/"; these pages give Google (and shoppers) a real address
// for each section and product, each with its own title, description, structured data and an order button.
import { mkdirSync, writeFileSync, rmSync, existsSync } from "node:fs";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const short = (p) => { let d = String(p.description || ""); const pre = p.name + ": "; if (d.startsWith(pre)) d = d.slice(pre.length); return d.charAt(0).toUpperCase() + d.slice(1); };
const money = (p) => (p.currency === "PKR" ? "PKR " + Math.round(Number(p.price)).toLocaleString("en-US") : "$" + Number(p.price).toFixed(0));

export const CATEGORIES = [
  { slug: "hoodies", name: "Hoodies", cols: ["rail", "catalog"], title: "Heavyweight Hoodies in Pakistan | Taurusly", h1: "Heavyweight hoodies", blurb: "Taurusly hoodies are made from heavyweight cotton, garment dyed and cut to drape, in small runs. Cash on delivery across Pakistan." },
  { slug: "footwear", name: "Footwear", cols: ["footwear"], title: "Footwear | Taurusly", h1: "Footwear", blurb: "Footwear from the Taurusly range. Cash on delivery across Pakistan." },
  { slug: "fragrance", name: "Fragrance", cols: ["fragrance"], title: "Fragrance | Taurusly", h1: "Fragrance", blurb: "Fragrance from the Taurusly range. Cash on delivery across Pakistan." },
  { slug: "beauty", name: "Beauty", cols: ["beauty"], title: "Beauty | Taurusly", h1: "Beauty", blurb: "Beauty products from the Taurusly range. Cash on delivery across Pakistan." },
  { slug: "accessories", name: "Accessories", cols: ["accessories"], title: "Accessories | Taurusly", h1: "Accessories", blurb: "Caps, sunglasses, bags and small accessories from the Taurusly range. Cash on delivery across Pakistan." },
];

const CSS = `*{box-sizing:border-box}body{margin:0;background:#f0e6d4;color:#1f1a15;font-family:Inter,system-ui,-apple-system,Segoe UI,sans-serif;line-height:1.6}
a{color:inherit}header.tl{background:#f7f0e3;border-bottom:1px solid rgba(31,26,21,.12)}
.tl-in{max-width:1080px;margin:0 auto;padding:0 20px}
.tl-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 24px;padding:16px 0}
.tl-brand{font-family:"Space Grotesk",Inter,system-ui,sans-serif;font-weight:600;letter-spacing:.2em;text-transform:uppercase;text-decoration:none;font-size:20px}
nav.tl-nav{display:flex;flex-wrap:wrap;gap:6px 22px;font-size:13px;letter-spacing:.12em;text-transform:uppercase}nav.tl-nav a{text-decoration:none;opacity:.8}nav.tl-nav a:hover{opacity:1;text-decoration:underline}
main{padding:36px 0 64px}h1{font-family:"Space Grotesk",Inter,system-ui,sans-serif;font-weight:500;font-size:clamp(28px,4vw,42px);line-height:1.12;margin:0 0 12px}
.crumbs{font-size:13px;opacity:.7;margin:0 0 18px}.lead{max-width:62ch;margin:0 0 28px;font-size:16px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:22px}
.card{background:#f7f0e3;border:1px solid rgba(31,26,21,.1);border-radius:6px;overflow:hidden;display:flex;flex-direction:column}
.card .ph{aspect-ratio:1/1;background:#efe5d2;display:flex;align-items:center;justify-content:center}.card img{width:100%;height:100%;object-fit:contain;display:block}
.card .bd{padding:14px 16px 18px}.card h2{font-size:16px;margin:0 0 4px;font-weight:600}.card h2 a{text-decoration:none}.card .pr{opacity:.7;font-size:14px;margin:0 0 6px}.card p{font-size:14px;margin:0;opacity:.85}
.prod{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:36px;align-items:start}.prod .ph{background:#efe5d2;border-radius:6px;aspect-ratio:1/1;display:flex;align-items:center;justify-content:center}.prod img{width:100%;height:100%;object-fit:contain}
.price{font-size:22px;margin:6px 0 16px}.btns{display:flex;flex-wrap:wrap;gap:10px;margin:22px 0}
.btn{display:inline-block;padding:13px 22px;border-radius:4px;text-decoration:none;font-size:14px;letter-spacing:.08em;text-transform:uppercase;font-weight:600}.btn.p{background:#1f1a15;color:#f0e6d4}.btn.s{border:1px solid #1f1a15}
ul.facts{padding-left:18px;margin:12px 0}.facts li{margin:4px 0}h2.sec{font-size:20px;margin:34px 0 10px;font-family:"Space Grotesk",Inter,system-ui,sans-serif;font-weight:500}
footer.tl{background:#1f1a15;color:#e9e5dc;padding:32px 0;font-size:14px}footer.tl a{color:#e9e5dc}footer.tl p{margin:4px 0}
.reviews{margin-top:10px}.rv{border-top:1px solid #d8ccb6;padding:10px 0}.rv p{margin:4px 0}.rv-st{color:#b7791f;letter-spacing:2px}.rv-none{color:#6b6257}
.rvf{position:relative;margin-top:18px;max-width:520px;display:grid;gap:10px}.rvf h3{margin:0;font-family:"Space Grotesk",Inter,system-ui,sans-serif;font-weight:500}.rvf label{display:grid;gap:4px;font-size:14px}.rvf input,.rvf select,.rvf textarea{font:inherit;padding:10px;border:1px solid #c9bda6;border-radius:4px;background:#fffaf0}.rvf button{justify-self:start;border:0;cursor:pointer}.rv-msg{font-size:13px;color:#6b6257;margin:0}
@media(max-width:720px){.prod{grid-template-columns:1fr;gap:20px}}`;

export function generatePages(products, ctx) {
  const { SITE, RETURN_POLICY, SHIPPING } = ctx;
  const REVIEWS = Array.isArray(ctx.reviews) ? ctx.reviews : [];
  const FN = ctx.supabaseUrl ? ctx.supabaseUrl.replace(/\/$/, "") + "/functions/v1/submit-review" : "";
  const revsOf = (p) => REVIEWS.filter((r) => r.product_id === p.id && r.status !== "pending" && r.status !== "rejected");
  const stars = (n) => "★★★★★".slice(0, n) + "☆☆☆☆☆".slice(0, 5 - n);
  const live = products.filter((p) => p.is_active !== false && !p.spec?.twin && (p.images?.main || p.images?.front || Object.values(p.images || {})[0])); // pages need a photo
  const abs = (u) => (/^https?:/.test(u) ? u : SITE + "/" + String(u).replace(/^\//, ""));
  const imgOf = (p) => { const i = p.images?.main || p.images?.front || Object.values(p.images || {})[0]; return i ? abs(i) : ""; };
  const cats = CATEGORIES.map((c) => ({ ...c, rows: live.filter((p) => c.cols.includes(p.collection)).sort((a, b) => c.cols.indexOf(a.collection) - c.cols.indexOf(b.collection) || (a.sort_order ?? 0) - (b.sort_order ?? 0)) })).filter((c) => c.rows.length);
  const catOf = (p) => cats.find((c) => c.cols.includes(p.collection));
  const urls = [];

  const shell = ({ title, desc, path, ld, body, ogImage }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${SITE}${path}"><meta name="robots" content="index,follow,max-image-preview:large">
<meta property="og:type" content="website"><meta property="og:site_name" content="Taurusly"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}${path}"><meta property="og:image" content="${esc(ogImage || SITE + "/og-image.jpg")}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=Space+Grotesk:wght@500;600&display=swap" media="print" onload="this.media='all'">
<style>${CSS}</style>
<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": ld }).replace(/</g, "\\u003c")}</script>
</head><body>
<header class="tl"><div class="tl-in tl-top"><a class="tl-brand" href="/">Taurusly</a><nav class="tl-nav" aria-label="Shop">${cats.map((c) => `<a href="/${c.slug}">${esc(c.name)}</a>`).join("")}</nav></div></header>
<main><div class="tl-in">${body}</div></main>
<footer class="tl"><div class="tl-in"><p><b>Taurusly</b>. Heavyweight hoodies, footwear, fragrance, beauty and accessories.</p><p>Cash on delivery across Pakistan. Delivery PKR 200, usually 5 to 7 days. Returns within 7 days.</p><p>&copy; 2026 Taurusly &mdash; Owned and operated by Hunain Bin Khalid (CEO and Owner).</p><p>WhatsApp +92 327 5874358 &middot; <a href="mailto:tauruslyofficial@gmail.com">tauruslyofficial@gmail.com</a> &middot; <a href="https://www.tiktok.com/@tauruslyofficial" rel="noopener">TikTok</a></p><p><a href="/">Back to the shop</a></p></div></footer>
</body></html>
`;

  const crumbLd = (items) => ({ "@type": "BreadcrumbList", itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITE + path })) });
  const orgLd = { "@type": "Organization", "@id": SITE + "/#org", name: "Taurusly", url: SITE + "/" };
  const waLink = (p) => "https://wa.me/923275874358?text=" + encodeURIComponent(`Hi Taurusly, I would like to order: ${p.name} (${money(p)})`);
  const clip = (s, n = 155) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…");
  const productLd = (p, path) => ({ "@type": "Product", "@id": SITE + path + "#product", name: p.name, ...(p.kind ? { category: p.kind } : {}), ...(imgOf(p) ? { image: imgOf(p) } : {}), ...(p.description ? { description: p.description } : {}), brand: { "@type": "Brand", name: "Taurusly" },
    offers: { "@type": "Offer", price: Number(p.price).toFixed(2), priceCurrency: p.currency, availability: "https://schema.org/InStock", url: SITE + path, hasMerchantReturnPolicy: RETURN_POLICY, shippingDetails: SHIPPING },
    ...(revsOf(p).length ? { aggregateRating: { "@type": "AggregateRating", ratingValue: (revsOf(p).reduce((a, r) => a + r.rating, 0) / revsOf(p).length).toFixed(1), reviewCount: revsOf(p).length, bestRating: 5, worstRating: 1 },
      review: revsOf(p).map((r) => ({ "@type": "Review", author: { "@type": "Person", name: r.name }, datePublished: String(r.created_at || "").slice(0, 10) || undefined, reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 }, reviewBody: r.comment })) } : {}) });


  const reviewBlock = (p) => {
    const rs_ = revsOf(p);
    const avg = rs_.length ? (rs_.reduce((a, r) => a + r.rating, 0) / rs_.length).toFixed(1) : "";
    const list = rs_.length ? `<p class="rv-sum"><b>${avg}</b> / 5 <span class="rv-st">${stars(Math.round(avg))}</span> (${rs_.length} review${rs_.length === 1 ? "" : "s"})</p>` + rs_.map((r) => `<div class="rv"><span class="rv-st">${stars(r.rating)}</span> <b>${esc(r.name)}</b><p>${esc(r.comment)}</p></div>`).join("") : `<p class="rv-none">No reviews yet. Bought this? Be the first to review it.</p>`;
    const form = FN ? `<form class="rvf" id="rvf" data-fn="${esc(FN)}" data-pid="${esc(p.id)}"><h3>Write a review</h3>
<label>Your name<input name="name" maxlength="60" required autocomplete="name"></label>
<label>Rating<select name="rating" required><option value="">Choose</option><option value="5">5 - Excellent</option><option value="4">4 - Good</option><option value="3">3 - OK</option><option value="2">2 - Poor</option><option value="1">1 - Bad</option></select></label>
<label>Your review<textarea name="comment" rows="4" maxlength="1000" required></textarea></label>
<input name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
<button class="btn p" type="submit">Submit review</button><p class="rv-msg" id="rvm" role="status">Reviews are checked before they appear on the site.</p></form>
<script>(function(){var f=document.getElementById("rvf");if(!f)return;f.addEventListener("submit",function(e){e.preventDefault();var m=document.getElementById("rvm"),b=f.querySelector("button");b.disabled=true;m.textContent="Sending…";var d={product_id:f.dataset.pid};["name","rating","comment","website"].forEach(function(k){d[k]=f.elements[k].value});fetch(f.dataset.fn,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)}).then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j}})}).then(function(x){if(x.ok){f.reset();m.textContent="Thank you! Your review will appear once we have checked it."}else{m.textContent=(x.j&&x.j.error)||"Could not send your review.";b.disabled=false}}).catch(function(){m.textContent="Could not send your review. Please try again.";b.disabled=false})})})();</script>` : "";
    return `<section class="reviews"><h2 class="sec">Customer reviews</h2>${list}${form}</section>`;
  };

  // drop pages from earlier builds so hidden / deleted products and empty sections do not linger
  rmSync("public/products", { recursive: true, force: true });
  for (const c of CATEGORIES) if (existsSync(`public/${c.slug}.html`)) rmSync(`public/${c.slug}.html`);
  mkdirSync("public/products", { recursive: true });

  for (const c of cats) {
    const path = "/" + c.slug;
    const body = `<p class="crumbs"><a href="/">Home</a> / ${esc(c.name)}</p><h1>${esc(c.h1)}</h1><p class="lead">${esc(c.blurb)}</p>
<div class="grid">${c.rows.map((p) => `<article class="card"><a class="ph" href="/products/${esc(p.id)}">${imgOf(p) ? `<img src="${esc(imgOf(p))}" alt="${esc(p.name)}" loading="lazy">` : ""}</a><div class="bd"><h2><a href="/products/${esc(p.id)}">${esc(p.name)}</a></h2><p class="pr">${esc(money(p))}</p>${p.description ? `<p>${esc(short(p))}</p>` : ""}</div></article>`).join("")}</div>
<div class="btns"><a class="btn p" href="/">Shop on Taurusly</a></div>`;
    const ld = [orgLd, { "@type": "CollectionPage", name: c.h1, url: SITE + path, description: c.blurb }, crumbLd([["Home", "/"], [c.name, path]]),
      { "@type": "ItemList", itemListElement: c.rows.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: SITE + "/products/" + p.id, name: p.name })) }];
    writeFileSync(`public/${c.slug}.html`, shell({ title: c.title, desc: clip(c.blurb), path, ld, body, ogImage: imgOf(c.rows[0]) }));
    urls.push({ loc: SITE + path, priority: "0.8" });
  }

  for (const p of live) {
    const c = catOf(p); if (!c) continue;
    const path = "/products/" + p.id;
    const sizes = Array.isArray(p.sizes) && p.sizes.length ? p.sizes.join(", ") : "";
    const body = `<p class="crumbs"><a href="/">Home</a> / <a href="/${c.slug}">${esc(c.name)}</a> / ${esc(p.name)}</p>
<div class="prod"><div class="ph">${imgOf(p) ? `<img src="${esc(imgOf(p))}" alt="${esc(p.name)}">` : ""}</div>
<div><h1>${esc(p.name)}</h1><p class="price">${esc(money(p))}</p>${p.description ? `<p>${esc(p.description)}</p>` : ""}
<ul class="facts">${sizes ? `<li>Sizes: ${esc(sizes)}</li>` : ""}<li>Cash on delivery across Pakistan</li><li>Delivery PKR 200, usually 5 to 7 days after we confirm your order</li><li>Returns within 7 days (return shipping paid by the customer)</li></ul>
<div class="btns"><a class="btn p" href="/">Shop on Taurusly</a><a class="btn s" href="${esc(waLink(p))}" rel="noopener">Order on WhatsApp</a></div></div></div>
${reviewBlock(p)}
<h2 class="sec">More ${esc(c.name.toLowerCase())}</h2><div class="grid">${c.rows.filter((r) => r.id !== p.id).slice(0, 4).map((r) => `<article class="card"><a class="ph" href="/products/${esc(r.id)}">${imgOf(r) ? `<img src="${esc(imgOf(r))}" alt="${esc(r.name)}" loading="lazy">` : ""}</a><div class="bd"><h2><a href="/products/${esc(r.id)}">${esc(r.name)}</a></h2><p class="pr">${esc(money(r))}</p></div></article>`).join("")}</div>`;
    const desc = clip(`${p.description ? p.description.replace(/\s+/g, " ") + " " : ""}${money(p)}. Cash on delivery across Pakistan.`);
    writeFileSync(`public/products/${p.id}.html`, shell({ title: `${p.name} | Taurusly`, desc, path, ld: [orgLd, productLd(p, path), crumbLd([["Home", "/"], [c.name, "/" + c.slug], [p.name, path]])], body, ogImage: imgOf(p) }));
    urls.push({ loc: SITE + path, priority: "0.6" });
  }
  console.log(`build-site: pages: ${cats.length} categor${cats.length === 1 ? "y" : "ies"}, ${urls.length - cats.length} product page(s)`);
  return urls;
}
