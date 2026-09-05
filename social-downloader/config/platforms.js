'use strict';

/**
 * Platform registry — the single place that decides which downloaders the
 * site offers.
 *
 * Right now only X (Twitter) is switched on, because it's the one platform
 * that works with plain HTTP requests. TikTok, Instagram, and Snapchat all
 * need a real headless browser running on the server (see lib/browser.js),
 * which needs a paid hosting plan with enough memory.
 *
 * TO BRING ONE BACK LATER — three steps, nothing else:
 *   1. `npm install playwright` (it was removed from package.json so the
 *      free tier doesn't try to download a browser it can't run)
 *   2. Flip `enabled: true` below, or set the ENABLED_PLATFORMS env var,
 *      e.g. ENABLED_PLATFORMS=twitter,tiktok
 *   3. Make sure the host has enough memory (see README).
 *
 * The frontend builds its tabs from whatever is enabled here, so nothing
 * in the HTML needs editing either way.
 */

const PLATFORMS = {
  twitter: {
    id: 'twitter',
    label: 'X',
    enabled: true,
    needsBrowser: false,
    referer: null,
    // Extractor is required lazily so a disabled platform's dependencies
    // never have to be installed.
    load: () => require('../extractors/twitter').extractTwitter,
  },
  tiktok: {
    id: 'tiktok',
    label: 'TikTok',
    enabled: false,
    needsBrowser: true,
    referer: 'https://www.tiktok.com/',
    load: () => require('../extractors/tiktok').extractTiktok,
  },
  instagram: {
    id: 'instagram',
    label: 'Instagram',
    enabled: false,
    needsBrowser: true,
    referer: 'https://www.instagram.com/',
    load: () => require('../extractors/instagram').extractInstagram,
  },
  snapchat: {
    id: 'snapchat',
    label: 'Snapchat',
    enabled: false,
    needsBrowser: true,
    referer: 'https://www.snapchat.com/',
    load: () => require('../extractors/snapchat').extractSnapchat,
  },
};

// Optional env override: ENABLED_PLATFORMS=twitter,tiktok
const envList = (process.env.ENABLED_PLATFORMS || '')
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

if (envList.length) {
  for (const key of Object.keys(PLATFORMS)) {
    PLATFORMS[key].enabled = envList.includes(key);
  }
}

function enabledPlatforms() {
  return Object.values(PLATFORMS).filter((p) => p.enabled);
}

function getPlatform(id) {
  const p = PLATFORMS[id];
  return p && p.enabled ? p : null;
}

module.exports = { PLATFORMS, enabledPlatforms, getPlatform };
