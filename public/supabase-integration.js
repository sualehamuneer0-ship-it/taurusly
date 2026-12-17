/* Taurusly ⇄ Supabase glue: checkout, newsletter and rail "Add to cart".  No build step, no SDK: plain fetch. */
(function () {
  var C = window.TAURUSLY_CONFIG || {};
  var live = C.SUPABASE_URL && !/YOUR-PROJECT-REF/.test(C.SUPABASE_URL);
  var H = { apikey: C.SUPABASE_ANON_KEY, Authorization: "Bearer " + C.SUPABASE_ANON_KEY, "Content-Type": "application/json" };

  function money(n, cur) { return cur === "PKR" ? "PKR " + Math.round(n).toLocaleString("en-US") : "$" + Number(n).toFixed(0); }
  function post(path, body, extra) {
    return fetch(C.SUPABASE_URL + path, { method: "POST", headers: Object.assign({}, H, extra || {}), body: JSON.stringify(body) });
  }

  /* ── newsletter (form lives inside the accessories iframe, which posts the address up to us) ── */
  window.addEventListener("message", function (e) {
    var email = e.data && e.data.tlrNewsletter;
    if (!live || typeof email !== "string") return;
    post("/rest/v1/newsletter_subscribers", { email: email.trim().slice(0, 254) },
      { Prefer: "resolution=ignore-duplicates,return=minimal" }).catch(function () {});
  });

  /* ── rail hoodies (PKR product pages) → the shared bag ── */
  window.__tlrCustom = {};
  document.addEventListener("taurusly:add", function (e) {
    var d = e.detail || {}, p = d.product, add = window.__tlrAddToBag;
    if (!p || !add) return;
    var slug = String(p.name).toLowerCase().replace(/\s+/g, "-");
    var price = Number(String(p.price).replace(/[^\d.]/g, ""));
    var custom = d.custom ? Object.assign({ id: "c" + Math.abs(hash(JSON.stringify(d.custom))).toString(36) }, d.custom) : null;
    var hex = custom && (custom.outer || custom.inner) || "#8a8780";
    var cw = p.color && (p.colorways || []).filter(function (c) { return c.name === p.color; })[0];
    var colorName = cw ? cw.name : "Classic", colorHex = cw ? cw.hex : "#8a8780", colors = {}; colors[colorName] = colorHex;
    if (cw) slug += "-" + colorName.toLowerCase();
    add({ product: { id: slug, name: p.name, price: price, currency: "PKR", spec: { img: p.front }, colors: colors },
          color: colorName, size: d.size, custom: custom && { id: custom.id, hex: hex } });
    if (custom) window.__tlrCustom[slug + "-Custom-" + d.size + "-" + custom.id] = d.custom;
  }, true); // capture phase: still fires if the event is dispatched without bubbling
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

  /* ── Footwear / Beauty / Fragrance / Accessories pages (iframes) → the shared bag ──
     Their own "Add" buttons only toggled a label. We listen inside each same-origin iframe, look the item up
     in the products table (so the bag always carries the database price) and add it to the main bag. */
  var SECTIONS = "footwear,beauty,fragrance,accessories", catalog = null;
  function norm(s) { return String(s || "").toLowerCase().replace(/\s+/g, " ").trim(); }
  function loadCatalog() {
    if (!live) return;
    fetch(C.SUPABASE_URL + "/rest/v1/products?select=id,name,price,currency,sizes,images&is_active=eq.true&collection=in.(" + SECTIONS + ")", { headers: H })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) { catalog = {}; rows.forEach(function (p) { catalog[norm(p.name)] = p; }); })
      .catch(function () {});
  }
  var toastT;
  function toast(msg) {
    var n = document.getElementById("tl-toast");
    if (!n) { n = document.createElement("div"); n.id = "tl-toast"; n.setAttribute("role", "status");
      n.style.cssText = "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:100002;background:#161616;color:#fff;padding:11px 18px;border-radius:999px;font:600 13px Inter,system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.3);transition:opacity .25s";
      document.body.appendChild(n); }
    n.textContent = msg; n.style.opacity = "1"; clearTimeout(toastT); toastT = setTimeout(function () { n.style.opacity = "0"; }, 2600);
  }
  function itemName(btn, doc) {
    if (btn.id === "buy") { var nm = doc.getElementById("nm"); return nm && nm.textContent; }          // footwear: product shown on screen
    if (btn.dataset && btn.dataset.name) return btn.dataset.name;                                      // beauty
    var card = btn.closest(".pc,.card,article,li");                                                    // fragrance / accessories
    var el = card && card.querySelector("h3,.nm");
    return el && el.textContent;
  }
  function chosenSize(btn, doc, p) {                       // footwear page has its own size picker
    var on = btn.id === "buy" && doc.querySelector("#sizes button.on"), v = on && on.textContent.trim();
    return v && p.sizes.indexOf(v) >= 0 ? v : p.sizes[0];
  }
  function hookFrame(f) {
    var doc; try { doc = f.contentDocument; } catch (e) { return; }
    if (!doc || doc.__tlHooked) return; doc.__tlHooked = true;
    /* In-page links (href="#", "#shop"...) inside these embedded pages would resolve against the website's own address
       and load the whole site again inside the frame. Keep them in the page: scroll instead of navigating. */
    doc.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a[href]"); if (!a) return;
      var h = a.getAttribute("href"); if (!h || h.charAt(0) !== "#") return;
      e.preventDefault();
      var t = h.length > 1 ? doc.getElementById(h.slice(1)) : null, label = (a.textContent || "") + " " + (a.getAttribute("aria-label") || "");
      if (!t && /\bshop\b|collection|new arrivals/i.test(label)) t = doc.getElementById("best-sellers") || doc.querySelector(".grid");
      try {
        if (t) t.scrollIntoView({ behavior: "smooth", block: "start" });
        else if (/\bhome\b|taurusly/i.test(label)) (doc.scrollingElement || doc.documentElement).scrollTo({ top: 0, behavior: "smooth" });
      } catch (err) {}
    });
    doc.addEventListener("click", function (e) {
      var btn = e.target.closest && e.target.closest("#buy,.add,.badd"); if (!btn) return;
      var p = catalog && catalog[norm(itemName(btn, doc))];
      if (!p) return; // not in the catalog: leave the page's own behaviour alone
      if (!window.__tlrAddToBag) return;
      window.__tlrAddToBag({ product: { id: p.id, name: p.name, price: Number(p.price), currency: p.currency,
        spec: { img: (p.images && (p.images.main || p.images.front)) || "assets/fragrance-bottle.svg" }, colors: { Standard: "#8a8780" } }, color: "Standard", size: chosenSize(btn, doc, p) });
      toast("Added to bag: " + p.name + ". Go back to the shop to check out.");
    }, true);
  }
  function watchFrames() {
    document.querySelectorAll("iframe").forEach(function (f) { f.addEventListener("load", function () { hookFrame(f); }); hookFrame(f); });
    new MutationObserver(function (ms) { ms.forEach(function (m) { m.addedNodes.forEach(function (n) {
      var fs = n.nodeType === 1 ? (n.tagName === "IFRAME" ? [n] : [].slice.call(n.querySelectorAll("iframe"))) : [];
      fs.forEach(function (f) { f.addEventListener("load", function () { hookFrame(f); }); hookFrame(f); });
    }); }); }).observe(document.documentElement, { childList: true, subtree: true });
  }
  loadCatalog();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watchFrames); else watchFrames();

  /* ── checkout ── */
  var CSS = ".tlc{position:fixed;inset:0;z-index:100000;background:rgba(22,22,22,.55);display:flex;align-items:center;justify-content:center;padding:16px;font:14px/1.4 Inter,system-ui,sans-serif;color:#161616}" +
    ".tlc form,.tlc .ok{background:#F7F5F1;width:min(460px,100%);max-height:92vh;overflow:auto;padding:26px;border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.3)}" +
    ".tlc h3{font:700 22px 'Space Grotesk',Inter,sans-serif;margin:0 0 4px}.tlc p{margin:0 0 14px;color:#8a8780}" +
    ".tlc label{display:block;font-size:12px;font-weight:500;margin:10px 0 4px}" +
    ".tlc input,.tlc textarea{width:100%;box-sizing:border-box;border:1px solid #dcd8d0;border-radius:8px;background:#fff;padding:10px 12px;font:inherit}" +
    ".tlc input:focus,.tlc textarea:focus{outline:2px solid #c4552f;border-color:transparent}" +
    ".tlc .sum{margin:16px 0;padding:12px;background:#fff;border:1px solid #dcd8d0;border-radius:8px;font-size:13px}.tlc .sum div{display:flex;justify-content:space-between;gap:12px;padding:2px 0}" +
    ".tlc .row{display:flex;gap:10px;margin-top:16px}.tlc button,.tlc a.b{flex:1;text-align:center;text-decoration:none;cursor:pointer;border:0;border-radius:999px;padding:12px;font:600 14px Inter,sans-serif}" +
    ".tlc .go{background:#161616;color:#fff}.tlc .go[disabled]{opacity:.5}.tlc .no{background:transparent;border:1px solid #dcd8d0;color:#161616}.tlc .err{color:#b3261e;margin-top:10px;min-height:1em}" +
    ".tlc .pay{display:flex;gap:12px;align-items:center;margin-top:14px;padding:12px;border:1.5px solid #161616;border-radius:8px;background:#fff}" +
    ".tlc .pay .dot{flex:none;width:16px;height:16px;border-radius:50%;border:5px solid #161616;background:#fff}.tlc .pay b{display:block;font-size:14px}.tlc .pay small{color:#8a8780;font-size:12px}" +
    ".tlc .hp{position:absolute;left:-9999px}";
  function el(html) { var d = document.createElement("div"); d.innerHTML = html; return d.firstElementChild; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  window.__tlrCheckout = function (items) {
    if (!live) { alert("Checkout isn't connected yet. Add your Supabase URL and anon key in config.js."); return; }
    if (!document.getElementById("tlc-css")) { var s = document.createElement("style"); s.id = "tlc-css"; s.textContent = CSS; document.head.appendChild(s); }
    var sum = items.map(function (i) { return "<div><span>" + esc(i.name) + " · " + esc(i.size) + " × " + i.qty + "</span><b>" + money(i.price * i.qty, i.cur) + "</b></div>"; }).join("");
    var box = el('<div class="tlc" role="dialog" aria-modal="true" aria-label="Checkout"><form>' +
      "<h3>Checkout</h3><p>We'll confirm your order by phone before it ships.</p>" +
      '<div class="sum">' + sum + "</div>" +
      '<label>Full name<input name="name" required maxlength="100" autocomplete="name"></label>' +
      '<label>Email<input name="email" type="email" required maxlength="254" autocomplete="email"></label>' +
      '<label>Phone<input name="phone" type="tel" required maxlength="25" autocomplete="tel"></label>' +
      '<label>Address<input name="address" required maxlength="300" autocomplete="street-address"></label>' +
      '<label>City<input name="city" required maxlength="80" autocomplete="address-level2"></label>' +
      '<label>Notes (optional)<textarea name="notes" rows="2" maxlength="500"></textarea></label>' +
      '<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<div class="pay"><span class="dot"></span><div><b>Cash on Delivery</b><small>Pay in cash when your order arrives at your door.</small></div></div>' +
      '<div class="err" role="alert"></div><div class="row"><button type="button" class="no">Cancel</button><button class="go">Place order</button></div></form></div>');
    document.body.appendChild(box);
    var f = box.querySelector("form"), err = box.querySelector(".err"), go = box.querySelector(".go");
    box.querySelector(".no").onclick = function () { box.remove(); };
    f.onsubmit = function (ev) {
      ev.preventDefault(); err.textContent = ""; go.disabled = true; go.textContent = "Placing…";
      var v = Object.fromEntries(new FormData(f).entries());
      v.items = items.map(function (i) {
        return { key: i.key, name: i.name, size: i.size, color: i.color, qty: i.qty, custom: window.__tlrCustom[i.key] || null };
      });
      post("/functions/v1/create-order", v).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          if (!res.ok) throw new Error(res.j.error || "Something went wrong.");
          var nos = res.j.orders.map(function (o) { return o.order_no; }).join(", ");
          box.innerHTML = '<div class="ok"><h3>Thank you!</h3><p>Your order <b>' + esc(nos) + "</b> is in. We'll confirm it by phone. Please keep the amount ready for cash on delivery.</p>" +
            '<div class="row"><button class="go" id="tlc-done">Done</button></div></div>';
          box.querySelector("#tlc-done").onclick = function () { location.reload(); }; // clears the bag
        })
        .catch(function (e) { err.textContent = e.message; go.disabled = false; go.textContent = "Place order"; });
    };
    box.addEventListener("keydown", function (e) { if (e.key === "Escape") box.remove(); });
    f.querySelector("input").focus();
  };
})();
