// Visible, crawlable text for the storefront: an "About Taurusly" block plus every active product with its description.
// It is rendered from the products table at build time, so new products added in the admin appear here automatically.
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const money = (p) => (p.currency === "PKR" ? "PKR " + Math.round(Number(p.price)).toLocaleString("en-US") : "$" + Number(p.price).toFixed(0));
const short = (p) => { let d = String(p.description || ""); const pre = p.name + ": "; if (d.startsWith(pre)) d = d.slice(pre.length); return d.charAt(0).toUpperCase() + d.slice(1); };
const SLUG = { Hoodies: "hoodies", Footwear: "footwear", Fragrance: "fragrance", Beauty: "beauty", Accessories: "accessories" };
const GROUPS = [
  ["Hoodies", ["rail", "catalog"]],
  ["Footwear", ["footwear"]],
  ["Fragrance", ["fragrance"]],
  ["Beauty", ["beauty"]],
  ["Accessories", ["accessories"]],
];

// Facts here are the store's real policies (owner-confirmed). Keep in step with RETURN_POLICY / SHIPPING in build-site.mjs.
export const FAQ = [
  ["Do you deliver across Pakistan?", "Yes. We deliver anywhere in Pakistan for a flat PKR 200, and orders usually arrive in 5 to 7 days after we confirm them."],
  ["Can I pay cash on delivery?", "Yes. Every order is cash on delivery. We call to confirm your order, and you pay when it arrives."],
  ["What is your return policy?", "You can return an item within 7 days of receiving it. Return shipping is paid by the customer (PKR 200)."],
  ["What sizes do the hoodies come in?", "Our hoodies come in sizes S to XL. Choose your size on the product before adding it to your bag."],
  ["What are Taurusly hoodies made of?", "Heavyweight cotton, garment dyed and cut to drape. They are produced in small runs."],
  ["How do I look after a garment-dyed hoodie?", "Wash it cold and inside out, and dry it away from direct heat. Garment dyeing means colours soften gently with wear."],
  ["Who is the CEO of Taurusly?", "Hunain Bin Khalid is the CEO and Owner of Taurusly. He founded the brand."],
  ["How can I contact Taurusly?", "Our CEO is Hunain Bin Khalid. Message us on WhatsApp on +92 327 5874358 or email tauruslyofficial@gmail.com. You can also follow us on TikTok at @tauruslyofficial. We confirm every order by phone."],
];
export const faqJsonLd = () => ({ "@type": "FAQPage", mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });

export function aboutSection(products) {
  const live = products.filter((p) => p.is_active !== false);
  const blocks = GROUPS.map(([title, cols]) => {
    const rows = live.filter((p) => cols.includes(p.collection)).sort((a, b) => cols.indexOf(a.collection) - cols.indexOf(b.collection) || (a.sort_order ?? 0) - (b.sort_order ?? 0));
    if (!rows.length) return "";
    return `<h3>${rows.some((p) => p.images?.main || p.images?.front) ? `<a href="/${esc(SLUG[title])}">${esc(title)}</a>` : esc(title)}</h3><ul>${rows.map((p) => `<li><b>${(p.images?.main || p.images?.front) && !p.spec?.twin ? `<a href="/products/${esc(p.id)}">${esc(p.name)}</a>` : esc(p.name)}</b> <span class="tl-ab-price">${esc(money(p))}</span>${p.description ? `<br>${esc(short(p))}` : ""}</li>`).join("")}</ul>`;
  }).join("");
  return `<!--TL_ABOUT_START--><section id="about" class="tl-about" aria-label="About Taurusly"><style>
.tl-about{display:none}.tl-about.tl-on{display:block}
.tl-about{background:#1f1a15;color:#e9e5dc;font-family:Inter,system-ui,sans-serif;padding:56px 24px 96px;border-top:1px solid rgba(233,229,220,.12)}
.tl-about .tl-ab-in{max-width:980px;margin:0 auto}
.tl-about h1{font-family:"Space Grotesk",Inter,system-ui,sans-serif;font-weight:500;font-size:clamp(24px,3.4vw,36px);line-height:1.15;margin:0 0 18px;color:#f0e6d4}
.tl-about h2{font-family:"Space Grotesk",Inter,system-ui,sans-serif;font-weight:500;font-size:20px;margin:34px 0 10px;color:#f0e6d4}
.tl-about h3{font-size:13px;letter-spacing:.14em;text-transform:uppercase;font-weight:600;margin:28px 0 10px;color:#8f8b83}
.tl-about p,.tl-about li{font-size:15px;line-height:1.65;color:#cfcac0;max-width:70ch}
.tl-about h3.tl-q{font-size:15px;letter-spacing:0;text-transform:none;font-weight:600;color:#f0e6d4;margin:18px 0 4px}
.tl-about ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px 28px}
.tl-about li{margin:0}.tl-about li b{color:#f0e6d4;font-weight:600}.tl-about a{color:inherit;text-decoration:none}.tl-about a:hover{text-decoration:underline}.tl-ab-price{color:#8f8b83;margin-left:6px}
@media(max-width:600px){.tl-about{padding:44px 18px 110px}.tl-about ul{grid-template-columns:1fr}}
</style><div class="tl-ab-in">
<h1>Taurusly: heavyweight hoodies in Pakistan, with footwear, fragrance and more</h1>
<p>Taurusly is a clothing brand built around the hoodie. Our hoodies are made from heavyweight cotton, garment dyed and cut to drape, and produced in small runs.</p>
<p>Alongside the hoodies you will find footwear, fragrance, beauty and accessories from the same range.</p>
<p>Taurusly (taurusly.com) was founded by Hunain Bin Khalid, who serves as CEO and Owner.</p>
<h2>How ordering works</h2>
<p>Choose your size, add the piece to your bag and place your order. We confirm every order by phone and you pay cash on delivery. If you have a question, message us on WhatsApp.</p>
<h2>Questions we get asked</h2>
${FAQ.map(([q, a]) => `<h3 class="tl-q">${esc(q)}</h3><p>${esc(a)}</p>`).join("")}
<h2>The range</h2>
${blocks}
</div><noscript><style>.tl-about{display:block!important}</style></noscript><script>(function(){var s=document.getElementById("about");if(!s)return;function go(){var r=document.getElementById("root");if(r&&r.offsetHeight>1200&&document.readyState==="complete"){s.classList.add("tl-on");return true}}if(go())return;var t=setInterval(function(){if(go())clearInterval(t)},400);setTimeout(function(){clearInterval(t);s.classList.add("tl-on")},15000)})()</script></section><!--TL_ABOUT_END-->`;
}
