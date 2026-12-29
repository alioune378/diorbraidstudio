#!/usr/bin/env python3
"""Dior Braid Studio — static site generator.

Reads content/site.json (business content, edited from /admin) and
content/i18n.json (interface text, FR + EN) and writes the bilingual
site into dist/. Runs as the Netlify build command: `python3 build.py`.
Standard library only.
"""
import json, os, shutil, html, re, urllib.parse
from datetime import date

ROOT = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(ROOT, "dist")
S = json.load(open(os.path.join(ROOT, "content/site.json"), encoding="utf-8"))
T = json.load(open(os.path.join(ROOT, "content/i18n.json"), encoding="utf-8"))
ML = json.load(open(os.path.join(ROOT, "content/microlocs.json"), encoding="utf-8"))  # microlocs pages: retie + installation
LANGS = ["fr", "en"]
ROUTES = {  # page id -> slug per language
    "home":     {"fr": "",            "en": ""},
    "atelier":  {"fr": "atelier",     "en": "atelier"},
    "services": {"fr": "prestations", "en": "services"},
    "prices":   {"fr": "tarifs",      "en": "prices"},
    "gallery":  {"fr": "galerie",     "en": "gallery"},
    "booking":  {"fr": "reservation", "en": "booking"},
    "retie":    {"fr": "resserrage-microlocs-laval",   "en": "microlocs-retie-laval"},
    "install":  {"fr": "installation-microlocs-laval", "en": "microlocs-installation-laval"},
    "journal":  {"fr": "conseils",    "en": "journal"},
}
SVC_SLUG = {"braids": {"fr": "tresses", "en": "braids"}, "kids": {"fr": "enfants", "en": "kids"},
            "treatments": {"fr": "soins", "en": "treatments"}, "tissage": {"fr": "tissage", "en": "weave"},
            "cornrows": {"fr": "nattes-stitch", "en": "cornrows-stitch"}, "fulani": {"fr": "fulani", "en": "fulani"},
            "fauxlocs": {"fr": "jumbo-soft-butterfly-locs", "en": "jumbo-soft-butterfly-locs"}, "ponytail": {"fr": "ponytail", "en": "ponytail"}, "men": {"fr": "hommes", "en": "men"}}
NAV = ["home", "atelier", "services", "gallery", "journal"]
BASE = S["business"]["site_url"].rstrip("/")
B = S["business"]
BK = S["booking"]
ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV"]
V = str(int(os.path.getmtime(os.path.join(ROOT, "static/assets/css/site.css"))))


def e(s):
    return html.escape(str(s or ""), quote=True)


def tr(obj, l):
    """Pick the language from a {fr,en} object (falls back to FR)."""
    if isinstance(obj, dict):
        return obj.get(l) or obj.get("fr") or ""
    return obj or ""


def ready(obj):
    return isinstance(obj, dict) and obj.get("status", "READY") == "READY"


def url(page, l):
    if page.startswith("svc:"):
        sid = page[4:]
        return url("services", l) + SVC_SLUG.get(sid, {}).get(l, sid) + "/"
    s = ROUTES[page][l]
    return f"/{l}/" + (s + "/" if s else "")


def money(v, l):
    if v is None or v == "":
        return None
    v = float(v)
    n = f"{v:,.0f}" if v == int(v) else f"{v:,.2f}"
    return (n.replace(",", " ") + " $") if l == "fr" else ("$" + n)


def dur(m, l):
    if not m:
        return None
    h, mi = divmod(int(m), 60)
    if l == "fr":
        return (f"{h} h" if h else "") + (f" {mi:02d}" if h and mi else (f"{mi} min" if mi else ""))
    return " ".join(x for x in (f"{h}h" if h else "", f"{mi} min" if mi else "") if x)


def svc_list():
    return [s for s in S["services"] if s.get("status", "READY") == "READY"]


def kinds(s, k):
    return [v for v in s.get("variations", []) if v.get("status", "READY") == "READY" and v.get("kind") == k and v.get("price_cad") not in (None, "")]


def svc_price(s, l):
    rt, ins = kinds(s, "retie"), kinds(s, "install")
    if rt and ins:  # microlocs: the retie price first, so a client who only needs upkeep is not scared off by the installation price
        a, b = money(min(v["price_cad"] for v in rt), l), money(min(v["price_cad"] for v in ins), l)
        return f"Resserrage à partir de {a} · Installation à partir de {b}" if l == "fr" else f"Retie from {a} · Installation from {b}"
    vs = [v for v in s.get("variations", []) if v.get("status", "READY") == "READY"]
    main = [v for v in vs if v.get("kind") not in ("consult", "retie")] or vs
    prices = [s.get("price_cad")] + [v.get("price_cad") for v in main]
    prices = [p for p in prices if p not in (None, "")]
    if not prices:
        return T[l]["price_pending"]
    return f'{T[l]["from"]} {money(min(prices), l)}'


def svc_dur(s, l):
    return dur(s.get("duration_min"), l) or T[l]["duration_pending"]


def location_text(l):
    loc = B["location"]
    if loc.get("display_mode") == "street" and ready(loc.get("street_address")) and loc["street_address"].get("value"):
        return f'{loc["street_address"]["value"]}, {loc["city"]}'
    return loc["city"]


def hours_text(l):
    h = B.get("hours", {})
    return tr(h.get("text"), l) if ready(h) and tr(h.get("text"), l) else T[l]["by_appointment"]


def whatsapp():
    w = B.get("whatsapp", {})
    return f'https://wa.me/{w["number"]}' if ready(w) and w.get("number") else None


def socials():
    return [s for s in B.get("social", []) if ready(s) and s.get("url")]



GO = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>'



# ------------------------------------------------------------------ shared bits
NAV = ["home", "services", "prices", "atelier", "gallery", "booking"]
JOURNAL_LIVE = any(a.get("status") == "READY" for a in S["journal"].get("articles", []))  # Conseils stays hidden until Dior publishes an article
JN = ["journal"] if JOURNAL_LIVE else []
INSP = bool(S.get("inspiration_images", {}).get("enabled"))
ARR = '<svg width="20" height="10" viewBox="0 0 20 10" aria-hidden="true"><path d="M0 5h18M14 1l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>'
GO = '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>'
PIN = '<svg width="14" height="18" viewBox="0 0 14 18" aria-hidden="true"><path d="M7 1a6 6 0 0 1 6 6c0 4.4-6 10-6 10S1 11.4 1 7a6 6 0 0 1 6-6zm0 3.6A2.4 2.4 0 1 0 7 9.4 2.4 2.4 0 0 0 7 4.6z" fill="#B88A3E"/></svg>'
CAL = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><rect x="2" y="3.5" width="14" height="12.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M2 7.5h14M6 1.5v4M12 1.5v4" stroke="currentColor" stroke-width="1.3"/></svg>'
TAG = '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M10.5 2H17v6.5L9 16.5 2.5 10z" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="13.5" cy="5.5" r="1.3" fill="currentColor"/></svg>'
HOUR = '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 2h10M5 18h10M6 2c0 5 8 5 8 8s-8 3-8 8M14 2c0 5-8 5-8 8s8 3 8 8" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>'
MAIL = '<svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true"><rect x="1" y="1" width="16" height="12" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M1.5 1.8 9 8l7.5-6.2" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>'
SMS = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 3h12a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 15 13H8l-3.5 3v-3H3a1.5 1.5 0 0 1-1.5-1.5v-7A1.5 1.5 0 0 1 3 3z" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>'
TICK = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6.5 5 9l5-6" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>'
ICO = {  # summary icons
    "service": '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 1c0 4 3 4 3 8s-3 4-3 6M8 1c0 4 3 4 3 8s-3 4-3 6M12 1c0 4 2 4 2 8" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>',
    "style": '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="4" cy="12" r="2.5" fill="none" stroke="currentColor" stroke-width="1.2"/><circle cx="12" cy="12" r="2.5" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M5.5 10 13 1M10.5 10 3 1" stroke="currentColor" stroke-width="1.2"/></svg>',
    "length": '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1v14M8 1v10M13 1v6" stroke="currentColor" stroke-width="1.2"/></svg>',
    "options": '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M8 4.5v7M4.5 8h7" stroke="currentColor" stroke-width="1.2"/></svg>',
    "date": CAL,
}


def t(l, k):
    return T[l][k]


def img_tag(src, alt, cls="", lazy=True, sizes=None, insp=False, l="fr", w=720, h=960):
    tag = f'<span class="tag-insp">{e(T[l]["insp_tag"])}</span>' if (insp and INSP) else ""
    ss = ""
    b = src[:-7] if src and (src.endswith("-l.webp") or src.endswith("-s.webp")) else ""
    if b and all(os.path.exists(os.path.join(ROOT, (b + x).lstrip("/"))) for x in ("-s.webp", "-l.webp")):
        ss = f' srcset="{e(b)}-s.webp 400w, {e(b)}-l.webp 960w" sizes="{e(sizes or "(max-width:720px) 46vw, 400px")}"'
    return f'<img src="{e(src)}"{ss} alt="{e(alt)}" width="{w}" height="{h}"{" loading=lazy" if lazy else ""} decoding="async">{tag}'


def is_insp(src):
    return "/inspiration/" in (src or "")


def svc_img(s):
    return s.get("image") or "/assets/studio/studio-m.webp"


def langs(page, l):
    alt = "en" if l == "fr" else "fr"
    target = url(page or "home", alt)
    cur = f'<span aria-current="true" lang="{l}">{l.upper()}</span>'
    oth = f'<a href="{target}" hreflang="{alt}" lang="{alt}" data-lang="{alt}" aria-label="{e(T[l]["lang_switch"])}">{alt.upper()}</a>'
    return f'<div class="langs" role="group" aria-label="Langue / Language">{cur if l == "fr" else oth}{oth if l == "fr" else cur}</div>'


def ribbon(cls):
    return f'<img class="ribbon {cls}" src="/assets/brand/ribbon.svg" alt="" width="400" height="300" aria-hidden="true">'


def gallery_items():
    return [g for g in S["gallery"]["items"] if g.get("status", "READY") == "READY" and g.get("image")]


def gallery_json(l):
    names = {s["id"]: tr(s["name"], l) for s in S["services"]}
    return json.dumps([{"src": g["image"], "cap": tr(g.get("caption"), l), "alt": tr(g.get("alt"), l) or tr(g.get("caption"), l),
                        "cat": names.get(g.get("category"), ""), "insp": bool(g.get("inspiration") and INSP)} for g in gallery_items()], ensure_ascii=False)


def lightbox(l):
    return f"""<div class="lb" id="lb" role="dialog" aria-modal="true" aria-label="{e(t(l, 'nav_gallery'))}" hidden>
 <button class="lb-btn lb-x" type="button" aria-label="{e(t(l, 'close'))}">&times;</button>
 <button class="lb-btn lb-p" type="button" aria-label="{e(t(l, 'prev'))}">&#8249;</button>
 <figure><img alt=""><figcaption></figcaption></figure>
 <button class="lb-btn lb-n" type="button" aria-label="{e(t(l, 'next'))}">&#8250;</button>
 <div class="count" aria-live="polite"></div>
</div>
<script id="gal-data" type="application/json">{gallery_json(l)}</script>"""


