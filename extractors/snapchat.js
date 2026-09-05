'use strict';

const { withPage } = require('../lib/browser');
const { ExtractionError, isValidHttpUrl } = require('./common');

/**
 * Snapchat, like TikTok and Instagram, only shows the real media URL to
 * something that behaves like a real browser — tested live against the
 * public Spotlight feed, where a real page load exposes a direct,
 * playable video URL on the <video> element (not a blob, no login
 * needed). This drives the same headless-browser approach as the other
 * two for public Spotlight links and public Story share links.
 */

function isSupportedSnapchatUrl(u) {
  const host = u.hostname.toLowerCase();
  return (
    host.endsWith('snapchat.com') &&
    (u.pathname.includes('/spotlight/') ||
      host === 'story.snapchat.com' ||
      host === 't.snapchat.com' ||
      u.pathname.includes('/add/'))
  );
}

/** Runs against the page (Playwright page-level API, not page.evaluate). */
async function readSnapchatMedia(page) {
  await page.waitForSelector('video, img', { timeout: 10000 }).catch(() => {});

  const hasVideo = (await page.$('video')) !== null;
  if (hasVideo) {
    let src = await page.$eval('video', (v) => v.currentSrc || v.src || '').catch(() => '');
    if (!src) {
      await page.click('video', { timeout: 2000 }).catch(() => {});
      await page.waitForTimeout(1200);
      src = await page.$eval('video', (v) => v.currentSrc || v.src || '').catch(() => '');
    }
    if (src && !src.startsWith('blob:')) return { kind: 'video', url: src };
  }

  // Fall back to the largest visible image on the page (avoids tiny icons/avatars).
  const imgSrc = await page
    .evaluate(() => {
      const imgs = Array.from(document.querySelectorAll('img'));
      let best = null;
      let bestArea = 0;
      for (const img of imgs) {
        const area = (img.naturalWidth || img.width || 0) * (img.naturalHeight || img.height || 0);
        if (area > bestArea && img.src) {
          best = img.src;
          bestArea = area;
        }
      }
      return best;
    })
    .catch(() => null);

  return imgSrc ? { kind: 'image', url: imgSrc } : null;
}

/** Pure — shapes the final result. Unit-testable. */
function formatSnapchatResult(media, title, sourceUrl) {
  if (!media) {
    throw new ExtractionError(
      'Could not read that Snapchat link. It may have expired (Stories/Spotlight links are often time-limited) or is not public.',
      422
    );
  }

  return {
    platform: 'snapchat',
    type: media.kind === 'video' ? 'video' : 'image',
    sourceUrl,
    title: title || null,
    author: null,
    thumbnail: null,
    downloads: [{ label: media.kind === 'video' ? 'Video' : 'Image', url: media.url, kind: media.kind }],
    note: 'Snapchat Spotlight and Story links can expire; if this fails, the link may simply no longer be live.',
    requiresReferer: 'https://www.snapchat.com/',
  };
}

async function extractSnapchat(inputUrl) {
  if (!isValidHttpUrl(inputUrl)) {
    throw new ExtractionError('That does not look like a valid Snapchat URL.', 400);
  }

  const url = new URL(inputUrl);
  if (!isSupportedSnapchatUrl(url)) {
    throw new ExtractionError(
      'Only public Spotlight links (snapchat.com/spotlight/...) and public Story share links are supported.',
      400
    );
  }

  const { media, title, finalUrl } = await withPage(url.toString(), async (page) => {
    const result = await readSnapchatMedia(page);
    return { media: result, title: await page.title().catch(() => null), finalUrl: page.url() };
  });

  return formatSnapchatResult(media, title, finalUrl);
}

module.exports = { extractSnapchat, formatSnapchatResult };
