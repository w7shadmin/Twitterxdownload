'use strict';

/**
 * Shared helpers used by the extractors.
 *
 * TikTok, Instagram, and Snapchat now require a real browser session to
 * see any media URL at all (confirmed by testing: a plain HTTP request
 * gets served a stripped anti-bot page with none of the real data in it)
 * — those three extractors drive a real headless browser via
 * lib/browser.js instead of anything here.
 *
 * X/Twitter is the exception: it has a public, unauthenticated JSON
 * endpoint meant for embed widgets, so its extractor just uses plain
 * fetch() — that's what fetchJson below is for.
 */

const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

class ExtractionError extends Error {
  constructor(message, statusCode = 422) {
    super(message);
    this.name = 'ExtractionError';
    this.statusCode = statusCode;
  }
}

/**
 * Fetch a URL and parse its body as JSON, with a timeout and clear error
 * messages. Used by the Twitter/X extractor.
 */
async function fetchJson(url, { userAgent = DESKTOP_UA, headers = {}, timeoutMs = 10000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': userAgent,
        Accept: 'application/json',
        ...headers,
      },
    });
    if (!res.ok) {
      throw new ExtractionError(
        res.status === 404
          ? 'That post could not be found — it may have been deleted.'
          : `The source responded with ${res.status}. It may be private or temporarily unavailable.`,
        res.status === 404 ? 404 : 422
      );
    }
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      throw new ExtractionError('The source returned an unexpected response format.', 502);
    }
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new ExtractionError('Timed out reaching the source. Please try again.', 504);
    }
    if (err instanceof ExtractionError) throw err;
    throw new ExtractionError(`Could not reach the source (${err.message}).`, 502);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Follow redirects for a URL (e.g. a t.co shortened link) and return the
 * final resolved URL without downloading the whole body.
 */
async function resolveFinalUrl(url, { userAgent = DESKTOP_UA, timeoutMs = 10000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': userAgent },
    });
    if (res.body && typeof res.body.cancel === 'function') {
      res.body.cancel().catch(() => {});
    }
    if (!res.ok && res.status !== 404) {
      throw new ExtractionError(`The link could not be resolved (${res.status}).`, 422);
    }
    return res.url || url;
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new ExtractionError('Timed out resolving the link. Please try again.', 504);
    }
    if (err instanceof ExtractionError) throw err;
    throw new ExtractionError(`Could not resolve the link (${err.message}).`, 502);
  } finally {
    clearTimeout(timer);
  }
}

function isValidHttpUrl(str) {
  try {
    const u = new URL(str);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

module.exports = {
  DESKTOP_UA,
  ExtractionError,
  fetchJson,
  resolveFinalUrl,
  isValidHttpUrl,
};
