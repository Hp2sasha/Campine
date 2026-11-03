/* =========================================================
   باغ نارنج — تم روز/شب و نصب اپ
   ========================================================= */
(function () {
  'use strict';

  var root = document.documentElement;
  var KEY = 'naranj-theme';
  var media = window.matchMedia('(prefers-color-scheme: dark)');

  function apply(theme, persist) {
    if (theme === 'dark') root.setAttribute('data-theme', 'dark');
    else root.removeAttribute('data-theme');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#14100c' : '#fbf3e6');
    document.querySelectorAll('.theme-toggle').forEach(function (b) {
      b.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
    });
    if (persist) {
      try { localStorage.setItem(KEY, theme); } catch (e) {}
    }
  }

  function current() {
    return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function toggle() {
    apply(current() === 'dark' ? 'light' : 'dark', true);
  }

  document.querySelectorAll('.theme-toggle, [data-theme-toggle]').forEach(function (b) {
    b.addEventListener('click', toggle);
  });

  // اگر کاربر انتخاب دستی نکرده، تغییر تنظیم سیستم را دنبال کن
  var onSystem = function (e) {
    var saved = null;
    try { saved = localStorage.getItem(KEY); } catch (err) {}
    if (!saved) apply(e.matches ? 'dark' : 'light', false);
  };
  if (media.addEventListener) media.addEventListener('change', onSystem);
  else if (media.addListener) media.addListener(onSystem);

  apply(current(), false);

  /* ---------- نصب اپ (PWA) ---------- */
  var deferred = null;
  var DISMISS = 'naranj-install-dismissed';
  var bar = null;

  function buildBar() {
    if (bar) return bar;
    bar = document.createElement('div');
    bar.className = 'install-bar';
    bar.setAttribute('role', 'dialog');
    bar.setAttribute('aria-label', 'نصب اپلیکیشن باغ نارنج');
    bar.innerHTML =
      '<span class="install-bar__icon"><img src="assets/img/apple-touch-icon.png" alt="" width="42" height="42"></span>' +
      '<span class="install-bar__text"><b>باغ نارنج را روی گوشی نصب کنید</b><span>منو، تصاویر و صفحهٔ رزرو؛ سریع و آفلاین.</span></span>' +
      '<button type="button" data-install>نصب</button>' +
      '<button type="button" data-install-close aria-label="بستن">✕</button>';
    document.body.appendChild(bar);
    bar.querySelector('[data-install-close]').addEventListener('click', function () {
      bar.classList.remove('is-visible');
      try { sessionStorage.setItem(DISMISS, '1'); } catch (e) {}
    });
    bar.querySelector('[data-install]').addEventListener('click', function () {
      if (!deferred) {
        bar.classList.remove('is-visible');
        return;
      }
      deferred.prompt();
      deferred.userChoice.then(function () {
        deferred = null;
        bar.classList.remove('is-visible');
      });
    });
    return bar;
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    var dismissed = false;
    try { dismissed = sessionStorage.getItem(DISMISS) === '1'; } catch (err) {}
    if (!dismissed) window.setTimeout(function () { buildBar().classList.add('is-visible'); }, 1800);
  });

  window.addEventListener('appinstalled', function () {
    if (bar) bar.classList.remove('is-visible');
    deferred = null;
  });

  /* ---------- Service Worker ---------- */
  if ('serviceWorker' in navigator && navigator.serviceWorker && location.protocol.indexOf('http') === 0) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* بی‌صدا */ });
    });
  }
})();
