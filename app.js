"use strict";
/* Drape — Clothsy AI try-on + honest fit guidance.
   Integration: Clothsy website widget (public key, domain-locked).
   Docs: https://clothsyai.fabricvton.com/docs/api/widget
   Each product renders a [data-clothsy-tryon] element; the widget script
   (loaded once, below) turns it into a Try-it-on button + panel with
   consent, photo upload, generation and a before/after slider. */

const PRODUCTS = [
  { id:"linen-dress", name:"Terracotta Linen Dress", cat:"dress", price:58, img:"images/linen-dress.jpg",
    blurb:"Breezy midi with a defined waist. The piece shoppers most often size-guess wrong.",
    sizes:{XS:{bust:82,waist:64},S:{bust:86,waist:68},M:{bust:92,waist:74},L:{bust:98,waist:80},XL:{bust:106,waist:88}},
    stretch:0.02, fitNote:"Linen gives ~2% with wear; waistband does not stretch.", returnsRisk:0.31 },
  { id:"denim-jacket", name:"Cropped Denim Jacket", cat:"outer", price:72, img:"images/denim-jacket.jpg",
    blurb:"Structured denim, cropped at the natural waist. Layers over dresses and tees.",
    sizes:{XS:{bust:88,waist:80},S:{bust:92,waist:84},M:{bust:98,waist:90},L:{bust:104,waist:96},XL:{bust:112,waist:104}},
    stretch:0.0, fitNote:"Rigid denim, zero stretch. Size for the layer underneath.", returnsRisk:0.24 },
  { id:"oxford-shirt", name:"White Oxford Shirt", cat:"top", price:44, img:"images/oxford-shirt.jpg",
    blurb:"The borrow-from-him staple, cut for her. Tucked, open, or over a dress.",
    sizes:{XS:{bust:90,waist:84},S:{bust:94,waist:88},M:{bust:100,waist:94},L:{bust:106,waist:100},XL:{bust:114,waist:108}},
    stretch:0.01, fitNote:"Intentionally relaxed through the body; shoulders run true.", returnsRisk:0.18 },
  { id:"lavender-hoodie", name:"Lavender Cloud Hoodie", cat:"top", price:49, img:"images/lavender-hoodie.jpg",
    blurb:"Brushed fleece, kangaroo pocket, hood that actually fits over hair.",
    sizes:{XS:{bust:96,waist:90},S:{bust:100,waist:94},M:{bust:106,waist:100},L:{bust:112,waist:106},XL:{bust:120,waist:114}},
    stretch:0.08, fitNote:"Fleece stretches ~8%; most shoppers are happy one size down.", returnsRisk:0.12 },
  { id:"pleated-skirt", name:"Rose Pleated Skirt", cat:"bottom", price:41, img:"images/pleated-skirt.jpg",
    blurb:"Knife pleats that move. Elastic back waist, flat front.",
    sizes:{XS:{bust:0,waist:62},S:{bust:0,waist:66},M:{bust:0,waist:72},L:{bust:0,waist:78},XL:{bust:0,waist:86}},
    stretch:0.10, fitNote:"Elastic back adds ~10% waist give; length hits mid-calf at 165 cm.", returnsRisk:0.27 },
  { id:"tailored-blazer", name:"Charcoal Tailored Blazer", cat:"outer", price:89, img:"images/tailored-blazer.jpg",
    blurb:"Single-button, half-lined. The most returned category in online fashion — try it on first.",
    sizes:{XS:{bust:86,waist:72},S:{bust:90,waist:76},M:{bust:96,waist:82},L:{bust:102,waist:88},XL:{bust:110,waist:96}},
    stretch:0.0, fitNote:"Tailored, no stretch. Button closure is the fit checkpoint.", returnsRisk:0.38 },
  { id:"sun-tee", name:"Sun Graphic Tee", cat:"top", price:26, img:"images/sun-tee.jpg",
    blurb:"Heavyweight cotton with a retro sun print. Boxy by design.",
    sizes:{XS:{bust:92,waist:88},S:{bust:96,waist:92},M:{bust:102,waist:98},L:{bust:108,waist:104},XL:{bust:116,waist:112}},
    stretch:0.05, fitNote:"Boxy cut; size down for a regular fit.", returnsRisk:0.15 },
  { id:"wide-pants", name:"Sage Wide-Leg Pants", cat:"bottom", price:52, img:"images/wide-pants.jpg",
    blurb:"High rise, full leg, pockets deep enough for a phone.",
    sizes:{XS:{bust:0,waist:64},S:{bust:0,waist:68},M:{bust:0,waist:74},L:{bust:0,waist:80},XL:{bust:0,waist:88}},
    stretch:0.03, fitNote:"Waist is the checkpoint; leg is forgiving. Hem pools under 160 cm.", returnsRisk:0.29 },
];
const SIZE_ORDER = ["XS","S","M","L","XL"];
const $ = s => document.querySelector(s);
const store = {
  get(k, d){ try { return JSON.parse(localStorage.getItem("drape:"+k)) ?? d; } catch { return d; } },
  set(k, v){ localStorage.setItem("drape:"+k, JSON.stringify(v)); }
};
let profile = store.get("profile", null);
let lookbook = store.get("lookbook", []);
let sellerView = false;

