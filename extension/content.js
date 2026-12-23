// Speedline content script. Runs in every frame of every page (settings.js is loaded first).
//
// Sets the chosen speed on every <video> and <audio>, keeps it when a site resets it (many players
// go back to 1× when the source changes), adds keyboard shortcuts and shows the speed on the video.
(() => {
  if (window.__speedlineLoaded) return;
  window.__speedlineLoaded = true;

  // The site is the top page's, also inside frames, so a video embedded on a course site
  // follows that site's speed and matches what the popup shows.
  const origins = location.ancestorOrigins;
  const topHost = origins && origins.length ? new URL(origins[origins.length - 1]).hostname : location.hostname;
  const SITE = speedlineSite(topHost);
  const IS_TOP = window === window.top;

  let settings = null;     // loaded from storage
  let pageSpeed = 1;       // speed for this page
  let pageVolume = 1;      // 1 = the page's own volume; above 1 is boosted
  let lastSpeed = null;    // for the reset key: toggles between 1× and this
  const wanted = new WeakMap();   // media -> speed it should play at
  const expected = new WeakMap(); // media -> speed we just set (to tell our changes from the site's)
  const tracked = new WeakSet();
  const userSet = new WeakSet();  // media whose speed the user changed with a shortcut

  // When Speedline is reloaded, updated or removed, this copy of the script stays in pages that
  // are already open but can no longer use Chrome's extension APIs ("Extension context
  // invalidated"). It then stops quietly: its timers end, its labels go and the page is left alone
  // until it is reloaded.
  let gone = false;
  const timers = [];
  const alive = () => {
    if (gone) return false;
    try {
      if (chrome.runtime && chrome.runtime.id) return true;
    } catch (_) { /* invalidated */ }
    gone = true;
    timers.forEach(clearInterval);
    document.querySelectorAll('speedline-overlay, speedline-date').forEach((el) => el.remove());
    return false;
  };
  const store = (patch) => {
    if (!alive()) return;
    try { chrome.storage.sync.set(patch); } catch (_) { alive(); }
  };
  const UI_LANG = chrome.i18n.getUILanguage();

  const isActive = () => settings && settings.enabled && !speedlineIsExcluded(settings, SITE) && alive();
  const isMedia = (el) => el instanceof HTMLMediaElement;
  // Camera and screen-share feeds (video calls) are live MediaStreams and can't play faster.
  // Other players may also use srcObject (Facebook attaches a MediaSource there), so only
  // MediaStreams are skipped. Streamed videos can report an endless duration while loading,
  // so duration isn't checked either.
  const canChange = (m) => !(typeof MediaStream !== 'undefined' && m.srcObject instanceof MediaStream);
  // Live streams report an endless duration. Playing them faster only makes them stall at the live
  // edge, so the speed isn't set on its own (the shortcuts still work). A video that is still
  // loading can also say "endless" for a moment, so the speed is set once its duration is known.
  const isLive = (m) => m.duration === Infinity;

  // ---- Setting the speed ----

  const setRate = (m, speed, force = false) => {
    if (!canChange(m) || (!force && isLive(m))) return;
    if (!(speed >= SPEEDLINE_MIN && speed <= SPEEDLINE_MAX)) speed = speedlineClamp(pageSpeed);
    if (force) userSet.add(m);
    wanted.set(m, speed);
    if (m.playbackRate === speed && m.defaultPlaybackRate === speed) return;
    expected.set(m, speed);
    try {
      m.defaultPlaybackRate = speed;
      m.playbackRate = speed;
    } catch (_) {
      // Some players throw for rates they don't support.
    }
  };

  const onRateChange = (e) => {
    const m = e.target;
    if (!isActive() || !isMedia(m) || isLive(m)) return;
    if (m.playbackRate === expected.get(m)) return; // our own change
    expected.delete(m);
    // Some players set the speed to 0 to hold the picture while their progress bar is dragged
    // (Facebook does). That is a pause, not a speed to keep.
    if (!(m.playbackRate >= SPEEDLINE_MIN && m.playbackRate <= SPEEDLINE_MAX)) return;
    const want = wanted.get(m) ?? pageSpeed;
    if (m.playbackRate === 1 && want !== 1) {
      setRate(m, want); // the site went back to 1×
    } else {
      wanted.set(m, m.playbackRate); // the user picked a speed in the site's own menu: keep it
    }
  };

  const track = (m) => {
    if (!isMedia(m)) return;
    if (!tracked.has(m)) {
      tracked.add(m);
      // Per element, so media inside shadow DOM (whose events don't reach the document) works too.
      m.addEventListener('ratechange', onRateChange);
      for (const ev of ['loadedmetadata', 'loadeddata', 'durationchange', 'play', 'playing']) {
        m.addEventListener(ev, () => {
          if (!isActive()) return;
          if (isLive(m)) {
            // Turned out to be live: undo our speed, unless the user chose it with a shortcut.
            if (!userSet.has(m) && m.playbackRate !== 1 && expected.get(m) === m.playbackRate) {
              expected.set(m, 1);
              m.defaultPlaybackRate = 1;
              m.playbackRate = 1;
            }
            return;
          }
          setRate(m, wanted.get(m) ?? pageSpeed);
        });
      }
      m.addEventListener('timeupdate', onTimeUpdate);
      m.addEventListener('timeupdate', countSaved);
      m.addEventListener('play', () => applyVolume(m));
      m.addEventListener('ended', onEnded);
    }
    if (isActive()) setRate(m, wanted.get(m) ?? pageSpeed);
    applyVolume(m);
  };

  // ---- Finding media, also in open shadow roots ----

  const allMedia = () => {
    const found = [];
    const visit = (root) => {
      root.querySelectorAll('video, audio').forEach((m) => found.push(m));
      root.querySelectorAll('*').forEach((el) => el.shadowRoot && visit(el.shadowRoot));
    };
    visit(document);
    return found;
  };

  let scanTimer = null;
  const scanSoon = () => {
    if (scanTimer) return;
    scanTimer = setTimeout(() => { scanTimer = null; allMedia().forEach(track); }, 1500);
  };

  // Media events don't bubble, but they can be caught on the way down (light DOM only).
  for (const ev of ['loadedmetadata', 'loadeddata', 'play', 'playing']) {
    document.addEventListener(ev, (e) => track(e.target), true);
  }

  new MutationObserver((mutations) => {
    for (const mu of mutations) {
      for (const n of mu.addedNodes) {
        if (n.nodeType !== 1) continue;
        if (isMedia(n)) track(n);
        else if (n.querySelector && n.querySelector('video, audio')) n.querySelectorAll('video, audio').forEach(track);
      }
    }
    scanSoon();
  }).observe(document.documentElement || document, { childList: true, subtree: true });

  // ---- Changing the speed for the whole page ----

  /** force: also live streams, when the user changes the speed with a shortcut. */
  const applyPage = (force = false) => {
    for (const m of allMedia()) {
      if (!tracked.has(m)) track(m);
      if (isActive()) setRate(m, pageSpeed, force);
    }
  };

  let saveTimer = null;
  const changePageSpeed = (speed) => {
    pageSpeed = speedlineClamp(speed);
    applyPage(true);
    // Remember it: for this site, or as the default when sites aren't remembered.
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (settings.rememberSites) {
        store({ sites: speedlineSiteUpdate(settings, SITE, pageSpeed) });
      } else {
        store({ speed: pageSpeed });
      }
    }, 400);
  };

  const report = () => {
    if (!IS_TOP || !alive()) return;
    try {
      chrome.runtime.sendMessage({ type: 'speed', speed: isActive() ? pageSpeed : null });
    } catch (_) {
      // The extension was reloaded or removed; this old copy of the script just stops reporting.
    }
  };

  const restoreAll = () => {
    for (const m of allMedia()) {
      if (!canChange(m) || m.playbackRate === 1) continue;
      expected.set(m, 1);
      m.defaultPlaybackRate = 1;
      m.playbackRate = 1;
    }
  };

  // ---- Keyboard shortcuts ----

  const isTyping = (e) => {
    const t = e.composedPath ? e.composedPath()[0] : e.target;
    if (!(t instanceof Element)) return false;
    if (t.isContentEditable) return true;
    const tag = t.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  };

  const isVisible = (m) => {
    const r = m.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 &&
      r.top < innerHeight && r.left < innerWidth;
  };

  /** The media a key press is about: the biggest one playing on screen, else the biggest on screen. */
  const mainMedia = () => {
    const list = allMedia().filter((m) => canChange(m) && (m.tagName === 'AUDIO' || isVisible(m)));
    const area = (m) => { const r = m.getBoundingClientRect(); return r.width * r.height; };
    const playing = list.filter((m) => !m.paused);
    const pick = (playing.length ? playing : list).sort((a, b) => area(b) - area(a));
    return pick[0] || null;
  };

  document.addEventListener('keydown', (e) => {
    if (!isActive() || !settings.shortcuts || e.ctrlKey || e.metaKey || e.altKey || isTyping(e)) return;
    const key = (e.key || '').toLowerCase();
    const k = settings.keys;
    const action = Object.keys(k).find((name) => k[name] && k[name].toLowerCase() === key);
    if (!action) return;
    const m = mainMedia();
    if (!m) return; // no media here: leave the key to the page

    if (action === 'slower') changePageSpeed(pageSpeed - settings.step);
    else if (action === 'faster') changePageSpeed(pageSpeed + settings.step);
    else if (action === 'reset') {
      if (pageSpeed !== 1) { lastSpeed = pageSpeed; changePageSpeed(1); }
      else changePageSpeed(lastSpeed || settings.speed);
    } else if (action === 'quieter' || action === 'louder') {
      changePageVolume(pageVolume + (action === 'louder' ? 1 : -1) * SPEEDLINE_VOLUME_STEP);
    } else if (action === 'rewind') m.currentTime = Math.max(0, m.currentTime - settings.seek);
    else if (action === 'advance') m.currentTime = Math.min(m.duration || Infinity, m.currentTime + settings.seek);

    const text = action === 'rewind' ? `−${settings.seek}s` : action === 'advance' ? `+${settings.seek}s`
      : action === 'quieter' || action === 'louder'
        ? `${m.muted || m.volume === 0 ? '🔇' : '🔊'} ${Math.round(pageVolume * 100)}%` // 🔇: the video itself is muted
        : speedlineLabel(pageSpeed);
    showOverlay(m, text);
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  // ---- Speed shown on the video ----

  let overlayHost = null;
  let overlayBox = null;
  let overlayTimer = null;

  const showOverlay = (m, text, durationMs = 900) => {
    if (!settings.overlay || m.tagName !== 'VIDEO') return;
    if (!overlayHost) {
      overlayHost = document.createElement('speedline-overlay');
      const shadow = overlayHost.attachShadow({ mode: 'closed' });
      overlayBox = document.createElement('div');
      const style = document.createElement('style');
      style.textContent = `div { position: fixed; z-index: 2147483647; pointer-events: none;
        padding: 6px 12px; border-radius: 10px; background: rgba(20, 22, 28, .78); color: #fff;
        font: 600 18px/1.2 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
        letter-spacing: .01em; backdrop-filter: blur(8px); opacity: 0; }`;
      shadow.append(style, overlayBox);
    }
    // In full screen, only the full-screen element is drawn, so the overlay goes inside it.
    const parent = document.fullscreenElement || document.documentElement;
    if (overlayHost.parentNode !== parent) parent.appendChild(overlayHost);
    const r = m.getBoundingClientRect();
    overlayBox.textContent = text;
    overlayBox.style.left = `${Math.max(8, r.left + 14)}px`;
    overlayBox.style.top = `${Math.max(8, r.top + 14)}px`;
    overlayBox.style.transition = 'none'; // appear at once, fade out slowly
    overlayBox.style.opacity = '1';
    clearTimeout(overlayTimer);
    overlayTimer = setTimeout(() => {
      overlayBox.style.transition = 'opacity .35s';
      overlayBox.style.opacity = '0';
    }, durationMs);
  };

  // ---- Next short video at the end (Facebook Reels, YouTube Shorts) ----

  const SHORTS = [
    {
      // Facebook Reels loop each video forever.
      matches: () => /(^|\.)facebook\.com$/.test(location.hostname) && /^\/(reel|reels)\b/.test(location.pathname),
      stopLoop: true,
      next: () => clickFirst(['Next card', 'Next reel', 'Next', 'Thẻ tiếp theo', 'Reel tiếp theo', 'Tiếp']
        .map((l) => `[role="button"][aria-label="${l}"]`)),
    },
    {
      matches: () => /(^|\.)youtube\.com$/.test(location.hostname) && location.pathname.startsWith('/shorts/'),
      stopLoop: true,
      next: () => clickFirst(['#navigation-button-down button', 'button[aria-label="Next video"]']),
    },
  ];

  const clickFirst = (selectors) => {
    for (const sel of selectors) {
      const candidates = [...document.querySelectorAll(sel)]
        .filter((b) => b.getAttribute('aria-disabled') !== 'true' && !b.disabled);
      const el = candidates.find((b) => b.getClientRects().length > 0) || candidates[0];
      if (el) { el.click(); return true; }
    }
    // Both sites also move to the next video with the down arrow key.
    for (const type of ['keydown', 'keyup']) {
      document.dispatchEvent(new KeyboardEvent(type, {
        key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, which: 40, bubbles: true, cancelable: true,
      }));
    }
    return false;
  };

  let lastNext = 0;
  let autoNextCount = 0;
  let autoNextStart = 0;
  let lastPlaying = 0; // when a short video was last seen playing
  let autoNextPausedByLimit = false;
  const lastTime = new WeakMap(); // video -> { time, src } when last looked at
  const movedOn = new WeakSet(); // ended videos already left: sites keep them in the page

  // The video that should have been left but wasn't: stopped by a limit, or its tab was hidden (YouTube
  // ignores its Next button then). Only used while the page still shows that same video at its end.
  let stuck = null;
  const remember = (s, m) => { stuck = { s, m, src: m.currentSrc, href: location.href }; };
  const leaveStuck = () => {
    const k = stuck;
    stuck = null;
    if (!k || !isActive() || !settings.autoNext || !k.m.isConnected || k.href !== location.href || k.src !== k.m.currentSrc) return;
    if (k.m.currentTime < k.m.duration - 0.5) return; // playing again
    lastNext = Date.now();
    autoNextCount += 1;
    movedOn.add(k.m);
    k.s.next();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !autoNextPausedByLimit) setTimeout(leaveStuck, 300);
  });

  const resetAutoNextSession = () => {
    autoNextCount = 0;
    autoNextStart = 0;
    lastPlaying = 0;
    autoNextPausedByLimit = false;
  };

  const pauseForLimit = (m, reason) => {
    autoNextPausedByLimit = true;
    if (m && !m.paused) {
      try { m.pause(); } catch (_) {}
    }
    if (m) showOverlay(m, reason, 3500);
  };

  const checkAutoNextLimit = (m, advancing) => {
    if (!settings || !settings.autoNext) return false;
    if (autoNextPausedByLimit) {
      if (m && !m.paused) {
        try { m.pause(); } catch (_) {}
      }
      return true;
    }
    const maxVideos = Number(settings.autoNextMaxVideos) || 0;
    const maxMinutes = Number(settings.autoNextMaxMinutes) || 0;
    if (maxMinutes > 0 && autoNextStart > 0 && (Date.now() - autoNextStart) >= maxMinutes * 60000) {
      pauseForLimit(m, chrome.i18n.getMessage('pausedTimeLimit', [String(maxMinutes)]) || `Paused (${maxMinutes} min)`);
      return true;
    }
    if (advancing && maxVideos > 0 && autoNextCount >= maxVideos) {
      pauseForLimit(m, chrome.i18n.getMessage('pausedVideoLimit', [String(maxVideos)]) || `Paused (${maxVideos} videos)`);
      return true;
    }
    return false;
  };

  const shortsFor = (m) => {
    if (!settings || !settings.autoNext || !isActive() || m.tagName !== 'VIDEO') return null;
    if (!Number.isFinite(m.duration) || m.duration <= 1) return null;
    return SHORTS.find((s) => s.matches()) || null;
  };
  const goNext = (s, m) => {
    if (m.ended && movedOn.has(m)) return;
    if (!autoNextStart) autoNextStart = Date.now();
    const now = Date.now();
    if (now - lastNext < 2000) return;
    if (checkAutoNextLimit(m, true)) { if (m.ended) movedOn.add(m); remember(s, m); return; }
    lastNext = now;
    stuck = null;
    autoNextCount += 1;
    if (m.ended) movedOn.add(m);
    if (document.visibilityState === 'hidden') remember(s, m);
    s.next();
  };

  function handleShortsProgress(m) {
    const s = shortsFor(m);
    if (!s) return;
    if (!m.ended) {
      movedOn.delete(m);
      if (m.paused) { lastTime.set(m, { time: m.currentTime, src: m.currentSrc }); return; }
      // Only time spent playing counts: a longer break moves the start along.
      const now = Date.now();
      if (!autoNextStart) autoNextStart = now;
      else if (lastPlaying && now - lastPlaying > 5000) autoNextStart += now - lastPlaying;
      lastPlaying = now;
    }
    if (checkAutoNextLimit(m, false)) return;
    const last = lastTime.get(m);
    // YouTube plays every Short in the same element: a position in the previous one says nothing.
    const prev = last && last.src === m.currentSrc ? last.time : 0;
    const cur = m.currentTime;
    lastTime.set(m, { time: cur, src: m.currentSrc });
    if (s.stopLoop && m.loop) m.loop = false; // lets 'ended' fire even in background tabs
    if (m.ended) { goNext(s, m); return; }
    // A looping video jumps from its end back to the start: treat that as the end
    // (background tabs report the time once a second, so at 2× up to 2 s are missing on each side).
    if (prev >= m.duration - 2.5 && cur < 2.5 && cur < prev - 1.5) goNext(s, m);
  }

  function onEnded(e) {
    const m = e.target;
    const s = shortsFor(m);
    if (s) goNext(s, m);
  }

  function onTimeUpdate(e) {
    handleShortsProgress(e.target);
  }

  // Background tabs throttle timeupdate; poll at 500ms so ended/looping videos still advance.
  timers.push(setInterval(() => {
    if (!alive() || !settings || !settings.autoNext || !isActive()) return;
    if (!SHORTS.some((s) => s.matches())) return;
    for (const m of allMedia()) {
      if (m.tagName === 'VIDEO') handleShortsProgress(m);
    }
  }, 500));

  for (const evt of ['pointerdown', 'keydown']) {
    document.addEventListener(evt, (e) => {
      if (!e.isTrusted || !autoNextPausedByLimit) return;
      resetAutoNextSession();
      setTimeout(leaveStuck, 1000); // unless this click or key already led to another video or plays it again
    }, true);
  }

  // ---- Volume above 100% ----
  // A web page can't set a volume above 100%, so the sound goes through a Web Audio gain. This is
  // only set up once the user asks for more than 100% on a site, and only for media the page may
  // route through Web Audio (same origin, blob: streams, or loaded with CORS): other media would
  // turn silent. Chrome only lets audio start after the user has used the page, so until then the
  // page keeps its own volume.

  let audioCtx = null;
  const gains = new WeakMap(); // media -> GainNode
  let waitingForGesture = false;

  const canBoost = (m) => {
    if (!canChange(m)) return false;
    const src = m.currentSrc || m.src;
    if (!src || /^(blob|data|mediasource|mediastream):/.test(src)) return true;
    try {
      return new URL(src, location.href).origin === location.origin || m.crossOrigin !== null;
    } catch (_) {
      return false;
    }
  };

  function applyVolume(m) {
    const want = isActive() ? pageVolume : 1;
    const gain = gains.get(m);
    if (gain) { gain.gain.value = want; return; }
    if (want <= 1 || !canBoost(m)) return;
    const ua = navigator.userActivation;
    if (ua && !ua.hasBeenActive) { waitingForGesture = true; return; }
    try {
      audioCtx = audioCtx || new AudioContext();
      const source = audioCtx.createMediaElementSource(m);
      const g = audioCtx.createGain();
      g.gain.value = want;
      source.connect(g).connect(audioCtx.destination);
      gains.set(m, g);
      if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch (_) {
      // The page already routes this media through its own Web Audio graph.
    }
  }

  const applyVolumeAll = () => allMedia().forEach(applyVolume);
  for (const ev of ['pointerdown', 'keydown']) {
    window.addEventListener(ev, () => {
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
      if (waitingForGesture) { waitingForGesture = false; setTimeout(applyVolumeAll); }
    }, true);
  }

  let volumeSaveTimer = null;
  const changePageVolume = (volume) => {
    pageVolume = speedlineVolumeClamp(volume);
    applyVolumeAll();
    clearTimeout(volumeSaveTimer);
    volumeSaveTimer = setTimeout(() => {
      store({ volumes: speedlineVolumeUpdate(settings, SITE, pageVolume) });
    }, 400);
  };

  // ---- Time saved ----
  // While media plays faster than 1×, each second of it takes less than a second to watch. The
  // difference is added up here and sent to the background worker, which keeps the totals on
  // this computer (chrome.storage.local). Muted videos (autoplaying feeds) don't count.

  const statTime = new WeakMap();
  let unsentSaved = 0;

  function countSaved(e) {
    const m = e.target;
    const cur = m.currentTime;
    const prev = statTime.get(m);
    statTime.set(m, cur);
    if (prev === undefined || m.paused || m.muted || m.volume === 0 || !isActive()) return;
    const r = m.playbackRate;
    const d = cur - prev;
    if (r <= 1 || d <= 0 || d > r + 1) return; // slower, stopped, or a jump (seek)
    unsentSaved += d - d / r;
  }

  const sendSaved = () => {
    if (unsentSaved < 1 || !alive()) return;
    const seconds = unsentSaved;
    unsentSaved = 0;
    try { chrome.runtime.sendMessage({ type: 'saved', seconds }); } catch (_) { /* extension reloaded */ }
  };
  timers.push(setInterval(sendSaved, 15000));
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && sendSaved());
  window.addEventListener('pagehide', sendSaved);

  // ---- Facebook Reels: upload date ----
  // fb_dates.js (in the page's own world) passes { reelId: unixTime } pairs read from the data
  // Facebook already loaded. The date is shown on the reel that is on screen.

  const IS_FACEBOOK = IS_TOP && /(^|\.)facebook\.com$/.test(location.hostname);
  const reelDates = new Map();
  let dateHost = null;
  let dateBox = null;

  const formatDate = (time) => {
    const lang = UI_LANG;
    const date = new Date(time * 1000);
    const full = new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
    const sec = (time * 1000 - Date.now()) / 1000;
    const units = [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]];
    const [unit, size] = units.find(([, n]) => Math.abs(sec) >= n) || ['minute', 60];
    const ago = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(Math.round(sec / size), unit);
    return chrome.i18n.getMessage('postedOn', [full, ago]);
  };

  const showReelDate = () => {
    const id = (location.pathname.match(/^\/reel\/(\d+)/) || [])[1];
    const time = id && settings && settings.enabled && settings.fbDates ? reelDates.get(id) : undefined;
    const m = time ? mainMedia() : null;
    if (!time || !m || m.tagName !== 'VIDEO') {
      if (dateHost) dateHost.remove();
      return;
    }
    if (!dateHost) {
      dateHost = document.createElement('speedline-date');
      const shadow = dateHost.attachShadow({ mode: 'closed' });
      dateBox = document.createElement('div');
      const style = document.createElement('style');
      style.textContent = `div { position: fixed; z-index: 2147483646; pointer-events: none;
        transform: translate(-50%, -100%); padding: 4px 10px; border-radius: 999px; white-space: nowrap;
        background: rgba(20, 22, 28, .72); color: #fff; backdrop-filter: blur(8px);
        font: 500 12px/1.3 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; }`;
      shadow.append(style, dateBox);
    }
    const parent = document.fullscreenElement || document.documentElement;
    if (dateHost.parentNode !== parent) parent.appendChild(dateHost);
    const r = m.getBoundingClientRect();
    const text = formatDate(time);
    if (dateBox.textContent !== text) dateBox.textContent = text;
    // Just above the video, or inside its top edge when there is no room above.
    dateBox.style.left = `${r.left + r.width / 2}px`;
    dateBox.style.top = `${r.top >= 34 ? r.top - 6 : r.top + 32}px`;
  };

  if (IS_FACEBOOK) {
    document.addEventListener('speedline-fb-dates', (e) => {
      if (!alive()) return;
      try {
        const pairs = JSON.parse(e.detail);
        for (const id of Object.keys(pairs)) {
          if (/^\d+$/.test(id) && Number.isFinite(pairs[id])) reelDates.set(id, pairs[id]);
        }
        showReelDate();
      } catch (_) { /* not ours */ }
    });
    // Reels change without a page load, and the video moves as the page scrolls.
    timers.push(setInterval(() => document.visibilityState === 'visible' && alive() && showReelDate(), 400));
  }

  // ---- Settings ----

  const load = (initial) => speedlineLoad((s) => {
    const wasActive = isActive();
    const prevAutoNext = settings && settings.autoNext;
    const prevMaxV = settings && settings.autoNextMaxVideos;
    const prevMaxM = settings && settings.autoNextMaxMinutes;
    settings = s;
    if (!initial && (prevAutoNext !== s.autoNext || prevMaxV !== s.autoNextMaxVideos || prevMaxM !== s.autoNextMaxMinutes)) {
      resetAutoNextSession();
    }
    pageSpeed = speedlineSpeedFor(s, SITE);
    pageVolume = speedlineVolumeFor(s, SITE);
    if (isActive()) {
      // A new page speed applies to every media element, also ones changed in the site's menu.
      for (const m of allMedia()) { track(m); setRate(m, pageSpeed); }
    } else if (wasActive && !initial) {
      restoreAll();
    }
    applyVolumeAll();
    report();
  });

  chrome.storage.onChanged.addListener((_, area) => area === 'sync' && load(false));

  // The popup asks whether this page has Speedline (pages opened before Speedline was installed
  // or reloaded don't, until they are reloaded).
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (IS_TOP && msg && msg.type === 'ping') sendResponse({ speed: isActive() ? pageSpeed : null });
  });
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && report());
  load(true);
})();
