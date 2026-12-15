/* MedLuxe Travel: renders the shared header, footer and the data-driven pages from data.js. */
(function () {
  "use strict";
  var M = window.MLX;
  if (!M) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var page = document.body.getAttribute("data-page") || "home";
  var MAIL = "mailto:" + M.EMAIL + "?subject=" + encodeURIComponent("Private consultation request");
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var slug = function (s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); };
  var countryKeys = Object.keys(M.C);

  var NAV = [["treatments.html", "Treatments", "treatments"], ["destinations.html", "Destinations", "destinations"], ["hospitals.html", "Hospitals", "hospitals"],
    ["surgeons.html", "Surgeons", "surgeons"], ["partners.html", "Partners", "partners"], ["how-it-works.html", "How it works", "how-it-works"], ["guides.html", "Guides", "guides"], ["about.html", "About", "about"]];

  var TITLES = { treatments: "Dental, Hair and Cosmetic Treatments Abroad | Medluxe Travel", destinations: "Treatment Destinations Abroad | Medluxe Travel", hospitals: "Hospitals and Clinics Abroad | Medluxe Travel",
    surgeons: "Surgeons and Specialists Abroad | Medluxe Travel", partners: "Partner Hospitals and Clinics | Medluxe Travel", "how-it-works": "How Medical Travel with Medluxe Works | Medluxe Travel", guides: "Guides to Treatment Abroad | Medluxe Travel" };
  if (page !== "home" && TITLES[page]) document.title = TITLES[page]; /* pages with their own <title> (US, privacy, terms) keep it */

  /* ---------- shared chrome ---------- */
  var BRAND = 'Med<b>luxe</b> Travel';
  function header() {
    var links = NAV.map(function (n) { return '<a href="' + n[0] + '"' + (n[2] === page ? ' aria-current="page"' : "") + ">" + n[1] + "</a>"; }).join("");
    return '<div class="wrap bar"><a class="brand" href="index.html" aria-label="Medluxe Travel, home">'+BRAND+'</a>' +
      '<button class="menu" id="menuBtn" type="button" aria-expanded="false" aria-controls="nav">Menu</button>' +
      '<nav id="nav" data-open="false" aria-label="Main">' + links + '<a class="btn btn-sm" href="' + MAIL + '">Request a consultation</a></nav></div>';
  }
  function footer() {
    var col = function (t, items) { return "<div><h4>" + t + "</h4><ul>" + items.map(function (i) { return "<li>" + i + "</li>"; }).join("") + "</ul></div>"; };
    var link = function (h, t) { return '<a href="' + h + '">' + t + "</a>"; };
    return '<div class="wrap foot"><div class="foot-grid"><div class="foot-brand"><a class="brand" href="index.html" aria-label="Medluxe Travel, home">'+BRAND+'</a><p>Private medical travel with accredited hospitals and surgeons.</p><ul class="foot-contact"><li><a href="mailto:' + M.EMAIL + '">' + M.EMAIL + "</a></li><li>" + M.SITE + "</li><li>" + M.SOCIAL + "</li></ul></div>" +
      col("Explore", NAV.slice(0, 5).map(function (n) { return link(n[0], n[1]); })) +
      col("Get started", [link("how-it-works.html", "How it works"), link("how-it-works.html#faq", "Questions"), link("us.html", "For patients in the US"), link("hair-transplant-abroad.html", "Hair transplant abroad"), link("dental-work-abroad.html", "Dental work abroad"), link("cosmetic-surgery-abroad.html", "Cosmetic surgery abroad")]) +
      col("Company", [link("about.html", "About us"), link("contact.html", "Contact"), link("privacy.html", "Privacy"), link("terms.html", "Terms"), link(MAIL, "Request a consultation")]) + "</div>" +
      '<p class="legal">© 2026 Medluxe Travel LLC. Medluxe Travel is an independent concierge and referral service; we do not provide medical care ourselves. We may receive a referral fee from the hospitals, clinics and surgeons we recommend, and we share a portion of that fee back to you as a discount when you book through us. Nothing on this site is medical advice. Prices and savings are estimates and change by clinic, procedure and season.</p></div>';
  }
  var hdr = $("#hdr"), ftr = $("#ftr");
  if (hdr) hdr.innerHTML = header();
  if (ftr) ftr.innerHTML = footer();

  function cta(text) {
    return '<div class="band"><div class="wrap"><h2>' + (text || "Compare your options with a coordinator") + '</h2><a class="btn" href="' + MAIL + '">Request a private consultation</a></div></div>';
  }
  function chips(id, current) {
    var items = [["all", "All countries"]].concat(countryKeys.map(function (k) { return [k, M.C[k].name]; }));
    return '<div class="chips" id="' + id + '" role="group" aria-label="Filter by country">' + items.map(function (it) {
      return '<button class="chip" type="button" data-f="' + it[0] + '" aria-pressed="' + (current === it[0]) + '">' + it[1] + "</button>";
    }).join("") + "</div>";
  }
  function head(title, lead) { return '<div class="wrap pagehead"><a class="lnk" href="index.html">&larr; Back to Medluxe Travel</a><h1>' + title + "</h1><p class=\"lede\">" + lead + "</p></div>"; }
  function qs(name) { var v = new URLSearchParams(window.location.search).get(name); return v && M.C[v] ? v : "all"; }
  var CNAME = function (k) { return M.C[k].name; };
  var dot = function (k) { return '<span class="dot" style="--c:var(--' + k + ')"></span>'; };

  /* ---------- helpers for the card system ---------- */
  var mono2 = function (s) { var w = String(s).split(/\s+/).filter(Boolean); return ((w[0] || "")[0] || "") + ((w[1] || "")[0] || ""); };
  var initials = function (s) { var w = String(s).replace(/\b(Dr\.?|Prof\.?)\s+/g, "").replace(/,.*$/, "").split(/\s+/).filter(Boolean); return ((w[0] || "")[0] || "") + ((w.length > 1 ? w[w.length - 1] : "")[0] || ""); };
  function subnav(items) {
    return '<nav class="subnav" aria-label="On this page"><div class="wrap">' + items.map(function (i) { return '<a href="#' + i[0] + '">' + i[1] + "</a>"; }).join("") + "</div></nav>";
  }

  /* ---------- home ---------- */
  function home() {
    var p = $("#pillars"), t = $("#top"), f = $("#flag"), s = $("#steps");
    if (p) p.innerHTML = '<div class="bento">' + M.PILLARS.map(function (x, i) { return '<article class="tile b' + (i + 1) + '" style="--d:' + i + '"><h3>' + x[0] + "</h3><p>" + x[1] + "</p></article>"; }).join("") + "</div>";
    var hue = { dental: "tr", hair: "th", aesthetic: "kr" };
    if (t) t.innerHTML = '<div class="tall-row">' + M.TOP.map(function (x, i) {
      return '<a class="tile tall" style="--c:var(--' + (hue[x[0]] || "tr") + ');--d:' + i + '" href="treatments.html#' + x[0] + '"><h3>' + x[1] + "</h3><p>" + x[2] + '</p><span class="go" aria-hidden="true">&rsaquo;</span></a>'; }).join("") + "</div>";
    if (f) {
      f.innerHTML = '<div class="rail-wrap"><div class="rail" id="rail">' + M.FLAGSHIP.map(function (name) {
        var h = M.H.filter(function (x) { return x.n === name; })[0]; if (!h) return "";
        return '<a class="tile slide" style="--c:var(--' + h.c + ')" href="partners.html#' + slug(h.n) + '"><span class="mono">' + mono2(h.n) + "</span><h3>" + h.n + '</h3><p class="meta">' + h.t + " &middot; " + h.city + ", " + CNAME(h.c) + '</p><span class="go" aria-hidden="true">&rsaquo;</span></a>'; }).join("") +
        '</div><div class="rail-btns"><button type="button" id="railPrev" aria-label="Previous">&lsaquo;</button><button type="button" id="railNext" aria-label="Next">&rsaquo;</button></div></div>';
      var rail = $("#rail"), prev = $("#railPrev"), next = $("#railNext");
      var upd = function () { prev.disabled = rail.scrollLeft < 4; next.disabled = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 4; };
      prev.addEventListener("click", function () { rail.scrollBy({ left: -rail.clientWidth * 0.8, behavior: "smooth" }); });
      next.addEventListener("click", function () { rail.scrollBy({ left: rail.clientWidth * 0.8, behavior: "smooth" }); });
      rail.addEventListener("scroll", upd, { passive: true }); window.addEventListener("resize", upd); upd();
    }
    var pl = $(".plate");
    if (pl) {
      var tag = ($("span", pl) || {}).textContent || "";
      var parts = tag.match(/[^.]+\./g) || [];
      var ico = [
        '<path d="M12 3 4.5 6v5.5c0 4.4 3.1 8.2 7.5 9.5 4.4-1.300 7.500-5.100 7.500-9.500V6L12 3Z" stroke-linejoin="round"/><path d="m8.800 12 2.400 2.400 4.200-4.600" stroke-linecap="round" stroke-linejoin="round"/>',
        '<circle cx="12" cy="8.500" r="3.500"/><path d="M5 20c.6-3.600 3.500-5.500 7-5.500s6.400 1.900 7 5.500" stroke-linecap="round"/>',
        '<path d="M5 12h14m0 0-5-5m5 5-5 5" stroke-linecap="round" stroke-linejoin="round"/>'
      ];
      var points = parts.map(function (x, i) {
        return '<li class="glass pl-point"><span class="pl-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">' + (ico[i] || ico[2]) + "</svg></span><span>" + x.trim() + "</span></li>";
      }).join("");
      var rows = countryKeys.map(function (k) { return '<div class="pl-row"><span><i style="--c:var(--' + k + ')"></i>' + CNAME(k) + "</span><b>" + M.C[k].save + "</b></div>"; }).join("");
      pl.innerHTML = '<ul class="pl-points">' + points + '</ul><div class="glass pl-card"><span class="pl-kick">Typical saving vs US</span><div class="pl-big">' + M.C.tr.save + '</div><div class="pl-rows">' + rows + "</div></div>";
    }
    if (s) s.innerHTML = '<div class="steps-grid">' + M.STEPS.map(function (x, i) { return '<article class="tile step" style="--d:' + i + '"><span class="num">' + (i + 1) + "</span><h3>" + x[0] + "</h3><p>" + x[1] + "</p></article>"; }).join("") + "</div>";
  }

  /* ---------- treatments ---------- */
  function treatments() {
    var html = head("Treatments", "What each procedure involves, how long it takes, and which of our four destinations suits it best. For exact pricing, ask for a written quote.");
    html += subnav(M.TREAT.map(function (t) { return [t.k, t.label]; }));
    html += M.TREAT.map(function (t) {
      return '<section id="' + t.k + '"><div class="wrap"><div class="feature"><div class="f-head"><h2>' + t.label + '</h2><p class="lede">' + t.lead + "</p>" +
        '<p class="acts"><a class="btn" href="mailto:' + M.EMAIL + "?subject=" + encodeURIComponent(t.label + " quote request") + '">Get a ' + t.label.toLowerCase() + " quote</a></p></div>" +
        '<div class="f-cards"><article class="tile"><span class="kick">What\'s included</span><p>' + t.incl + '</p></article><article class="tile"><span class="kick">Typical timeline</span><p>' + t.time + "</p></article>" +
        '<article class="tile wide"><span class="kick">Best destinations</span><ul class="plain">' + t.best.map(function (b) { return "<li>" + dot(b[0]) + "<span>" + b[1] + ' <a class="lnk" href="destinations.html#' + b[0] + '">' + CNAME(b[0]) + " guide</a></span></li>"; }).join("") + "</ul></article></div></div></div></section>";
    }).join("");
    $("#app").innerHTML = html + cta();
  }

  /* ---------- destinations ---------- */
  function destinations() {
    var html = head("Destinations", "What each country is known for, where the clinics are, and what to check before you book. Visa rules change, so confirm the current requirement for your passport before travelling.");
    html += subnav(countryKeys.map(function (k) { return [k, CNAME(k)]; }));
    html += countryKeys.map(function (k) {
      var d = M.DEST[k], c = M.C[k];
      return '<section id="' + k + '" style="--c:var(--' + k + ')"><div class="wrap"><article class="country-card"><div class="cc-head"><div><h2>' + dot(k) + c.name + '</h2><p class="lede">' + d.lead + "</p></div>" +
        '<div class="stat"><b>' + c.save + "</b><span>" + (/typical saving/i.test(c.note) ? "Typical saving vs US" : "Typical saving vs US (" + c.note + ")") + "</span></div></div><div class=\"cc-body\"><dl class=\"facts\">" +
        "<div><dt>Known for</dt><dd>" + d.known + "</dd></div><div><dt>Main hubs</dt><dd>" + d.hubs + "</dd></div>" +
        "<div><dt>Accreditation</dt><dd>" + d.acc + "</dd></div><div><dt>Getting there</dt><dd>" + d.visa + "</dd></div><div><dt>Typical trip length</dt><dd>" + d.trip + "</dd></div></dl>" +
        '<div class="pill-links"><a href="hospitals.html?country=' + k + '">See hospitals in ' + c.name + '</a><a href="surgeons.html?country=' + k + '">See surgeons in ' + c.name + "</a></div></div></article></div></section>";
    }).join("");
    $("#app").innerHTML = html + cta();
  }

  /* ---------- filtered directories ---------- */
  function directory(opts) {
    var filter = qs("country");
    $("#app").innerHTML = head(opts.title, opts.lead) + '<section><div class="wrap">' + opts.note + chips("chips", filter) + '<ul class="dir" id="dir"></ul></div></section>' + cta();
    var box = $("#chips"), list = $("#dir");
    function draw() {
      $$(".chip", box).forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-f") === filter)); });
      var rows = opts.items.filter(function (x) { return filter === "all" || x.c === filter; });
      list.innerHTML = rows.length ? rows.map(opts.row).join("") : '<li class="empty">Nothing listed for this country yet.</li>';
    }
    box.addEventListener("click", function (e) { var b = e.target.closest("[data-f]"); if (b) { filter = b.getAttribute("data-f"); draw(); } });
    draw();
  }
  function hospitals() {
    directory({ title: "Hospitals and clinics", lead: "Accredited hospitals and specialist clinics across four destinations. Filter by country.",
      note: '<p class="note">Hospital accreditation (such as JCI) covers the facility. It does not certify an individual surgeon, so ask about your surgeon\'s own training and case history.</p>',
      items: M.H, row: function (h) { return '<li id="' + slug(h.n) + '"><article class="tile" style="--c:var(--' + h.c + ')"><span class="mono">' + mono2(h.n) + "</span><h3>" + h.n + '</h3><p class="meta">' + h.t + " &middot; " + h.city + ", " + CNAME(h.c) + "</p><p>" + h.d + '</p><span class="cpill">' + CNAME(h.c) + "</span></article></li>"; } });
  }
  function surgeons() {
    directory({ title: "Surgeons", lead: "Every surgeon we list is tied to a named hospital or clinic you can look up. Filter by country to see who practises where.",
      note: '<p class="note">Ask your surgeon directly about their training, certifications and case history before you book. Hospital accreditation does not certify an individual surgeon.</p>',
      items: M.D, row: function (d) { return '<li><article class="tile" style="--c:var(--' + d.c + ')"><span class="mono round">' + initials(d.n) + "</span><h3>" + d.n + '</h3><p class="meta">' + d.spec + " &middot; " + CNAME(d.c) + "</p><p>" + d.bio + '</p><span class="cpill">' + CNAME(d.c) + "</span></article></li>"; } });
  }

  /* ---------- partners ---------- */
  function partners() {
    var html = head("Partners", "The hospitals and clinics we list, by country. Listing a provider is not an endorsement of any individual surgeon, and commercial terms vary by provider.");
    html += subnav(countryKeys.map(function (k) { return ["p-" + k, CNAME(k)]; }));
    html += countryKeys.map(function (k) {
      var rows = M.H.filter(function (h) { return h.c === k; });
      return '<section id="p-' + k + '" style="--c:var(--' + k + ')"><div class="wrap"><h2>' + dot(k) + CNAME(k) + '</h2><ul class="dir" style="margin-top:1.4rem">' + rows.map(function (h) {
        return '<li id="' + slug(h.n) + '"><article class="tile"><span class="mono">' + mono2(h.n) + "</span><h3>" + h.n + '</h3><p class="meta">' + h.t + " &middot; " + h.city + "</p><p>" + h.d + "</p></article></li>"; }).join("") + "</ul></div></section>";
    }).join("");
    $("#app").innerHTML = html + cta();
  }

  /* ---------- how it works ---------- */
  function how() {
    var html = head("How it works", "You have decided to invest in yourself. Medluxe Travel is your private concierge to respected medical and aesthetic providers: we research, we compare, we connect, and you choose with confidence.");
    html += subnav([["process", "The process"], ["why", "Why clients choose Medluxe Travel"], ["faq", "Questions"]]);
    html += '<section id="process"><div class="wrap"><h2>The process</h2><p class="side" style="margin-bottom:2.2rem">From your first message to the welcome-home check-in.</p><div class="steps-grid">' +
      M.STEPS.map(function (x, i) { return '<article class="tile step" style="--d:' + i + '"><span class="num">' + (i + 1) + "</span><h3>" + x[0] + "</h3><p>" + x[2] + "</p></article>"; }).join("") + "</div></div></section>";
    html += '<section class="dark" id="why"><div class="wrap"><h2 style="margin-bottom:2.2rem">Why clients choose Medluxe Travel</h2><div class="bento five">' + M.WHY.map(function (w, i) { return '<article class="tile b' + (i + 1) + '" style="--d:' + i + '"><h3>' + w[0] + "</h3><p>" + w[1] + "</p></article>"; }).join("") + "</div></div></section>";
    html += '<section id="faq"><div class="wrap"><h2 style="margin-bottom:2.2rem">Questions people ask before they book</h2><div class="faq" id="faqList">' + M.FAQ.map(function (f, i) {
      return '<div class="q" data-open="false"><h3><button type="button" aria-expanded="false" aria-controls="a' + i + '"><span>' + f[0] + '</span><span class="plus" aria-hidden="true"></span></button></h3><div class="more" id="a' + i + '"><div inert><p>' + f[1] + "</p></div></div></div>";
    }).join("") + "</div></div></section>";
    $("#app").innerHTML = html + cta("Still have a question? Ask a coordinator");
    $("#faqList").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      var q = b.closest(".q"), on = q.getAttribute("data-open") !== "true", inner = $(".more > div", q);
      q.setAttribute("data-open", String(on)); b.setAttribute("aria-expanded", String(on));
      if (on) inner.removeAttribute("inert"); else inner.setAttribute("inert", "");
    });
  }

  /* ---------- guides: plain-language articles, written and approved in Klaros (see js/guides.js) ---------- */
  function guides() {
    var G = window.MLX_GUIDES || [];
    var html = head("Guides", "Plain questions to ask and things to check before you travel for treatment. General information only; it is not medical advice.");
    html += subnav(G.map(function (g) { return [g.slug, g.title]; }));
    html += G.map(function (g, i) {
      return '<section id="' + g.slug + '"' + (i % 2 ? ' class="dark"' : "") + '><div class="wrap"><article class="tile" style="--d:0;max-width:46rem"><h2 style="margin-bottom:1rem">' + esc(g.title) + '</h2><p class="lede" style="margin-bottom:1.2rem">' + esc(g.lead) + "</p>" +
        g.body.map(function (p) { return "<p style=\"margin-top:1rem\">" + esc(p) + "</p>"; }).join("") + (g.url ? "<p style=\"margin-top:1.2rem\"><a class=\"lnk\" href=\"" + g.url + "\">Read the full guide</a></p>" : "") + "</article></div></section>";
    }).join("");
    $("#app").innerHTML = html + cta("Want help comparing your options? Ask a coordinator");
  }
  var routes = { home: home, treatments: treatments, destinations: destinations, hospitals: hospitals, surgeons: surgeons, partners: partners, "how-it-works": how, guides: guides };
  if (routes[page]) routes[page]();
  if (location.hash && $(location.hash)) { try { $(location.hash).scrollIntoView(); } catch (e) {} }

  /* ---------- consultation request: sent to the business's Klaros workspace (mailto stays as the no-script fallback) ---------- */
  var API_BASE = "https://klaros-backend.onrender.com/api/v1/public/leads/bea98419-5358-4a5b-ab53-7b9d7df27bba";
  var dlg = null, wording = null, wordingLoading = false;
  /* which advert or link brought the visitor: kept for this visit only and added to the request so each enquiry can be traced to a campaign */
  var utm = (function () { try { var p = new URLSearchParams(window.location.search), o = {}; ["utm_source", "utm_medium", "utm_campaign"].forEach(function (k) { if (p.get(k)) o[k] = p.get(k).slice(0, 60); });
    if (Object.keys(o).length) sessionStorage.setItem("mlx_utm", JSON.stringify(o)); return JSON.parse(sessionStorage.getItem("mlx_utm") || "{}"); } catch (x) { return {}; } })();
  function loadWording(retry) {
    if (wording || wordingLoading) return;
    wordingLoading = true;
    fetch(API_BASE + "/consent").then(function (r) { return r.json(); }).then(function (j) {
      wordingLoading = false;
      if (j && j.wording) wording = j.wording;
      else if (j && j.required === false) wording = { version: "", text: "I agree that Medluxe Travel may use these details to reply to my request." };
      paintConsent();
    }).catch(function () {
      wordingLoading = false;
      if (retry) setTimeout(function () { loadWording(false); }, 4000); else paintConsent();
    });
  }
  function paintConsent() {
    if (!dlg) return;
    var t = $("#cText", dlg), go = $("#cGo", dlg);
    if (wording) { t.textContent = wording.text; go.disabled = false; }
    else { t.textContent = wordingLoading ? "Loading..." : "We could not load the consent text. Please email " + M.EMAIL + " instead."; }
  }
  function build() {
    if (dlg) return dlg;
    var opt = function (v) { return '<option value="' + esc(v) + '">' + esc(v) + "</option>"; };
    dlg = document.createElement("dialog");
    dlg.id = "consult";
    dlg.setAttribute("aria-labelledby", "cTitle");
    dlg.innerHTML = '<form id="cForm" novalidate><div class="chead"><h2 id="cTitle">Request a private consultation</h2><button type="button" class="cclose" id="cClose" aria-label="Close">&times;</button></div>' +
      '<p class="side">Tell us what you are considering. A coordinator will reply by email.</p>' +
      '<div class="cgrid"><label>Procedure<select id="cProc">' + opt("Not sure yet") + M.TREAT.map(function (t) { return opt(t.label); }).join("") + "</select></label>" +
      '<label>Destination<select id="cDest">' + opt("Not sure yet") + countryKeys.map(function (k) { return opt(CNAME(k)); }).join("") + "</select></label></div>" +
      '<div class="cgrid"><label>Your name<input id="cName" type="text" autocomplete="name" required></label><label>Email<input id="cEmail" type="email" autocomplete="email" required></label></div>' +
      '<label>Anything we should know<textarea id="cNotes" rows="3" placeholder="Timing, budget, what you would like changed"></textarea></label>' +
      '<div class="chp" aria-hidden="true"><label>Website<input id="cWeb" type="text" tabindex="-1" autocomplete="off"></label></div>' +
      '<label class="cck"><input id="cConsent" type="checkbox"><span id="cText">Loading...</span></label>' +
      '<p class="side" style="font-size:.9rem;margin-top:.4rem"><a class="lnk" href="privacy.html" target="_blank" rel="noopener">Read our privacy notice</a></p><p class="cstatus" id="cStatus" role="status"></p><div class="cact"><button class="btn" id="cGo" type="submit" disabled>Send request</button></div></form>';
    document.body.appendChild(dlg);
    $("#cClose", dlg).addEventListener("click", function () { dlg.close(); });
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
    $("#cForm", dlg).addEventListener("submit", submit);
    loadWording(true);
    paintConsent();
    return dlg;
  }
  function submit(e) {
    e.preventDefault();
    var name = $("#cName", dlg).value.trim(), email = $("#cEmail", dlg).value.trim(), st = $("#cStatus", dlg), go = $("#cGo", dlg);
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) { st.textContent = "Add your name and a valid email so we can reply."; ($("#cName", dlg).value.trim() ? $("#cEmail", dlg) : $("#cName", dlg)).focus(); return; }
    if (!wording) { st.textContent = "We cannot take online requests right now. Please email " + M.EMAIL + " instead."; return; }
    if (!$("#cConsent", dlg).checked) { st.textContent = "Please tick the box to agree before sending."; $("#cConsent", dlg).focus(); return; }
    var dest = $("#cDest", dlg).value, notes = $("#cNotes", dlg).value.trim();
    var payload = { name: name, email: email, source: "WEB", service_requested: $("#cProc", dlg).value, location: dest,
      description: ("Destination: " + dest + (notes ? "\n" + notes : "") + (Object.keys(utm).length ? "\nCampaign: " + Object.keys(utm).map(function (k) { return k.replace("utm_", "") + "=" + utm[k]; }).join(", ") : "") + "\nPage: " + window.location.pathname).slice(0, 2000), website: $("#cWeb", dlg).value || "",
      idempotency_key: "web-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10) };
    if (wording.version) payload.consent = { scopes: ["store_personal_data", "store_medical_information", "contact"], wording_version: wording.version };
    st.textContent = "Sending..."; go.disabled = true;
    fetch(API_BASE, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }).then(function (r) {
      if (!r.ok) throw new Error("http " + r.status);
      $("#cForm", dlg).reset(); st.textContent = "Thank you. We received your request and will reply by email shortly.";
    }).catch(function () { st.textContent = "Something went wrong. Please email " + M.EMAIL + " and we will reply."; }).then(function () { go.disabled = !wording; });
  }
  function openConsult(subject) {
    if (!window.HTMLDialogElement) return false;
    var d = build();
    var hit = M.TREAT.filter(function (t) { return subject && subject.toLowerCase().indexOf(t.label.toLowerCase()) === 0; })[0];
    if (hit) $("#cProc", d).value = hit.label;
    $("#cStatus", d).textContent = "";
    d.showModal();
    return true;
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest('a[href^="mailto:"]');
    if (!a) return;
    var href = a.getAttribute("href") || "", i = href.indexOf("?subject=");
    if (i === -1) return; /* the plain contact address stays a normal email link */
    var subject = ""; try { subject = decodeURIComponent(href.slice(i + 9)); } catch (x) {}
    if (openConsult(subject)) e.preventDefault();
  });

  /* header edge appears once the page scrolls; sections ease in as they enter view */
  var hd = $("#hdr");
  if (hd) { var edge = function () { hd.classList.toggle("scrolled", window.scrollY > 8); }; edge(); window.addEventListener("scroll", edge, { passive: true }); }
  var rv = $$(".hero > *, .pagehead > *, section .wrap > h2, section .wrap > .side, .tile, .country-card, .f-head, .f-cards, .faq > .q, .band .wrap > *, .rail-btns, .chips");
  if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) {
      var el = en.target; el.classList.add("in"); io.unobserve(el);
      setTimeout(function () { el.classList.remove("rv", "in"); }, 1500 + (parseFloat(getComputedStyle(el).getPropertyValue("--d")) || 0) * 70);  /* hand the element back to its own hover transitions */
    } }); }, { rootMargin: "0px 0px -6% 0px", threshold: .04 });
    rv.forEach(function (el) { el.classList.add("rv"); io.observe(el); });
  }
  var sn = $$(".subnav a");
  if (sn.length && "IntersectionObserver" in window) {
    var secs = sn.map(function (a) { return $(a.getAttribute("href")); }).filter(Boolean);
    var spy = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) { sn.forEach(function (a) { a.classList.toggle("on", a.getAttribute("href") === "#" + en.target.id); }); } }); }, { rootMargin: "-35% 0px -55% 0px" });
    secs.forEach(function (sec) { spy.observe(sec); });
  }

  /* mobile menu */
  var nav = $("#nav"), btn = $("#menuBtn");
  if (nav && btn) {
    var set = function (on) { nav.setAttribute("data-open", String(on)); btn.setAttribute("aria-expanded", String(on)); };
    btn.addEventListener("click", function () { set(nav.getAttribute("data-open") !== "true"); });
    nav.addEventListener("click", function (e) { if (e.target.closest("a")) set(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") set(false); });
  }
})();