/* ---------- fit engine ----------
   Estimate body measurements from height/weight/usual size, then pick the
   garment size whose measured dimensions give the ease the shopper prefers.
   Deliberately transparent: every recommendation carries its reason. */
function estimateBody(p){
  const bmi = p.weight / Math.pow(p.height/100, 2);
  let bust = 68 + bmi * 1.55;            // cm, rough population fit
  let waist = 42 + bmi * 1.72;
  if (p.usual){                          // anchor to what she already wears
    const anchor = {XS:[80,62],S:[84,66],M:[90,72],L:[96,78],XL:[104,86]}[p.usual];
    bust = (bust + anchor[0]) / 2; waist = (waist + anchor[1]) / 2;
  }
  return { bust: Math.round(bust), waist: Math.round(waist), bmi: Math.round(bmi*10)/10 };
}
function recommend(product, p){
  if (!p) return null;
  const body = estimateBody(p);
  const easeWanted = { slim: 2, regular: 6, relaxed: 12 }[p.pref] ?? 6;
  let best = null;
  for (const size of SIZE_ORDER){
    const dims = product.sizes[size];
    const checks = [];
    if (dims.bust) checks.push({ part:"bust", ease: dims.bust*(1+product.stretch) - body.bust });
    if (dims.waist) checks.push({ part:"waist", ease: dims.waist*(1+product.stretch) - body.waist });
    const worst = Math.min(...checks.map(c => c.ease));
    const score = Math.abs(worst - easeWanted) + (worst < 0 ? 100 : 0); // never recommend a squeeze
    if (!best || score < best.score) best = { size, score, checks, worst };
  }
  const tight = best.checks.reduce((a,b) => a.ease < b.ease ? a : b);
  const easeTxt = tight.ease < 2 ? "a close, tailored fit" :
                  tight.ease < 8 ? "comfortable ease" : "a relaxed, drapey fit";
  const confidence = best.score < 4 ? "high" : best.score < 9 ? "medium" : "low — between sizes";
  return { ...best, body, confidence,
    reason: `Size ${best.size}: ${Math.round(tight.ease)} cm of ${tight.part} ease on your ~${body[tight.part]} cm ${tight.part} — ${easeTxt}. Confidence: ${confidence}.` };
}

/* ---------- rendering ---------- */
function money(n){ return "$" + n; }
function cardHTML(p){
  const rec = recommend(p, profile);
  const saved = lookbook.includes(p.id);
  const risk = Math.round(p.returnsRisk*100);
  return `<article class="card" data-cat="${p.cat}">
    <img src="${p.img}" alt="${p.name}" loading="lazy">
    <div class="card-body">
      <div class="card-head"><h3>${p.name}</h3><span class="price">${money(p.price)}</span></div>
      <p class="blurb">${p.blurb}</p>
      <p class="fit-note">${p.fitNote}</p>
      ${rec ? `<p class="rec"><strong>Your size: ${rec.size}</strong><span>${rec.reason}</span></p>`
            : `<p class="rec muted-rec">Add a fit profile and Drape will call your size here.</p>`}
      ${sellerView ? `<p class="seller">Seller: baseline return risk ${risk}% · try-on + size call targets the two top return reasons (look &amp; fit) · sizes ${SIZE_ORDER.join("/")}</p>` : ""}
      <div class="card-actions">
        <div data-clothsy-tryon data-product-image="${p.img}" data-product-title="${p.name}"
             data-button-text="Try it on me" data-button-color="#6c4fe0" data-radius="999px"></div>
        <button class="btn small ${saved ? "saved" : ""}" data-save="${p.id}">${saved ? "Saved ✓" : "Save look"}</button>
      </div>
    </div>
  </article>`;
}
function renderGrid(filter="all"){
  $("#grid").innerHTML = PRODUCTS
    .filter(p => filter === "all" || p.cat === filter)
    .map(cardHTML).join("");
  document.querySelectorAll("[data-save]").forEach(b =>
    b.addEventListener("click", () => toggleSave(b.dataset.save)));
  loadClothsyWidget();
}
function renderLookbook(){
  const items = lookbook.map(id => PRODUCTS.find(p => p.id === id)).filter(Boolean);
  $("#lookCount").textContent = items.length;
  $("#lookEmpty").style.display = items.length ? "none" : "";
  $("#lookItems").innerHTML = items.map(p => {
    const rec = recommend(p, profile);
    return `<figure class="look"><img src="${p.img}" alt="${p.name}">
      <figcaption><strong>${p.name}</strong><span>${money(p.price)}${rec ? " · size " + rec.size : ""}</span>
      <button class="linklike" data-remove="${p.id}">Remove</button></figcaption></figure>`;
  }).join("");
  document.querySelectorAll("[data-remove]").forEach(b =>
    b.addEventListener("click", () => toggleSave(b.dataset.remove)));
  $("#lookTotal").textContent = items.length
    ? `Total ${money(items.reduce((s,p)=>s+p.price,0))} · ${items.length} piece${items.length>1?"s":""}` : "";
}
function toggleSave(id){
  lookbook = lookbook.includes(id) ? lookbook.filter(x => x !== id) : [...lookbook, id];
  store.set("lookbook", lookbook);
  renderGrid(document.querySelector(".chip.active").dataset.filter);
  renderLookbook();
  toast(lookbook.includes(id) ? "Saved to your lookbook" : "Removed from lookbook");
}
function toast(msg){
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2200);
}