# ------------------------------------------------------------------ layout
def head(page, l, title, desc):
    canon = BASE + url(page, l)
    offers = []
    for sv in svc_list():
        for v in sv.get("variations", []):
            if v.get("status", "READY") != "READY" or v.get("price_cad") in (None, ""):
                continue
            ps = {"@type": "PriceSpecification", "priceCurrency": "CAD", ("minPrice" if v.get("from") else "price"): v["price_cad"]}
            offers.append({"@type": "Offer", "priceCurrency": "CAD", "priceSpecification": ps,
                           "itemOffered": {"@type": "Service", "name": f'{tr(sv["name"], l)} — {tr(v["name"], l)}', "url": BASE + url("svc:" + sv["id"], l)}})
    ld = {"@context": "https://schema.org", "@type": "HairSalon", "@id": BASE + "/#studio", "name": B["name"], "url": BASE + url("home", l),
          "description": T[l]["meta_home_desc"], "slogan": tr(B.get("tagline"), l),
          "telephone": B["phone_href"], "image": BASE + "/assets/brand/og.jpg", "logo": BASE + "/assets/brand/logo-full.png",
          "priceRange": "$$", "currenciesAccepted": "CAD",
          "address": {"@type": "PostalAddress", "addressLocality": "Laval", "addressRegion": "QC", "addressCountry": "CA"},
          "sameAs": [s["url"] for s in socials()],
          "areaServed": [{"@type": "City", "name": c} for c in ["Laval", "Montréal", "Terrebonne", "Blainville", "Saint-Eustache"]] + [{"@type": "AdministrativeArea", "name": "Grand Montréal" if l == "fr" else "Greater Montréal"}],
          "knowsLanguage": ["fr", "en"], "founder": {"@type": "Person", "name": "Dior", "jobTitle": "Tresseuse professionnelle" if l == "fr" else "Professional braider"},
          "hasOfferCatalog": {"@type": "OfferCatalog", "name": "Tarifs" if l == "fr" else "Prices", "url": BASE + url("prices", l), "itemListElement": offers}}
    if not socials():
        ld.pop("sameAs")
    graph = [ld]
    if page in ("services", "prices") or page.startswith("svc:"):
        fq = faq_items()
        if fq:
            graph.append({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": tr(f["q"], l), "acceptedAnswer": {"@type": "Answer", "text": tr(f["a"], l)}} for f in fq]})
    if page in ("retie", "install"):
        c = ML[page][l]
        vs = kinds(locs_svc(), page)
        graph.append({"@context": "https://schema.org", "@type": "Service", "name": c["name"], "serviceType": c["name"], "url": canon, "description": ml_fmt(c["seo_desc"], l),
                      "image": BASE + ML[page]["image"], "provider": {"@id": BASE + "/#studio"}, "areaServed": ld["areaServed"],
                      "offers": [{"@type": "Offer", "name": tr(v["name"], l), "priceCurrency": "CAD", "priceSpecification": {"@type": "PriceSpecification", "priceCurrency": "CAD", ("minPrice" if v.get("from") else "price"): v["price_cad"]}} for v in vs]})
        graph.append({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": ml_fmt(a, l)}} for q, a in c["faq"]]})
    robots = '<meta name="robots" content="noindex,nofollow">' if (INSP or (page == "journal" and not JOURNAL_LIVE)) else '<meta name="robots" content="index,follow">'
    return f"""<!doctype html>
<html lang="{l}-CA">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
{robots}
<link rel="canonical" href="{canon}">
<link rel="alternate" hreflang="fr-CA" href="{BASE + url(page, 'fr')}">
<link rel="alternate" hreflang="en-CA" href="{BASE + url(page, 'en')}">
<link rel="alternate" hreflang="x-default" href="{BASE + url(page, 'fr')}">
<meta property="og:type" content="website"><meta property="og:site_name" content="{e(B['name'])}">
<meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{canon}"><meta property="og:image" content="{BASE}/assets/brand/og.jpg">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="{e(B['name'])} — {e(t(l, 'studio_alt'))}">
<meta property="og:locale" content="{'fr_CA' if l == 'fr' else 'en_CA'}"><meta property="og:locale:alternate" content="{'en_CA' if l == 'fr' else 'fr_CA'}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{e(title)}"><meta name="twitter:description" content="{e(desc)}"><meta name="twitter:image" content="{BASE}/assets/brand/og.jpg">
<meta name="geo.region" content="CA-QC"><meta name="geo.placename" content="Laval">
<meta name="theme-color" content="#2B1810">
<link rel="icon" href="/assets/brand/favicon-64.png" type="image/png">
<link rel="apple-touch-icon" href="/assets/brand/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600&family=EB+Garamond:ital,wght@0,400;0,500;1,400&family=Playfair+Display:ital,wght@0,500;1,500&display=swap">
<link rel="stylesheet" href="/assets/css/site.css?v={V}">
{"".join(f'<script type="application/ld+json">{json.dumps(g, ensure_ascii=False)}</script>' for g in graph)}
</head>
"""


def header(page, l):
    cur = "services" if page.startswith("svc:") or page in ("retie", "install") else page
    links = "".join(f'<a href="{url(p, l)}"{" aria-current=page" if p == cur else ""}>{e(t(l, "nav_" + p))}</a>' for p in NAV)
    dl = "".join(f'<a href="{url(p, l)}"{" aria-current=page" if p == cur else ""}>{e(t(l, "nav_" + p))}</a>' for p in NAV + JN)
    wa = whatsapp()
    return f"""<body data-page="{page}" data-lang="{l}">
<a class="skip" href="#main">{e(t(l, 'skip'))}</a>
<header class="hdr" id="hdr"><div class="wrap">
 <div class="bar">
  <a class="brand" href="{url('home', l)}" aria-label="{e(B['name'])} — {e(t(l, 'nav_home'))}"><picture><source srcset="/assets/brand/logo-nav-gold-160.webp 160w, /assets/brand/logo-nav-gold-240.webp 240w, /assets/brand/logo-nav-gold.webp 520w" sizes="80px" type="image/webp"><img src="/assets/brand/logo-nav-gold.png" alt="{e(B['name'])}" width="520" height="461"></picture></a>
  <nav class="nav" aria-label="Navigation">{links}</nav>
  {langs(page, l)}
  <button class="burger" type="button" aria-controls="drawer" aria-expanded="false" aria-label="{e(t(l, 'menu'))}"><i></i></button>
 </div>
</div></header>
<div class="drawer esp" id="drawer" role="dialog" aria-modal="true" aria-label="{e(t(l, 'menu'))}" hidden>
 <div class="drawer-top"><img src="/assets/brand/logo-nav-white.webp" alt="{e(B['name'])}" width="520" height="461" loading="lazy" decoding="async"><button class="x" type="button" aria-label="{e(t(l, 'close'))}">&times;</button></div>
 <nav aria-label="Menu">{dl}</nav>
 <div class="foot">
  <a class="btn" href="{url('booking', l)}">{e(t(l, 'cta_book'))} {ARR}</a>
  <a href="tel:{B['phone_href']}">{e(B['phone'])}</a>
  {f'<a href="{wa}" rel="noopener">WhatsApp</a>' if wa else ''}
  <span>{e(location_text(l))} · {e(hours_text(l))}</span>
 </div>
</div>
<main id="main">
"""


def nl_form(l, where):
    """Mailing-list signup (CASL: unticked consent box, sender identified, unsubscribe anytime)."""
    return f"""<form class="nl-form" data-nl="{where}" novalidate>
 <div class="nl-row"><label class="sr" for="nl-{where}">{e(t(l, 'email_label'))}</label><input id="nl-{where}" type="email" name="email" autocomplete="email" inputmode="email" placeholder="{e(t(l, 'nl_ph'))}" maxlength="160" required>
 <button class="btn small" type="submit">{e(t(l, 'nl_btn'))}</button></div>
 <p class="sr"><label>Company <input name="company" tabindex="-1" autocomplete="off"></label></p>
 <label class="check nl-ok"><input type="checkbox" name="consent" value="yes"><span>{e(t(l, 'nl_consent'))}</span></label>
 <p class="nl-msg" role="status" aria-live="polite"></p>
</form>"""


def footer(page, l):
    wa = whatsapp()
    soc = " · ".join(f'<a href="{e(s["url"])}" rel="noopener">{e(s["network"])}</a>' for s in socials())
    nav = "".join(f'<a href="{url(p, l)}">{e(t(l, "nav_" + p))}</a>' for p in NAV + JN) + "".join(f'<a href="{url(p, l)}">{e(ML[p][l]["name"])}</a>' for p in ("retie", "install"))
    cr = S["credit"]
    return f"""</main>
<footer class="foot-s esp">
 <div class="wrap">
  <div class="nl"><div><span class="k">{e(t(l, 'nl_k'))}</span><h3>{e(t(l, 'nl_title'))}</h3><p>{e(t(l, 'nl_text'))}</p></div>{nl_form(l, 'foot')}</div>
  <div class="foot-grid">
   <div class="fl"><img class="logo" src="/assets/brand/logo-full-white.webp" alt="{e(B['name'])} — Luxury Braiding Experience" width="900" height="888" loading="lazy" decoding="async"></div>
   <div><h4>{e(t(l, 'contact_title'))}</h4><p><a href="tel:{B['phone_href']}">{e(B['phone'])}</a></p>{f'<p><a href="{wa}" rel="noopener">WhatsApp</a></p>' if wa else ''}{f'<p>{soc}</p>' if soc else ''}</div>
   <div><h4>{e(t(l, 'location_label'))}</h4><p>{e(location_text(l))}</p><p>{e(t(l, 'footer_note'))}</p><h4 style="margin-top:18px">{e(t(l, 'hours_label'))}</h4><p>{e(hours_text(l))}</p></div>
   <div><h4>Navigation</h4><nav aria-label="Footer">{nav}</nav></div>
  </div>
  <div class="foot-b"><span>© {date.today().year} {e(B['name'])}</span><span>{e(t(l, 'credit'))} <a href="{e(cr['url'])}" rel="noopener">{e(cr['name'])}</a></span></div>
 </div>
</footer>
<script src="/assets/js/site.js?v={V}" defer></script>
</body>
</html>
"""


def final_cta(l):
    return f"""
<section class="final marble">
 {ribbon('r-tl')}{ribbon('r-br')}
 <div class="wrap rv">
  <h2 class="h">{t(l, 'final_title')}</h2>
  <p class="sub">{e(t(l, 'final_text'))}</p>
  <a class="btn" href="{url('booking', l)}">{CAL} {e(t(l, 'cta_book'))} {ARR}</a>
 </div>
</section>"""


REV_T = {
    "fr": {"k": "Avis clientes", "title": "Elles en <em>parlent</em>", "sub": "Les mots de celles qui se sont assises dans le fauteuil de Dior.",
           "empty_t": "Les premiers avis arrivent bientôt", "empty": "Vous avez déjà été coiffée par Dior ? Votre expérience compte : partagez-la en quelques mots.",
           "leave": "Laisser un avis", "mail_subj": "Mon avis sur Dior Braid Studio", "stars": "sur 5"},
    "en": {"k": "Client reviews", "title": "In their <em>words</em>", "sub": "From the women who have sat in Dior’s chair.",
           "empty_t": "First reviews coming soon", "empty": "Already had your hair done by Dior? Your experience matters — share it in a few words.",
           "leave": "Leave a review", "mail_subj": "My review of Dior Braid Studio", "stars": "out of 5"},
}


def reviews(l):
    R = REV_T[l]
    items = [r for r in S.get("testimonials", []) if ready(r) and tr(r.get("text"), l).strip() and r.get("name")]
    if not items:
        return ""  # never show an empty or placeholder review section
    mail = f"sms:{B['phone_href']}?&body={urllib.parse.quote(R['mail_subj'])}"
    def card(r):
        n = max(1, min(5, int(r.get("rating") or 5)))
        meta = " · ".join(x for x in [tr(r.get("service"), l), r.get("date") or ""] if x)
        return (f'<figure class="rev-card rv"><div class="stars" aria-label="{n} {R["stars"]}">{"★" * n}<span aria-hidden="true">{"★" * (5 - n)}</span></div>'
                f'<blockquote>{e(tr(r.get("text"), l))}</blockquote>'
                f'<figcaption><b>{e(r["name"])}</b>{f"<span>{e(meta)}</span>" if meta else ""}</figcaption></figure>')
    body = "".join(card(r) for r in items)
    leave = f'<figure class="rev-card rev-empty rv"><span class="fleuron" style="margin:0 auto 14px"></span><h3>{e(R["empty_t"]) if not items else e(R["leave"])}</h3><p>{e(R["empty"])}</p><a class="btn ghost" href="{mail}">{e(R["leave"])} {ARR}</a></figure>'
    return f"""
<section class="rev marble" id="{'avis' if l == 'fr' else 'reviews'}">
 <div class="wrap">
  <div class="center rv"><span class="k both">{e(R['k'])}</span><h2 class="h" style="margin-top:12px">{R['title']}</h2><span class="fleuron" style="margin:14px auto"></span><p class="sub">{e(R['sub'])}</p></div>
  <div class="rev-grid{'' if items else ' one'}"{' data-carousel' if items else ''}>{body}{leave}</div>
 </div>
</section>"""


def svc_cards(l, href_fn=None):
    href_fn = href_fn or (lambda s: url("svc:" + s["id"], l))
    out = []
    for s in svc_list():
        alt_name = tr(s["name"], "en" if l == "fr" else "fr")
        out.append(f"""<a class="card" href="{href_fn(s)}"><div class="arch">{img_tag(svc_img(s), tr(s['name'], l), insp=is_insp(svc_img(s)), l=l)}</div>
<span class="cap"><b>{e(tr(s['name'], l))}</b><span class="price">{e(svc_price(s, l))}</span><span class="go">{GO}</span></span></a>""")
    return "".join(out)


# ------------------------------------------------------------------ microlocs (retie + installation)
def locs_svc():
    return next(s for s in S["services"] if s["id"] == "locs")


def step_txt(v, l):
    """ " · +15 $ par semaine additionnelle" for the open-ended retie option, else "" """
    pw = v.get("per_week")
    return f' · +{money(pw["step"], l)} {PM[l]["retie_extra"]}' if pw else ""


def ml_vals(l):
    s = locs_svc()
    rt = {v["weeks"]: v for v in kinds(s, "retie")}
    ins = kinds(s, "install")
    con = kinds(s, "consult")[0]
    ad = addons_of(s)
    m = lambda v: money(v, l)
    d = lambda v: dur(v, l) or ""
    return {"p4": m(rt[4]["price_cad"]), "p6": m(rt[6]["price_cad"]), "p8": m(rt[8]["price_cad"]), "extra": m(s.get("retie_extra_week")), "inst": m(ins[0]["price_cad"]), "instx": m(ins[1]["price_cad"]),
            "cons": m(con["price_cad"]), "wash": m(ad[0]["price_cad"]), "many": m(ad[1]["price_cad"]),
            "d4": d(rt[4]["duration_min"]), "d6": d(rt[6]["duration_min"]), "d8": d(rt[8]["duration_min"]), "dcons": d(con["duration_min"]), "dwash": d(ad[0].get("duration_min"))}


def ml_fmt(txt, l):
    for k, v in ml_vals(l).items():
        txt = txt.replace("{" + k + "}", str(v or ""))
    return txt


def bk_need(l, need):
    return url("booking", l) + "?service=locs&amp;need=" + need


def ml_transfer(l, cls="marble"):
    c = ML["home"][l]
    return f"""<div class="ml-tr rv"><div><h3>{e(c['tr_t'])}</h3><p>{e(ml_fmt(c['tr_d'], l))}</p></div><a class="btn ghost" href="{bk_need(l, 'retie')}">{e(c['tr_b'])} {ARR}</a></div>"""


def ml_home(l):
    c, F = ML["home"][l], ml_vals(l)
    def card(pid, tt, dd, price, lab, need):
        return f"""<article class="ml-card rv"><a class="ml-pic" href="{url(pid, l)}" aria-label="{e(ML[pid][l]['name'])}"><span class="arch" style="display:block">{img_tag(ML[pid]['image'], ML[pid][l]['name'], l=l, sizes="(max-width:720px) 38vw, 300px")}</span></a>
<div class="ml-body"><h3>{e(tt)}</h3><p class="ml-price">{e(c['from'])} <b>{e(price)}</b></p><p class="txt">{e(dd)}</p><a class="btn small" href="{bk_need(l, need)}">{e(lab)}</a><a class="more" href="{url(pid, l)}">{e(c['more'])} {GO}</a></div></article>"""
    return f"""
<section class="ml marble" id="microlocs" aria-labelledby="ml-h">
 <div class="wrap">
  <div class="ml-head rv"><span class="k">{e(c['k'])}</span><h2 class="h" id="ml-h">{c['title']}</h2><p class="sub">{e(c['sub'])}</p></div>
  <div class="ml-grid">{card('retie', c['retie_t'], c['retie_d'], F['p4'], c['book_retie'], 'retie')}{card('install', c['inst_t'], c['inst_d'], F['inst'], c['book_inst'], 'install')}</div>
  {ml_transfer(l)}
 </div>
</section>
"""


def ml_links(l):
    links = "".join(f'<a href="{url(p, l)}">{e(ML[p][l]["name"])} {GO}</a>' for p in ("retie", "install"))
    return '<nav class="other-links">' + links + "</nav>"


def page_ml(pid):
    def page(l):
        c, s, x = ML[pid][l], locs_svc(), X[l]
        need = pid
        vs = ([kinds(s, "consult")[0]] if pid == "install" else []) + kinds(s, pid)
        rows = ""
        for v in vs:
            pre = (T[l]["from"] + " ") if v.get("from") else ""
            rows += f'''<li class="var rv"><div><b>{e(tr(v["name"], l))}</b><span>{e(pre + money(v["price_cad"], l) + step_txt(v, l))} · {e(dur(v.get("duration_min"), l))}</span></div><a class="btn small ghost" href="{pm_book(s, v, l)}">{e(PM[l]["book"])} {ARR}</a></li>'''
        chips = "".join(f'<span class="chip">{e(addon_label(a, l))} · +{e(money(a["price_cad"], l))}</span>' for a in addons_of(s))
        allg = gallery_items()
        rel = [(i, g) for src in ML[pid]["gallery"] for i, g in enumerate(allg) if g["image"] == src]
        relh = "".join(f'<button type="button" data-lb="{i}" aria-label="{e(t(l, "enlarge"))} — {e(tr(g.get("caption"), l))}"><span class="arch" style="display:block">{img_tag(g["image"], tr(g.get("alt"), l), l=l, w=400, h=533)}</span><span class="cap">{e(tr(g.get("caption"), l))}</span></button>' for i, g in rel)
        steps = "".join(f'<li class="rv"><h3>{e(a)}</h3><p>{e(ml_fmt(b, l))}</p></li>' for a, b in c["steps"])
        faqs = "".join(f'<details class="qa"><summary>{e(q)}</summary><p>{e(ml_fmt(a, l))}</p></details>' for q, a in c["faq"])
        pol = [tr(BK[k]["text"], l) for k in ("deposit", "cancellation_policy") if ready(BK.get(k, {})) and tr(BK[k].get("text"), l)]
        other = "install" if pid == "retie" else "retie"
        F = ml_vals(l)
        fact = F["p4"] if pid == "retie" else F["inst"]
        first = vs[0] if pid == "retie" else kinds(s, "install")[0]
        facts = f'<dl class="facts lite"><div>{TAG}<span><dt>{e(x["price"])}</dt><dd>{e(T[l]["from"] + " " + fact)}</dd></span></div><div>{HOUR}<span><dt>{e(x["duration"])}</dt><dd>{e(dur(first["duration_min"], l) if pid == "retie" else ("1 à 2 jours" if l == "fr" else "1 to 2 days"))}</dd></span></div></dl>'
        cta = f'<div class="hero-cta"><a class="btn" href="{bk_need(l, need)}">{e(c["cta"])} {ARR}</a><a class="more" href="{url("prices", l)}#locs">{e(PM[l]["see_menu"])} {GO}</a></div>'
        vid = {"video": ML[pid]["video"]} if ML[pid].get("video") else None
        return phero(l, c["k"], c["title"], c["sub"], c["intro"], facts + cta, f'<div class="arch">{img_tag(ML[pid]["image"], c["name"], l=l, lazy=False)}</div>') + f"""
<section class="svd"><div class="wrap svd-grid">
 <div>
  <div class="rv"><span class="k">{e(c['list_k'])}</span><p class="txt" style="margin-top:8px">{e(c['list_sub'])}</p></div>
  <ul class="vars">{rows}</ul>
  <div class="rv" style="margin-top:28px"><span class="k">{e(x['addons'])}</span><div class="chips">{chips}</div></div>
 </div>
 <div class="svd-work"><span class="k">{e(x['work'])}</span><div class="mini" data-carousel>{relh}</div></div>
</div></section>
<section class="ml-steps"><div class="wrap">
 <div class="rv"><span class="k">{e(c['steps_k'])}</span><h2 class="h">{c['steps_t']}</h2></div>
 <ul>{steps}</ul>
 {svc_video(vid, l) if vid else ''}
 {ml_transfer(l)}
</div></section>
<section class="ess" id="faq"><div class="wrap"><div class="ess-grid">
 <div class="ess-col rv"><h3>{e(x['faq_t'])}</h3><div class="faq">{faqs}</div></div>
 <div class="ess-col rv"><h3>{e(x['pol_t'])}</h3><ul class="ticks">{''.join(f'<li>{e(p)}</li>' for p in x['pol'] + pol)}</ul></div>
</div></div></section>
<section class="others"><div class="wrap"><span class="k">{e(x['other'])}</span><nav class="other-links"><a href="{url(other, l)}">{e(ML[other][l]['name'])}</a><a href="{url('services', l)}">{e(x['all_services'])} {GO}</a></nav></div></section>
{lightbox(l)}
""" + final_cta(l)
    return page


# ------------------------------------------------------------------ pages
def page_home(l):
    h, sig = S["home"], S["signature"]
    items = gallery_items()[:6]
    rail = "".join(f'<button type="button" data-lb="{i}" aria-label="{e(tr(g.get("caption"), l))}"><span class="arch" style="display:block">{img_tag(g.get("thumb") or g["image"], tr(g.get("alt"), l), insp=g.get("inspiration"), l=l, w=400, h=530)}</span></button>' for i, g in enumerate(items))
    diamonds = "".join(f'<li><a href="{url("svc:" + s["id"], l)}">{e(tr(s["name"], l))}</a></li>' for s in svc_list())
    pillars = "".join(f'<div class="pillar rv"><span class="fleuron" style="width:60px;margin:0 auto"></span><h3>{e(tr(p, l))}</h3><p>{e(tr(p["text"], l))}</p></div>' for p in sig["pillars"])
    return f"""
<section class="hero2" aria-label="Dior Braid Studio">
 <picture class="hero2-bg"><source media="(max-width:720px)" srcset="/assets/studio/hero-m.webp"><img src="/assets/studio/hero-l.webp" alt="{e(t(l, 'studio_alt'))}" width="1086" height="1143" fetchpriority="high"></picture>
 <div class="hero2-shade" aria-hidden="true"></div>
 <div class="wrap hero2-in">
  <div class="hero2-copy rv">
   <span class="k hero-k">{e(t(l, 'hero_kicker'))}</span>
   <h1 class="h">{h['hero_title'][l]}</h1>
   <span class="rule"></span>
   <p class="sub">{e(tr(h['hero_sub'], l))}</p>
   <p class="txt">{e(tr(h['hero_text'], l))}</p>
   <div class="hero-need"><a href="{url('retie', l)}">{e(ML['home'][l]['hero_retie'])} <b>{e(ML['home'][l]['from'].lower())} {e(ml_vals(l)['p4'])}</b></a><a href="{url('install', l)}">{e(ML['home'][l]['hero_inst'])} <b>{e(ML['home'][l]['from'].lower())} {e(ml_vals(l)['inst'])}</b></a></div>
   <div class="hero-cta"><a class="btn" href="{url('booking', l)}">{e(t(l, 'cta_book'))} {ARR}</a><span class="loc">{PIN} {e(t(l, 'private_studio'))} · Laval, Québec</span></div>
  </div>
 </div>
</section>
{ml_home(l)}
<section class="promise" aria-labelledby="promise-h">
 <div class="wrap promise-grid rv">
  <div class="promise-num" aria-hidden="true"><b>1</b><span>{e(t(l, 'promise_num'))}</span></div>
  <div><span class="k">{e(t(l, 'promise_k'))}</span><h2 class="h" id="promise-h">{t(l, 'promise_title')}</h2><span class="fleuron"></span><p class="sub">{e(t(l, 'promise_text'))}</p></div>
 </div>
</section>

<section class="herit esp">
 <div class="wrap herit-grid">
  <div class="herit-portrait">{img_tag(h.get('heritage_image', ''), t(l, 'heritage_alt'), insp=is_insp(h.get('heritage_image')), l=l)}</div>
  <div class="herit-head rv center"><span class="k both">{e(t(l, 'story_kicker'))}</span><h2 class="h" style="margin-top:12px">{t(l, 'heritage_title')}</h2><span class="fleuron"></span></div>
  <span class="vline"></span>
  <div class="herit-text rv"><p class="txt">{e(tr(S['founder']['bio'], l))}</p><a class="more" href="{url('atelier', l)}">{e(t(l, 'discover_story'))} {GO}</a></div>
 </div>
</section>

<section class="intro marble">
 <div class="wrap intro-grid">
  <div class="rv"><span class="k">{e(t(l, 'services_kicker'))}</span><h2 class="h" style="margin-top:10px">{t(l, 'services_title')}</h2></div>
  <span class="vline"></span>
  <p class="txt intro-txt rv" style="font-style:italic">{e(t(l, 'services_intro'))}</p>
  <span class="vline second"></span>
  <ul class="diamonds rv">{diamonds}</ul>
 </div>
</section>

<section class="svc-band esp">
 <div class="wrap">
  <div class="band-title"><span class="k" style="gap:0">{e(t(l, 'services_main'))}</span></div>
  <div class="cards" data-carousel>{svc_cards(l)}</div>
 </div>
</section>

<section class="sig marble">
 <div class="wrap">
  <div class="sig-grid">
   <div class="sig-img">{img_tag(sig.get('image', ''), t(l, 'signature_alt'), insp=is_insp(sig.get('image')), l=l)}</div>
   <div class="rv"><span class="k">{e(tr(sig['title'], l))}</span><h2 class="h" style="margin-top:10px">{tr(sig['headline'], l)}</h2></div>
   <span class="lotus" aria-hidden="true"></span>
   <div class="sig-q rv"><p class="txt">{e(tr(sig['quote'], l))}</p></div>
  </div>
  <div class="pillars">{pillars}</div>
 </div>
</section>

<section class="look esp">
 <div class="wrap look-grid">
  <div class="look-head"><div><span class="k">{e(t(l, 'nav_gallery'))}</span><h2 class="h" style="margin-top:8px">{t(l, 'lookbook_title')}</h2></div></div>
  <span class="vline"></span>
  <p class="txt">{e(t(l, 'lookbook_text'))}</p>
  <div class="rail" data-carousel>{rail}</div>
 </div>
 <div class="wrap" style="text-align:right;margin-top:12px"><a class="more" href="{url('gallery', l)}">{e(t(l, 'see_gallery'))} {GO}</a></div>
</section>
{lightbox(l)}
""" + reviews(l) + final_cta(l)


def phero(l, kicker, title, sub, text, cta_html, img_html):
    return f"""
<section class="phero marble">
 {ribbon('r-tl')}
 <div class="wrap phero-grid">
  <div class="phero-copy rv">
   {f'<span class="k">{e(kicker)}</span>' if kicker else ''}
   <h1 class="h" style="margin-top:10px">{title}</h1>
   {f'<p class="sub">{e(sub)}</p>' if sub else ''}
   {f'<p class="txt">{e(text)}</p>' if text else ''}
   {cta_html}
  </div>
  <div class="arch-frame">{img_html}</div>
 </div>
</section>"""


WORK_ARCH = lambda l, n, alt: f'<div class="arch"><picture><source media="(max-width:720px)" srcset="/assets/work/{n}-s.webp"><img src="/assets/work/{n}-l.webp" alt="{e(alt)}" width="960" height="1280" fetchpriority="high"></picture></div>'
STUDIO_ARCH = lambda l: f'<div class="arch"><picture><source media="(max-width:720px)" srcset="/assets/studio/studio-m.webp"><img src="/assets/studio/studio-l.webp" alt="{e(t(l, "studio_alt"))}" width="1086" height="1448"></picture></div>'


def page_services(l):
    det = []
    for i, s in enumerate(svc_list()):
        vars_ = [v for v in s.get("variations", []) if v.get("status", "READY") == "READY"]
        chips = "".join(f'<span class="chip">{e(tr(v["name"], l))}{(" · " + e((T[l]["from"].lower() + " " if v.get("per_week") else "") + money(v.get("price_cad"), l) + step_txt(v, l))) if v.get("price_cad") not in (None, "") else ""}</span>' for v in vars_)
        prep = s.get("preparation", {})
        prep_txt = tr(prep, l) if ready(prep) and tr(prep, l) else t(l, "prep_pending")
        det.append(f"""
<article class="sd rv" id="{s['id']}">
 <div class="sd-media"><div class="arch-frame"><div class="arch">{img_tag(svc_img(s), tr(s['name'], l), insp=is_insp(svc_img(s)), l=l)}</div></div></div>
 <div class="sd-body">
  <div class="sd-head"><span class="num">{ROMAN[i]}</span><h2>{e(tr(s['name'], l))}</h2><p class="txt">{e(tr(s['description'], l))}</p></div>
  {f'<div class="chips" aria-label="{e(t(l, "variation_label"))}">{chips}</div>' if chips else f'<p class="note">{e(t(l, "variations_pending"))}</p>'}
  <dl class="facts"><div>{TAG}<span><dt>{e(t(l, 'price_label'))}</dt><dd>{e(svc_price(s, l))}</dd></span></div><div>{HOUR}<span><dt>{e(t(l, 'duration_label'))}</dt><dd>{e(svc_dur(s, l))}</dd></span></div></dl>
  <p class="note"><strong>{e(t(l, 'prep_label'))} —</strong> {e(prep_txt)}</p>
  <div class="sd-cta"><a class="btn small" href="{url('booking', l)}?service={s['id']}">{e(t(l, 'book_this'))} {ARR}</a> <a class="more" href="{url('svc:' + s['id'], l)}">{e(X[l]['details'])} {GO}</a></div>
 </div>
</article>""")
    svc_opts = "".join(f'<option value="{s["id"]}">{e(tr(s["name"], l))}</option>' for s in svc_list())
    lens = "".join(f'<option>{e(t(l, k))}</option>' for k in ["len_short", "len_medium", "len_long", "len_xlong"])
    addons = sorted({tr(a["name"], l) for s in svc_list() for a in s.get("addons", []) if a.get("status", "READY") == "READY"}, key=lambda x: x)
    first = svc_list()[0]
    addon_names = [tr(a["name"], l) for a in first.get("addons", [])] or addons
    opts = "".join(f'<label><input type="checkbox" name="addons" value="{e(a)}"> {e(a)}</label>' for a in addon_names)
    return phero(l, t(l, "services_kicker"), t(l, "services_page_title"), t(l, "services_page_sub"), t(l, "services_page_intro"),
                 f'<div class="hero-cta"><a class="btn" href="{url("prices", l)}">{TAG} {e(PM[l]["see_menu"])} {ARR}</a><a class="btn ghost" href="#estimateur">{e(t(l, "estimator_cta"))}</a></div>', WORK_ARCH(l, "boho-knotless-parts-q", "Boho knotless — réalisation de Dior" if l == "fr" else "Boho knotless — Dior's work")) + f"""
<section class="svc-band esp">
 <div class="wrap">
  <div class="band-title"><span class="k" style="gap:0">{e(t(l, 'services_main'))}</span></div>
  <div class="cards" data-carousel>{svc_cards(l)}</div>
 </div>
</section>
<section class="svc-detail"><div class="wrap">{''.join(det)}</div></section>
""" + essentials(l) + f"""
<section class="est marble" id="estimateur">
 {ribbon('r-tl')}
 <div class="wrap">
  <div class="center rv"><h2 class="h" style="font-size:clamp(32px,4.4vw,60px)">{t(l, 'estimator_title')}</h2><p class="sub" style="margin-top:8px">{e(t(l, 'estimator_sub'))}</p><span class="fleuron"></span></div>
  <form class="est-form" id="est" action="{url('booking', l)}" method="get">
   <div class="est-cols">
    <div class="est-col"><span class="medal">01</span><h3>{e(t(l, 'step_service'))}</h3><p>{e(t(l, 'choose_service'))}</p><select class="sel" name="service" aria-label="{e(t(l, 'step_service'))}">{svc_opts}</select></div>
    <div class="est-col"><span class="medal">02</span><h3>{e(t(l, 'step_style'))}</h3><p>{e(t(l, 'choose_variation'))}</p><select class="sel" name="variation" aria-label="{e(t(l, 'variation_label'))}"></select></div>
    <div class="est-col"><span class="medal">03</span><h3>{e(t(l, 'length_label'))}</h3><p>{e(t(l, 'choose_length'))}</p><select class="sel" name="length" aria-label="{e(t(l, 'length_label'))}"><option value="">{e(t(l, 'select_ph'))}</option>{lens}</select></div>
    <div class="est-col"><span class="medal">04</span><h3>{e(t(l, 'addons_label'))}</h3><p>{e(t(l, 'addons_optional'))}</p><div class="opts">{opts}</div></div>
   </div>
   <div class="est-foot"><button class="btn" type="submit">{CAL} {e(t(l, 'estimate_go'))} {ARR}</button><div class="meta"><span id="est-price">{e(t(l, 'price_pending'))}</span><span aria-hidden="true">|</span><span id="est-dur">{e(t(l, 'duration_pending'))}</span></div></div>
   <p class="est-tax">{e(tax_note(l))}</p>
  </form>
 </div>
</section>
<script id="svc-data" type="application/json">{json.dumps(svc_payload(l), ensure_ascii=False)}</script>
""" + final_cta(l)


def svc_payload(l):
    out = []
    for s in svc_list():
        ps = [v.get("price_cad") for v in s.get("variations", []) if v.get("status", "READY") == "READY" and v.get("price_cad") not in (None, "") and "onsultation" not in v["name"]["fr"]]
        out.append({"from_txt": (t(l, "from") + " " + money(min(ps), l)) if ps else "", "id": s["id"], "name": tr(s["name"], l), "price": s.get("price_cad"), "dur": s.get("duration_min"), "img": svc_img(s),
                    "sizes": s.get("sizes", True), "lengths": s.get("lengths", True),
                    "variations": [dict({"name": tr(v["name"], l), "price": v.get("price_cad"), "dur": v.get("duration_min"), "from": bool(v.get("from")), "img": (v.get("image") or "").replace("-l.webp", "-s.webp")}, **({"per_week": dict(v["per_week"], label=tr(v["per_week"]["label"], l)), "step_txt": step_txt(v, l)} if v.get("per_week") else {}), **({"need": v["kind"], "weeks": v.get("weeks")} if v.get("kind") else {})) for v in s.get("variations", []) if v.get("status", "READY") == "READY"],
                    "addons": [{"name": tr(a["name"], l), "price": a.get("price_cad"), "label": addon_label(a, l)} for a in s.get("addons", []) if a.get("status", "READY") == "READY"]})
    return out


def tax_note(l):
    tn = BK.get("tax_note", {})
    return tr(tn.get("text"), l) if ready(tn) else ""


def policies(l):
    dep, can = BK.get("deposit", {}), BK.get("cancellation_policy", {})
    rows = ""
    if ready(dep) and tr(dep.get("text"), l):
        rows += f'<div><span><dt>{e(t(l, "deposit_label"))}</dt><dd>{e(tr(dep["text"], l))}</dd></span></div>'
    if ready(can) and tr(can.get("text"), l):
        rows += f'<div><span><dt>{e(t(l, "cancel_label"))}</dt><dd>{e(tr(can["text"], l))}</dd></span></div>'
    if not rows:
        return ""  # never invent policies
    return f'<div class="sd" style="display:block"><span class="k">{e(t(l, "policies_title"))}</span><dl class="facts">{rows}</dl></div>'


X = {  # extra UI strings for the refinement pass
    "fr": {"details": "Voir le détail", "styles": "Les variantes", "styles_sub": "Choisissez un style pour pré-remplir votre demande.",
           "book_style": "Réserver ce style", "price": "Tarif", "duration": "Durée", "addons": "Options", "work": "Réalisations de Dior",
           "ess_k": "Bon à savoir", "ess_t": "Avant votre <em>rendez-vous</em>", "pol_t": "Réservation", "prep_t": "Préparation",
           "faq_t": "Questions fréquentes", "other": "Autres prestations", "all_services": "Toutes les prestations",
           "pol": ["Sur rendez-vous uniquement, une cliente à la fois, dans un studio privé à Laval.", "Chaque demande est confirmée personnellement par Dior.",
                   "L’adresse exacte vous est communiquée à la confirmation.", "Le tarif est confirmé avec vous avant le rendez-vous."],
           "served": "Studio privé à Laval, une cliente à la fois ; clientes de Montréal et de la Rive-Nord bienvenues."},
    "en": {"details": "View details", "styles": "Style options", "styles_sub": "Pick a style to pre-fill your request.",
           "book_style": "Book this style", "price": "Price", "duration": "Duration", "addons": "Add-ons", "work": "Dior’s work",
           "ess_k": "Good to know", "ess_t": "Before your <em>appointment</em>", "pol_t": "Booking", "prep_t": "Preparation",
           "faq_t": "Frequently asked questions", "other": "Other services", "all_services": "All services",
           "pol": ["By appointment only, one client at a time, in a private studio in Laval.", "Every request is confirmed personally by Dior.",
                   "The exact address is shared on confirmation.", "The price is confirmed with you before your appointment."],
           "served": "Private studio in Laval, one client at a time; clients from Montréal and the North Shore welcome."},
}


def faq_items():
    return [f for f in S.get("faq", []) if ready(f) and f.get("q") and f.get("a")]


def essentials(l, svc=None):
    x = X[l]
    pol = list(x["pol"])
    dep, can = BK.get("deposit", {}), BK.get("cancellation_policy", {})
    if ready(dep) and tr(dep.get("text"), l):
        pol.append(f'{t(l, "deposit_label")} — {tr(dep["text"], l)}')
    if ready(can) and tr(can.get("text"), l):
        pol.append(f'{t(l, "cancel_label")} — {tr(can["text"], l)}')
    preps = []
    for s in ([svc] if svc else svc_list()):
        pr = s.get("preparation", {})
        if ready(pr) and tr(pr, l):
            preps.append((tr(s["name"], l), tr(pr, l)))
    prep_html = "".join(f'<li><b>{e(n)}</b> — {e(v)}</li>' for n, v in preps) if preps else f'<li>{e(t(l, "prep_pending"))}</li>'
    faqs = "".join(f'<details class="qa"><summary>{e(tr(f["q"], l))}</summary><p>{e(tr(f["a"], l))}</p></details>' for f in faq_items())
    return f"""
<section class="ess" id="{'bon-a-savoir' if l == 'fr' else 'good-to-know'}"><div class="wrap">
 <div class="ess-head rv"><span class="k">{e(x['ess_k'])}</span><h2 class="h">{x['ess_t']}</h2></div>
 <div class="ess-grid">
  <div class="ess-col rv"><h3>{e(x['pol_t'])}</h3><ul class="ticks">{''.join(f'<li>{e(p)}</li>' for p in pol)}</ul>
   <h3 style="margin-top:26px">{e(x['prep_t'])}</h3><ul class="ticks">{prep_html}</ul></div>
  {f'<div class="ess-col rv"><h3>{e(x["faq_t"])}</h3><div class="faq">{faqs}</div></div>' if faqs else ''}
 </div>
</div></section>"""


def has_sound(src):
    """The mp4 holds a sound track (handler type 'soun')."""
    f = os.path.join(ROOT, src.lstrip("/"))
    return os.path.exists(f) and b"soun" in open(f, "rb").read()


def svc_video(s, l):
    vids = [v for v in ([s.get("video")] + list(s.get("videos") or [])) if v and v.get("src")]
    if not vids:
        return ""
    k = "En vidéo" if l == "fr" else "On video"
    play, snd = ("Lire la vidéo", "Activer le son") if l == "fr" else ("Play video", "Turn sound on")
    snd_off = "Couper le son" if l == "fr" else "Mute"
    # no native controls: iPhone dims the whole picture while its own buttons are showing
    tags = "".join(f'<div class="vid" data-vid{"" if has_sound(v["src"]) else " data-silent"}><video src="{e(v["src"])}" poster="{e(v.get("poster", ""))}" playsinline muted preload="none" aria-label="{e(tr(v.get("title"), l) or k)}"></video>'
                   f'<button type="button" class="vid-tap" aria-label="{e(play)} — {e(tr(v.get("title"), l) or k)}"><span class="vid-play" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 26 26"><path d="M8 4.5v17l14-8.5z" fill="currentColor"/></svg></span></button>'
                   f'<button type="button" class="vid-snd" data-on="{e(snd_off)}" data-off="{e(snd)}" aria-label="{e(snd)}" hidden><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 7.5h3L10.5 4v12L6 12.5H3z" fill="currentColor"/><path class="w" d="M13 7.5a3.5 3.5 0 0 1 0 5M15 5a7 7 0 0 1 0 10"/><path class="x" d="m13.5 8 4 4m0-4-4 4"/></svg></button>'
                   f'<span class="vid-bar" aria-hidden="true"><i></i></span></div>' for v in vids)
    return (f'<div class="rv" style="margin-top:28px"><span class="k">{k}</span>'
            f'<div class="vids">{tags}</div></div>')


def page_service(s, l):
    x = X[l]
    vars_ = [v for v in s.get("variations", []) if v.get("status", "READY") == "READY"]
    adds = [a for a in s.get("addons", []) if a.get("status", "READY") == "READY"]
    book = url("booking", l) + "?service=" + s["id"]
    vcards = "".join(f"""<li class="var rv"><div><b>{e(tr(v['name'], l))}</b><span>{e(((T[l]["from"] + " ") if v.get("from") else "") + money(v.get('price_cad'), l) + step_txt(v, l)) if v.get('price_cad') not in (None, '') else e(svc_price(s, l))} · {e(dur(v.get('duration_min'), l)) if v.get('duration_min') else e(svc_dur(s, l))}</span></div><a class="btn small ghost" href="{book}&amp;variation={urllib.parse.quote(tr(v['name'], l))}">{e(x['book_style'])} {ARR}</a></li>""" for v in vars_)
    allg = gallery_items()
    rel = [(i, g) for i, g in enumerate(allg) if g.get("category") == s["id"]][:8]
    relh = "".join(f'<button type="button" data-lb="{i}" aria-label="{e(t(l, "enlarge"))} — {e(tr(g.get("caption"), l))}"><span class="arch" style="display:block">{img_tag(g.get("thumb") or g["image"], tr(g.get("alt"), l), l=l, w=400, h=533)}</span><span class="cap">{e(tr(g.get("caption"), l))}</span></button>' for i, g in rel)
    others = "".join(f'<a href="{url("svc:" + o["id"], l)}">{e(tr(o["name"], l))}</a>' for o in svc_list() if o["id"] != s["id"])
    chips_h = "".join('<span class="chip">' + e(addon_label(a, l)) + (' · +' + e(money(a.get("price_cad"), l)) if a.get("price_cad") not in (None, "") else '') + '</span>' for a in adds)
    addh = f'<div class="rv" style="margin-top:28px"><span class="k">{e(x["addons"])}</span><div class="chips">{chips_h}</div></div>' if adds else ""
    hero_img = f'<div class="arch">{img_tag(svc_img(s), tr(s["name"], l), l=l, lazy=False)}</div>'
    cta = f'<div class="hero-cta"><a class="btn" href="{book}">{e(t(l, "book_this"))} {ARR}</a><a class="more" href="{url("prices", l)}#{s["id"]}">{e(PM[l]["see_menu"])} {GO}</a></div>'
    facts = f'<dl class="facts lite"><div>{TAG}<span><dt>{e(x["price"])}</dt><dd>{e(svc_price(s, l))}</dd></span></div><div>{HOUR}<span><dt>{e(x["duration"])}</dt><dd>{e(svc_dur(s, l))}</dd></span></div></dl>'
    return phero(l, t(l, "services_kicker"), e(tr(s["name"], l)), "", tr(s["description"], l), facts + cta, hero_img) + f"""
<section class="svd"><div class="wrap svd-grid">
 <div>
  <div class="rv"><span class="k">{e(x['styles'])}</span><p class="txt" style="margin-top:8px">{e(x['styles_sub'])}</p></div>
  <ul class="vars">{vcards or f'<li class="var"><div><b>{e(t(l, "variations_pending"))}</b></div></li>'}</ul>
  {ml_links(l) if s["id"] == "locs" else ""}
  {style_photos(s, l)}
  {svc_video(s, l)}
  {addh}
 </div>
 {f'<div class="svd-work"><span class="k">{e(x["work"])}</span><div class="mini" data-carousel>{relh}</div></div>' if relh else ''}
</div></section>
""" + essentials(l, s) + f"""
<section class="others"><div class="wrap"><span class="k">{e(x['other'])}</span><nav class="other-links">{others}<a href="{url('services', l)}">{e(x['all_services'])} {GO}</a></nav></div></section>
{lightbox(l)}
""" + final_cta(l)


def page_gallery(l):
    names = {s["id"]: tr(s["name"], l) for s in S["services"]}
    items = gallery_items()
    present = [c for c in S["gallery"]["categories"] if any(g.get("category") == c for g in items)]
    btns = f'<button type="button" aria-pressed="true" data-f="all">{e(t(l, "filter_all"))}</button>' + "".join(
        f'<button type="button" aria-pressed="false" data-f="{c}">{e(names.get(c, c))}</button>' for c in present)
    figs = "".join(f"""<figure class="g-item" data-c="{e(g.get('category', ''))}"><button type="button" data-lb="{i}" aria-label="{e(t(l, 'enlarge'))} — {e(tr(g.get('caption'), l))}"><span class="arch" style="display:block">{img_tag(g['image'], tr(g.get('alt'), l), insp=g.get('inspiration'), l=l)}</span></button><figcaption>{e(tr(g.get('caption'), l))}</figcaption></figure>""" for i, g in enumerate(items))
    empty = f'<p class="g-empty">{e(t(l, "gallery_empty"))}</p>' if not items else ""
    note = f'<p class="upload-note">{e(t(l, "insp_note"))}</p>' if INSP and any(g.get("inspiration") for g in items) else ""
    first = items[0]["image"] if items else "/assets/studio/studio-m.webp"
    return phero(l, t(l, "lookbook_kicker"), t(l, "lookbook_title"), t(l, "gallery_sub"), t(l, "lookbook_text"),
                 f'<div class="hero-cta"><a class="btn" href="{url("booking", l)}">{e(t(l, "cta_book"))} {ARR}</a></div>',
                 f'<div class="arch">{img_tag(first, t(l, "nav_gallery"), insp=is_insp(first), l=l, lazy=False)}</div>') + f"""
<section class="gal"><div class="wrap">
 <div class="filters" role="toolbar" aria-label="{e(t(l, 'filter_label'))}">{btns}</div>
 <div class="g-grid" id="gallery">{figs}</div>
 <p class="g-count" id="g-count" aria-live="polite"></p>
 {empty}{note}
</div></section>
{lightbox(l)}
""" + final_cta(l)


def page_atelier(l):
    f, sig = S["founder"], S["signature"]
    portrait = f.get("portrait", {})
    pimg = portrait["src"] if ready(portrait) and portrait.get("src") else S["home"].get("heritage_image", "/assets/studio/studio-m.webp")
    pillars = "".join(f'<div class="pillar rv"><span class="fleuron" style="width:60px;margin:0 auto"></span><h3>{e(tr(p, l))}</h3><p>{e(tr(p["text"], l))}</p></div>' for p in sig["pillars"])
    return phero(l, t(l, "story_kicker"), t(l, "heritage_title"), t(l, "story_sub"), "",
                 f'<div class="hero-cta"><a class="btn" href="{url("booking", l)}">{e(t(l, "cta_book"))} {ARR}</a><span class="loc">{PIN} Laval, Québec</span></div>', WORK_ARCH(l, "stitch-spiral-buns", "Stitch braids et chignons — réalisation de Dior" if l == "fr" else "Stitch braids with buns — Dior's work")) + f"""
<section class="story"><div class="wrap story-grid">
 <div class="arch-frame rv" style="max-width:440px;width:100%;margin-inline:auto"><div class="arch" style="aspect-ratio:3/3.9">{img_tag(pimg, t(l, 'heritage_alt'), insp=is_insp(pimg), l=l)}</div></div>
 <div class="rv">
  <span class="k">{e(t(l, 'founder_kicker'))}</span>
  <p class="big">{e(tr(f['bio'], l))}</p>
  {''.join(f'<p class="txt" style="margin-top:14px">{e(x)}</p>' for x in (f.get('story') or {}).get(l, []))}
  <div class="stats"><div class="stat"><b>{S['home']['years']}+</b><span>{e(t(l, 'years_label'))}</span></div><div class="stat"><b>2</b><span>{'Masters' if l == 'fr' else 'Master’s degrees'}</span></div><div class="stat"><b>3</b><span>{'Pays' if l == 'fr' else 'Countries'}</span></div></div>
 </div>
</div></section>
""" + reviews(l) + f"""
<section class="sig esp"><div class="wrap center">
 <span class="k both">{e(tr(sig['title'], l))}</span>
 <h2 class="h" style="margin:12px auto 0;max-width:900px;font-size:clamp(28px,3.6vw,50px)">{tr(sig['headline'], l)}</h2>
 <span class="fleuron"></span>
 <p class="txt" style="max-width:760px;margin:0 auto">{e(tr(sig['quote'], l))}</p>
 <div class="pillars" style="text-align:center">{pillars}</div>
</div></section>
<section class="studio-band marble">{ribbon('r-br')}<div class="wrap grid">
 <div class="ph rv"><img src="/assets/studio/studio-l.webp" alt="{e(t(l, 'studio_alt'))}" width="1086" height="1448" loading="lazy"></div>
 <div class="rv"><span class="k">{e(t(l, 'studio_kicker'))}</span><h2 class="h" style="margin-top:10px;font-size:clamp(30px,3.6vw,50px)">{t(l, 'atelier_title')}</h2><span class="fleuron"></span><p class="txt">{e(t(l, 'atelier_text'))}</p><p class="txt" style="margin-top:10px">{e(t(l, 'studio_text'))}</p></div>
</div></section>
""" + final_cta(l)


def page_journal(l):
    arts = [a for a in S["journal"].get("articles", []) if a.get("status") == "READY"]
    imgs = [g["thumb"] for g in gallery_items() if g.get("thumb")] or ["/assets/studio/studio-m.webp"]
    cards = "".join(f'<article class="jr-card rv"><div class="in"><div class="arch">{img_tag(imgs[i % len(imgs)], "", insp=False, l=l, w=400, h=530)}</div><div class="body"><span class="badge">{e(t(l, "journal_draft"))}</span><h3>{e(tr(x, l))}</h3></div></div></article>' for i, x in enumerate(S["journal"]["topics"]))
    body = "".join(f'<article class="sd" style="display:block"><h2>{e(tr(a["title"], l))}</h2><div class="txt">{tr(a.get("body"), l)}</div></article>' for a in arts)
    return phero(l, t(l, "journal_kicker"), t(l, "journal_title"), "", t(l, "journal_page_intro"), "", STUDIO_ARCH(l)) + f"""
<section class="jr"><div class="wrap">{body}<div class="nl nl-light rv"><div><span class="k">{e(t(l, 'nl_k'))}</span><h2 class="h">{e(t(l, 'nl_journal_title'))}</h2><p class="txt">{e(t(l, 'nl_text'))}</p></div>{nl_form(l, 'journal')}</div><h2 class="sr">{e(t(l, 'journal_draft'))}</h2><div class="jr-grid">{cards}</div></div></section>
""" + final_cta(l)


def page_booking(l):
    sched = BK.get("mode") == "scheduler" and BK.get("scheduler_url")
    data = svc_payload(l)
    def tile(s, need="", label="", price=""):
        return f"""<label{' class="ml-pick"' if need else ''}><input type="radio" name="service" value="{e(s['name'])}" data-id="{s['id']}"{f' data-need="{need}"' if need else ''}><span class="sl"><b>{e(label or s['name'])}</b><i>{e(price or s.get('from_txt') or '')}</i><span class="tick">{TICK}</span></span></label>"""
    MB, F = ML["booking"][l], ml_vals(l)
    fr_ = t(l, "from") + " "
    pick = "".join((tile(s, "retie", MB["retie"], fr_ + F["p4"]) + tile(s, "install", MB["install"], fr_ + F["inst"])) if s["id"] == "locs" else tile(s) for s in data)

    def pills(name, keys, typ="radio"):
        return '<div class="pills">' + "".join(f'<label><input type="{typ}" name="{name}" value="{e(t(l, k))}"><span>{e(t(l, k))}</span></label>' for k in keys) + "</div>"
    today = date.today().isoformat()
    T_JS = {k: t(l, k) for k in ["price_pending", "duration_pending", "from", "summary_empty", "variation_none", "addons_none",
            "err_service", "err_name", "err_contact", "err_consent", "err_photo", "err_slot", "sending", "photo_yes",
            "summary_service", "summary_variation", "summary_style", "summary_length", "summary_size", "summary_addons", "summary_date",
            "name_label", "phone_label", "email_label", "notes_label", "status_request", "status_confirmed", "slot_taken",
            "no_slots", "pick_day", "pick_time", "loading", "consult_only", "continue", "send", "done_title", "done_text",
            "done_title_confirmed", "done_text_confirmed", "mobile_choose", "still_sending", "status_sent", "ref_short", "send_short"]}
    cfg = {"lang": l, "services": data, "t": T_JS, "sms": B["phone_href"], "subject": t(l, "mail_subject"),
           "months": t(l, "months").split(","), "dows": t(l, "dows").split(",")}
    cfg_json = json.dumps(cfg, ensure_ascii=False).replace("</", "<" + chr(92) + "/")
    wa = whatsapp()
    sched_block = ""
    if sched:
        sched_block = f'<div class="notice">{CAL}<span>{e(t(l, "scheduler_note"))} <a href="{e(BK["scheduler_url"])}" target="_blank" rel="noopener">{e(t(l, "scheduler_cta"))}</a></span></div>'
    sumrows = "".join(f'<div data-row="{k}"><span>{ICO[k]}</span><dt>{e(t(l, "summary_" + ("service" if k == "service" else "variation" if k == "style" else "length" if k == "length" else "addons" if k == "options" else "date")))}</dt><dd>—</dd></div>' for k in ["service", "style", "length", "options", "date"])
    return phero(l, t(l, "by_appointment"), t(l, "booking_title"), t(l, "booking_sub"), t(l, "booking_intro"), "", WORK_ARCH(l, "twists-ombre-q", "Twists ombrées — réalisation de Dior" if l == "fr" else "Ombré twists — Dior's work")) + f"""
<section class="bk"><div class="wrap bk-grid">
 <div>
 {sched_block}
 <form id="bk" name="rendez-vous" method="POST" action="{url('booking', l)}?sent=1" data-netlify="true" netlify-honeypot="company" enctype="multipart/form-data" novalidate>
  <input type="hidden" name="form-name" value="rendez-vous">
  <input type="hidden" name="language" value="{l}">
  <input type="hidden" name="summary" value="">
  <input type="hidden" name="booking_status" value="">
  <input type="hidden" name="booking_id" value="">
  <input type="hidden" name="date" value=""><input type="hidden" name="time" value="">
  <p class="sr"><label>Company <input name="company" tabindex="-1" autocomplete="off"></label></p>

  <div class="step" id="s1"><div class="step-h"><span class="medal">01</span><div><h2>{e(t(l, 'step_service'))}</h2><p>{e(t(l, 'choose_service'))}</p></div></div>
   <fieldset style="border:0;margin:0;padding:0"><legend class="sr">{e(t(l, 'choose_service'))}</legend><div class="svc-list">{pick}</div></fieldset>
   <p class="err" id="e-service" role="alert"></p>
  </div>

  <div class="step" id="s2"><div class="step-h"><span class="medal">02</span><div><h2>{e(t(l, 'step_style'))}</h2><p>{e(t(l, 'style_step_sub'))}</p></div></div>
   <div class="grp" id="var-wrap"><span class="lab">{e(t(l, 'variation_label'))}</span><p class="hint" id="var-hint" hidden>{e(t(l, 'var_pick_hint'))}</p><div class="vtiles" id="var-choices"><a class="hint" href="#s1">{e(t(l, 'choose_service_first'))} ↑</a></div>
    <p class="hint need-note" id="need-retie" hidden>{e(ML["booking"][l]["retie_note"])}</p>
    <p class="hint need-note" id="need-install" hidden>{e(ML["booking"][l]["first"])} <button type="button" id="need-switch">{e(ML["booking"][l]["first_link"])} ({e(ml_vals(l)["cons"])})</button></p>
    <div class="field" id="weeks-wrap" hidden><label for="f-weeks">{e(t(l, 'weeks_q'))}</label><select id="f-weeks" name="weeks"></select></div></div>
   <div class="grp" id="len-wrap"><span class="lab">{e(t(l, 'length_label'))}</span>{pills('length', ['len_short', 'len_medium', 'len_long', 'len_xlong'])}</div>
   <div class="grp" id="size-wrap"><span class="lab">{e(t(l, 'size_label'))}</span>{pills('size', ['size_small', 'size_medium', 'size_large'])}</div>
   <div class="grp"><span class="lab">{e(t(l, 'addons_label'))}</span><div class="pills" id="addon-choices"></div><p class="hint" id="addon-none">{e(t(l, 'addons_none'))}</p></div>
   <div class="field"><label for="f-style">{e(t(l, 'style_label'))}</label><textarea id="f-style" name="style" maxlength="800" placeholder="{e(t(l, 'style_ph'))}"></textarea></div>
   <div class="field"><label for="f-photo">{e(t(l, 'photo_label'))}</label><span class="filepick"><input id="f-photo" class="sr" type="file" name="inspiration" accept="image/jpeg,image/png,image/webp,image/heic"><label for="f-photo" class="btn small ghost" aria-hidden="true">{e(t(l, 'photo_choose'))}</label><span class="fname" id="f-photo-name" aria-live="polite">{e(t(l, 'photo_none'))}</span></span><p class="hint">{e(t(l, 'photo_help'))}</p><p class="err" id="e-photo" role="alert"></p></div>
   <p class="hint">{e(t(l, 'pref_note'))}</p>
  </div>

  <div class="step" id="s3"><div class="step-h"><span class="medal">03</span><div><h2>{e(t(l, 'step_date'))}</h2><p id="date-sub">{e(t(l, 'date_step_sub'))}</p></div></div>
   <div class="notice" id="pick-first">{CAL}<span>{e(t(l, 'avail_first'))} <a href="#s1">{e(t(l, 'step_service'))} ↑</a></span></div>
   <div id="slots" hidden>
    <div class="cal">
     <div><div class="cal-head"><button type="button" class="cal-nav" data-m="-1" aria-label="{e(t(l, 'prev'))}">&#8249;</button><b id="cal-title"></b><button type="button" class="cal-nav" data-m="1" aria-label="{e(t(l, 'next'))}">&#8250;</button></div><div class="cal-grid" id="cal-grid" role="grid"></div></div>
     <div><span class="lab" style="font-family:var(--label);font-size:11.5px;letter-spacing:.2em;text-transform:uppercase;color:var(--muted)" id="times-title">{e(t(l, 'pick_day'))}</span><div class="times" id="times" style="margin-top:10px"></div></div>
    </div>
   </div>
   <div id="pref" hidden>
    <div class="notice">{CAL}<span>{e(t(l, 'date_note'))}</span></div>
    <div class="field"><label for="f-date">{e(t(l, 'date_label'))}</label><input id="f-date" type="date" min="{today}"></div>
    <div class="grp"><span class="lab">{e(t(l, 'time_label'))}</span>{pills('time_pref', ['time_morning', 'time_afternoon', 'time_evening'])}</div>
   </div>
   <p class="err" id="e-slot" role="alert"></p>
  </div>

  <div class="step" id="s4"><div class="step-h"><span class="medal">04</span><div><h2>{e(t(l, 'step_contact'))}</h2><p>{e(t(l, 'contact_step_sub'))}</p></div></div>
   <div class="field"><label for="f-name">{e(t(l, 'name_label'))} *</label><input id="f-name" name="name" autocomplete="name" required maxlength="120"><p class="err" id="e-name" role="alert"></p></div>
   <div class="two">
    <div class="field"><label for="f-phone">{e(t(l, 'phone_label'))}</label><input id="f-phone" name="phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="40"></div>
    <div class="field"><label for="f-email">{e(t(l, 'email_label'))}</label><input id="f-email" name="email" type="email" autocomplete="email" maxlength="160"></div>
   </div>
   <p class="err" id="e-contact" role="alert"></p>
   <div class="grp"><span class="lab">{e(t(l, 'contact_pref'))}</span><div class="pills"><label><input type="radio" name="contact_pref" value="{e(t(l, 'by_phone'))}" checked><span>{e(t(l, 'by_phone'))}</span></label><label><input type="radio" name="contact_pref" value="{e(t(l, 'by_email'))}"><span>{e(t(l, 'by_email'))}</span></label></div></div>
   <div class="field"><label for="f-notes">{e(t(l, 'notes_label'))}</label><textarea id="f-notes" name="notes" maxlength="1500"></textarea></div>
   <label class="check"><input type="checkbox" name="consent" value="yes" id="f-consent"><span>{e(t(l, 'consent'))}</span></label>
   <label class="check"><input type="checkbox" name="newsletter" value="yes" id="f-news"><span>{e(t(l, 'nl_booking'))}</span></label>
   <p class="err" id="e-consent" role="alert"></p>
  </div>

  <div class="step send-step" id="s5">
   <span class="k">{e(t(l, 'your_request'))}</span>
   <dl class="recap" id="recap"><div><dt>{e(t(l, 'summary_service'))}</dt><dd id="recap-svc">—</dd></div><div><dt>{e(t(l, 'summary_date'))}</dt><dd id="recap-date">—</dd></div><div><dt>{e("Tarif" if l == "fr" else "Price")}</dt><dd id="recap-price">—</dd></div></dl>
   <p class="send-req">{e(t(l, 'request_note'))}</p>
   <button class="btn send-big" type="submit" id="send2">{e(t(l, 'send'))} {ARR}</button>
   <p class="send-status" id="send-status" role="status" aria-live="polite"></p>
   <p class="send-alt"><a id="by-text2" href="sms:{B['phone_href']}">{e(t(l, 'alt_text_link'))}</a></p>
  </div>
 </form>
 <div class="result done-card" id="done" hidden tabindex="-1"><span class="done-check" aria-hidden="true"><svg width="34" height="34" viewBox="0 0 34 34"><path d="M8 17.5 14.5 24 26 11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span class="k" id="done-k">{e(t(l, 'status_request'))}</span><h2 id="done-h">{e(t(l, 'done_title'))}</h2><dl class="done-rows" id="done-rows"></dl><p id="done-p">{e(t(l, 'done_text'))}</p><div class="row"><a class="btn ghost" href="{url('home', l)}">{e(t(l, 'nav_home'))}</a></div></div>
 <div class="result fail-card" id="fail" hidden tabindex="-1" role="alert"><h2>{e(t(l, 'fail_title'))}</h2><p>{e(t(l, 'fail_text'))}</p><div class="row"><button class="btn" type="button" id="retry">{e(t(l, 'retry'))}</button><a class="btn ghost" id="mailto" href="sms:{B['phone_href']}">{SMS} {e(t(l, 'send_by_text'))}</a><a class="btn ghost" href="tel:{B['phone_href']}">{e(B['phone'])}</a></div></div>
 </div>
 <aside class="summary esp" aria-live="polite">
  <h2>{e(t(l, 'summary'))}</h2><span class="en">{e(t(l, 'summary_alt'))}</span><span class="fleuron"></span>
  <span class="status" id="sum-status">{e(t(l, 'status_request'))}</span>
  <dl id="sum">{sumrows}</dl>
  <div class="money"><div>{TAG}<span><b id="sum-price">{e(t(l, 'price_pending'))}</b><small>{e(t(l, 'price_pending_alt'))}</small></span></div><div>{HOUR}<span><b id="sum-dur">{e(t(l, 'duration_pending'))}</b><small>{e(t(l, 'duration_pending_alt'))}</small></span></div></div>
  <p class="tax">{e(tax_note(l))}</p>
  <div class="actions">
   <button class="btn" type="submit" form="bk" id="send">{CAL} {e(t(l, 'send_short'))}</button>
   {f'<a class="btn ghost" id="wa" href="{wa}" rel="noopener">WhatsApp</a>' if wa else ''}
   <a class="btn ghost" id="by-mail" href="sms:{B['phone_href']}">{SMS} {e(t(l, 'by_text_btn'))}</a>
  </div>
  <p class="direct">{e(t(l, 'or_contact'))} <a href="tel:{B['phone_href']}">{e(B['phone'])}</a></p>
 </aside>
</div></section>
<div class="mobile-bar" id="mbar"><span id="mbar-t">{e(t(l, 'mobile_choose'))}</span><button class="btn" type="button" id="mbar-b">{e(t(l, 'continue'))}</button></div>
<script id="bk-cfg" type="application/json">{cfg_json}</script>
"""


# ------------------------------------------------------------------ price menu (carte des tarifs)
PM = {
    "fr": {"kicker": "Carte des tarifs", "title": "Nos <em>tarifs</em>", "sub": "Clairs, détaillés, sans surprise.",
           "intro": "Trouvez votre style, voyez son prix d’un coup d’œil et réservez en un geste. Chaque tarif mène directement à la réservation.",
           "keys_t": "Comment lire la carte",
           "keys": [("tag", "Le prix du travail", "Les tarifs couvrent le travail de Dior. Les extensions (mèches) ne sont pas incluses, sauf mention."),
                    ("ladder", "Plus fin = plus de temps", "Plus la tresse est petite, plus elle demande de temps et de minutie : le prix suit la finesse."),
                    ("check", "Confirmé avant le rendez-vous", "Dior confirme toujours le tarif final avec vous avant votre rendez-vous.")],
           "cad": "Prix en dollars canadiens", "search": "Trouver un style", "search_ph": "Ex. : Fulani, knotless, resserrage…",
           "none": "Aucun style ne correspond. Essayez un autre mot, ou envoyez-nous une photo du style souhaité.",
           "noext": "Extensions non incluses", "from": "À partir de", "quote": "Sur devis", "book": "Réserver",
           "thick": "Plus grosses · plus rapide", "fine": "Plus fines · plus minutieux", "lines": "lignes", "line": "ligne",
           "j_steps": ["Consultation", "Installation", "Resserrage (retie)"],
           "j_consult": "Obligatoire avant l’installation pour toute nouvelle cliente", "j_define": "Ensemble, on définit :",
           "size": "Taille", "length": "Longueur", "colors": "Couleurs", "technique": "Technique",
           "sizes": "Petites ou moyennes", "inch": "po", "techs": "Mini-torsades (micro twists) ou tresses",
           "colnames": ["Noir", "Brun", "Blond", "Bordeaux"],
           "no_ext": "Sans extensions", "with_ext": "Avec extensions", "day": "Prévoyez 1 journée complète — jusqu’à 2 jours selon la longueur, la taille et la densité.",
           "retie_q": "Depuis combien de temps date votre dernier resserrage ?", "weeks": "semaines", "weeks_plus": "semaines et plus", "week": "semaine",
           "retie_extra": "par semaine additionnelle", "retie_tip": "Astuce : un resserrage toutes les 4 à 6 semaines garde vos locs nettes… et coûte moins cher.",
           "regrowth": "Repousse", "unsure_t": "Votre style n’est pas sur la carte ?", "unsure": "Envoyez une photo du style que vous voulez : Dior vous répond avec un prix.",
           "send_photo": "Envoyer une photo", "dur": "Durée", "see_menu": "Voir la carte des tarifs", "jump": "Aller à"},
    "en": {"kicker": "Price menu", "title": "Our <em>prices</em>", "sub": "Clear, detailed, no surprises.",
           "intro": "Find your style, see its price at a glance and book in one tap. Every price leads straight to booking.",
           "keys_t": "How to read the menu",
           "keys": [("tag", "Price of the work", "Prices cover Dior’s work. Extensions (hair) are not included unless stated."),
                    ("ladder", "Finer = more time", "The smaller the braid, the more time and detail it takes: the price follows the size."),
                    ("check", "Confirmed before your visit", "Dior always confirms the final price with you before your appointment.")],
           "cad": "Prices in Canadian dollars", "search": "Find a style", "search_ph": "E.g. Fulani, knotless, retie…",
           "none": "No style matches. Try another word, or send us a photo of the style you want.",
           "noext": "Extensions not included", "from": "From", "quote": "On quote", "book": "Book",
           "thick": "Bigger · quicker", "fine": "Finer · more detailed", "lines": "rows", "line": "row",
           "j_steps": ["Consultation", "Installation", "Upkeep (retie)"],
           "j_consult": "Required before installation for new clients", "j_define": "Together, we decide:",
           "size": "Size", "length": "Length", "colors": "Colours", "technique": "Technique",
           "sizes": "Small or medium", "inch": "in", "techs": "Micro twists or braids",
           "colnames": ["Black", "Brown", "Blonde", "Burgundy"],
           "no_ext": "Without extensions", "with_ext": "With extensions", "day": "Plan a full day — up to 2 days depending on length, size and density.",
           "retie_q": "How long since your last retie?", "weeks": "weeks", "weeks_plus": "weeks or more", "week": "week",
           "retie_extra": "per additional week", "retie_tip": "Tip: a retie every 4 to 6 weeks keeps your locs neat… and costs less.",
           "regrowth": "Regrowth", "unsure_t": "Your style isn’t on the menu?", "unsure": "Send a photo of the style you want: Dior will reply with a price.",
           "send_photo": "Send a photo", "dur": "Duration", "see_menu": "See the price menu", "jump": "Jump to"},
}
SIZE_LBL = {1: ("Large", "Large"), 2: ("Large medium", "Large medium"), 3: ("Medium", "Medium"), 4: ("Small medium", "Small medium"),
            5: ("Small", "Small"), 6: ("Extra small", "Extra small")}
KEY_ICO = {
    "tag": TAG,
    "ladder": '<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M3 4v14M8 6v12M12.5 8v10M16.5 10v8M20 12v6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
    "check": '<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="9" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="m6.8 11.3 2.9 2.8 5.6-6" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
}


def strands_svg(scale):
    """Braid-thickness pictogram: more, thinner strands as the size gets finer."""
    n = [3, 4, 5, 7, 9, 12][max(1, min(6, int(scale))) - 1]
    w = [7, 5.6, 4.4, 3.2, 2.4, 1.7][max(1, min(6, int(scale))) - 1]
    paths = []
    for i in range(n):
        x = 9 + 42 * (i + 0.5) / n
        paths.append(f'<path d="M{x:.1f} 6q2.6 5.5 0 11t0 11 0 11 0 11 0 11" />')
    return (f'<svg class="pm-strands" viewBox="0 0 60 66" aria-hidden="true"><g fill="none" stroke="url(#pmg)" stroke-width="{w}" stroke-linecap="round">'
            + "".join(paths) + "</g></svg>")


def stitch_svg(n):
    """Top-of-head view with n stitch rows."""
    rows = []
    for i in range(n):
        x = 12 + 36 * (i + 0.5) / n
        bend = (x - 30) * 0.35
        rows.append(f'<path d="M{x:.1f} 12Q{x + bend:.1f} 38 {x + bend * 0.55:.1f} 64"/>')
    return ('<svg class="pm-skull" viewBox="0 0 60 76" aria-hidden="true"><ellipse cx="30" cy="38" rx="26" ry="33" fill="#F6E7C1" stroke="#C99A4E" stroke-width="1"/>'
            f'<g fill="none" stroke="#2B1810" stroke-width="2.2" stroke-dasharray="3.2 2.2" stroke-linecap="round">{"".join(rows)}</g></svg>')


PM_DEFS = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="pmg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8E6326"/><stop offset=".45" stop-color="#E7C886"/><stop offset="1" stop-color="#A97A35"/></linearGradient></defs></svg>'


def addons_of(s):
    return [a for a in s.get("addons", []) if a.get("status", "READY") == "READY"]


def addon_label(a, l):
    bits = [tr(a["name"], l)]
    if a.get("duration_min"):
        bits.append("+" + dur(a["duration_min"], l))
    return " · ".join(bits)


def addons_box(s, l):
    adds = addons_of(s)
    if not adds:
        return ""
    rows = "".join(f'<li><span class="nm">{e(addon_label(a, l))}</span><span class="dots" aria-hidden="true"></span><b>+{e(money(a.get("price_cad"), l))}</b></li>' for a in adds)
    hint = "Cochez ces options en réservant ce service." if l == "fr" else "Tick these options when you book this service."
    title = "Ajouter au rendez-vous" if l == "fr" else "Add to your appointment"
    return f'<div class="pm-adds rv"><h3 class="pm-sub">{e(title)}</h3><ul>{rows}</ul><p>{e(hint)}</p></div>'


def style_photos(s, l):
    ph = s.get("style_photos") or []
    if not ph:
        return ""
    vnames = {v["name"]["fr"]: v for v in s.get("variations", [])}
    cards = []
    for p in ph:
        v = vnames.get(p.get("variation") or "")
        href = url("booking", l) + "?service=" + s["id"] + (("&amp;variation=" + urllib.parse.quote(tr(v["name"], l))) if v else "")
        price = f'<span class="pr">{e(money(v.get("price_cad"), l))}</span>' if v and v.get("price_cad") not in (None, "") else ""
        cap = tr(p["caption"], l)
        cards.append(f'<a class="sty" href="{href}"><span class="arch" style="display:block">{img_tag(p.get("thumb") or p["image"], cap, l=l, w=400, h=533, sizes="(max-width:720px) 44vw, 220px")}</span><span class="cap">{e(cap)}</span>{price}</a>')
    title = "Exemples de styles" if l == "fr" else "Style examples"
    return f'<div class="pm-sty rv"><h3 class="pm-sub">{e(title)}</h3><div class="sty-row">{"".join(cards)}</div></div>'


def pm_price(v, l, s=None):
    p = v.get("price_cad")
    if p in (None, ""):
        return f'<span class="q">{e(PM[l]["quote"])}</span>'
    pre = f'<small>{e(PM[l]["from"])}</small>' if v.get("from") else ""
    return f'{pre}<b>{e(money(p, l))}</b>'


def pm_book(s, v, l):
    return url("booking", l) + "?service=" + s["id"] + "&amp;variation=" + urllib.parse.quote(tr(v["name"], l))


def pm_q(s, v, l):
    """Search text: both languages, so 'tresses' and 'braids' both find it."""
    return e(" ".join([tr(s["name"], "fr"), tr(s["name"], "en"), tr(v["name"], "fr"), tr(v["name"], "en"),
                       tr(v.get("group") or {}, "fr"), tr(v.get("group") or {}, "en")]).lower())


def pm_row(s, v, l, ico=""):
    d = f'<span class="pm-dur">{HOUR} {e(dur(v.get("duration_min"), l))}</span>' if v.get("duration_min") else ""
    return (f'<li class="pm-row" data-q="{pm_q(s, v, l)}"><a href="{pm_book(s, v, l)}">{ico}<span class="nm">{e(tr(v["name"], l))}{d}</span>'
            f'<span class="dots" aria-hidden="true"></span><span class="pr">{pm_price(v, l)}</span><span class="go" aria-label="{e(PM[l]["book"])}">{GO}</span></a></li>')


def pm_tile(s, v, l, art, label):
    return (f'<li class="pm-tile" data-q="{pm_q(s, v, l)}"><a href="{pm_book(s, v, l)}" aria-label="{e(tr(v["name"], l))} — {e(money(v.get("price_cad"), l) or PM[l]["quote"])}">'
            f'{art}<span class="pm-lb">{e(label)}</span><span class="pr">{pm_price(v, l)}</span><span class="pm-bk">{e(PM[l]["book"])} {GO}</span></a></li>')


def short_size(s, v, l):
    sc = v.get("scale")
    if sc and sc in SIZE_LBL:
        base = SIZE_LBL[sc][0 if l == "fr" else 1]
        nm = tr(v["name"], l).lower()
        if "jumbo" in nm: return "Jumbo"
        if "single" in nm: return "Single braids"
        if "classic" in nm: return base + " classic"
        if "stitch" in nm and "ponytail" in nm: return base + " stitch"
        return base
    return tr(v["name"], l)


def pm_ladder(s, vs, l, group_title=None):
    lad = [v for v in vs if v.get("scale")]
    rest = [v for v in vs if not v.get("scale")]
    out = ""
    if lad:
        tiles = "".join(pm_tile(s, v, l, strands_svg(v["scale"]), short_size(s, v, l)) for v in lad)
        out += (f'<div class="pm-ladder">{f"<h3>{e(group_title)}</h3>" if group_title else ""}<ol class="pm-tiles" style="--n:{len(lad)}">{tiles}</ol>'
                f'<div class="pm-scale" aria-hidden="true"><span>{e(PM[l]["thick"])}</span><i></i><span>{e(PM[l]["fine"])}</span></div></div>')
    if rest:
        out += f'<ul class="pm-list">{"".join(pm_row(s, v, l) for v in rest)}</ul>'
    return out


def pm_stitch(s, vs, l):
    st = [v for v in vs if v.get("lines")]
    rest = [v for v in vs if not v.get("lines")]
    P = PM[l]
    tiles = "".join(pm_tile(s, v, l, stitch_svg(v["lines"]), f'{v["lines"]} {P["lines"] if v["lines"] > 1 else P["line"]}') for v in st)
    out = f'<div class="pm-ladder"><ol class="pm-tiles stitch" style="--n:{len(st)}">{tiles}</ol></div>' if st else ""
    if rest:
        g = tr(rest[0].get("group") or {}, l)
        out += f'{f"<h3 class=pm-sub>{e(g)}</h3>" if g else ""}<ul class="pm-list">{"".join(pm_row(s, v, l) for v in rest)}</ul>'
    return out


def pm_groups(s, vs, l):
    order, groups = [], {}
    for v in vs:
        k = tr(v.get("group") or {}, l)
        if k not in groups:
            order.append(k); groups[k] = []
        groups[k].append(v)
    out = []
    for k in order:
        g = groups[k]
        if all(v.get("scale") for v in g) and len(g) > 1:
            out.append(pm_ladder(s, g, l, group_title=k))
        else:
            out.append(f'<div class="pm-grp">{f"<h3 class=pm-sub>{e(k)}</h3>" if k else ""}<ul class="pm-list">{"".join(pm_row(s, v, l) for v in g)}</ul></div>')
    return f'<div class="pm-groups">{"".join(out)}</div>'


def pm_journey(s, vs, l):
    P = PM[l]
    cons = [v for v in vs if v.get("kind") == "consult"]
    inst = [v for v in vs if v.get("kind") == "install"]
    ret = sorted([v for v in vs if v.get("kind") == "retie" and v.get("price_cad") not in (None, "")], key=lambda v: v.get("weeks") or 0)
    extra = s.get("retie_extra_week")
    sw = "".join(f'<span class="sw" style="--c:{c}"><i></i>{e(n)}</span>' for c, n in zip(["#1B1410", "#5A3A24", "#C9A26A", "#6D1A2A"], P["colnames"]))
    lens = "".join(f'<span class="len"><i style="height:{12 + n * 2.6:.0f}px"></i>{n} {P["inch"]}</span>' for n in (10, 14, 18))
    step1 = ""
    if cons:
        c = cons[0]
        step1 = f"""<li class="pm-step" data-q="{pm_q(s, c, l)}"><span class="medal">01</span><h3>{e(P['j_steps'][0])}</h3>
<p class="pm-big">{pm_price(c, l)}{f'<span class="pm-dur">{HOUR} {e(dur(c.get("duration_min"), l))}</span>' if c.get('duration_min') else ''}</p>
<p class="pm-badge">{e(P['j_consult'])}</p>
<p class="pm-mini">{e(P['j_define'])}</p>
<dl class="pm-def"><div><dt>{e(P['size'])}</dt><dd>{e(P['sizes'])}</dd></div><div><dt>{e(P['length'])}</dt><dd class="lens">{lens}</dd></div>
<div><dt>{e(P['colors'])}</dt><dd class="sws">{sw}</dd></div><div><dt>{e(P['technique'])}</dt><dd>{e(P['techs'])}</dd></div></dl>
<a class="btn small" href="{pm_book(s, c, l)}">{e(P['book'])} {ARR}</a>
<p class="pm-mini"><a href="{bk_need(l, 'retie')}">{e(ML['home'][l]['tr_t'])}</a></p></li>"""
    step2 = ""
    if inst:
        boxes = "".join(f'<a class="pm-opt" href="{pm_book(s, v, l)}" data-q="{pm_q(s, v, l)}"><span>{e(P["no_ext"] if i == 0 else P["with_ext"])}</span>{pm_price(v, l)}<span class="pm-bk">{e(P["book"])} {GO}</span></a>' for i, v in enumerate(inst))
        step2 = f"""<li class="pm-step"><span class="medal">02</span><h3>{e(P['j_steps'][1])}</h3><div class="pm-opts">{boxes}</div>
<p class="pm-mini">{HOUR} {e(P['day'])}</p></li>"""
    step3 = ""
    if ret:
        pts = [{"w": v["weeks"], "p": v["price_cad"]} for v in ret]
        cfg = json.dumps({"pts": pts, "extra": extra or 0, "from": s.get("retie_extra_from") or 0, "max": 16, "lang": l, "week": P["week"], "weeks": P["weeks"],
                          "book": url("booking", l) + "?service=" + s["id"] + "&variation=",
                          "names": {str(v["weeks"]): tr(v["name"], l) for v in ret}})
        first = ret[0]
        step3 = f"""<li class="pm-step pm-retie" data-q="{e('retie resserrage resserrement retouche reprise racines retightening entretien maintenance ' + ' '.join(tr(v['name'], l) for v in ret).lower())}"><span class="medal">03</span><h3>{e(P['j_steps'][2])}</h3>
<div class="rt" data-retie='{e(cfg)}'>
 <label class="rt-q" for="rt-range">{e(P['retie_q'])}</label>
 <div class="rt-body">
  <div class="rt-col" aria-hidden="true"><div class="rt-loc"><span class="rt-new"></span></div><span class="rt-cap"><i></i>{e(P['regrowth'])}</span></div>
  <div class="rt-ctl">
   <output class="rt-w" for="rt-range">{first['weeks']} {e(P['weeks'])}</output>
   <input id="rt-range" type="range" min="{first['weeks']}" max="16" step="1" value="{first['weeks']}">
   <div class="rt-ticks" aria-hidden="true"><span>4</span><span>8</span><span>12</span><span>16</span></div>
   <p class="rt-p"><b>{e(money(first['price_cad'], l))}</b></p>
   <p class="rt-f"></p>
   <a class="btn small" href="{pm_book(s, first, l)}">{e(P['book'])} {ARR}</a>
  </div>
 </div>
 <ul class="rt-steps">{''.join(f'<li><b>{v["weeks"]}</b> {e(P["weeks"])} · {e(money(v["price_cad"], l))}</li>' for v in ret if not v.get("per_week"))}{''.join(f'<li><b>{v["weeks"]}</b> {e(P["weeks_plus"])} · {e(P["from"].lower())} {e(money(v["price_cad"], l) + step_txt(v, l))}</li>' for v in ret if v.get("per_week"))}</ul>
 <p class="pm-mini">{e(P['retie_tip'])}</p>
</div></li>"""
    return f'<ol class="pm-journey">{step1}{step2}{step3}</ol>'


def pm_from(s, l):
    vs = [v for v in s.get("variations", []) if v.get("status", "READY") == "READY" and v.get("price_cad") not in (None, "")]
    if kinds(s, "retie") and kinds(s, "install"):
        return svc_price(s, l)
    main = [v for v in vs if v.get("kind") not in ("consult", "retie")] or vs
    return f'{PM[l]["from"]} {money(min(v["price_cad"] for v in main), l)}' if main else PM[l]["quote"]


def page_prices(l):
    P = PM[l]
    svcs = [s for s in svc_list() if any(v.get("status", "READY") == "READY" for v in s.get("variations", []))]
    klist = list(P["keys"])
    pol = [tr(BK[k].get("text"), l) for k in ("deposit", "cancellation_policy") if ready(BK.get(k, {})) and tr(BK[k].get("text"), l)]
    if pol:
        klist.append(("check", "Dépôt & annulation" if l == "fr" else "Deposit & cancellation", " ".join(pol)))
    keys = "".join(f'<li class="rv"><span class="ki">{KEY_ICO[k]}</span><div><h3>{e(a)}</h3><p>{e(b)}</p></div></li>' for k, a, b in klist)
    jump = "".join(f'<a href="#{s["id"]}" data-jump="{s["id"]}">{e(tr(s["name"], l))}</a>' for s in svcs)
    cats = []
    for i, s in enumerate(svcs):
        vs = [v for v in s["variations"] if v.get("status", "READY") == "READY"]
        lay = s.get("layout", "list")
        body = {"ladder": pm_ladder, "stitch": pm_stitch, "groups": pm_groups, "journey": pm_journey}.get(lay, lambda s, vs, l: f'<ul class="pm-list">{"".join(pm_row(s, v, l) for v in vs)}</ul>')(s, vs, l)
        notes = "".join(f'<li>{e(tr(n, l))}</li>' for n in s.get("notes", []) if tr(n, l))
        img = svc_img(s).replace("-l.webp", "-s.webp") if ("/work/" in svc_img(s) or "/styles/" in svc_img(s)) else svc_img(s)
        cats.append(f"""
<section class="pm-cat{' wide' if lay == 'journey' else ''}" id="{s['id']}" data-cat>
 <header class="pm-head rv">
  <div class="pm-pic arch">{img_tag(img, tr(s['name'], l), l=l, w=400, h=530)}</div>
  <div>
   <span class="num">{ROMAN[i] if i < len(ROMAN) else i + 1}</span>
   <h2>{e(tr(s['name'], l))}</h2>
   <p class="txt">{e(tr(s['description'], l))}</p>
   <p class="pm-meta"><span class="pm-from">{e(pm_from(s, l))}</span>{f'<span class="pm-ext">{e(P["noext"])}</span>' if s.get('no_extensions') else ''}</p>
  </div>
 </header>
 <div class="pm-body">{body}{style_photos(s, l)}{addons_box(s, l)}{f'<ul class="pm-notes">{notes}</ul>' if notes else ''}</div>
</section>""")
    return phero(l, P["kicker"], P["title"], P["sub"], P["intro"],
                 f'<div class="hero-cta"><a class="btn" href="#carte">{e(P["kicker"])} {ARR}</a><span class="loc">{TAG} {e(tax_note(l) or P["cad"])}</span></div>', WORK_ARCH(l, "knotless-stitch-front", "Knotless, devant en stitch — réalisation de Dior" if l == "fr" else "Knotless with stitch front — Dior's work")) + f"""
{PM_DEFS}
<section class="pm-keys esp"><div class="wrap">
 <h2 class="k">{e(P['keys_t'])}</h2>
 <ul>{keys}</ul>
</div></section>
<div class="pm-bar" id="carte"><div class="wrap">
 <label class="pm-search"><span class="sr">{e(P['search'])}</span><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="7.5" cy="7.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="m12 12 4.5 4.5" stroke="currentColor" stroke-width="1.4"/></svg><input type="search" id="pm-q" placeholder="{e(P['search_ph'])}" autocomplete="off"></label>
 <nav class="pm-jump" aria-label="{e(P['jump'])}">{jump}</nav>
</div></div>
<div class="pm-wrap"><div class="wrap">
 {''.join(cats)}
 <p class="pm-none" id="pm-none" hidden>{e(P['none'])}</p>
 <aside class="pm-unsure esp rv"><div><h2 class="h">{e(P['unsure_t'])}</h2><p class="txt">{e(P['unsure'])}</p></div><a class="btn" href="{url('booking', l)}">{e(P['send_photo'])} {ARR}</a></aside>
</div></div>
""" + final_cta(l)



PAGES = {"home": page_home, "atelier": page_atelier, "services": page_services, "prices": page_prices,
         "retie": page_ml("retie"), "install": page_ml("install"), "gallery": page_gallery, "booking": page_booking, "journal": page_journal}
META = {"home": ("meta_home", "meta_home_desc"), "atelier": ("meta_atelier", "meta_atelier_desc"), "services": ("meta_services", "meta_services_desc"), "prices": ("meta_prices", "meta_prices_desc"),
        "gallery": ("meta_gallery", "meta_gallery_desc"), "booking": ("meta_booking", "meta_booking_desc"), "journal": ("meta_journal", "meta_journal_desc")}


def write(path, content):
    full = os.path.join(DIST, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w", encoding="utf-8") as f:
        f.write(content)


def build():
    if os.path.exists(DIST):
        shutil.rmtree(DIST)
    shutil.copytree(os.path.join(ROOT, "static"), DIST)
    shutil.copytree(os.path.join(ROOT, "assets"), os.path.join(DIST, "assets"), dirs_exist_ok=True)
    for d in ("admin", "gestion"):
        if os.path.isdir(os.path.join(ROOT, d)):
            shutil.copytree(os.path.join(ROOT, d), os.path.join(DIST, d))
    urls = []
    for l in LANGS:
        for p, fn in PAGES.items():
            if p in ("retie", "install"):
                title, desc = ml_fmt(ML[p][l]["seo_title"], l), ml_fmt(ML[p][l]["seo_desc"], l)
            else:
                tk, dk = META[p]
                title = T[l][tk]
                desc = T[l][dk] if dk else re.sub("<[^>]+>", " ", T[l]["meta_home_desc"])
            body = fn(l)
            write(url(p, l).strip("/") + "/index.html", head(p, l, title, desc) + header(p, l) + body + footer(p, l))
            if p != "journal" or JOURNAL_LIVE:
                urls.append((p, l))
        for sv in svc_list():
            pid = "svc:" + sv["id"]
            title = tr(sv.get("seo_title"), l) or (f'{tr(sv["name"], l)} à Laval — Dior Braid Studio' if l == "fr" else f'{tr(sv["name"], l)} in Laval — Dior Braid Studio')
            desc = tr(sv["description"], l) + " " + X[l]["served"]
            write(url(pid, l).strip("/") + "/index.html", head(pid, l, title, desc) + header(pid, l) + page_service(sv, l) + footer(pid, l))
            urls.append((pid, l))
        # 404 per language
        nf = f'<section class="final marble" style="min-height:60vh"><div class="wrap"><span class="k both">404</span><h1 class="h" style="margin-top:16px">{e(T[l]["notfound"])}</h1><p style="margin-top:26px"><a class="btn" href="{url("home", l)}">{e(T[l]["nav_home"])} {ARR}</a></p></div></section>'
        write(f"{l}/404.html", head("home", l, "404 — " + B["name"], T[l]["meta_home_desc"]).replace("<head>", '<head>\n<meta name="robots" content="noindex">') + header("", l) + nf + footer("home", l))
    shutil.copy(os.path.join(DIST, "fr/404.html"), os.path.join(DIST, "404.html"))
    # root: language chooser (Netlify redirects handle it server-side; this is the fallback)
    write("index.html", f"""<!doctype html><html lang="fr-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(B['name'])}</title><link rel="canonical" href="{BASE}/fr/">
<link rel="alternate" hreflang="fr-CA" href="{BASE}/fr/"><link rel="alternate" hreflang="en-CA" href="{BASE}/en/"><link rel="alternate" hreflang="x-default" href="{BASE}/fr/">
<script>(function(){{var m=document.cookie.match(/(?:^|; )nf_lang=(fr|en)/);var l=m?m[1]:((navigator.language||'fr').toLowerCase().indexOf('en')===0?'en':'fr');location.replace('/'+l+'/');}})();</script>
<meta http-equiv="refresh" content="2;url=/fr/"></head><body style="font-family:sans-serif;background:#F7F1E8;color:#2A1A12;text-align:center;padding:60px 20px">
<p><a href="/fr/">Français</a> · <a href="/en/">English</a></p></body></html>""")
    today = date.today().isoformat()
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    for p, l in urls:
        sm.append(f'<url><loc>{BASE + url(p, l)}</loc><lastmod>{today}</lastmod>'
                  f'<xhtml:link rel="alternate" hreflang="fr-CA" href="{BASE + url(p, "fr")}"/>'
                  f'<xhtml:link rel="alternate" hreflang="en-CA" href="{BASE + url(p, "en")}"/></url>')
    sm.append("</urlset>")
    write("sitemap.xml", "\n".join(sm))
    write("robots.txt", ("User-agent: *\nDisallow: /\n" if INSP else f"User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /gestion/\nSitemap: {BASE}/sitemap.xml\n"))
    write("manifest.webmanifest", json.dumps({"name": B["name"], "short_name": "Dior Braid", "start_url": "/fr/", "display": "standalone",
          "background_color": "#F7F1E8", "theme_color": "#2A1A12",
          "icons": [{"src": "/assets/brand/icon-512.png", "sizes": "512x512", "type": "image/png"}]}))
    # language redirects (server-side, keeps SEO URLs clean)
    rd = ["/api/availability  /.netlify/functions/availability  200", "/api/request  /.netlify/functions/request  200", "/api/owner  /.netlify/functions/owner  200", "/api/subscribe  /.netlify/functions/subscribe  200", "/recu  /.netlify/functions/recu  200",
          "/gestion  /gestion/  301"] + (["/avis  " + B["google_review_url"] + "  302!", "/review  " + B["google_review_url"] + "  302!"] if B.get("google_review_url") else []) + ["/  /en/  302!  Language=en", "/  /fr/  302!", "/fr/*  /fr/404.html  404", "/en/*  /en/404.html  404"]
    write("_redirects", "\n".join(rd) + "\n")
    print(f"built {len(urls)} pages into dist/")


if __name__ == "__main__":
    build()
