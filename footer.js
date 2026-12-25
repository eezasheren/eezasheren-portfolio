/* Shared footer and theme switch for every page except the home page (which has the same footer written into it).
   Styles live in site.css. */
(function () {
  var mount = document.getElementById('site-footer');
  if (mount) {
    mount.outerHTML =
      '<footer class="site-foot" id="contact">' +
        '<div class="foot-top">' +
          '<div>' +
            '<p class="foot-title">You cannot understand good design if you do not understand people.</p>' +
            '<a href="mailto:eezasheren@gmail.com" class="foot-talk">Let\'s talk <svg class="ds-icon" aria-hidden="true"><use href="icons.svg#arrow-up-right"/></svg></a>' +
          '</div>' +
          '<div class="foot-links" role="navigation" aria-label="Footer">' +
            '<div class="foot-col"><p class="foot-col-label">Navigate</p><ul>' +
              '<li><a href="index.html#work">Work</a></li>' +
              '<li><a href="about.html">About</a></li>' +
              '<li><a href="index.html#method">Experience</a></li>' +
              '<li><a href="index.html#blog">Blog</a></li>' +
            '</ul></div>' +
            '<div class="foot-col"><p class="foot-col-label">Connect</p><ul>' +
              '<li><a href="https://www.linkedin.com/in/eeza" target="_blank" rel="noopener">LinkedIn</a></li>' +
              '<li><a href="mailto:eezasheren@gmail.com">Email</a></li>' +
              '<li><a href="https://eezasheren.substack.com" target="_blank" rel="noopener">Substack</a></li>' +
            '</ul></div>' +
          '</div>' +
        '</div>' +
        '<div class="foot-bottom">' +
          '<p>© 2026 Eeza Sheren · Based in Singapore · Open to opportunities</p>' +
          '<a href="#" class="foot-up">Back to top <svg class="ds-icon" aria-hidden="true"><use href="icons.svg#arrow-up"/></svg></a>' +
        '</div>' +
      '</footer>';
  }

  // Top bar contrast: when the page behind the bar is dark (a dark hero, a dark page), switch the bar to light text.
  var nav = document.querySelector('.site-nav');
  if (nav) {
    var lum = function (c) { var m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; var p = m[1].split(/[, \/]+/).map(parseFloat); if (p.length > 3 && p[3] < 0.5) return null; return (0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]) / 255; };
    var behind = function (x, y) {
      var els = document.elementsFromPoint(x, y);
      for (var i = 0; i < els.length; i++) {
        var el = els[i]; if (el.closest('.site-nav, .mobile-menu, #cursor-dot')) continue;
        var cs = getComputedStyle(el), g = cs.backgroundImage, l = null;
        if (g && g.indexOf('gradient') > -1) { var cols = g.match(/rgba?\([^)]+\)/g) || []; for (var k = 0; k < cols.length && l === null; k++) l = lum(cols[k]); }
        if (l === null) l = lum(cs.backgroundColor);
        if (l !== null) return l;
      }
      return 1;
    };
    var queued = false, check = function () {
      queued = false;
      var y = nav.offsetHeight / 2, w = window.innerWidth;
      var dark = (behind(Math.min(90, w * 0.2), y) + behind(w / 2, y)) / 2 < 0.4;
      nav.classList.toggle('over-dark', dark);
      nav.classList.toggle('is-scrolled', window.scrollY > 12);
    };
    var ask = function () { if (!queued) { queued = true; requestAnimationFrame(check); } };
    window.addEventListener('scroll', ask, { passive: true }); window.addEventListener('resize', ask);
    new MutationObserver(ask).observe(root_(), { attributes: true, attributeFilter: ['data-theme'] });
    check(); setTimeout(check, 600);
  }
  function root_() { return document.documentElement; }

  // Dark mode switch (only on pages that have the button)
  var root = document.documentElement, btns = document.querySelectorAll('[data-theme-toggle]');
  function sync() {
    var dark = root.getAttribute('data-theme') === 'dark';
    btns.forEach(function (b) {
      b.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    });
  }
  btns.forEach(function (b) { b.addEventListener('click', function () {
    var dark = root.getAttribute('data-theme') !== 'dark';
    if (dark) root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme');
    try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch (e) {}
    sync();
  }); });
  sync();
})();
