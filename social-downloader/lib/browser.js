'use strict';

/**
 * Shared headless-browser manager for extractors that need a real browser
 * session (TikTok, Instagram, Snapchat all now require one — plain HTTP
 * requests get served a stripped-down anti-bot page with no media URLs in
 * it, confirmed by testing live against all three).
 *
 * One Chromium instance is launched lazily and reused for the life of the
 * server; each extraction gets its own page inside a single shared
 * browser context (so cookies a platform sets — the ones its anti-bot
 * system uses to decide "this looks like a real returning visitor" —
 * persist and accumulate across requests, which helps rather than hurts).
 *
 * A small concurrency limiter caps how many pages can be open at once,
 * since each headless page costs real memory — important on a small
 * hosting plan. Tune MAX_CONCURRENT_PAGES via env if needed.
 */

const { ExtractionError } = require('../extractors/common');

const MAX_CONCURRENT_PAGES = Number(process.env.MAX_CONCURRENT_PAGES || 2);
const NAV_TIMEOUT_MS = Number(process.env.BROWSER_NAV_TIMEOUT_MS || 20000);

// Resource types we never need the actual bytes for — we only read URLs
// and text out of the DOM/JS state, never render pixels or play media.
// Blocking these cuts memory/bandwidth and speeds up every extraction.
const BLOCKED_RESOURCE_TYPES = new Set(['image', 'media', 'font', 'stylesheet']);

let browserPromise = null;
let context = null;

// Simple counting semaphore so we never open more than MAX_CONCURRENT_PAGES
// pages at once, regardless of how many requests arrive concurrently.
let activeCount = 0;
const waitQueue = [];

function acquireSlot() {
  if (activeCount < MAX_CONCURRENT_PAGES) {
    activeCount++;
    return Promise.resolve();
  }
  return new Promise((resolve) => waitQueue.push(resolve));
}

function releaseSlot() {
  activeCount--;
  const next = waitQueue.shift();
  if (next) {
    activeCount++;
    next();
  }
}

async function getContext() {
  if (!browserPromise) {
    let chromium;
    try {
      ({ chromium } = require('playwright'));
    } catch (err) {
      throw new ExtractionError(
        'This server is not set up to run a browser-based downloader. ' +
          'Install Playwright (npm install playwright) and use a hosting plan with enough memory — see README.',
        503
      );
    }
    browserPromise = chromium.launch({
      headless: true,
      args: ['--disable-blink-features=AutomationControlled', '--no-sandbox'],
    });
  }
  const browser = await browserPromise;
  if (!context) {
    context = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
        '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      viewport: { width: 1280, height: 900 },
      locale: 'en-US',
    });
    await context.route('**/*', (route) => {
      const type = route.request().resourceType();
      if (BLOCKED_RESOURCE_TYPES.has(type)) return route.abort();
      return route.continue();
    });
  }
  return context;
}

/**
 * Open a fresh page, navigate to `url`, run `fn(page)` to pull data out of
 * it, and always close the page afterward — regardless of success or
 * failure — so pages never leak.
 *
 * @param {string} url
 * @param {(page: import('playwright').Page) => Promise<T>} fn
 * @param {{ waitUntil?: string }} [opts]
 * @returns {Promise<T>}
 */
async function withPage(url, fn, opts = {}) {
  await acquireSlot();
  let page;
  try {
    const ctx = await getContext();
    page = await ctx.newPage();
    page.setDefaultTimeout(NAV_TIMEOUT_MS);
    try {
      await page.goto(url, { waitUntil: opts.waitUntil || 'domcontentloaded', timeout: NAV_TIMEOUT_MS });
    } catch (err) {
      throw new ExtractionError(
        'Timed out loading that page. The link may be invalid, private, or the platform is temporarily blocking access.',
        504
      );
    }
    return await fn(page);
  } finally {
    if (page) await page.close().catch(() => {});
    releaseSlot();
  }
}

async function shutdown() {
  try {
    if (context) await context.close();
  } catch {
    /* ignore */
  }
  try {
    if (browserPromise) await (await browserPromise).close();
  } catch {
    /* ignore */
  }
}

module.exports = { withPage, shutdown };
