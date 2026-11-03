/* =========================================================
   باغ نارنج — اتصال فرم‌ها به API دمو
   اگر سرور در دسترس نباشد، به حالت نمایشی برمی‌گردد.
   ========================================================= */
(function () {
  'use strict';
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var toFa = function (n) { return String(n).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[+d]; }); };
  var toEn = function (s) { return String(s).replace(/[۰-۹]/g, function (d) { return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); }); };
  var toast = function (msg) { if (window.naranjToast) window.naranjToast(msg); };

  var setBusy = function (btn, busy, label) {
    if (!btn) return;
    if (busy) {
      btn.dataset.label = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = label || 'در حال ارسال…';
    } else {
      btn.disabled = false;
      if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
    }
  };

  // نگاشت کلید خطای سرور به فیلد فرم
  var FIELD_ALIASES = { slot: 'r-time', guests: 'r-people', date: 'r-date', file: 'cv-file', name: 'r-name', phone: 'r-phone' };

  var showErrors = function (form, errors) {
    $$('.field', form).forEach(function (f) {
      var e = $('.error', f);
      if (e) e.textContent = '';
      f.removeAttribute('data-invalid');
    });
    Object.keys(errors || {}).forEach(function (key) {
      var input = $('#' + (FIELD_ALIASES[key] || key), form) ||
        $('#r-' + key, form) || $('#cv-' + key, form) || $('[name="' + key + '"]', form);
      if (!input) return;
      var field = input.closest('.field');
      if (!field) return;
      field.setAttribute('data-invalid', 'true');
      var err = $('.error', field);
      if (!err) {
        err = document.createElement('span');
        err.className = 'error';
        err.setAttribute('aria-live', 'polite');
        field.appendChild(err);
      }
      err.textContent = errors[key];
    });
    var firstInvalid = $('[data-invalid="true"] input, [data-invalid="true"] select, [data-invalid="true"] textarea', form);
    if (firstInvalid && firstInvalid.focus) firstInvalid.focus({ preventScroll: false });
  };

  /* =========================================================
     فرم رزرو میز (contact.html)
     ========================================================= */
  var reserve = $('#reserve-form');
  if (reserve) {
    var selArea = $('#r-area', reserve) || $('#area', reserve);
    var selTime = $('#r-time', reserve) || $('#time', reserve);
    // ویجت رزرو صفحهٔ اصلی انتخاب‌ها را با خود می‌آورد
    try {
      var pre = JSON.parse(sessionStorage.getItem('naranj-booking') || 'null');
      if (pre) {
        var dateEl = $('#r-date', reserve) || $('#date', reserve);
        var guests = $('#r-people', reserve) || $('#people', reserve);
        if (dateEl && pre.date) dateEl.value = pre.date;
        if (selTime && pre.slot) {
          var found = $$('option', selTime).filter(function (o) { return toEn(o.textContent).trim() === toEn(pre.slot).trim(); })[0];
          if (found) selTime.value = found.value;
        }
        if (selArea && pre.area) selArea.value = pre.area;
        if (guests && pre.guests) {
          var gOpt = $$('option', guests).filter(function (o) { return toEn(o.textContent).indexOf(String(pre.guests)) === 0; })[0];
          if (gOpt) guests.value = gOpt.value;
        }
        sessionStorage.removeItem('naranj-booking');
        toast('اطلاعات انتخاب‌شده از ویجت رزرو پر شد؛ فقط نام و موبایل بمانده است.');
      }
    } catch (e) {}

    reserve.addEventListener('submit', function (event) {
      event.preventDefault();
      if (reserve.dataset.mode === 'server') return; // main.js اعتبارسنجی و ارسال را انجام می‌دهد
      event.stopImmediatePropagation();
      var btn = $('button[type=submit]', reserve);
      var payload = {
        name: ($('#r-name', reserve) || $('#name', reserve) || {}).value || '',
        phone: toEn(($('#r-phone', reserve) || $('#phone', reserve) || {}).value || ''),
        guests: parseInt(toEn(($('#r-people', reserve) || $('#people', reserve) || {}).value || '2'), 10) || 2,
        date: ($('#r-date', reserve) || $('#date', reserve) || {}).value || '',
        slot: selTime ? toEn(selTime.value) : '',
        area: selArea ? selArea.value : '',
        note: ($('#r-note', reserve) || $('#note', reserve) || {}).value || ''
      };
      setBusy(btn, true);
      fetch('api/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, body: j }; }); })
        .then(function (res) {
          setBusy(btn, false);
          if (res.ok) {
            var r = res.body.reservation;
            var box = $('#form-success', reserve);
            if (box) {
              box.classList.add('is-visible');
              box.innerHTML =
                '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.6 2.6L16.5 9"/></svg>' +
                '<span>رزرو ثبت شد. کد پیگیری: <b>' + r.code + '</b> — ' + toFa(r.guests) + ' نفر، ' + r.slot + '. برای دیدن در پنل: <a href="panel.html">پنل رزروها</a></span>';
              if (box.scrollIntoView) box.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            reserve.reset();
            toast('رزرو ثبت شد و در پنل رزروها ذخیره شد. (کد ' + r.code + ')');
          } else {
            showErrors(reserve, res.body.errors || {});
            toast(res.body.error || (res.body.errors ? Object.values(res.body.errors)[0] : 'ثبت رزرو انجام نشد.'));
          }
        })
        .catch(function () {
          setBusy(btn, false);
          // حالت بدون سرور: همان تجربهٔ نمایشی قبلی
          var box = $('#form-success', reserve);
          if (box) {
            box.classList.add('is-visible');
            box.innerHTML =
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.6 2.6L16.5 9"/></svg>' +
              '<span>درخواست شما ثبت شد (حالت نمایشی). برای ثبت واقعی در پنل، سایت را با <code>python3 server.py</code> اجرا کنید.</span>';
            if (box.scrollIntoView) box.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
          toast('سرور در دسترس نبود؛ رزرو فقط نمایشی ثبت شد.');
        });
    }, true); // capture: پیش از هندلر main.js
  }

  /* =========================================================
     فرم رزومه (careers.html)
     ========================================================= */
  var cv = $('#cv-form');
  if (cv) {
    cv.addEventListener('submit', function (event) {
      event.preventDefault();
      if (cv.dataset.mode === 'server') return;
      event.stopImmediatePropagation();
      var btn = $('button[type=submit]', cv);
      var fileInput = $('#cv-file', cv);
      var form = new FormData();
      form.append('name', ($('#cv-name', cv) || {}).value || '');
      form.append('phone', toEn(($('#cv-phone', cv) || {}).value || ''));
      form.append('role', ($('#cv-role', cv) || {}).value || '');
      if (fileInput && fileInput.files[0]) form.append('file', fileInput.files[0]);

      setBusy(btn, true);
      fetch('api/resumes', { method: 'POST', body: form })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, body: j }; }); })
        .then(function (res) {
          setBusy(btn, false);
          if (res.ok) {
            toast('رزومه ثبت شد؛ در پنل قابل مشاهده است. (شناسه ' + res.body.resume.id + ')');
            cv.reset();
            var chip = $('#cv-chip');
            if (chip) chip.innerHTML = '';
          } else {
            showErrors(cv, res.body.errors || {});
            toast(res.body.error || 'ارسال رزومه انجام نشد.');
          }
        })
        .catch(function () {
          setBusy(btn, false);
          toast('سرور در دسترس نبود؛ رزومه فقط به‌صورت نمایشی بررسی شد.');
        });
    }, true);
  }

  /* =========================================================
     ویجت رزرو → انتقال انتخاب‌ها به فرم تماس
     ========================================================= */
  var booker = $('#booker');
  if (booker) {
    var cta = $('[data-booker-cta]', booker);
    if (cta) {
      cta.addEventListener('click', function () {
        var day = $('.day[aria-pressed="true"]', booker);
        var slot = $('.slot[aria-pressed="true"]', booker);
        var out = $('output', booker);
        if (!day || !slot) return;
        try {
          sessionStorage.setItem('naranj-booking', JSON.stringify({
            date: day.getAttribute('data-date') || '',
            slot: slot.getAttribute('data-time') || '',
            guests: toEn((out && out.textContent) || '2').replace(/\D/g, '') || '2',
            area: 'فرقی نمی‌کند'
          }));
        } catch (e) {}
      });
    }
  }

  /* =========================================================
     پنل رزروها
     ========================================================= */
  var panel = $('#panel');
  if (panel) {
    var tbody = $('#panel-rows', panel);
    var empty = $('#panel-empty', panel);
    var fmt = function (iso) {
      if (!iso) return '—';
      var d = new Date(iso.replace(' ', 'T'));
      if (isNaN(d)) return iso;
      return toFa(d.toLocaleDateString('fa-IR', { month: 'short', day: 'numeric' })) + ' · ' +
        toFa(String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'));
    };
    var statusText = { new: 'جدید', confirmed: 'تأییدشده', cancelled: 'لغوشده' };
    var renderRows = function (items) {
      tbody.innerHTML = '';
      if (!items.length) {
        empty.hidden = false;
        return;
      }
      empty.hidden = true;
      items.slice().reverse().forEach(function (r) {
        var tr = document.createElement('tr');
        tr.innerHTML =
          '<td><b>' + (r.code || '—') + '</b><br><span style="color:var(--ink-faint);font-size:.74rem">' + fmt(r.created_at) + '</span></td>' +
          '<td>' + r.name + '<br><span class="num" style="color:var(--ink-faint);font-size:.74rem">' + r.phone + '</span></td>' +
          '<td>' + (r.date || '—') + '<br><span class="num">' + (r.slot || '') + '</span></td>' +
          '<td>' + toFa(r.guests) + ' نفر</td>' +
          '<td>' + (r.area || '—') + '</td>' +
          '<td><span class="status status--' + (r.status === 'confirmed' ? 'ok' : r.status === 'cancelled' ? 'no' : 'new') + '">' +
          (statusText[r.status] || r.status) + '</span></td>' +
          '<td><button class="btn btn--ghost btn--sm" type="button" data-del="' + r.id + '">حذف</button></td>';
        tbody.appendChild(tr);
      });
      $$('[data-del]', tbody).forEach(function (b) {
        b.addEventListener('click', function () {
          fetch('api/reservations/' + b.getAttribute('data-del'), { method: 'DELETE' })
            .then(function () { toast('رزرو حذف شد.'); load(); })
            .catch(function () { toast('حذف انجام نشد.'); });
        });
      });
    };
    var load = function () {
      fetch('api/stats')
        .then(function (r) { return r.json(); })
        .then(function (s) {
          $('#stat-res').textContent = toFa(s.reservations || 0);
          $('#stat-guests').textContent = toFa(s.guests || 0);
          $('#stat-resumes').textContent = toFa(s.resumes || 0);
          $('#stat-today').textContent = toFa(s.today || 0);
          return fetch('api/reservations');
        })
        .then(function (r) { return r.json(); })
        .then(function (j) { renderRows(j.items || []); })
        .catch(function () {
          empty.hidden = false;
          empty.innerHTML = 'سرور در دسترس نیست. برای فعال‌شدن پنل، سایت را با <code>python3 server.py</code> اجرا کنید.';
        });
    };
    load();
    window.setInterval(load, 20000);

    /* رزومه‌های دریافتی در پنل */
    var cvBody = $('#panel-cv-rows');
    var loadCv = function () {
      if (!cvBody) return;
      fetch('api/resumes')
        .then(function (r) { return r.json(); })
        .then(function (j) {
          cvBody.innerHTML = '';
          (j.items || []).slice().reverse().forEach(function (c) {
            var tr = document.createElement('tr');
            var kb = Math.max(1, Math.round((c.size || 0) / 1024));
            tr.innerHTML =
              '<td>' + c.name + '<br><span class="num" style="color:var(--ink-faint);font-size:.74rem">' + c.phone + '</span></td>' +
              '<td>' + (c.role || '—') + '</td>' +
              '<td>' + (c.original_name || '—') + '<br><span style="color:var(--ink-faint);font-size:.72rem">' + toFa(kb) + ' کیلوبایت</span></td>' +
              '<td><a class="btn btn--ghost btn--sm" href="api/resumes/' + c.file + '">دانلود</a></td>';
            cvBody.appendChild(tr);
          });
          var emptyCv = $('#panel-cv-empty');
          if (emptyCv) emptyCv.hidden = (j.items || []).length > 0;
        })
        .catch(function () {});
    };
    loadCv();
    window.setInterval(loadCv, 20000);
    var refresh = $('[data-panel-refresh]');
    if (refresh) refresh.addEventListener('click', function () { toast('در حال به‌روزرسانی…'); load(); loadCv(); });
  }
})();
