'use strict';

/**
 * Unit tests for the extractors' pure logic.
 *
 * X (Twitter) is the only platform currently enabled and it needs no
 * browser, so it's tested end-to-end here with a mocked `fetch`.
 *
 * TikTok/Instagram/Snapchat are switched off in config/platforms.js but
 * their code is kept for later — their pure formatting halves are still
 * tested so they don't silently rot while disabled.
 *
 * Run with: npm test
 */

const assert = require('assert');

let mockRoutes = [];
function mockFetch(matcher, responseFactory) {
  mockRoutes.push({ matcher, responseFactory });
}
function resetMocks() {
  mockRoutes = [];
}
function makeResponse({ ok = true, status = 200, url, text }) {
  return {
    ok,
    status,
    url,
    headers: { get: () => null },
    body: null,
    text: async () => text,
  };
}
global.fetch = async (url) => {
  const route = mockRoutes.find((r) => r.matcher.test(url));
  if (!route) throw new Error(`No mock route for ${url}`);
  return route.responseFactory(url);
};

let passed = 0;
let failed = 0;

async function test(name, fn) {
  resetMocks();
  try {
    await fn();
    passed++;
    console.log(`  ok  - ${name}`);
  } catch (err) {
    failed++;
    console.log(`FAIL  - ${name}`);
    console.log('       ', err.message);
  }
}

/** A video post shaped exactly like a real syndication response. */
function videoTweet() {
  return {
    text: 'Introducing Starbase, Louisiana',
    user: { name: 'SpaceX', screen_name: 'SpaceX' },
    mediaDetails: [
      {
        type: 'video',
        media_url_https: 'https://pbs.twimg.com/thumb.jpg',
        video_info: {
          variants: [
            { content_type: 'application/x-mpegURL', url: 'https://video.twimg.com/master.m3u8' },
            { content_type: 'video/mp4', bitrate: 256000, url: 'https://video.twimg.com/vid/avc1/480x270/a.mp4' },
            { content_type: 'video/mp4', bitrate: 832000, url: 'https://video.twimg.com/vid/avc1/640x360/b.mp4' },
            { content_type: 'video/mp4', bitrate: 2176000, url: 'https://video.twimg.com/vid/avc1/1280x720/c.mp4' },
            { content_type: 'video/mp4', bitrate: 10368000, url: 'https://video.twimg.com/vid/avc1/1920x1080/d.mp4' },
          ],
        },
      },
    ],
  };
}

