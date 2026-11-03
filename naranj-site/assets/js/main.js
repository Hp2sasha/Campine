/* =========================================================
   باغ نارنج — اسکریپت مشترک
   بدون وابستگی — ES2020
   ========================================================= */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  /* ---------- ۲. هدر چسبان ---------- */
  var header = $('.site-header');
  var lastScroll = 0;
  var onScrollHeader = function () {
    if (!header) return;
    var y = window.scrollY;
    header.classList.toggle('is-stuck', y > 12);
    lastScroll = y;
  };
  onScrollHeader();
  window.addEventListener('scroll', onScrollHeader, { passive: true });

  /* ---------- ۳. منوی موبایل ---------- */
  var toggle = $('.nav-toggle');
  var mobileNav = $('#mobile-nav');
  var closeNav = function () {
    if (!mobileNav || !toggle) return;
    mobileNav.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('nav-open');
  };
  if (toggle && mobileNav) {
    toggle.addEventListener('click', function () {
      var open = toggle.getAttribute('aria-expanded') === 'true';
      if (open) {
        closeNav();
      } else {
        mobileNav.classList.add('is-open');
        toggle.setAttribute('aria-expanded', 'true');
        document.body.classList.add('nav-open');
        var first = mobileNav.querySelector('a, button');
        if (first) first.focus({ preventScroll: true });
      }
    });
    $$('a', mobileNav).forEach(function (a) {
      a.addEventListener('click', closeNav);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeNav();
    });
    mobileNav.addEventListener('click', function (e) {
      if (e.target === mobileNav) closeNav();
    });
  }

  /* ---------- ۴. انیمیشن ورود ---------- */
  var revealEls = $$('[data-reveal]');
  if (revealEls.length) {
    if (reduceMotion || !('IntersectionObserver' in window)) {
      revealEls.forEach(function (el) { el.classList.add('is-in'); });
    } else {
      var io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-in');
              io.unobserve(entry.target);
            }
          });
        },
        { rootMargin: '0px 0px -8% 0px', threshold: 0.12 }
      );
      revealEls.forEach(function (el) { io.observe(el); });
    }
  }

  /* ---------- ۵. پارالاکس ملایم هیرو + بازگشت به بالا ---------- */
  var heroImg = $('.hero__media img');
  var toTop = $('.to-top');
  var ticking = false;
  var onScrollRaf = function () {
    var y = window.scrollY;
    if (heroImg && !reduceMotion && y < window.innerHeight * 1.2) {
      heroImg.style.transform = 'scale(1.04) translate3d(0,' + y * 0.16 + 'px,0)';
    }
    if (toTop) toTop.classList.toggle('is-visible', y > 700);
    ticking = false;
  };
  window.addEventListener(
    'scroll',
    function () {
      if (!ticking) {
        window.requestAnimationFrame(onScrollRaf);
        ticking = true;
      }
    },
    { passive: true }
  );
  onScrollRaf();
  if (toTop) {
    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    });
  }

  /* ---------- ۶. شمارنده آمار ---------- */
  var counters = $$('[data-count]');
  if (counters.length && 'IntersectionObserver' in window) {
    var toFa = function (n) { return String(n).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[+d]; }); };
    var animate = function (el) {
      var target = parseFloat(el.getAttribute('data-count'));
      var suffix = el.getAttribute('data-suffix') || '';
      if (reduceMotion) { el.textContent = toFa(target) + suffix; return; }
      var start = performance.now();
      var dur = 1500;
      var step = function (now) {
        var p = Math.min((now - start) / dur, 1);
        var eased = 1 - Math.pow(1 - p, 3);
        el.textContent = toFa(Math.round(target * eased)) + suffix;
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    var cio = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) { animate(e.target); cio.unobserve(e.target); }
        });
      },
      { threshold: 0.6 }
    );
    counters.forEach(function (c) { cio.observe(c); });
  }

  /* ---------- ۷. تب‌های منو ---------- */
  var tabs = $$('.tabs button');
  if (tabs.length) {
    var groups = $$('.menu-group');
    var select = function (id, focus) {
      tabs.forEach(function (t) {
        var on = t.getAttribute('data-target') === id;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        if (on && focus) t.focus();
      });
      groups.forEach(function (g) {
        g.hidden = g.id !== id;
      });
    };
    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(tab.getAttribute('data-target')); });
      tab.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        // RTL: فلش چپ => بعدی
        var dir = e.key === 'ArrowLeft' ? 1 : -1;
        var next = (i + dir + tabs.length) % tabs.length;
        select(tabs[next].getAttribute('data-target'), true);
      });
    });
    // اگر آدرس شامل # بود، همان تب باز شود
    if (location.hash) {
      var match = tabs.filter(function (t) { return '#' + t.getAttribute('data-target') === location.hash; })[0];
      if (match) select(match.getAttribute('data-target'));
    }
  }

  /* ---------- ۸. فیلتر گالری ---------- */
  var filterBtns = $$('.gallery-filters button');
  if (filterBtns.length) {
    var items = $$('.gallery__item');
    filterBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var f = btn.getAttribute('data-filter');
        filterBtns.forEach(function (b) {
          b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
        });
        items.forEach(function (item) {
          var match = f === 'all' || item.getAttribute('data-cat') === f;
          item.hidden = !match;
        });
      });
    });
  }

  /* ---------- ۹. لایت‌باکس گالری ---------- */
  var lb = $('#lightbox');
  var lbImg = lb ? $('img', lb) : null;
  var lbCap = lb ? $('.lightbox__cap', lb) : null;
  var lbItems = [];
  var lbIndex = 0;
  var openLb = function (i) {
    if (!lb || !lbItems.length) return;
    lbIndex = (i + lbItems.length) % lbItems.length;
    var item = lbItems[lbIndex];
    var img = $('img', item);
    var cap = $('figcaption', item);
    lbImg.src = img.getAttribute('data-full') || img.src;
    lbImg.alt = img.alt || '';
    lbCap.textContent = cap ? cap.textContent : img.alt || '';
    lb.classList.add('is-open');
    lb.setAttribute('aria-hidden', 'false');
    document.body.classList.add('nav-open');
  };
  var closeLb = function () {
    if (!lb) return;
    lb.classList.remove('is-open');
    lb.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('nav-open');
  };
  if (lb) {
    lbItems = $$('.gallery__item').filter(function (el) { return !el.hidden; });
    $$('.gallery__item').forEach(function (item) {
      var open = function () {
        lbItems = $$('.gallery__item').filter(function (el) { return !el.hidden; });
        openLb(lbItems.indexOf(item));
      };
      item.addEventListener('click', open);
      item.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      });
    });
    $$('[data-lb-close]', lb).forEach(function (b) { b.addEventListener('click', closeLb); });
    var prev = $('[data-lb-prev]', lb);
    var next = $('[data-lb-next]', lb);
    if (prev) prev.addEventListener('click', function () { openLb(lbIndex + 1); });
    if (next) next.addEventListener('click', function () { openLb(lbIndex - 1); });
    lb.addEventListener('click', function (e) {
      if (e.target === lb) closeLb();
    });
    document.addEventListener('keydown', function (e) {
      if (!lb.classList.contains('is-open')) return;
      if (e.key === 'Escape') closeLb();
      if (e.key === 'ArrowRight') openLb(lbIndex - 1);
      if (e.key === 'ArrowLeft') openLb(lbIndex + 1);
    });
    // کشیدن انگشت روی موبایل
    var touchX = null;
    lb.addEventListener('touchstart', function (e) { touchX = e.changedTouches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', function (e) {
      if (touchX === null) return;
      var dx = e.changedTouches[0].clientX - touchX;
      if (Math.abs(dx) > 50) openLb(lbIndex + (dx > 0 ? 1 : -1));
      touchX = null;
    }, { passive: true });
  }

  /* ---------- ۱۰. اسلایدر نظرات ---------- */
  var quotes = $$('.quote-main[data-quotes]');
  if (quotes.length) {
    var data = JSON.parse(quotes[0].getAttribute('data-quotes'));
    var qText = $('.quote-main__text', quotes[0]);
    var qName = $('.quote-main__name', quotes[0]);
    var qRole = $('.quote-main__role', quotes[0]);
    var qAvatar = $('.avatar', quotes[0]);
    var qi = 0;
    var renderQuote = function (i) {
      qi = (i + data.length) % data.length;
      var q = data[qi];
      qText.style.opacity = 0;
      window.setTimeout(function () {
        qText.textContent = q.text;
        qName.textContent = q.name;
        qRole.textContent = q.role;
        qAvatar.textContent = q.name.trim().charAt(0);
        qText.style.opacity = 1;
      }, reduceMotion ? 0 : 180);
    };
    var qPrev = $('[data-q-prev]');
    var qNext = $('[data-q-next]');
    if (qPrev) qPrev.addEventListener('click', function () { renderQuote(qi - 1); });
    if (qNext) qNext.addEventListener('click', function () { renderQuote(qi + 1); });
    var auto = window.setInterval(function () { renderQuote(qi + 1); }, 9000);
    [qPrev, qNext].forEach(function (b) {
      if (b) b.addEventListener('click', function () {
        window.clearInterval(auto);
      });
    });
  }

  /* ---------- ۱۱. فرم رزرو میز ---------- */
  var form = $('#reserve-form');
  if (form) {
    // کمینه تاریخ = امروز (میلادی در input date)
    var dateInput = $('#date', form);
    if (dateInput) {
      var today = new Date();
      var iso = today.toISOString().slice(0, 10);
      dateInput.min = iso;
    }
    var phoneInput = $('#phone', form);
    if (phoneInput) {
      phoneInput.addEventListener('input', function () {
        var v = phoneInput.value.replace(/[۰-۹]/g, function (d) {
          return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
        }).replace(/\D/g, '').slice(0, 11);
        phoneInput.value = v;
      });
    }
    var setError = function (field, msg) {
      var err = $('.error', field);
      if (err) err.textContent = msg || '';
    };
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var ok = true;
      var fields = $$('.field', form);
      fields.forEach(function (f) { setError(f, ''); });

      var name = $('#name', form);
      if (name && name.value.trim().length < 3) {
        setError(name.closest('.field'), 'نام و نام خانوادگی را کامل بنویسید.');
        ok = false;
      }
      if (phoneInput && !/^09\d{9}$/.test(phoneInput.value)) {
        setError(phoneInput.closest('.field'), 'شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود.');
        ok = false;
      }
      var people = $('#people', form);
      if (people && !people.value) {
        setError(people.closest('.field'), 'تعداد نفرات را انتخاب کنید.');
        ok = false;
      }
      var d = $('#date', form);
      if (d && !d.value) {
        setError(d.closest('.field'), 'تاریخ مورد نظر را انتخاب کنید.');
        ok = false;
      }
      if (!ok) {
        var firstErr = $('.field .error', form);
        $$('.field', form).some(function (f) {
          if ($('.error', f).textContent) { firstErr = f; return true; }
          return false;
        });
        var input = firstErr.querySelector('input, select, textarea');
        if (input) input.focus();
        return;
      }

      var btn = $('button[type=submit]', form);
      var label = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = 'در حال ارسال…';
      // این نسخه دمو است: بدون بک‌اند، پیام موفقیت نمایش داده می‌شود.
      window.setTimeout(function () {
        var box = $('#form-success', form);
        if (box) {
          box.classList.add('is-visible');
          box.setAttribute('role', 'status');
          box.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
        }
        form.reset();
        btn.disabled = false;
        btn.innerHTML = label;
      }, 900);
    });
  }

  /* ---------- ۱۲. خبرنامه فوتر ---------- */
  var news = $('#newsletter');
  if (news) {
    news.addEventListener('submit', function (e) {
      e.preventDefault();
      var input = $('input', news);
      var msg = $('#news-msg');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.value.trim())) {
        if (msg) { msg.textContent = 'ایمیل معتبر نیست.'; msg.style.color = '#f0a58c'; }
        input.focus();
        return;
      }
      if (msg) { msg.textContent = 'ثبت شد؛ اولین خبرها را برایتان می‌فرستیم.'; msg.style.color = '#9ed4b0'; }
      news.reset();
    });
  }
})();
