'use strict';

const { withPage } = require('../lib/browser');
const { ExtractionError, isValidHttpUrl } = require('./common');

/**
 * TikTok extraction now drives a real headless browser (see
 * lib/browser.js). Tested live: a plain HTTP request to a TikTok video
 * page gets served a stripped page with none of the hydration data in
 * it — TikTok's anti-bot layer only serves the full page (including the
 * __UNIVERSAL_DATA_FOR_REHYDRATION__ script with the real, signed video
 * URL) to something that behaves like an actual browser.
 *
 * The navigation/DOM-reading part (readTiktokItem) is kept separate from
 * the pure data-shaping part (formatTiktokResult) so the shaping logic —
 * the part most likely to need small updates as TikTok's JSON shape
 * shifts — can be unit tested without launching a browser.
 */

/** Runs inside the page — must be a self-contained function (no closures). */
function readTiktokItemInPage() {
  function digDefaultScope(json) {
    const scope = json && json.__DEFAULT_SCOPE__;
    if (!scope) return null;
    const videoDetail = scope['webapp.video-detail'];
    const photoDetail = scope['webapp.photo-detail'];
    return (
      (videoDetail && videoDetail.itemInfo && videoDetail.itemInfo.itemStruct) ||
      (photoDetail && photoDetail.itemInfo && photoDetail.itemInfo.itemStruct) ||
      null
    );
  }

  const rehydrationScript = document.getElementById('__UNIVERSAL_DATA_FOR_REHYDRATION__');
  if (rehydrationScript) {
    try {
      const item = digDefaultScope(JSON.parse(rehydrationScript.textContent));
      if (item) return item;
    } catch (e) {
      /* fall through to SIGI_STATE */
    }
  }

  // Fallback for older TikTok page versions.
  for (const script of Array.from(document.scripts)) {
    const text = script.textContent || '';
    if (!text.includes('SIGI_STATE')) continue;
    const match = text.match(/window\['SIGI_STATE'\]\s*=\s*({[\s\S]*?});?\s*window\['SIGI_RETRY'\]/);
    if (!match) continue;
    try {
      const itemModule = JSON.parse(match[1]).ItemModule;
      const firstKey = itemModule && Object.keys(itemModule)[0];
      if (firstKey) return itemModule[firstKey];
    } catch (e) {
      /* keep looking */
    }
  }
  return null;
}

function bestBitrateUrl(bitrateInfo) {
  if (!Array.isArray(bitrateInfo) || !bitrateInfo.length) return null;
  const sorted = bitrateInfo
    .filter((b) => b && b.PlayAddr && Array.isArray(b.PlayAddr.UrlList) && b.PlayAddr.UrlList[0])
    .sort((a, b) => (b.Bitrate || b.bitrate || 0) - (a.Bitrate || a.bitrate || 0));
  return sorted.length ? sorted[0].PlayAddr.UrlList[0] : null;
}

/** Pure — takes the raw TikTok item struct and shapes our response. Unit-testable. */
function formatTiktokResult(item, resolvedUrl) {
  if (!item) {
    throw new ExtractionError(
      'Could not read that TikTok post. The account/video may be private, age-restricted, or TikTok changed its page format.',
      422
    );
  }

  const downloads = [];

  const images = item.imagePost && item.imagePost.images;
  if (Array.isArray(images) && images.length) {
    images.forEach((img, idx) => {
      const url = img && img.imageURL && img.imageURL.urlList && img.imageURL.urlList[0];
      if (url) downloads.push({ label: `Image ${idx + 1}`, url, kind: 'image' });
    });
  }

  if (!downloads.length) {
    const video = item.video || {};
    const videoUrl = bestBitrateUrl(video.bitrateInfo) || video.playAddr || video.downloadAddr;
    if (videoUrl) {
      downloads.push({ label: 'Video (may include TikTok watermark)', url: videoUrl, kind: 'video' });
    }
  }

  if (!downloads.length) {
    throw new ExtractionError('No downloadable video or image was found on that TikTok post.', 422);
  }

  const isGallery = Boolean(images && images.length);
  return {
    platform: 'tiktok',
    type: isGallery ? 'gallery' : 'video',
    sourceUrl: resolvedUrl,
    title: item.desc || null,
    author: item.author && item.author.uniqueId ? `@${item.author.uniqueId}` : null,
    thumbnail: (item.video && (item.video.cover || item.video.originCover)) || null,
    durationSeconds: (item.video && item.video.duration) || null,
    downloads,
    note: !isGallery
      ? "TikTok videos fetched this way usually carry TikTok's own watermark, since watermark-free delivery requires TikTok's private signed API, which this app does not replicate."
      : null,
    requiresReferer: 'https://www.tiktok.com/',
  };
}

async function extractTiktok(inputUrl) {
  if (!isValidHttpUrl(inputUrl)) {
    throw new ExtractionError('That does not look like a valid TikTok URL.', 400);
  }

  return withPage(inputUrl, async (page) => {
    if (!/tiktok\.com/i.test(page.url())) {
      throw new ExtractionError('That link did not resolve to a tiktok.com page.', 400);
    }
    // Give the hydration script a brief moment in case of a slow redirect chain.
    await page.waitForSelector('#__UNIVERSAL_DATA_FOR_REHYDRATION__, body', { timeout: 8000 }).catch(() => {});
    const item = await page.evaluate(readTiktokItemInPage);
    return formatTiktokResult(item, page.url());
  });
}

module.exports = { extractTiktok, formatTiktokResult };
