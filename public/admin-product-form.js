/* Add-product form for /admin.
 * Uploads the photos to the public Storage bucket "product-images", saves one row in public.products, then asks the
 * "publish" function to rebuild the storefront. The storefront's build script puts the product into the section's
 * existing markup, so a new product looks exactly like the ones already there.
 * Needs window.__tlAdmin = { sb, url, key, rows(), refresh(), say(text, kind) } from admin.html after sign-in. */
(function () {
  "use strict";

  var BUCKET = "product-images";
  var MAX_BYTES = 5 * 1024 * 1024;
  var TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

  // One entry per place on the storefront. `photos` are the uploads the section can show.
  var SECTIONS = {
    showcase: {
      label: "Main hoodie / zip-up (3D viewer)", collection: "catalog", currency: "PKR_OR_USD", base: 10,
      note: "Use cut-out photos (transparent background, PNG or WebP) of the front, back and side. The 3D viewer turns them into the rotating hoodie.",
      photos: [["front", "Front", true], ["back", "Back", true], ["side", "Side", true], ["edge", "Edge (optional)", false]],
      sizes: "M, L, XL, 2XL"
    },
    rail: {
      label: "Hoodie page (Rs.)", collection: "rail", currency: "PKR", base: 100,
      note: "Shown on the hoodie row with front, side and back photos.",
      photos: [["front", "Front", true], ["side", "Side", true], ["back", "Back", true]],
      sizes: "S, M, L, XL"
    },
    footwear: {
      label: "Footwear", collection: "footwear", currency: "USD", base: 215,
      note: "Use a cut-out photo. The first word of the name is white, the rest takes the accent colour.",
      photos: [["front", "Front (shown on the site)", true], ["back", "Back", true], ["side", "Side", true]],
      sizes: "7, 7.5, 8, 8.5, 9"
    },
    beauty: {
      label: "Beauty", collection: "beauty", currency: "USD", base: 200,
      note: "One product photo.",
      photos: [["main", "Photo", true]], sizes: "One size"
    },
    fragrance: {
      label: "Fragrance", collection: "fragrance", currency: "PKR", base: 210,
      note: "A photo is optional. Without one the site uses one of its bottle drawings.",
      photos: [["main", "Photo (optional)", false]], sizes: "One size"
    },
    accessories: {
      label: "Accessory", collection: "accessories", currency: "PKR", base: 204,
      note: "One product photo.",
      photos: [["main", "Photo", true]], sizes: "One size"
    }
  };

  var css = [
    "#tlpf{border:1px solid var(--line);border-radius:10px;background:var(--panel);color:var(--ink);padding:0;width:min(640px,calc(100vw - 24px));max-height:calc(100vh - 24px)}",
    "#tlpf::backdrop{background:rgba(0,0,0,.45)}",
    "#tlpf form{display:grid;gap:12px;padding:20px;overflow:auto;max-height:calc(100vh - 24px)}",
    "#tlpf h3{margin:0;font-size:19px}",
    "#tlpf label{display:grid;gap:4px;font-size:13px;color:var(--muted)}",
    "#tlpf select,#tlpf textarea{font:inherit;color:inherit;background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:7px 10px;width:100%}",
    "#tlpf .row{display:grid;grid-template-columns:1fr 1fr;gap:12px}",
    "#tlpf [hidden]{display:none!important}",
    "#tlpf .note{font-size:13px;color:var(--muted);margin:0}",
    "#tlpf .photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}",
    "#tlpf .photo{border:1px dashed var(--line);border-radius:8px;padding:8px;display:grid;gap:6px;font-size:13px;color:var(--muted)}",
    "#tlpf .photo img{width:100%;height:110px;object-fit:contain;background:var(--bg);border-radius:6px}",
    "#tlpf .photo input{padding:4px;font-size:12px}",
    "#tlpf .actions{display:flex;gap:10px;justify-content:flex-end;align-items:center}",
    "#tlpf .actions .msg{margin-right:auto}",
    "@media(max-width:520px){#tlpf .row{grid-template-columns:1fr}}"
  ].join("\n");

  var dlg = null, current = "showcase", busy = false;

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") n.textContent = attrs[k];
      else if (k === "class") n.className = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { n.appendChild(c); });
    return n;
  }
  function field(label, input) { return el("label", { text: label }, [input]); }
  function $(id) { return document.getElementById(id); }
  function A() { return window.__tlAdmin; }

  function slug(s) {
    return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  }

  function build() {
    var st = el("style", { text: css });
    document.head.appendChild(st);
    dlg = el("dialog", { id: "tlpf" });
    var form = el("form", { method: "dialog", novalidate: "" });
    form.appendChild(el("h3", { text: "Add a product" }));

    var sel = el("select", { id: "pf_section" });
    Object.keys(SECTIONS).forEach(function (k) { sel.appendChild(el("option", { value: k, text: SECTIONS[k].label })); });
    form.appendChild(field("Where should it appear?", sel));
    form.appendChild(el("p", { class: "note", id: "pf_note" }));

    form.appendChild(el("div", { class: "row" }, [
      field("Name", el("input", { id: "pf_name", maxlength: "80", placeholder: "e.g. Midnight Zip Hoodie" })),
      field("Price", el("input", { id: "pf_price", type: "number", min: "0", step: "0.01", placeholder: "0" }))
    ]));
    form.appendChild(el("div", { class: "row", id: "pf_cur_row" }, [
      field("Currency", (function () {
        var s = el("select", { id: "pf_currency" });
        s.appendChild(el("option", { value: "PKR", text: "PKR (Rs.)" }));
        s.appendChild(el("option", { value: "USD", text: "USD ($)" }));
        return s;
      })()),
      field("Sizes (comma separated)", el("input", { id: "pf_sizes" }))
    ]));

    // section-specific fields; shown or hidden in render()
    form.appendChild(el("div", { class: "row", "data-for": "showcase" }, [
      field("Type", (function () {
        var s = el("select", { id: "pf_type" });
        s.appendChild(el("option", { value: "hoodie", text: "Hoodie / crewneck" }));
        s.appendChild(el("option", { value: "zip", text: "Zip-up" }));
        return s;
      })()),
      field("Description", el("input", { id: "pf_kind", maxlength: "60", placeholder: "e.g. Heavyweight hoodie" }))
    ]));
    form.appendChild(el("div", { class: "row", "data-for": "showcase" }, [
      field("Colour name", el("input", { id: "pf_colname", maxlength: "40", placeholder: "e.g. Midnight black" })),
      field("Colour", el("input", { id: "pf_colhex", type: "color", value: "#222222" }))
    ]));
    var more = el("div", { id: "pf_more" });
    form.appendChild(el("div", { "data-for": "showcase" }, [more, el("button", { type: "button", text: "+ Add another colour" })]));
    more.nextSibling.addEventListener("click", function () {
      more.appendChild(el("div", { class: "photo xcol" }, [
        field("Colour name", el("input", { class: "xn", maxlength: "40" })),
        field("Swatch", el("input", { class: "xh", type: "color", value: "#888888" })),
        field("Front photo *", el("input", { class: "xf", type: "file", accept: "image/jpeg,image/png,image/webp" })),
        field("Back photo", el("input", { class: "xb", type: "file", accept: "image/jpeg,image/png,image/webp" }))
      ]));
    });
    form.appendChild(el("div", { class: "row", "data-for": "footwear" }, [
      field("Short line under the name", el("input", { id: "pf_subtitle", maxlength: "40", placeholder: "e.g. Air Cushion" })),
      field("Accent colour", el("input", { id: "pf_accent", type: "color", value: "#ff5a3c" }))
    ]));
    form.appendChild(el("div", { class: "row", "data-for": "beauty" }, [
      field("Old price to cross out (optional)", el("input", { id: "pf_compare", type: "number", min: "0", step: "0.01" })),
      el("span")
    ]));
    form.appendChild(el("div", { class: "row", "data-for": "fragrance" }, [
      field("Label", (function () {
        var s = el("select", { id: "pf_tag" });
        ["Women", "Men", "Unisex"].forEach(function (t) { s.appendChild(el("option", { value: t, text: t })); });
        return s;
      })()),
      field("Bottle drawing (used when there is no photo)", (function () {
        var s = el("select", { id: "pf_bottle" });
        for (var i = 0; i < 5; i++) s.appendChild(el("option", { value: String(i), text: "Bottle " + (i + 1) }));
        return s;
      })())
    ]));

    form.appendChild(el("div", { class: "photos", id: "pf_photos" }));
    form.appendChild(el("p", { class: "note", text: "Photos: JPG, PNG or WebP, up to 5 MB each." }));

    var cancel = el("button", { type: "button", id: "pf_cancel", text: "Cancel" });
    var save = el("button", { type: "submit", class: "primary", id: "pf_save", text: "Add product" });
    form.appendChild(el("div", { class: "actions" }, [el("div", { class: "msg", id: "pf_msg", role: "status" }), cancel, save]));

    dlg.appendChild(form);
    document.body.appendChild(dlg);

    sel.addEventListener("change", function () { current = sel.value; render(); });
    cancel.addEventListener("click", function () { if (!busy) dlg.close(); });
    form.addEventListener("submit", function (e) { e.preventDefault(); if (!busy) submit(); });
  }

  function msg(t, kind) { var m = $("pf_msg"); m.textContent = t || ""; m.className = "msg" + (kind ? " " + kind : ""); }

  function render() {
    var s = SECTIONS[current];
    $("pf_note").textContent = s.note;
    $("pf_sizes").value = s.sizes;
    var cur = $("pf_currency");
    if (s.currency === "PKR" || s.currency === "USD") { cur.value = s.currency; cur.disabled = true; }
    else { cur.value = "USD"; cur.disabled = false; }  // showcase hoodies are priced in USD today; both are allowed
    dlg.querySelectorAll("[data-for]").forEach(function (n) { n.hidden = n.getAttribute("data-for") !== current; });
    var box = $("pf_photos");
    box.textContent = "";
    s.photos.forEach(function (p) {
      var prev = el("img", { alt: "", hidden: "" });
      var inp = el("input", { type: "file", accept: "image/jpeg,image/png,image/webp", "data-role": p[0] });
      inp.addEventListener("change", function () {
        var f = inp.files && inp.files[0];
        if (!f) { prev.hidden = true; return; }
        prev.src = URL.createObjectURL(f); prev.hidden = false;
      });
      box.appendChild(el("div", { class: "photo" }, [el("span", { text: p[1] + (p[2] ? " *" : "") }), prev, inp]));
    });
    if ($("pf_more")) $("pf_more").textContent = "";
    msg("");
  }

  function readDims(file) {
    return new Promise(function (resolve, reject) {
      var im = new Image(), u = URL.createObjectURL(file);
      im.onload = function () { URL.revokeObjectURL(u); resolve({ w: im.naturalWidth, h: im.naturalHeight }); };
      im.onerror = function () { URL.revokeObjectURL(u); reject(new Error("Could not read " + file.name)); };
      im.src = u;
    });
  }

  async function upload(id, role, file) {
    var ext = TYPES[file.type];
    var path = id + "/" + role + "-" + Date.now().toString(36) + "." + ext;
    var r = await A().sb.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (r.error) throw new Error("Upload failed (" + role + "): " + r.error.message);
    return A().sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  async function submit() {
    var s = SECTIONS[current];
    var name = $("pf_name").value.trim();
    var price = Number($("pf_price").value);
    if (name.length < 2) return msg("Enter a name.", "err");
    if (!(price > 0)) return msg("Enter a price above 0.", "err");

    var files = {};
    for (var i = 0; i < s.photos.length; i++) {
      var role = s.photos[i][0], required = s.photos[i][2];
      var inp = dlg.querySelector('input[data-role="' + role + '"]');
      var f = inp && inp.files && inp.files[0];
      if (!f) { if (required) return msg("Add the " + s.photos[i][1].replace(/ \(.*/, "").toLowerCase() + " photo.", "err"); continue; }
      if (!TYPES[f.type]) return msg(f.name + " must be a JPG, PNG or WebP image.", "err");
      if (f.size > MAX_BYTES) return msg(f.name + " is over 5 MB.", "err");
      files[role] = f;
    }

    var extra = [];
    if (current === "showcase") {
      var boxes = dlg.querySelectorAll(".xcol"), seen = [$("pf_colname").value.trim()];
      if (boxes.length && !seen[0]) return msg("Name the first colour too.", "err");
      for (var k = 0; k < boxes.length; k++) {
        var q = function (c) { return boxes[k].querySelector(c); };
        var x = { name: q(".xn").value.trim(), hex: q(".xh").value, front: q(".xf").files[0], back: q(".xb").files[0] };
        if (!x.name || !x.front || seen.indexOf(x.name) > -1) return msg("Each extra colour needs a different name and a front photo.", "err");
        if ([x.front, x.back].some(function (f) { return f && (!TYPES[f.type] || f.size > MAX_BYTES); })) return msg("Colour photos must be JPG, PNG or WebP, up to 5 MB.", "err");
        seen.push(x.name); extra.push(x);
      }
    }

    busy = true; $("pf_save").disabled = true;
    try {
      // unique id from the name
      var taken = {}; (A().rows() || []).forEach(function (r) { taken[r.id] = 1; });
      var base = slug(name) || "product", id = base, n = 2;
      while (taken[id]) id = base + "-" + n++;

      msg("Checking photos…");
      var spec = {}, images = {}, colors = {};
      if (current === "showcase") {
        var fd = await readDims(files.front), sd = await readDims(files.side);
        var H = 0.8;
        spec = { h: H, w: +(H * fd.w / fd.h).toFixed(3), sideW: +(H * sd.w / sd.h).toFixed(4), own: false, dy: 0.04 };
        var cn = $("pf_colname").value.trim();
        if (cn) colors[cn] = $("pf_colhex").value;
      }
      if (current === "footwear") { spec.subtitle = $("pf_subtitle").value.trim(); spec.accent = $("pf_accent").value; }
      if (current === "beauty" && Number($("pf_compare").value) > price) spec.compare_at = Number($("pf_compare").value);
      if (current === "fragrance") { spec.tag = $("pf_tag").value; spec.bottle = Number($("pf_bottle").value); }

      var roles = Object.keys(files);
      for (var j = 0; j < roles.length; j++) {
        msg("Uploading photo " + (j + 1) + " of " + roles.length + "…");
        images[roles[j]] = await upload(id, roles[j], files[roles[j]]);
      }
      if (images.front && !images.main) images.main = images.front;

      if (extra.length) spec.colorways = [];
      for (var m = 0; m < extra.length; m++) {
        msg("Uploading colour " + extra[m].name + "…");
        colors[extra[m].name] = extra[m].hex;
        spec.colorways.push({ name: extra[m].name, img: await upload(id, "c" + m + "-front", extra[m].front),
          back: extra[m].back ? await upload(id, "c" + m + "-back", extra[m].back) : "" });
      }

      msg("Saving…");
      var last = await A().sb.from("products").select("sort_order").eq("collection", s.collection).order("sort_order", { ascending: false }).limit(1);
      var order = last.data && last.data.length ? Number(last.data[0].sort_order) + 1 : s.base;
      var type = current === "showcase" ? $("pf_type").value : current === "rail" ? "hoodie" : current;
      var kind = current === "showcase" ? ($("pf_kind").value.trim() || (type === "zip" ? "Zip-up hoodie" : "Hoodie"))
        : { rail: "Hoodie", footwear: "Footwear", beauty: "Beauty", fragrance: "Fragrance", accessories: "Accessory" }[current];
      var sizes = $("pf_sizes").value.split(",").map(function (x) { return x.trim(); }).filter(Boolean);
      var row = {
        id: id, name: name, type: type, kind: kind, price: price, currency: $("pf_currency").value,
        sizes: sizes.length ? sizes : ["One size"], colors: colors, spec: spec, images: images,
        collection: s.collection, sort_order: order, is_active: true
      };
      var ins = await A().sb.from("products").insert(row).select();
      if (ins.error) throw new Error(ins.error.message);

      msg("Publishing to the live site…");
      var pub = await publish();
      dlg.close();
      await A().refresh();
      A().say(pub.ok ? "Added “" + name + "”. The live site updates in about a minute." : "Added “" + name + "”. " + pub.text, pub.ok ? "ok" : "err");
    } catch (e) {
      msg(e.message || String(e), "err");
    } finally {
      busy = false; $("pf_save").disabled = false;
    }
  }

  // Ask the publish function to rebuild the storefront. Never throws; returns { ok, text }.
  async function publish() {
    try {
      var sess = await A().sb.auth.getSession();
      var token = sess.data && sess.data.session && sess.data.session.access_token;
      var r = await fetch(A().url.replace(/\/$/, "") + "/functions/v1/publish", {
        method: "POST", headers: { Authorization: "Bearer " + token, apikey: A().key, "Content-Type": "application/json" }, body: "{}"
      });
      var j = {}; try { j = await r.json(); } catch (_e) { /* no body */ }
      if (r.ok) return { ok: true, text: "" };
      if (j.error === "not_configured") return { ok: false, text: "It is saved, but the live-site rebuild is not connected yet (the Vercel deploy hook is missing)." };
      return { ok: false, text: "It is saved, but the live site was not rebuilt: " + (j.error || r.status) };
    } catch (e) {
      return { ok: false, text: "It is saved, but the live site was not rebuilt: " + (e.message || e) };
    }
  }

  window.TLProductForm = {
    open: function () {
      if (!A()) return;
      if (!dlg) build();
      $("pf_section").value = current;
      $("pf_name").value = ""; $("pf_price").value = "";
      render();
      dlg.showModal();
    },
    publish: publish
  };
})();
