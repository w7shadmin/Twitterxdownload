'use strict';

const express = require('express');

const { enabledPlatforms, getPlatform } = require('../config/platforms');
const { ExtractionError, DESKTOP_UA } = require('../extractors/common');

const router = express.Router();

// Hostname allowlist for the proxy endpoint, so this app can't be used as
// a general-purpose open proxy (SSRF protection). Covers the CDN domains
// each platform actually serves media from — the ones for currently
// disabled platforms are kept so re-enabling a platform needs no changes
// here.
const ALLOWED_HOST_SUFFIXES = [
  // X / Twitter
  'twimg.com',
  // TikTok
  'tiktok.com',
  'tiktokcdn.com',
  'tiktokcdn-us.com',
  'tiktokv.com',
  'ibyteimg.com',
  'muscdn.com',
  // Instagram / Meta
  'cdninstagram.com',
  'fbcdn.net',
  // Snapchat
  'snapchat.com',
  'sc-cdn.net',
  'snapcdn.net',
];

function isAllowedMediaHost(hostname) {
  const h = hostname.toLowerCase();
  return ALLOWED_HOST_SUFFIXES.some((suffix) => h === suffix || h.endsWith(`.${suffix}`));
}

function guessExtension(kind, url) {
  const fromUrl = (url.split('?')[0].match(/\.([a-z0-9]{2,4})$/i) || [])[1];
  if (fromUrl) return fromUrl.toLowerCase();
  return kind === 'image' ? 'jpg' : 'mp4';
}

function safeFilename(name) {
  return (name || 'download').replace(/[^a-z0-9-_]+/gi, '_').slice(0, 60) || 'download';
}

function buildProxyUrl(download, platformId, index) {
  const qualityPart = download.quality ? `_${download.quality}` : '';
  const base = safeFilename(`${platformId}_${index + 1}${qualityPart}`);
  const ext = guessExtension(download.kind, download.url);
  return (
    `/api/proxy-download?src=${encodeURIComponent(download.url)}` +
    `&platform=${encodeURIComponent(platformId)}` +
    `&filename=${encodeURIComponent(`${base}.${ext}`)}`
  );
}

/**
 * GET /api/platforms
 * Tells the frontend which downloaders to show. Driven entirely by
 * config/platforms.js, so turning a platform back on needs no HTML edits.
 */
router.get('/platforms', (req, res) => {
  res.json({
    platforms: enabledPlatforms().map((p) => ({ id: p.id, label: p.label })),
  });
});

/**
 * POST /api/extract  { url, platform }
 * Returns either downloadable media for one post, or (for an X profile
 * link) a list of recent posts to choose from.
 */
router.post('/extract', async (req, res) => {
  const { url, platform } = req.body || {};

  if (!url || typeof url !== 'string') {
    return res.status(400).json({ error: 'Missing "url".' });
  }
  const platformConfig = getPlatform(platform);
  if (!platformConfig) {
    return res.status(400).json({ error: `Unsupported platform "${platform}".` });
  }

  let extractor;
  try {
    extractor = platformConfig.load();
  } catch (err) {
    // Almost always: a browser-based platform was enabled without
    // `npm install playwright`. Say so plainly rather than 500-ing blind.
    console.error(`[extract] could not load extractor for ${platform}:`, err.message);
    return res.status(503).json({
      error: platformConfig.needsBrowser
        ? 'That downloader is not available on this server right now.'
        : 'That downloader is temporarily unavailable.',
    });
  }

  try {
    const result = await extractor(url.trim());

    // Profile listings have no direct downloads — the UI shows a picker.
    if (result.type === 'profile') {
      return res.json(result);
    }

    const downloads = result.downloads.map((d, idx) => ({
      ...d,
      proxyUrl: buildProxyUrl(d, result.platform, idx),
    }));

    res.json({ ...result, downloads, referer: platformConfig.referer });
  } catch (err) {
    if (err instanceof ExtractionError) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('[extract] unexpected error:', err);
    res.status(500).json({ error: 'Something went wrong reading that link. Please try again.' });
  }
});

/**
 * GET /api/proxy-download?src=&platform=&filename=
 * Streams a CDN media URL back through this server with an attachment
 * Content-Disposition, so the browser saves it as a file with a sensible
 * name instead of navigating to it.
 */
router.get('/proxy-download', async (req, res) => {
  const { src, platform, filename } = req.query;
  if (!src || typeof src !== 'string') return res.status(400).send('Missing src.');

  let target;
  try {
    target = new URL(src);
  } catch {
    return res.status(400).send('Invalid src URL.');
  }
  if (target.protocol !== 'https:' && target.protocol !== 'http:') {
    return res.status(400).send('Invalid src protocol.');
  }
  if (!isAllowedMediaHost(target.hostname)) {
    return res.status(403).send('That host is not an allowed media source.');
  }

  const platformConfig = getPlatform(platform);
  const referer = platformConfig ? platformConfig.referer : null;

  try {
    const upstream = await fetch(target.toString(), {
      headers: {
        'User-Agent': DESKTOP_UA,
        ...(referer ? { Referer: referer } : {}),
      },
    });
    if (!upstream.ok || !upstream.body) {
      return res.status(502).send('Could not fetch that media file.');
    }

    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/octet-stream');
    const len = upstream.headers.get('content-length');
    if (len) res.setHeader('Content-Length', len);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${(filename && String(filename)) || 'download'}"`
    );

    const reader = upstream.body.getReader();
    req.on('close', () => reader.cancel().catch(() => {}));
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!res.write(Buffer.from(value))) {
        await new Promise((resolve) => res.once('drain', resolve));
      }
    }
    res.end();
  } catch (err) {
    if (!res.headersSent) res.status(502).send('Could not fetch that media file.');
    else res.end();
  }
});

module.exports = router;
