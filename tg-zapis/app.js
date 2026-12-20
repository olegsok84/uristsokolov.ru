(function () {
  var CONFIG = window.TG_ZAPIS_CONFIG || {};
  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  var WEEKDAYS_SHORT = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
  var SERVICES = {
    consult: 'Консультация — от 3 000 ₽',
    check: 'Проверка объекта недвижимости — 30 000 ₽',
    heritage: 'Наследство и споры',
    deal: 'Сопровождение сделки / договор',
    other: 'Другой вопрос'
  };
  var FORMATS = {
    online: 'Онлайн',
    office: 'Очно в Костроме'
  };

  var state = {
    step: 1,
    service: '',
    format: '',
    date: '',
    time: '',
    contact: '',
    schedule: null,
    days: [],
    mode: 'demo'
  };

  var tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $all(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function parseTime(value) {
    var match = String(value == null ? '' : value).trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return null;
    var hours = Number(match[1]);
    var minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) return null;
    return hours * 60 + minutes;
  }

  function formatTime(mins) {
    return pad(Math.floor(mins / 60)) + ':' + pad(mins % 60);
  }

  function moscowParts(date) {
    var fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Moscow',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    });
    var bag = {};
    fmt.formatToParts(date).forEach(function (part) { bag[part.type] = part.value; });
    var hour = bag.hour === '24' ? '00' : bag.hour;
    return {
      iso: bag.year + '-' + bag.month + '-' + bag.day,
      minutes: Number(hour) * 60 + Number(bag.minute)
    };
  }

  function addIsoDays(iso, days) {
    var dt = new Date(iso + 'T12:00:00+03:00');
    dt.setUTCDate(dt.getUTCDate() + days);
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Moscow',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(dt);
  }

  function weekdayMon1(iso) {
    var js = new Date(iso + 'T12:00:00+03:00').getUTCDay();
    return js === 0 ? 7 : js;
  }

  function asList(value) {
    if (Array.isArray(value)) return value;
    if (typeof value === 'number') return [value];
    if (typeof value === 'string' && value.trim()) {
      return value.split(',').map(function (part) { return part.trim(); }).filter(Boolean);
    }
    return [];
  }

  function stripComment(value) {
    var out = '';
    var quote = '';
    for (var i = 0; i < value.length; i++) {
      var ch = value.charAt(i);
      if (quote) {
        out += ch;
        if (ch === quote && value.charAt(i - 1) !== '\\') quote = '';
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        out += ch;
        continue;
      }
      if (ch === '#') break;
      out += ch;
    }
    return out.trim();
  }

  function parseScalar(value) {
    var v = String(value == null ? '' : value).trim();
    if ((v.charAt(0) === '"' && v.charAt(v.length - 1) === '"') || (v.charAt(0) === "'" && v.charAt(v.length - 1) === "'")) {
      v = v.slice(1, -1);
    }
    if (v === 'true' || v === 'True' || v === 'TRUE') return true;
    if (v === 'false' || v === 'False' || v === 'FALSE') return false;
    if (/^-?\d+$/.test(v)) return Number(v);
    return v;
  }

  function parseYaml(text) {
    var rootData = {};
    var listKey = null;
    String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).forEach(function (line, index) {
      line = line.replace(/\t/g, '  ');
      var trimmed = line.trim();
      if (!trimmed || trimmed.charAt(0) === '#') return;
      var item = line.match(/^\s*-\s*(.*?)\s*$/);
      if (item) {
        if (!listKey) throw new Error('Список без названия в строке ' + (index + 1));
        var scalar = parseScalar(stripComment(item[1]));
        if (scalar !== '' && scalar != null) rootData[listKey].push(scalar);
        return;
      }
      var key = line.match(/^\s*([A-Za-z0-9_]+)\s*:\s*(.*?)\s*$/);
      if (!key) throw new Error('Не понял строку ' + (index + 1));
      listKey = null;
      var rawValue = stripComment(key[2]);
      if (rawValue === '' || rawValue === '|' || rawValue === '>') {
        rootData[key[1]] = [];
        listKey = key[1];
        return;
      }
      if (rawValue.charAt(0) === '[' && rawValue.charAt(rawValue.length - 1) === ']') {
        var inner = rawValue.slice(1, -1).trim();
        rootData[key[1]] = inner
          ? inner.split(',').map(function (part) { return parseScalar(part.trim()); }).filter(function (part) { return part !== '' && part != null; })
          : [];
        return;
      }
      rootData[key[1]] = parseScalar(rawValue);
    });
    return rootData;
  }

  function normalizeBusy(entry) {
    var match = String(entry).trim().match(/^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}:\d{2})$/);
    if (!match) return null;
    var mins = parseTime(match[2]);
    if (mins == null) return null;
    return match[1] + ' ' + formatTime(mins);
  }

  function normalizeOff(entry) {
    var match = String(entry).trim().match(/^(\d{4}-\d{2}-\d{2})$/);
    return match ? match[1] : null;
  }

  function scheduleFrom(raw) {
    var data = raw || {};
    return {
      hoursFrom: data.hours_from || data.hoursFrom || CONFIG.hoursFrom || '08:00',
      hoursTo: data.hours_to || data.hoursTo || CONFIG.hoursTo || '18:00',
      slotMinutes: Number(data.slot_minutes || data.slotMinutes || CONFIG.slotMinutes || 30),
      workingDays: asList(data.working_days || data.workingDays || CONFIG.workingDays || [1, 2, 3, 4, 5]).map(Number),
      daysOff: asList(data.days_off || data.daysOff || CONFIG.daysOff || []).map(normalizeOff).filter(Boolean),
      busy: asList(data.busy || CONFIG.busy || []).map(normalizeBusy).filter(Boolean)
    };
  }

  function fetchJson(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (response) {
      if (!response.ok) throw new Error(url);
      return response.json();
    });
  }

  function fetchText(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (response) {
      if (!response.ok) throw new Error(url);
      return response.text();
    });
  }

  function loadSchedule() {
    return fetchText('/data/zapis.yml')
      .then(function (text) { return scheduleFrom(parseYaml(text)); })
      .catch(function () {
        return fetchJson('./slots.json').then(scheduleFrom);
      })
      .catch(function () {
        return scheduleFrom({
          hoursFrom: CONFIG.hoursFrom,
          hoursTo: CONFIG.hoursTo,
          slotMinutes: CONFIG.slotMinutes,
          workingDays: CONFIG.workingDays,
          daysOff: CONFIG.daysOff,
          busy: CONFIG.busy || []
        });
      });
  }

  function buildDays(schedule, now) {
    var clock = moscowParts(now || new Date());
    var from = parseTime(schedule.hoursFrom);
    var to = parseTime(schedule.hoursTo);
    if (from == null) from = 8 * 60;
    if (to == null) to = 18 * 60;
    var slot = schedule.slotMinutes;
    if (!isFinite(slot) || slot < 15 || slot > 240) slot = 30;
    var working = schedule.workingDays.filter(function (n) { return n >= 1 && n <= 7; });
    if (!working.length) working = [1, 2, 3, 4, 5];
    var busy = {};
    schedule.busy.forEach(function (key) { busy[key] = true; });
    var off = {};
    schedule.daysOff.forEach(function (key) { off[key] = true; });
    var ahead = Number(CONFIG.workingDaysAhead || 14);
    var days = [];
    var offset = 0;
    while (days.length < ahead && offset < 60) {
      var iso = addIsoDays(clock.iso, offset);
      offset += 1;
      var wd = weekdayMon1(iso);
      if (working.indexOf(wd) === -1 || off[iso]) continue;
      var slots = [];
      for (var start = from; start + slot <= to; start += slot) {
        if (iso === clock.iso && start <= clock.minutes) continue;
        var time = formatTime(start);
        slots.push({
          time: time,
          busy: !!busy[iso + ' ' + time]
        });
      }
      if (!slots.length) continue;
      var parts = iso.split('-');
      days.push({
        iso: iso,
        weekday: WEEKDAYS_SHORT[wd - 1],
        dayNum: String(Number(parts[2])),
        title: Number(parts[2]) + ' ' + MONTHS[Number(parts[1]) - 1],
        slots: slots
      });
    }
    return days;
  }

  function detectMode() {
    var requested = String(CONFIG.mode || 'webapp');
    var insideTelegram = Boolean(tg && typeof tg.sendData === 'function');
    if (requested === 'api' && CONFIG.apiUrl) return 'api';
    if (requested === 'demo') return 'demo';
    if (insideTelegram) return 'webapp';
    return 'demo';
  }

  function haptic(kind) {
    try {
      if (tg && tg.HapticFeedback && tg.HapticFeedback.selectionChanged && kind === 'select') {
        tg.HapticFeedback.selectionChanged();
      }
    } catch (error) { /* preview */ }
  }

  function setError(step, message) {
    var node = $('[data-error="' + step + '"]');
    if (!node) return;
    node.hidden = !message;
    node.textContent = message || '';
  }

  function showStep(step) {
    state.step = step;
    $all('[data-step]').forEach(function (panel) {
      panel.hidden = Number(panel.getAttribute('data-step')) !== step;
    });
    $all('[data-step-dot]').forEach(function (dot) {
      var n = Number(dot.getAttribute('data-step-dot'));
      dot.classList.toggle('is-current', n === step);
      dot.classList.toggle('is-done', n < step);
    });
    if (tg && tg.BackButton) {
      if (step > 1 && step < 4) tg.BackButton.show();
      else tg.BackButton.hide();
    }
    window.scrollTo(0, 0);
  }

  function selectedServiceLabel() {
    return SERVICES[state.service] || '';
  }

  function selectedFormatLabel() {
    return FORMATS[state.format] || '';
  }

  function dayByIso(iso) {
    return state.days.filter(function (day) { return day.iso === iso; })[0] || null;
  }

  function choiceText() {
    var day = dayByIso(state.date);
    var bits = [];
    if (state.service) bits.push(selectedServiceLabel());
    if (state.format) bits.push(selectedFormatLabel());
    if (day && state.time) bits.push(day.title + ', ' + state.time);
    return bits.join(' · ') || 'Пока ничего не выбрано';
  }

  function updateChoice() {
    var node = $('[data-choice-text]');
    if (node) node.textContent = choiceText();
  }

  function renderDays() {
    var box = $('[data-days]');
    box.replaceChildren();
    state.days.forEach(function (day) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'day';
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', day.iso === state.date ? 'true' : 'false');
      button.dataset.date = day.iso;
      var wd = document.createElement('small');
      wd.textContent = day.weekday;
      var num = document.createElement('strong');
      num.textContent = day.dayNum;
      button.append(wd, num);
      box.append(button);
    });
    renderSlots();
  }

  function renderSlots() {
    var box = $('[data-slots]');
    box.replaceChildren();
    var day = dayByIso(state.date);
    if (!day) return;
    day.slots.forEach(function (slot) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'slot' + (slot.busy ? ' is-busy' : '');
      button.dataset.time = slot.time;
      button.textContent = slot.busy ? slot.time + ' · занято' : slot.time;
      if (slot.busy) {
        button.disabled = true;
        button.setAttribute('aria-label', slot.time + ', занято');
      } else {
        button.setAttribute('role', 'option');
        button.setAttribute('aria-selected', slot.time === state.time ? 'true' : 'false');
        button.setAttribute('aria-label', 'Свободно, ' + day.title + ', ' + slot.time);
      }
      box.append(button);
    });
  }

  function prefillName() {
    var user = tg && tg.initDataUnsafe && tg.initDataUnsafe.user;
    if (!user) return;
    var name = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
    var input = $('[name="name"]');
    if (name && input && !input.value) input.value = name;
  }

  function normalizePhone(value) {
    var digits = String(value || '').replace(/\D/g, '');
    if (digits.charAt(0) === '8') digits = '7' + digits.slice(1);
    if (digits.charAt(0) === '9' && digits.length === 10) digits = '7' + digits;
    if (digits.charAt(0) !== '7') return '';
    if (digits.length !== 11) return '';
    return '+' + digits;
  }

  function displayPhone(phone) {
    var digits = String(phone || '').replace(/\D/g, '');
    if (digits.length !== 11) return phone;
    return '+7 ' + digits.slice(1, 4) + ' ' + digits.slice(4, 7) + '-' + digits.slice(7, 9) + '-' + digits.slice(9, 11);
  }

  function formatPhoneInput(value) {
    var digits = String(value || '').replace(/\D/g, '');
    if (!digits) return '+7';
    if (digits.charAt(0) === '8') digits = '7' + digits.slice(1);
    if (digits.charAt(0) !== '7') digits = '7' + digits;
    digits = digits.slice(0, 11);
    var out = '+7';
    if (digits.length > 1) out += ' ' + digits.slice(1, 4);
    if (digits.length > 4) out += ' ' + digits.slice(4, 7);
    if (digits.length > 7) out += '-' + digits.slice(7, 9);
    if (digits.length > 9) out += '-' + digits.slice(9, 11);
    return out;
  }

  function payloadFromForm() {
    var form = $('[data-form]');
    var name = String(form.name.value || '').trim();
    var phone = normalizePhone(form.phone.value);
    var note = String(form.note.value || '').trim();
    return {
      type: 'booking',
      service: selectedServiceLabel(),
      serviceId: state.service,
      format: selectedFormatLabel(),
      date: state.date,
      time: state.time,
      name: name,
      phone: phone,
      contact: state.contact,
      note: note,
      consent: Boolean(form.consent.checked)
    };
  }

  function validateStep1() {
    if (!state.service) return 'Выберите услугу.';
    if (!state.format) return 'Выберите формат: онлайн или очно в Костроме.';
    return '';
  }

  function validateStep2() {
    if (!state.date) return 'Выберите дату.';
    if (!state.time) return 'Выберите свободное время.';
    var day = dayByIso(state.date);
    var slot = day && day.slots.filter(function (item) { return item.time === state.time; })[0];
    if (!slot || slot.busy) return 'Это время уже занято. Выберите другое окно.';
    return '';
  }

  function validateStep3(payload) {
    if (!payload.name) return 'Укажите имя.';
    if (!payload.phone) return 'Укажите телефон в формате +7.';
    if (!payload.contact) return 'Выберите, как удобнее связаться.';
    if (!payload.consent) return 'Нужно согласие на обработку персональных данных.';
    return '';
  }

  function fillConfirm(payload) {
    var day = dayByIso(payload.date);
    var list = $('[data-confirm-list]');
    var rows = [
      ['Услуга', payload.service],
      ['Формат', payload.format],
      ['Дата и время', (day ? day.title : payload.date) + ', ' + payload.time],
      ['Имя', payload.name],
      ['Телефон', displayPhone(payload.phone)],
      ['Связь', payload.contact]
    ];
    if (payload.note) rows.push(['Ситуация', payload.note]);
    list.replaceChildren();
    rows.forEach(function (row) {
      var wrap = document.createElement('div');
      var dt = document.createElement('dt');
      var dd = document.createElement('dd');
      dt.textContent = row[0];
      dd.textContent = row[1];
      wrap.append(dt, dd);
      list.append(wrap);
    });
    var lead = $('[data-confirm-lead]');
    var title = $('[data-confirm-title]');
    if (state.mode === 'demo') {
      if (title) title.textContent = 'Проверьте запись';
      lead.textContent = 'Демо-режим (открыто вне Telegram). Заявка никуда не отправлена — так можно проверить экран подтверждения.';
    } else if (state.mode === 'api') {
      if (title) title.textContent = 'Запись отправлена';
      lead.textContent = 'Заявка отправлена. Слот подтверждается после ответа юриста.';
    } else {
      if (title) title.textContent = 'Запись отправлена';
      lead.textContent = 'Заявка передана боту в Telegram. Слот подтверждается после ответа юриста.';
    }
  }

  function submitPayload(payload) {
    if (state.mode === 'webapp' && tg && typeof tg.sendData === 'function') {
      tg.sendData(JSON.stringify(payload));
      return Promise.resolve();
    }
    if (state.mode === 'api' && CONFIG.apiUrl) {
      return fetch(CONFIG.apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then(function (response) {
        if (!response.ok) throw new Error('api');
      });
    }
    return Promise.resolve();
  }

  function bind() {
    $all('[data-service]').forEach(function (button) {
      button.addEventListener('click', function () {
        state.service = button.getAttribute('data-service');
        $all('[data-service]').forEach(function (node) {
          node.setAttribute('aria-pressed', node === button ? 'true' : 'false');
        });
        haptic('select');
        setError(1, '');
      });
    });

    $all('[data-format]').forEach(function (button) {
      button.addEventListener('click', function () {
        state.format = button.getAttribute('data-format');
        $all('[data-format]').forEach(function (node) {
          node.setAttribute('aria-pressed', node === button ? 'true' : 'false');
        });
        haptic('select');
        setError(1, '');
      });
    });

    $('[data-days]').addEventListener('click', function (event) {
      var button = event.target.closest('[data-date]');
      if (!button) return;
      state.date = button.getAttribute('data-date');
      state.time = '';
      renderDays();
      haptic('select');
      setError(2, '');
    });

    $('[data-slots]').addEventListener('click', function (event) {
      var button = event.target.closest('[data-time]');
      if (!button || button.disabled) return;
      state.time = button.getAttribute('data-time');
      renderSlots();
      haptic('select');
      setError(2, '');
    });

    $all('[data-contact-method]').forEach(function (button) {
      button.addEventListener('click', function () {
        state.contact = button.getAttribute('data-contact-method');
        $all('[data-contact-method]').forEach(function (node) {
          node.setAttribute('aria-pressed', node === button ? 'true' : 'false');
        });
        haptic('select');
        setError(3, '');
      });
    });

    $all('[data-next]').forEach(function (button) {
      button.addEventListener('click', function () {
        var next = Number(button.getAttribute('data-next'));
        if (next === 2) {
          var err1 = validateStep1();
          setError(1, err1);
          if (err1) return;
        }
        if (next === 3) {
          var err2 = validateStep2();
          setError(2, err2);
          if (err2) return;
          updateChoice();
          prefillName();
        }
        showStep(next);
      });
    });

    $all('[data-back]').forEach(function (button) {
      button.addEventListener('click', function () {
        showStep(Number(button.getAttribute('data-back')));
      });
    });

    var phone = $('[name="phone"]');
    phone.value = '+7';
    phone.addEventListener('focus', function () {
      if (!phone.value) phone.value = '+7';
    });
    phone.addEventListener('input', function () {
      phone.value = formatPhoneInput(phone.value);
    });

    var consent = $('[data-consent]');
    var submit = $('[data-submit]');
    consent.addEventListener('change', function () {
      submit.disabled = !consent.checked;
    });

    $('[data-form]').addEventListener('submit', function (event) {
      event.preventDefault();
      var payload = payloadFromForm();
      var err = validateStep3(payload);
      setError(3, err);
      if (err) return;
      submit.disabled = true;
      submitPayload(payload).then(function () {
        fillConfirm(payload);
        showStep(4);
      }).catch(function () {
        submit.disabled = !consent.checked;
        setError(3, 'Не удалось отправить запись. Попробуйте ещё раз.');
      });
    });

    if (tg && tg.BackButton && typeof tg.BackButton.onClick === 'function') {
      tg.BackButton.onClick(function () {
        if (state.step === 2) showStep(1);
        else if (state.step === 3) showStep(2);
      });
    }
  }

  function start() {
    state.mode = detectMode();
    var banner = $('[data-demo-banner]');
    if (banner) banner.hidden = state.mode !== 'demo';
    if (tg) {
      try {
        tg.ready();
        tg.expand();
        if (tg.setHeaderColor) tg.setHeaderColor('#183C45');
        if (tg.setBackgroundColor) tg.setBackgroundColor('#f7f4ee');
      } catch (error) { /* preview */ }
    }
    bind();
    showStep(1);
    loadSchedule().then(function (schedule) {
      state.schedule = schedule;
      state.days = buildDays(schedule, new Date());
      if (state.days.length) state.date = state.days[0].iso;
      var status = $('[data-slots-status]');
      if (status) {
        status.textContent = state.days.length
          ? 'Показаны ближайшие рабочие дни. Прошедшее время скрыто.'
          : 'Свободных окон пока нет. Напишите юристу в Telegram.';
      }
      renderDays();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
