(function () {
  'use strict';

  var t = window.I18N.t;

  document.getElementById('year').textContent = new Date().getFullYear();
  window.I18N.init();

  var state = { platform: 'twitter', lastResult: null, lastProfile: null };

  var switcher = document.getElementById('platform-switcher');
  var input = document.getElementById('url-input');
  var form = document.getElementById('download-form');
  var downloadBtn = document.getElementById('download-btn');
  var btnLabel = downloadBtn.querySelector('.btn-label');
  var btnSpinner = downloadBtn.querySelector('.btn-spinner');
  var statusArea = document.getElementById('status-area');
  var resultCard = document.getElementById('result-card');
  var pasteBtn = document.getElementById('paste-btn');
  var langToggle = document.getElementById('lang-toggle');

  // On the homepages the language switch is a plain link to the other
  // language's URL (/ and /ar/), so there's no toggle button to wire up.
  // Guarded because a missing element here would break everything below it.
  if (langToggle) {
    langToggle.addEventListener('click', function () {
      window.I18N.toggle();
    });
  }

  // Re-render whatever is on screen when the language changes, so results
  // already showing switch language too.
  document.addEventListener('languagechange', function () {
    if (state.lastProfile) renderProfile(state.lastProfile);
    else if (state.lastResult) renderResult(state.lastResult);
    if (!downloadBtn.disabled) btnLabel.textContent = t('form.submit');
  });

  /* ---------- platform tabs (only shown if more than one is enabled) ---------- */

  fetch('/api/platforms')
    .then(function (res) { return res.json(); })
    .then(function (data) {
      var platforms = (data && data.platforms) || [];
      if (platforms.length) state.platform = platforms[0].id;
      if (platforms.length < 2) return; // single platform: no tabs needed

      switcher.hidden = false;
      switcher.setAttribute('aria-label', 'Choose a platform');
      platforms.forEach(function (p, idx) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'platform-tab' + (idx === 0 ? ' is-active' : '');
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', idx === 0 ? 'true' : 'false');
        btn.dataset.platform = p.id;
        btn.textContent = p.label;
        btn.addEventListener('click', function () {
          state.platform = p.id;
          var tabs = switcher.querySelectorAll('.platform-tab');
          for (var i = 0; i < tabs.length; i++) {
            var active = tabs[i].dataset.platform === p.id;
            tabs[i].classList.toggle('is-active', active);
            tabs[i].setAttribute('aria-selected', String(active));
          }
          clearStatus();
          hideResult();
        });
        switcher.appendChild(btn);
      });
    })
    .catch(function () { /* single-platform default already set */ });

  /* ---------- helpers ---------- */

  pasteBtn.addEventListener('click', function () {
    if (!navigator.clipboard || !navigator.clipboard.readText) {
      input.focus();
      return;
    }
    navigator.clipboard.readText()
      .then(function (text) { if (text) input.value = text.trim(); input.focus(); })
      .catch(function () { input.focus(); });
  });

  function clearStatus() { statusArea.innerHTML = ''; }

  function showStatus(message, kind) {
    statusArea.innerHTML =
      '<div class="status-msg status-msg--' + (kind || 'info') + '">' + escapeHtml(message) + '</div>';
  }

  function hideResult() {
    resultCard.hidden = true;
    resultCard.innerHTML = '';
    state.lastResult = null;
    state.lastProfile = null;
  }

  function setLoading(isLoading) {
    downloadBtn.disabled = isLoading;
    btnLabel.textContent = isLoading ? t('form.loading') : t('form.submit');
    btnSpinner.hidden = !isLoading;
  }

  function escapeHtml(str) {
    var div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
  }

  function typeLabel(type) {
    if (type === 'video') return t('result.type.video');
    if (type === 'gallery') return t('result.type.gallery');
    return t('result.type.image');
  }

  /* ---------- rendering: a single post's downloads ---------- */

  function renderResult(data) {
    state.lastResult = data;
    state.lastProfile = null;

    var parts = [];

    if (data.fromProfile) {
      parts.push(
        '<button type="button" class="back-btn" id="back-to-profile">&#8592; ' +
        escapeHtml(t('profile.back')) + '</button>'
      );
    }

    parts.push('<div class="result-media">');
    if (data.thumbnail) {
      parts.push('<img class="result-thumb" src="' + escapeHtml(data.thumbnail) + '" alt="" loading="lazy" />');
    }
    parts.push('<div class="result-info">');
    parts.push('<p class="result-title">' + escapeHtml(data.title || t('result.untitled')) + '</p>');
    var metaBits = [];
    if (data.author) metaBits.push(data.author);
    metaBits.push(typeLabel(data.type));
    parts.push('<p class="result-meta">' + escapeHtml(metaBits.filter(Boolean).join(' · ')) + '</p>');
    parts.push('</div></div>');

    if (data.note) parts.push('<p class="result-note">' + escapeHtml(data.note) + '</p>');

    var videos = (data.downloads || []).filter(function (d) { return d.kind === 'video'; });
    var others = (data.downloads || []).filter(function (d) { return d.kind !== 'video'; });

    parts.push('<div class="download-list">');

    if (videos.length > 1) {
      parts.push('<p class="download-group-label">' + escapeHtml(t('result.quality')) + '</p>');
    }
    videos.forEach(function (d) {
      parts.push(downloadRow(d, d.quality || d.label, d.best));
    });
    others.forEach(function (d) {
      parts.push(downloadRow(d, d.label, false));
    });

    parts.push('</div>');

    resultCard.innerHTML = parts.join('');
    resultCard.hidden = false;

    var back = document.getElementById('back-to-profile');
    if (back) {
      back.addEventListener('click', function () {
        if (data.profileData) renderProfile(data.profileData);
      });
    }

    resultCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function downloadRow(d, label, isBest) {
    return (
      '<div class="download-item' + (isBest ? ' is-best' : '') + '">' +
        '<span class="download-label">' + escapeHtml(label) + '</span>' +
        '<a class="btn ' + (isBest ? 'btn--primary' : 'btn--ghost') + '" href="' +
          escapeHtml(d.proxyUrl) + '" download>' + escapeHtml(t('result.download')) + '</a>' +
      '</div>'
    );
  }

  /* ---------- rendering: a profile's recent posts ---------- */

  function renderProfile(data) {
    state.lastProfile = data;
    state.lastResult = null;

    var parts = [];
    parts.push('<div class="profile-head">');
    parts.push('<p class="result-title">' + escapeHtml(t('profile.title')) +
      (data.author ? ' · ' + escapeHtml(data.author) : '') + '</p>');
    parts.push('<p class="result-meta">' + escapeHtml(t('profile.hint')) + '</p>');
    parts.push('</div>');

    parts.push('<div class="post-grid">');
    (data.posts || []).forEach(function (post, idx) {
      parts.push(
        '<button type="button" class="post-card" data-index="' + idx + '">' +
          (post.thumbnail
            ? '<img src="' + escapeHtml(post.thumbnail) + '" alt="" loading="lazy" />'
            : '<span class="post-noimg"></span>') +
          '<span class="post-badge">' +
            escapeHtml(post.mediaType === 'video' ? t('profile.video') : t('profile.image')) +
            (post.mediaCount > 1 ? ' ×' + post.mediaCount : '') +
          '</span>' +
          '<span class="post-text">' + escapeHtml((post.text || '').slice(0, 70)) + '</span>' +
        '</button>'
      );
    });
    parts.push('</div>');

    resultCard.innerHTML = parts.join('');
    resultCard.hidden = false;

    var cards = resultCard.querySelectorAll('.post-card');
    for (var i = 0; i < cards.length; i++) {
      cards[i].addEventListener('click', function () {
        var post = data.posts[Number(this.dataset.index)];
        if (post) fetchPost(post.postUrl, data);
      });
    }

    resultCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /* ---------- network ---------- */

  function fetchPost(url, profileData) {
    clearStatus();
    setLoading(true);

    fetch('/api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: url, platform: state.platform }),
    })
      .then(function (res) {
        return res.json().then(function (body) { return { ok: res.ok, body: body }; });
      })
      .then(function (result) {
        setLoading(false);
        if (!result.ok) {
          showStatus(result.body.error || t('error.generic'), 'error');
          return;
        }
        if (result.body.type === 'profile') {
          renderProfile(result.body);
          return;
        }
        if (profileData) {
          result.body.fromProfile = true;
          result.body.profileData = profileData;
        }
        renderResult(result.body);
      })
      .catch(function () {
        setLoading(false);
        showStatus(t('error.network'), 'error');
      });
  }

  form.addEventListener('submit', function (evt) {
    evt.preventDefault();
    var url = input.value.trim();
    if (!url) return;
    hideResult();
    fetchPost(url, null);
  });

  /* ---------- sticky mobile ad dismiss ---------- */

  var stickyAd = document.getElementById('sticky-ad');
  var stickyClose = document.getElementById('sticky-ad-close');
  if (stickyClose && stickyAd) {
    stickyClose.addEventListener('click', function () {
      stickyAd.style.display = 'none';
      document.body.style.paddingBottom = '0';
    });
  }
})();