/* ---------- Clothsy widget ----------
   Loaded once with the public widget key. If the key is still the placeholder
   (demo build), show an honest notice instead of a dead button. */
let widgetLoaded = false;
function loadClothsyWidget(){
  const key = (window.DRAPE_CONFIG || {}).clothsyWidgetKey || "";
  const ready = key.startsWith("clothsy_pub_") && !key.includes("REPLACE_ME");
  $("#keyStatus").textContent = ready
    ? "Try-on powered by Clothsy AI."
    : "Demo build: add a Clothsy widget key in config.js to enable live try-ons.";
  if (!ready){
    document.querySelectorAll("[data-clothsy-tryon]").forEach(el => {
      el.innerHTML = `<button class="btn tryon-demo" type="button">Try it on me</button>`;
      el.querySelector("button").addEventListener("click", () =>
        toast("Live try-on activates once the store's Clothsy widget key is added (config.js)."));
    });
    return;
  }
  if (widgetLoaded) return;           // widget auto-picks-up later-added buttons
  widgetLoaded = true;
  const s = document.createElement("script");
  s.src = "https://api.clothsyai.fabricvton.com/widget/v1.js";
  s.dataset.key = key; s.defer = true;
  document.body.appendChild(s);
}

/* ---------- wiring ---------- */
document.querySelectorAll(".chip").forEach(chip =>
  chip.addEventListener("click", () => {
    document.querySelectorAll(".chip").forEach(c => c.classList.remove("active"));
    chip.classList.add("active"); renderGrid(chip.dataset.filter);
  }));
$("#fitForm").addEventListener("submit", e => {
  e.preventDefault();
  const height = +$("#fHeight").value, weight = +$("#fWeight").value;
  if (!height || !weight){ toast("Height and weight help Drape call your size"); return; }
  profile = { height, weight, usual: $("#fUsual").value, pref: $("#fPref").value };
  store.set("profile", profile);
  const body = estimateBody(profile);
  $("#fitSummary").textContent =
    `Profile saved. Estimated bust ~${body.bust} cm, waist ~${body.waist} cm — every piece below now carries your size call.`;
  $("#heroFit").textContent = "Your size: " + recommend(PRODUCTS[0], profile).size + " · tap Try it on me below";
  renderGrid(document.querySelector(".chip.active").dataset.filter);
  renderLookbook();
});
$("#sellerToggle").addEventListener("click", e => {
  sellerView = !sellerView;
  e.currentTarget.setAttribute("aria-pressed", sellerView);
  e.currentTarget.textContent = sellerView ? "Shopper view" : "Seller view";
  renderGrid(document.querySelector(".chip.active").dataset.filter);
});
$("#copyLook").addEventListener("click", async () => {
  const items = lookbook.map(id => PRODUCTS.find(p => p.id === id)).filter(Boolean);
  if (!items.length){ toast("Save a piece first"); return; }
  const lines = items.map(p => {
    const rec = recommend(p, profile);
    return `• ${p.name} — ${money(p.price)}${rec ? " (my size " + rec.size + ")" : ""}`;
  });
  const text = `My Drape lookbook:\n${lines.join("\n")}\nTotal ${money(items.reduce((s,p)=>s+p.price,0))} — tried on virtually, sized before ordering.`;
  try { await navigator.clipboard.writeText(text); toast("Lookbook summary copied"); }
  catch { toast(text); }
});
/* Demo seed for judges/video: ?demo=1 loads a sample fit profile + lookbook. */
if (new URLSearchParams(location.search).has("demo") && !profile){
  profile = { height:165, weight:58, usual:"M", pref:"regular" };
  lookbook = ["linen-dress","tailored-blazer"];
}
if (profile){
  $("#fHeight").value = profile.height; $("#fWeight").value = profile.weight;
  $("#fUsual").value = profile.usual || ""; $("#fPref").value = profile.pref || "regular";
  $("#heroFit").textContent = "Your size: " + recommend(PRODUCTS[0], profile).size;
}
renderGrid(); renderLookbook();
