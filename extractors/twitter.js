'use strict';

const { fetchJson, resolveFinalUrl, ExtractionError, isValidHttpUrl, DESKTOP_UA } = require('./common');

/**
 * X (Twitter) extractor.
 *
 * X is the one platform here that doesn't need a headless browser: it has
 * a long-standing public JSON endpoint built for embed widgets. Two
 * different endpoints are used:
 *
 *   - A single post  -> cdn.syndication.twimg.com/tweet-result
 *     Reliable. Returns every photo/video in the post, and for video,
 *     several MP4 quality variants (tested live: 480p through 4K on a
 *     high-res post).
 *
 *   - A profile      -> syndication.twitter.com/srv/timeline-profile/...
 *     Returns recent posts so the user can pick one. This endpoint is
 *     heavily rate-limited by X (it returned HTTP 429 on every attempt
 *     during development testing), so it is treated as best-effort: when
 *     X refuses, the user gets a clear message telling them to paste a
 *     direct post link instead, rather than a broken-looking page.
 */

const TWEET_URL = 'https://cdn.syndication.twimg.com/tweet-result';
const TIMELINE_URL = 'https://syndication.twitter.com/srv/timeline-profile/screen-name';

// Usernames that are really site sections, not people.
const RESERVED_PATHS = new Set([
  'home', 'explore', 'notifications', 'messages', 'search', 'settings',
  'i', 'intent', 'compose', 'login', 'signup', 'about', 'tos', 'privacy',
  'hashtag', 'share', 'download',
]);

