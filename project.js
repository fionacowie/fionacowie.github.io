/* Project pages (shared template): grain on the band, section strip (highlight + progress), lazy looping videos,
   speaker button. The back arrow comes from styles.css / script.js. */
(function () {
  var root = document.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasIO = 'IntersectionObserver' in window;

  /* ---- grain tile for the gradient band: seeded, one grain per screen pixel (the Play bands' recipe) ---- */
  try {
    var c = document.createElement('canvas'); c.width = c.height = 160;
    var x = c.getContext('2d'), d = x.createImageData(160, 160), s = 1234567;
    for (var i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; var v = s % 256; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0);
    root.style.setProperty('--pj-grain', 'url(' + c.toDataURL() + ')');
    root.style.setProperty('--pj-grain-size', (160 / (window.devicePixelRatio || 1)) + 'px');
  } catch (e) {}

  /* ---- section strip: highlight the section in view, coral progress line, links scroll under the strip ---- */
  var strip = document.querySelector('.pj-strip');
  if (strip) {
    var list = strip.querySelector('ol');
    var links = [].slice.call(strip.querySelectorAll('a'));
    var secs = links.map(function (l) { return document.getElementById(l.getAttribute('href').slice(1)); }).filter(Boolean);
    function setActive(id) {
      links.forEach(function (l) {
        var on = l.getAttribute('href') === '#' + id;
        l.classList.toggle('is-active', on);
        if (on) {
          l.setAttribute('aria-current', 'true');
          /* keep the active tab in view in the strip (phones), without moving the page */
          var lr = l.getBoundingClientRect(), rr = list.getBoundingClientRect();
          if (lr.left < rr.left || lr.right > rr.right) list.scrollLeft += lr.left - rr.left - 8;
        } else l.removeAttribute('aria-current');
      });
    }
    /* a section is active once its label has scrolled into the top quarter of the screen below the menu
       (the label, not the section's top, which has a lot of space above the label) */
    var labels = secs.map(function (s) { return s.querySelector('.pj-kicker') || s; });
    var current = null;
    function active() {
      var line = strip.getBoundingClientRect().bottom + (innerHeight - strip.offsetHeight) * .25;
      var id = null;
      labels.forEach(function (l, i) { if (l.getBoundingClientRect().top <= line) id = secs[i].id; });
      if ((innerHeight + window.scrollY) >= document.documentElement.scrollHeight - 2) id = secs[secs.length - 1].id;   /* page end */
      if (id !== current) { current = id; setActive(id); }
    }
    var ticking = false;
    function progress() {
      ticking = false;
      active();
      var y = window.scrollY, first = secs[0], last = secs[secs.length - 1];
      var a = first.getBoundingClientRect().top + y - innerHeight * .3;
      var b = last.getBoundingClientRect().bottom + y - innerHeight;
      strip.style.setProperty('--p', Math.min(1, Math.max(0, (y - a) / Math.max(1, b - a))).toFixed(4));
    }
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(progress); } }, { passive: true });
    window.addEventListener('resize', function () { if (!ticking) { ticking = true; requestAnimationFrame(progress); } });
    progress();
    /* capture phase, so script.js's general anchor scrolling (which allows for the home page's bar) doesn't also run */
    document.addEventListener('click', function (e) {
      var l = e.target.closest && e.target.closest('.pj-strip a'); if (!l) return;
      var t = document.getElementById(l.getAttribute('href').slice(1)); if (!t) return;
      e.preventDefault(); e.stopPropagation();
      t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
      if (history.replaceState) history.replaceState(null, '', '#' + t.id);
    }, true);
  }

  /* ---- videos: nothing downloads until a video is about a screen away (preload="none");
          it plays while on screen and pauses when it scrolls away or the tab is hidden.
          Reduced motion: no autoplay, controls instead. ---- */
  var vids = [].slice.call(document.querySelectorAll('video.pj-video'));
  var visible = new Set();
  vids.forEach(function (v) {
    v.muted = true;                                   /* needed for autoplay on phones */
    if (reduce) { v.controls = true; v.removeAttribute('loop'); }
    if (v.hasAttribute('data-sound')) addSound(v);
  });
  /* nothing starts the moment the page appears: videos wait until it has settled (~0.7 s) */
  var settled = false;
  setTimeout(function () { settled = true; if (!document.hidden) visible.forEach(play); }, 700);
  function play(v) {
    if (!settled || v.dataset.userPaused) return;       /* a video someone paused stays paused */
    var p = v.play(); if (p && p.catch) p.catch(function () {});
  }
  if (!reduce) {
    if (hasIO) {
      var near = new IntersectionObserver(function (es) {
        es.forEach(function (en) {
          if (!en.isIntersecting) return;
          en.target.preload = 'auto';                 /* start fetching a screen ahead */
          near.unobserve(en.target);
        });
      }, { rootMargin: '100% 0px' });
      var seen = new IntersectionObserver(function (es) {
        es.forEach(function (en) {
          var v = en.target;
          if (en.isIntersecting) { visible.add(v); if (!document.hidden) play(v); }
          else { visible.delete(v); v.pause(); }
        });
      }, { threshold: .15 });
      vids.forEach(function (v) { near.observe(v); seen.observe(v); });
    } else vids.forEach(function (v) { v.preload = 'auto'; visible.add(v); });
    document.addEventListener('visibilitychange', function () {
      visible.forEach(function (v) { if (document.hidden) v.pause(); else play(v); });
    });
  }

  /* ---- pause button on each video (not with reduced motion: the videos already show their own controls) ---- */
  var PAUSE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="pj-i-pause" d="M8 5.5h3v13H8zM13 5.5h3v13h-3z" fill="currentColor"/><path class="pj-i-play" d="M8 5l11 7-11 7z" fill="currentColor"/></svg>';
  if (!reduce) {
    vids.forEach(function (v) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'pj-pause'; b.innerHTML = PAUSE_ICON;
      function label() { var off = !!v.dataset.userPaused; b.setAttribute('aria-label', off ? 'Play video' : 'Pause video'); b.classList.toggle('is-paused', off); }
      function toggle() {
        if (v.dataset.userPaused) { delete v.dataset.userPaused; if (visible.has(v)) play(v); }
        else { v.dataset.userPaused = '1'; v.pause(); }
        label();
      }
      b.addEventListener('click', toggle);
      label();
      v.parentNode.appendChild(b);
      /* clicking or tapping the video itself does the same (on phones, a touch that moves to scroll never counts as a tap) */
      v.parentNode.classList.add('is-pausable');
      v.parentNode.addEventListener('click', function (e) { if (!e.target.closest('button')) toggle(); });   /* not the pause or speaker buttons */
    });
  }

  /* ---- speaker button (for a video with data-sound): the loop stays muted until pressed; one at a time ---- */
  function addSound(v) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'pj-sound';
    b.setAttribute('aria-label', 'Turn sound on'); b.setAttribute('aria-pressed', 'false');
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path class="pj-sound__on" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/><path class="pj-sound__off" d="M16 9l6 6M22 9l-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/></svg>';
    b.addEventListener('click', function () {
      var on = v.muted;
      document.querySelectorAll('.pj-sound[aria-pressed="true"]').forEach(function (o) { if (o !== b) o.click(); });
      v.muted = !on; b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on');
      if (on) {
        v.currentTime = 0;
        var pb = v.parentNode.querySelector('.pj-pause');
        if (v.dataset.userPaused && pb) pb.click(); else play(v);   /* sound on also resumes a paused video */
      }
    });
    v.parentNode.appendChild(b);
  }
})();
