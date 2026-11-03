/* =========================================================
   باغ نارنج — لایهٔ تعاملی تازه
   اسکرول نرم · هیروی متحرک · کامپوننت‌های تعاملی · دانلود
   ========================================================= */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var toFa = function (n) { return String(n).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[+d]; }); };

  /* =========================================================
     ۱. اسکرول نرم با Lenis
     ========================================================= */
  var lenis = null;
  var canSmooth = !reduceMotion && typeof window.Lenis === 'function' && 'ResizeObserver' in window;
  if (canSmooth) {
    try {
      lenis = new window.Lenis({
        duration: 1.15,
        easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); },
        smoothWheel: true,
        wheelMultiplier: 1,
        touchMultiplier: 1.6,
        lerp: 0.1
      });
      var raf = function (time) {
        lenis.raf(time);
        window.requestAnimationFrame(raf);
      };
      window.requestAnimationFrame(raf);
      document.documentElement.classList.add('lenis', 'lenis-smooth');

      // وقتی منو/لایت‌باکس باز است اسکرول را متوقف کن
      var syncLock = function () {
        var locked = document.body.classList.contains('nav-open') ||
          (function () { var lb = document.getElementById('lightbox'); return lb && lb.classList.contains('is-open'); })();
        if (locked) lenis.stop(); else lenis.start();
      };
      new MutationObserver(syncLock).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    } catch (err) {
      lenis = null;
      document.documentElement.classList.remove('lenis', 'lenis-smooth');
    }
  }

  // لینک‌های داخلی: با Lenis اگر بود، وگرنه اسکرول نرم مرورگر
  $$('a[href^="#"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var id = a.getAttribute('href');
      if (!id || id === '#') return;
      var target = document.getElementById(id.slice(1));
      if (!target) return;
      e.preventDefault();
      if (lenis) lenis.scrollTo(target, { offset: -84, duration: 1.2 });
      else target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      if (history.replaceState) history.replaceState(null, '', id);
    });
  });

  // اگر آدرس با # باز شد، بعد از لود به همان نقطه برو
  if (location.hash) {
    var hashTarget = document.getElementById(location.hash.slice(1));
    if (hashTarget) {
      window.setTimeout(function () {
        if (lenis) lenis.scrollTo(hashTarget, { offset: -84, immediate: true });
        else hashTarget.scrollIntoView({ behavior: 'auto', block: 'start' });
      }, 60);
    }
  }

  window.__naranjScrollTo = function (el) {
    if (!el) return;
    if (lenis) lenis.scrollTo(el, { offset: -84, duration: 1.1 });
    else el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  };

  var toTopBtn = document.querySelector('.to-top');
  if (toTopBtn) {
    toTopBtn.addEventListener('click', function () {
      if (lenis) lenis.scrollTo(0, { duration: 1.3 });
    });
  }

  /* =========================================================
     ۲. نوار پیشرفت اسکرول
     ========================================================= */
  var progress = $('.scroll-progress');
  if (progress) {
    var updateProgress = function () {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      var p = h > 0 ? Math.min(1, window.scrollY / h) : 0;
      progress.style.transform = 'scaleX(' + p + ')';
      progress.classList.toggle('is-active', window.scrollY > 40);
    };
    updateProgress();
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress);
  }

  /* =========================================================
     ۳. تیتر متحرک (کلمه‌به‌کلمه)
     ========================================================= */
  $$('[data-kinetic]').forEach(function (el) {
    if (reduceMotion) return;
    var walk = function (node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 3) {
          var words = child.textContent.split(/(\s+)/);
          var frag = document.createDocumentFragment();
          words.forEach(function (w) {
            if (!w.trim()) { frag.appendChild(document.createTextNode(w)); return; }
            var s = document.createElement('span');
            s.textContent = w;
            frag.appendChild(s);
          });
          node.replaceChild(frag, child);
        } else if (child.nodeType === 1 && !child.hasAttribute('data-no-kinetic')) {
          walk(child);
        }
      });
    };
    walk(el);
    $$('span', el).forEach(function (s, i) { s.style.setProperty('--i', i); });
  });

  /* =========================================================
     ۴. نورافکن + تیلت سه‌بعدی کارت‌ها
     ========================================================= */
  if (!reduceMotion && window.matchMedia('(hover: hover)').matches) {
    $$('.spotlight').forEach(function (card) {
      card.addEventListener('pointermove', function (e) {
        var r = card.getBoundingClientRect();
        card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        card.style.setProperty('--my', (e.clientY - r.top) + 'px');
      });
    });
    $$('.tilt').forEach(function (card) {
      var max = parseFloat(card.getAttribute('data-tilt-max') || '7');
      card.addEventListener('pointermove', function (e) {
        var r = card.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5;
        var py = (e.clientY - r.top) / r.height - 0.5;
        card.classList.add('is-tilting');
        card.style.setProperty('--ry', (px * max * 2).toFixed(2) + 'deg');
        card.style.setProperty('--rx', (-py * max * 2).toFixed(2) + 'deg');
      });
      card.addEventListener('pointerleave', function () {
        card.classList.remove('is-tilting');
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      });
    });
  }

  /* =========================================================
     ۵. توست‌ها
     ========================================================= */
  var toastWrap = $('.toast-wrap');
  if (!toastWrap) {
    toastWrap = document.createElement('div');
    toastWrap.className = 'toast-wrap';
    toastWrap.setAttribute('role', 'status');
    toastWrap.setAttribute('aria-live', 'polite');
    document.body.appendChild(toastWrap);
  }
  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.6 2.6L16.5 9"/></svg>';
  window.naranjToast = function (msg) {
    var t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = ICON + '<span></span>';
    $('span', t).textContent = msg;
    toastWrap.appendChild(t);
    window.setTimeout(function () {
      t.classList.add('is-out');
      window.setTimeout(function () { t.remove(); }, 380);
    }, 4200);
  };

  $$('[data-toast]').forEach(function (b) {
    b.addEventListener('click', function () { window.naranjToast(b.getAttribute('data-toast')); });
  });
  $$('[data-request-cv]').forEach(function (b) {
    b.addEventListener('click', function () {
      window.naranjToast('درخواست نسخهٔ کامل رزومهٔ ' + b.getAttribute('data-request-cv') + ' ثبت شد. (نمایشی)');
    });
  });

  /* =========================================================
     ۶. ویجت رزرو: روزها، ساعت‌ها، مهمان‌ها
     ========================================================= */
  $$('.booker').forEach(function (booker) {
    var state = { day: null, slot: null, guests: 2 };
    // ۱۰ روز آینده
    var days = $$('.day', booker);
    var slots = $$('.slot', booker);
    var out = $('output', booker);
    var summary = $('.booker__result', booker);
    var CTA = $('[data-booker-cta]', booker);

    var render = function () {
      if (out) out.textContent = toFa(state.guests) + ' نفر';
      var minus = $('[data-guests="-"]', booker);
      var plus = $('[data-guests="+"]', booker);
      if (minus) minus.disabled = state.guests <= 1;
      if (plus) plus.disabled = state.guests >= 12;

      var ready = state.day && state.slot;
      if (summary) {
        summary.classList.toggle('is-empty', !ready);
        summary.innerHTML = ready
          ? '<span>رزرو شما:</span> <strong>' + state.day.getAttribute('data-fa') + '</strong> · ' +
            '<strong>' + state.slot.getAttribute('data-time') + '</strong> · ' + toFa(state.guests) + ' نفر'
          : '<span>روز و ساعت را انتخاب کنید تا خلاصهٔ رزرو را ببینید.</span>';
      }
      if (CTA) CTA.disabled = !ready;
    };

    days.forEach(function (d) {
      d.addEventListener('click', function () {
        days.forEach(function (x) { x.setAttribute('aria-pressed', 'false'); });
        d.setAttribute('aria-pressed', 'true');
        state.day = d;
        // ساعت‌های پرشده برای هر روز متفاوت باشد
        var busy = (d.getAttribute('data-busy') || '').split(',');
        slots.forEach(function (s) {
          var isBusy = busy.indexOf(s.getAttribute('data-time')) > -1;
          s.disabled = isBusy;
          if (isBusy && s.getAttribute('aria-pressed') === 'true') {
            s.setAttribute('aria-pressed', 'false');
            state.slot = null;
          }
          s.setAttribute('title', isBusy ? 'این ساعت پر است' : '');
        });
        render();
      });
    });

    slots.forEach(function (s) {
      s.addEventListener('click', function () {
        if (s.disabled) return;
        slots.forEach(function (x) { x.setAttribute('aria-pressed', 'false'); });
        s.setAttribute('aria-pressed', 'true');
        state.slot = s;
        render();
      });
    });

    $$('[data-guests]', booker).forEach(function (b) {
      b.addEventListener('click', function () {
        var step = b.getAttribute('data-guests') === '+' ? 1 : -1;
        state.guests = Math.min(12, Math.max(1, state.guests + step));
        render();
      });
    });

    if (CTA) {
      CTA.addEventListener('click', function () {
        if (!state.day || !state.slot) return;
        window.naranjToast('میز برای ' + state.day.getAttribute('data-fa') + ' ساعت ' +
          state.slot.getAttribute('data-time') + ' برای ' + toFa(state.guests) +
          ' نفر نگه داشته شد. (نسخهٔ نمایشی)');
      });
    }

    // انتخاب پیش‌فرض: اولین روز آزاد و اولین ساعت آزاد
    var firstFree = days.filter(function (d) { return !d.disabled; })[0];
    if (firstFree) firstFree.click();
    var firstSlot = slots.filter(function (s) { return !s.disabled; })[0];
    if (firstSlot) firstSlot.click();
    render();
  });

  /* =========================================================
     ۷. آکاردئون
     ========================================================= */
  $$('.acc__head').forEach(function (head) {
    head.addEventListener('click', function () {
      var item = head.closest('.acc__item');
      var open = head.getAttribute('aria-expanded') === 'true';
      var panel = document.getElementById(head.getAttribute('aria-controls'));
      head.setAttribute('aria-expanded', open ? 'false' : 'true');
      item.classList.toggle('is-open', !open);
      if (panel) panel.hidden = open;
    });
  });

  /* =========================================================
     ۸. اعداد با حلقهٔ پیشرفت
     ========================================================= */
  var rings = $$('.ring');
  if (rings.length && 'IntersectionObserver' in window) {
    var rio = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var ring = e.target;
        var pct = parseFloat(ring.getAttribute('data-pct') || '0');
        var bar = $('.bar', ring);
        if (bar) bar.style.strokeDashoffset = String(201 - 201 * (pct / 100));
        var label = $('b', ring);
        if (label) {
          var target = parseInt(label.textContent.replace(/\D/g, ''), 10) || 0;
          var start = performance.now();
          var tick = function (now) {
            var p = Math.min(1, (now - start) / 1300);
            label.textContent = toFa(Math.round(target * (1 - Math.pow(1 - p, 3)))) + '٪';
            if (p < 1) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }
        rio.unobserve(ring);
      });
    }, { threshold: 0.5 });
    rings.forEach(function (r) { rio.observe(r); });
  }

  /* =========================================================
     ۹. اسکرول‌اسپای (پیل‌ها و ناوبری کامپوننت)
     ========================================================= */
  $$('[data-scrollspy]').forEach(function (bar) {
    var links = $$('a[href^="#"]', bar);
    var targets = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); }).filter(Boolean);
    var setActive = function (id) {
      links.forEach(function (a) {
        a.classList.toggle('is-active', a.getAttribute('href') === '#' + id);
      });
    };
    if ('IntersectionObserver' in window) {
      var sio = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) setActive(e.target.id); });
      }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 });
      targets.forEach(function (t) { sio.observe(t); });
    }
    links.forEach(function (a) {
      a.addEventListener('click', function (e) {
        var t = document.getElementById(a.getAttribute('href').slice(1));
        if (!t) return;
        e.preventDefault();
        window.__naranjScrollTo(t);
        setActive(t.id);
      });
    });
  });

  /* =========================================================
     ۱۰. دانلود کارت ویزیت (SVG → PNG در مرورگر)
     ========================================================= */
  $$('[data-download]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var kind = a.getAttribute('data-download');
      if (kind !== 'card-png') return;
      var href = a.getAttribute('href');
      if (!href || !/\.svg($|\?)/.test(href)) return;
      e.preventDefault();
      window.naranjToast('در حال ساختن تصویر کارت ویزیت…');
      fetch(href).then(function (r) { return r.text(); }).then(function (svgText) {
        var blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var img = new Image();
        img.onload = function () {
          var scale = 2.2;
          var c = document.createElement('canvas');
          c.width = Math.round(840 * scale);
          c.height = Math.round(1188 * scale);
          var ctx = c.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          URL.revokeObjectURL(url);
          var save = function (png) {
            var a2 = document.createElement('a');
            a2.href = URL.createObjectURL(png);
            a2.download = 'bagh-naranj-business-card.png';
            document.body.appendChild(a2);
            a2.click();
            a2.remove();
            window.setTimeout(function () { URL.revokeObjectURL(a2.href); }, 4000);
            window.naranjToast('کارت ویزیت دانلود شد. برای چاپ، فایل را در ابعاد ۱۰۰٪ چاپ کنید.');
          };
          try {
            c.toBlob(save, 'image/png');
          } catch (err) {
            window.naranjToast('مرورگر اجازهٔ ساخت تصویر نداد؛ فایل SVG را دانلود کنید.');
          }
        };
        img.onerror = function () {
          URL.revokeObjectURL(url);
          window.naranjToast('ساختن تصویر ممکن نشد؛ فایل SVG را دانلود کنید.');
          a.removeAttribute('data-download');
        };
        img.src = url;
      }).catch(function () {
        window.naranjToast('دانلود فایل ممکن نشد. اتصال را بررسی کنید.');
      });
    });
  });

  /* =========================================================
     ۱۱. کارتابل رزومه: افزودن فایل
     ========================================================= */
  var drop = $('#cv-drop');
  if (drop) {
    var input = $('#cv-file', drop);
    var chip = $('#cv-chip', drop);
    var MAX = 2 * 1024 * 1024;
    var show = function (file) {
      if (!file) return;
      if (!/\.(pdf|docx?)$/i.test(file.name)) {
        window.naranjToast('فقط فایل PDF یا Word قبول می‌شود.');
        return;
      }
      if (file.size > MAX) {
        window.naranjToast('حجم فایل باید کمتر از ۲ مگابایت باشد.');
        return;
      }
      if (chip) {
        chip.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>';
        var span = document.createElement('span');
        span.textContent = file.name + ' · ' + Math.round(file.size / 1024) + ' کیلوبایت';
        chip.appendChild(span);
      }
      window.naranjToast('رزومهٔ «' + file.name + '» به کارتابل اضافه شد. (نسخهٔ نمایشی — ارسالی انجام نشد)');
    };
    if (input) {
      input.addEventListener('change', function () { show(input.files[0]); });
    }
    ['dragenter', 'dragover'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('is-drag'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('is-drag'); });
    });
    drop.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files[0]) show(e.dataTransfer.files[0]);
    });
  }

  /* =========================================================
     ۱۱.۵ فرم درخواست همکاری
     ========================================================= */
  var cvForm = $('#cv-form');
  if (cvForm) {
    cvForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = $('#cv-name', cvForm);
      var phone = $('#cv-phone', cvForm);
      var ok = true;
      [name, phone].forEach(function (f) {
        var err = f.closest('.field').querySelector('.error');
        var box = document.createElement('span');
        if (!err) { box.className = 'error'; box.setAttribute('aria-live', 'polite'); f.closest('.field').appendChild(box); err = box; }
        err.textContent = '';
      });
      if (name.value.trim().length < 3) {
        name.closest('.field').querySelector('.error').textContent = 'نام را کامل بنویسید.';
        ok = false;
      }
      var digits = phone.value.replace(/[۰-۹]/g, function (d) { return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); }).replace(/\D/g, '');
      if (!/^09\d{9}$/.test(digits)) {
        phone.closest('.field').querySelector('.error').textContent = 'موبایل باید ۱۱ رقم و با ۰۹ شروع شود.';
        ok = false;
      }
      if (!ok) { (name.value.trim().length < 3 ? name : phone).focus(); return; }
      window.naranjToast('رزومه به کارتابل اضافه شد. (نسخهٔ نمایشی — ارسالی انجام نشد)');
      cvForm.reset();
      var chip = $('#cv-chip');
      if (chip) chip.innerHTML = '';
    });
    var phoneEl = $('#cv-phone', cvForm);
    if (phoneEl) {
      phoneEl.addEventListener('input', function () {
        phoneEl.value = phoneEl.value.replace(/[۰-۹]/g, function (d) { return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); })
          .replace(/\D/g, '').slice(0, 11);
      });
    }
  }

  /* =========================================================
     ۱۲. ذره‌های نارنج در هیرو (حرکت با ماوس)
     ========================================================= */
  var citrus = $('.hero__citrus');
  if (citrus && !reduceMotion && window.matchMedia('(hover: hover)').matches) {
    var items = $$('span', citrus);
    var hero = citrus.parentElement;
    hero.addEventListener('pointermove', function (e) {
      var r = hero.getBoundingClientRect();
      var cx = (e.clientX - r.left) / r.width - 0.5;
      var cy = (e.clientY - r.top) / r.height - 0.5;
      items.forEach(function (s, i) {
        var depth = (i + 1) * 7;
        s.style.marginInlineStart = (cx * depth).toFixed(1) + 'px';
        s.style.marginBlockStart = (cy * depth).toFixed(1) + 'px';
      });
    });
    hero.addEventListener('pointerleave', function () {
      items.forEach(function (s) { s.style.marginInlineStart = '0px'; s.style.marginBlockStart = '0px'; });
    });
  }
})();