function computeToken(tweetId) {
  // The formula X's own widgets.js has used for years to derive a
  // syndication token from a post id.
  return ((Number(tweetId) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');
}

function isXHost(hostname) {
  return /(^|\.)(x|twitter)\.com$/i.test(hostname);
}

/**
 * Works out whether a link points at one post or at a profile, resolving
 * short links (t.co) along the way.
 * @returns {{kind: 'post', tweetId: string} | {kind: 'profile', username: string}}
 */
async function classifyUrl(inputUrl) {
  let url;
  try {
    url = new URL(inputUrl);
  } catch {
    throw new ExtractionError('That does not look like a valid link.', 400);
  }

  if (!isXHost(url.hostname)) {
    url = new URL(await resolveFinalUrl(inputUrl));
  }
  if (!isXHost(url.hostname)) {
    throw new ExtractionError('That does not look like an x.com or twitter.com link.', 400);
  }

  const statusMatch = url.pathname.match(/\/status(?:es)?\/(\d+)/);
  if (statusMatch) return { kind: 'post', tweetId: statusMatch[1] };

  const profileMatch = url.pathname.match(/^\/@?([A-Za-z0-9_]{1,15})\/?$/);
  if (profileMatch && !RESERVED_PATHS.has(profileMatch[1].toLowerCase())) {
    return { kind: 'profile', username: profileMatch[1] };
  }

  throw new ExtractionError(
    'Paste a link to a single post (x.com/user/status/…) or to a profile (x.com/user).',
    400
  );
}

/**
 * Turns a variant URL into a human quality label. X puts the resolution
 * straight in the path, e.g. .../vid/avc1/1280x720/abc.mp4
 */
function qualityLabel(variant) {
  const dims = (variant.url || '').match(/\/(\d{2,4})x(\d{2,4})\//);
  if (dims) {
    const height = Number(dims[2]);
    const width = Number(dims[1]);
    // Vertical videos put the smaller number first; label by the short side.
    const shortSide = Math.min(width, height);
    return `${shortSide}p`;
  }
  if (variant.bitrate) return `${Math.round(variant.bitrate / 1000)}kbps`;
  return 'Video';
}

/** All downloadable MP4 variants, best quality first. */
function videoDownloads(videoInfo, indexLabel) {
  const variants = (videoInfo && videoInfo.variants) || [];
  const mp4s = variants
    .filter((v) => v.content_type === 'video/mp4' && v.url)
    .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));

  return mp4s.map((v, i) => ({
    label: indexLabel ? `${indexLabel} — ${qualityLabel(v)}` : qualityLabel(v),
    quality: qualityLabel(v),
    bitrate: v.bitrate || null,
    url: v.url,
    kind: 'video',
    best: i === 0,
  }));
}

/** Pure — shapes a single post's syndication JSON into our response format. */
function formatTwitterResult(data, sourceUrl) {
  if (!data || data.__typename === 'TweetTombstone' || data.errors) {
    throw new ExtractionError(
      'Could not read that post. It may be private, deleted, or age-restricted.',
      422
    );
  }

  const mediaDetails = Array.isArray(data.mediaDetails) ? data.mediaDetails : [];
  const downloads = [];
  let hasVideo = false;

  mediaDetails.forEach((media, idx) => {
    const multiple = mediaDetails.length > 1;
    if (media.type === 'photo') {
      if (media.media_url_https) {
        downloads.push({
          label: multiple ? `Image ${idx + 1}` : 'Image',
          quality: 'orig',
          url: `${media.media_url_https}?name=orig`,
          kind: 'image',
          best: true,
        });
      }
    } else if (media.type === 'video' || media.type === 'animated_gif') {
      hasVideo = true;
      const prefix = multiple
        ? `${media.type === 'animated_gif' ? 'GIF' : 'Video'} ${idx + 1}`
        : media.type === 'animated_gif'
          ? 'GIF'
          : null;
      downloads.push(...videoDownloads(media.video_info, prefix));
    }
  });

  if (!downloads.length) {
    throw new ExtractionError('No downloadable video or image was found on that post.', 422);
  }

  const user = data.user || {};
  return {
    platform: 'twitter',
    type: hasVideo ? 'video' : downloads.length > 1 ? 'gallery' : 'image',
    sourceUrl,
    title: data.text || null,
    author: user.screen_name ? `@${user.screen_name}` : null,
    thumbnail: mediaDetails[0] ? mediaDetails[0].media_url_https : null,
    downloads,
    note: null,
    requiresReferer: null,
  };
}

async function extractPost(tweetId) {
  const token = computeToken(tweetId);
  const data = await fetchJson(`${TWEET_URL}?id=${tweetId}&token=${token}`);
  return formatTwitterResult(data, `https://x.com/i/status/${tweetId}`);
}

/** Pure — pulls the media-bearing posts out of a profile timeline payload. */
function formatProfileResult(timelineJson, username) {
  const entries =
    (timelineJson &&
      timelineJson.props &&
      timelineJson.props.pageProps &&
      timelineJson.props.pageProps.timeline &&
      timelineJson.props.pageProps.timeline.entries) ||
    [];

  const posts = [];
  for (const entry of entries) {
    const tweet = entry && entry.content && entry.content.tweet;
    const media = tweet && Array.isArray(tweet.mediaDetails) ? tweet.mediaDetails : [];
    if (!tweet || !media.length) continue;

    const first = media[0];
    posts.push({
      tweetId: tweet.id_str,
      text: (tweet.text || '').replace(/https:\/\/t\.co\/\S+/g, '').trim(),
      thumbnail: first.media_url_https || null,
      mediaType: first.type === 'photo' ? 'image' : 'video',
      mediaCount: media.length,
      postUrl: `https://x.com/${username}/status/${tweet.id_str}`,
    });
    if (posts.length >= 12) break;
  }

  if (!posts.length) {
    throw new ExtractionError(
      'No recent posts with photos or videos were found on that profile. The account may be private, or its latest posts may be text-only.',
      422
    );
  }

  return {
    platform: 'twitter',
    type: 'profile',
    sourceUrl: `https://x.com/${username}`,
    author: `@${username}`,
    posts,
  };
}

async function extractProfile(username) {
  const url = `${TIMELINE_URL}/${encodeURIComponent(username)}?showReplies=false`;

  let html;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(url, {
      headers: { 'User-Agent': DESKTOP_UA, Accept: 'text/html,*/*' },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.status === 429) {
      throw new ExtractionError(
        'X is limiting profile browsing right now. Paste a link to a single post instead — that always works.',
        429
      );
    }
    if (res.status === 404) {
      throw new ExtractionError('That profile could not be found.', 404);
    }
    if (!res.ok) {
      throw new ExtractionError(
        'Could not load that profile right now. Paste a link to a single post instead.',
        422
      );
    }
    html = await res.text();
  } catch (err) {
    if (err instanceof ExtractionError) throw err;
    if (err.name === 'AbortError') {
      throw new ExtractionError('Timed out loading that profile. Please try again.', 504);
    }
    throw new ExtractionError(`Could not reach X (${err.message}).`, 502);
  }

  const match = html.match(
    /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/
  );
  if (!match) {
    throw new ExtractionError(
      'X did not return browsable posts for that profile. Paste a link to a single post instead.',
      422
    );
  }

  let json;
  try {
    json = JSON.parse(match[1]);
  } catch {
    throw new ExtractionError('X returned an unexpected response for that profile.', 502);
  }

  return formatProfileResult(json, username);
}

async function extractTwitter(inputUrl) {
  if (!isValidHttpUrl(inputUrl)) {
    throw new ExtractionError('That does not look like a valid link.', 400);
  }

  const target = await classifyUrl(inputUrl);
  return target.kind === 'post'
    ? extractPost(target.tweetId)
    : extractProfile(target.username);
}

module.exports = {
  extractTwitter,
  formatTwitterResult,
  formatProfileResult,
  classifyUrl,
  computeToken,
  qualityLabel,
};
