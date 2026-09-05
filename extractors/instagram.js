'use strict';

const { withPage } = require('../lib/browser');
const { ExtractionError, isValidHttpUrl } = require('./common');

/**
 * Instagram needs two different techniques for two different things:
 *
 * 1. Caption/title text: Instagram still serves Open Graph meta tags to a
 *    crawler-style request (no browser needed) — cheap, and it already
 *    worked fine, so it's kept as a plain fetch + tiny regex parse.
 *
 * 2. The actual media URL: tested live — Instagram no longer serves a
 *    usable og:video tag for reels at all (confirmed: a real crawler-UA
 *    fetch came back with only a static thumbnail). The public
 *    `/embed/captioned/` page, driven by a real headless browser, does
 *    have the real <video> element with the actual playable URL — but
 *    only after the page's own JS runs, so this part needs lib/browser.js.
 *
 * Known limitation, unchanged from before: carousel (multi-photo) posts
 * only surface their first item this way — Instagram doesn't expose the
 * rest without logging in.
 */

const CRAWLER_UA = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';

function decodeHtmlEntities(str) {
  if (!str) return str;
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function extractMetaContent(html, property) {
  const re = new RegExp(`<meta[^>]+property=["']${property}["'][^>]+content=["']([^"']*)["']`, 'i');
  const match = html.match(re) || html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+property=["']${property}["']`, 'i'));
  return match ? decodeHtmlEntities(match[1]) : null;
}

async function fetchCaptionMeta(url) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url, { headers: { 'User-Agent': CRAWLER_UA }, signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return {};
    const html = await res.text();
    const ogTitle = extractMetaContent(html, 'og:title');
    const description = extractMetaContent(html, 'og:description');
    const image = extractMetaContent(html, 'og:image');
    let author = null;
    const titleMatch = ogTitle && ogTitle.match(/^(.+?) on Instagram/i);
    if (titleMatch) author = titleMatch[1];
    return { title: description || ogTitle || null, author, thumbnail: image || null };
  } catch {
    // Non-fatal — the actual media comes from the browser step regardless.
    return {};
  }
}

function normalizeInstagramUrl(rawUrl) {
  const u = new URL(rawUrl);
  if (!/(^|\.)instagram\.com$/i.test(u.hostname)) {
    throw new ExtractionError('That does not look like an instagram.com link.', 400);
  }
  u.search = '';
  u.hash = '';
  u.hostname = 'www.instagram.com';
  if (!u.pathname.endsWith('/')) u.pathname += '/';
  return u;
}

/** Runs inside the page. */
async function readInstagramMediaInPage(page) {
  await page
    .waitForSelector('video, img[alt*="Instagram post shared by"]', { timeout: 10000 })
    .catch(() => {});

  const hasVideo = (await page.$('video')) !== null;
  if (hasVideo) {
    let src = await page.$eval('video', (v) => v.currentSrc || v.src || '').catch(() => '');
    if (!src) {
      // Some posts start paused with no src assigned until playback starts.
      await page.click('video', { timeout: 2000 }).catch(() => {});
      await page
        .getByRole('button', { name: /play/i })
        .click({ timeout: 2000 })
        .catch(() => {});
      await page.waitForTimeout(1200);
      src = await page.$eval('video', (v) => v.currentSrc || v.src || '').catch(() => '');
    }
    if (src && !src.startsWith('blob:')) return { kind: 'video', url: src };
  }

  const imgSrc = await page
    .$eval('img[alt*="Instagram post shared by"]', (img) => img.src)
    .catch(() => null);
  if (imgSrc) return { kind: 'image', url: imgSrc };

  return null;
}

/** Pure — shapes the final result from what the meta fetch + browser step found. Unit-testable. */
function formatInstagramResult(media, meta, sourceUrl) {
  if (!media) {
    throw new ExtractionError(
      'Could not read that Instagram post. It may be private, age-gated, or removed.',
      422
    );
  }

  return {
    platform: 'instagram',
    type: media.kind === 'video' ? 'video' : 'image',
    sourceUrl,
    title: meta.title || null,
    author: meta.author || null,
    thumbnail: meta.thumbnail || null,
    downloads: [{ label: media.kind === 'video' ? 'Video' : 'Image', url: media.url, kind: media.kind }],
    note: 'Carousel (multi-photo) posts only return the first item — Instagram does not expose the rest without logging in.',
    requiresReferer: 'https://www.instagram.com/',
  };
}

async function extractInstagram(inputUrl) {
  if (!isValidHttpUrl(inputUrl)) {
    throw new ExtractionError('That does not look like a valid Instagram URL.', 400);
  }

  const normalized = normalizeInstagramUrl(inputUrl);
  if (!/\/(p|reel|reels|tv)\//i.test(normalized.pathname)) {
    throw new ExtractionError(
      'Only individual post, reel, or IGTV links are supported (not profile pages or Stories, which require login).',
      400
    );
  }

  const embedUrl = new URL(normalized.toString());
  embedUrl.pathname = embedUrl.pathname.replace(/\/?$/, '/embed/captioned/');

  const [meta, media] = await Promise.all([
    fetchCaptionMeta(normalized.toString()),
    withPage(embedUrl.toString(), readInstagramMediaInPage),
  ]);

  return formatInstagramResult(media, meta, normalized.toString());
}

module.exports = { extractInstagram, formatInstagramResult };