async function run() {
  const {
    extractTwitter,
    formatTwitterResult,
    formatProfileResult,
    classifyUrl,
    qualityLabel,
  } = require('../extractors/twitter');
  const { PLATFORMS, enabledPlatforms, getPlatform } = require('../config/platforms');

  console.log('Platform config:');
  await test('only X is enabled; the others stay available for later', () => {
    const ids = enabledPlatforms().map((p) => p.id);
    assert.deepStrictEqual(ids, ['twitter']);
    assert.ok(getPlatform('tiktok') === null, 'tiktok should be off');
    assert.ok(PLATFORMS.tiktok, 'tiktok config should still exist so it can be switched back on');
    assert.strictEqual(PLATFORMS.tiktok.needsBrowser, true);
  });

  console.log('X — link classification:');
  await test('post link is recognised', async () => {
    const r = await classifyUrl('https://x.com/SpaceX/status/2092284173730144732');
    assert.deepStrictEqual(r, { kind: 'post', tweetId: '2092284173730144732' });
  });

  await test('profile link is recognised', async () => {
    const r = await classifyUrl('https://x.com/SpaceX');
    assert.deepStrictEqual(r, { kind: 'profile', username: 'SpaceX' });
  });

  await test('twitter.com and trailing slashes still work', async () => {
    const r = await classifyUrl('https://twitter.com/nasa/');
    assert.deepStrictEqual(r, { kind: 'profile', username: 'nasa' });
  });

  await test('site sections are not treated as profiles', async () => {
    await assert.rejects(() => classifyUrl('https://x.com/explore'));
  });

  console.log('X — video qualities:');
  await test('quality labels come from the resolution in the URL', () => {
    assert.strictEqual(qualityLabel({ url: 'https://video.twimg.com/vid/avc1/1280x720/c.mp4' }), '720p');
    assert.strictEqual(qualityLabel({ url: 'https://video.twimg.com/vid/avc1/720x1280/v.mp4' }), '720p');
    assert.strictEqual(qualityLabel({ bitrate: 832000, url: 'https://video.twimg.com/x.mp4' }), '832kbps');
  });

  await test('every mp4 quality is offered, best first', () => {
    const result = formatTwitterResult(videoTweet(), 'https://x.com/i/status/1');
    const videos = result.downloads.filter((d) => d.kind === 'video');
    assert.strictEqual(videos.length, 4, 'four mp4 variants, HLS excluded');
    assert.deepStrictEqual(videos.map((v) => v.quality), ['1080p', '720p', '360p', '270p']);
    assert.strictEqual(videos[0].best, true);
    assert.strictEqual(videos[1].best, false);
  });

  await test('end-to-end: post link returns quality options', async () => {
    mockFetch(/cdn\.syndication\.twimg\.com/, (url) =>
      makeResponse({ url, text: JSON.stringify(videoTweet()) })
    );
    const result = await extractTwitter('https://x.com/SpaceX/status/2092284173730144732');
    assert.strictEqual(result.type, 'video');
    assert.strictEqual(result.author, '@SpaceX');
    assert.strictEqual(result.downloads[0].quality, '1080p');
  });

  console.log('X — images:');
  await test('multi-photo post returns every photo at original size', async () => {
    const data = {
      text: 'three photos',
      user: { screen_name: 'test' },
      mediaDetails: [
        { type: 'photo', media_url_https: 'https://pbs.twimg.com/1.jpg' },
        { type: 'photo', media_url_https: 'https://pbs.twimg.com/2.jpg' },
        { type: 'photo', media_url_https: 'https://pbs.twimg.com/3.jpg' },
      ],
    };
    mockFetch(/cdn\.syndication\.twimg\.com/, (url) => makeResponse({ url, text: JSON.stringify(data) }));
    const result = await extractTwitter('https://x.com/test/status/999');
    assert.strictEqual(result.downloads.length, 3);
    assert.ok(result.downloads[0].url.includes('name=orig'));
  });

  await test('deleted/private post throws a clear error', async () => {
    mockFetch(/cdn\.syndication\.twimg\.com/, (url) =>
      makeResponse({ url, text: JSON.stringify({ __typename: 'TweetTombstone' }) })
    );
    await assert.rejects(() => extractTwitter('https://x.com/test/status/1'));
  });

  console.log('X — profile listing:');
  await test('media posts are pulled out of a timeline payload', () => {
    const timeline = {
      props: { pageProps: { timeline: { entries: [
        { content: { tweet: { id_str: '1', text: 'text only https://t.co/abc', mediaDetails: [] } } },
        { content: { tweet: { id_str: '2', text: 'a video https://t.co/xyz',
          mediaDetails: [{ type: 'video', media_url_https: 'https://pbs.twimg.com/v.jpg' }] } } },
        { content: { tweet: { id_str: '3', text: 'photos',
          mediaDetails: [
            { type: 'photo', media_url_https: 'https://pbs.twimg.com/p1.jpg' },
            { type: 'photo', media_url_https: 'https://pbs.twimg.com/p2.jpg' },
          ] } } },
      ] } } },
    };
    const result = formatProfileResult(timeline, 'someone');
    assert.strictEqual(result.type, 'profile');
    assert.strictEqual(result.posts.length, 2, 'text-only posts are skipped');
    assert.strictEqual(result.posts[0].mediaType, 'video');
    assert.strictEqual(result.posts[1].mediaCount, 2);
    assert.ok(!result.posts[0].text.includes('t.co'), 't.co links stripped from preview text');
    assert.strictEqual(result.posts[0].postUrl, 'https://x.com/someone/status/2');
  });

  await test('profile with no media posts throws a clear error', () => {
    const empty = { props: { pageProps: { timeline: { entries: [] } } } };
    assert.throws(() => formatProfileResult(empty, 'someone'));
  });

  await test('X rate-limiting profiles gives a helpful message, not a crash', async () => {
    mockFetch(/syndication\.twitter\.com/, (url) => makeResponse({ url, status: 429, ok: false, text: 'Rate limit exceeded' }));
    await assert.rejects(
      () => extractTwitter('https://x.com/SpaceX'),
      (err) => {
        assert.strictEqual(err.statusCode, 429);
        assert.ok(/single post/i.test(err.message), 'should tell the user what to do instead');
        return true;
      }
    );
  });

  console.log('Disabled platforms (kept for later):');
  await test('TikTok/Instagram/Snapchat formatters still work', () => {
    const { formatTiktokResult } = require('../extractors/tiktok');
    const { formatInstagramResult } = require('../extractors/instagram');
    const { formatSnapchatResult } = require('../extractors/snapchat');

    const tk = formatTiktokResult(
      { desc: 'x', author: { uniqueId: 'u' }, video: { playAddr: 'https://v.tiktok.com/a.mp4' } },
      'https://www.tiktok.com/@u/video/1'
    );
    assert.strictEqual(tk.downloads[0].kind, 'video');

    const ig = formatInstagramResult(
      { kind: 'video', url: 'https://x.fbcdn.net/v.mp4' }, {}, 'https://www.instagram.com/reel/A/'
    );
    assert.strictEqual(ig.type, 'video');

    const sc = formatSnapchatResult(
      { kind: 'video', url: 'https://cf-st.sc-cdn.net/v.mp4' }, 'title', 'https://www.snapchat.com/spotlight/a'
    );
    assert.strictEqual(sc.type, 'video');
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

run();
