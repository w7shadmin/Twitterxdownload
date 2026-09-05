# وحش / w7sh — X (Twitter) downloader

Brand name: **وحش** in Arabic, **w7sh** in English (the Arabizi spelling of
the same word, matching the domain). The header logo and footer switch
between the two with the language toggle — both come from the `brand` key
in `public/js/i18n.js`, so changing the name later means editing two lines
there, not hunting through the HTML.

An Arabic-first, mobile-first website where people paste a link to a
**public** X (Twitter) post and download the video (at their choice of
quality) or the photos, monetized through display ads.

Stack: plain HTML/CSS/vanilla JS frontend + a small Node/Express backend.
No database, no build step, no browser binary — it runs comfortably on a
free hosting tier.

## Quick start

```bash
npm install
cp .env.example .env   # optional
npm start              # http://localhost:3000
npm test               # unit tests
```

## Project structure

```
public/               static frontend
  index.html          the tool (Arabic content in the HTML itself)
  about|privacy|terms.html   bilingual, block-switched
  robots.txt, sitemap.xml    SEO
  css/style.css       RTL-first styles
  js/i18n.js          Arabic/English strings + language switching
  js/app.js           UI logic
config/platforms.js   WHICH DOWNLOADERS ARE ON — see below
extractors/           one file per platform + shared helpers
lib/browser.js        headless-browser helper (only used by disabled platforms)
routes/download.js    /api/platforms, /api/extract, /api/proxy-download
server.js             Express app + security middleware
tests/                unit tests
```

## Which platforms are enabled

Only **X (Twitter)** — it's the one platform that works with plain HTTP
requests, so the site needs no headless browser and no paid hosting tier.

TikTok, Instagram, and Snapchat are **switched off, not deleted**. Their
extractors and the headless-browser helper are all still here. Each needs
a real browser running on the server (they serve a stripped, media-free
page to anything that isn't a real browser), which needs roughly 512MB–1GB
of RAM.

**To bring one back later — three steps:**

1. `npm install playwright` (deliberately not a dependency: installing it
   downloads a ~300MB browser a free tier can't run anyway)
2. In `config/platforms.js`, set `enabled: true` on that platform — or set
   `ENABLED_PLATFORMS=twitter,tiktok` in the environment
3. Move the host to a plan with enough memory (on Render: Starter or above)

The frontend builds its tabs from `/api/platforms`, so nothing in the HTML
needs editing — the tab appears on its own. With only one platform enabled
the tab bar hides itself entirely.

## How X extraction works

X has a long-standing public JSON endpoint built for embed widgets, which
is what this uses — no login, no browser, no scraping of the main site.

- **A single post** → `cdn.syndication.twimg.com/tweet-result`. Reliable.
  Returns every photo/video in the post, and for video, several MP4
  qualities (tested live: 270p through 1080p+ on a real post). The UI
  shows all of them and marks the best one.
- **A profile** → `syndication.twitter.com/srv/timeline-profile/...`,
  which lists recent posts so the user can pick one. **This one is
  heavily rate-limited by X** — it returned HTTP 429 on every attempt
  during development testing from a normal connection. It's built to fail
  gracefully: when X refuses, the user gets a clear message telling them
  to paste a direct post link instead. Treat profile browsing as a bonus
  that sometimes works, not a core feature.

## Languages

Arabic is the default and is written directly into the HTML (with
`lang="ar" dir="rtl"`), so search engines and no-JS visitors get real
Arabic content rather than an empty shell. English is applied on top by
`js/i18n.js` when the visitor taps the language button, and the choice is
remembered in their browser.

To add or change text: put the Arabic in the HTML, give the element
`data-i18n="some.key"`, and add both languages to `js/i18n.js`. For
attributes use `data-i18n-attr="placeholder:some.key"`. The long legal
pages use whole-block switching instead (`<div class="lang-block"
data-lang="ar">`).

## SEO

Already in place: Arabic keyword-targeted `<title>` and description,
canonical + hreflang, Open Graph tags, `robots.txt`, `sitemap.xml`, and
two JSON-LD blocks (WebApplication + FAQPage, which can earn an FAQ rich
result in Arabic search).

**If your domain ever changes**, update it in: `sitemap.xml` (4 places),
`robots.txt` (the Sitemap line), and the `canonical`/`og:url`/`hreflang`
tags in `index.html`, `about.html`, `privacy.html`, `terms.html`.

Everything beyond the code — Search Console, indexing, ranking — is in the
separate SEO & monetization guide.

## Ads

Live on Adsterra (account 6023541). Four units, each placed exactly once
in `public/index.html`:

| Placement | Unit | Shown on |
|---|---|---|
| Top banner, under the header | Banner 728x90 | Desktop/tablet only (≥780px) |
| After the download tool | Banner 300x250 | All screens |
| Before the FAQ | Native Banner | All screens (responsive) |
| Sticky bottom bar (dismissible) | Banner 320x50 | Mobile only (<900px) |

Two things to know if you edit these:

1. **Adsterra banners are fixed-size iframes**, not responsive like
   AdSense. That's why 728x90 is desktop-only — it's wider than a phone
   screen and would push the page sideways. `.ad-slot` clips overflow as
   a safety net.
2. **Don't add `async` or `defer` to the banner script tags.** Adsterra's
   banner code sets a shared global `atOptions` variable that its
   `invoke.js` reads immediately, so the tags must run synchronously in
   document order. Making them async can cause the wrong banner to render
   in the wrong slot. (The Native Banner is different — its snippet is
   async by design and self-contained.)

To swap networks later, replace the scripts inside each `.ad-slot`
container; the containers themselves are network-agnostic.

Google AdSense is a poor fit for this site — their publisher policies
restrict monetizing tools that facilitate downloading copyrighted
content. See the monetization guide for the reasoning.

## Why downloads go through the server

Download links point at `/api/proxy-download` rather than straight at the
CDN, so files save with a sensible filename instead of opening in a tab.
That endpoint only allows a hard-coded allowlist of CDN hostnames
(`ALLOWED_HOST_SUFFIXES` in `routes/download.js`) so it can't be abused as
an open web proxy. The disabled platforms' CDNs are already in the list.

## Deploying

Any Node host works, free tiers included:

1. Push to a git repo (or upload the files)
2. Build command `npm install`, start command `npm start`
3. `PORT` is read from the environment automatically

Rate limiting is on (`express-rate-limit`, 15 requests/minute per IP on
`/api/*`) to keep X from flagging your server's IP and to control
bandwidth. Tune `apiLimiter` in `server.js` if needed.

## Legal / operating notes

- Downloading someone's public post for personal use is generally not
  itself illegal in most places, but **redistributing or commercially
  reusing** someone else's content without permission can still infringe
  copyright. The UI, FAQ, and Terms page all say this — keep that
  messaging if you customize the site.
- X's terms prohibit automated downloading. That's a contract-law risk for
  the site operator (X can block your server's IP, send notices), not a
  criminal one — the same trade-off every downloader site accepts.
- Before launch, fill in the `[bracketed placeholders]` in
  `public/privacy.html` and `public/terms.html` (both languages) — ad
  networks check for a real privacy policy.
