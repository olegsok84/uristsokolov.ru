/* Читает data/zapis.yml и считает свободные окна по московскому времени.
   Подключается обычным скриптом. Сборки нет. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ZapisLib = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var TELEGRAM = 'https://t.me/Juristsokolov';
  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  var WEEKDAYS = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];
  var WEEKDAYS_SHORT = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];

  function pad(n) {
    return String(n).padStart(2, '0');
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
    if (v === 'null' || v === '~' || v === '') return v === '' ? '' : null;
    if (/^-?\d+$/.test(v)) return Number(v);
    return v;
  }

  function parse(text) {
    var rootData = {};
    var listKey = null;
    var lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].replace(/\t/g, '  ');
      var trimmed = line.trim();
      if (!trimmed || trimmed.charAt(0) === '#') continue;
      var item = line.match(/^\s*-\s*(.*?)\s*$/);
      if (item) {
        if (!listKey) throw new Error('Список без названия в строке ' + (i + 1));
        var scalar = parseScalar(stripComment(item[1]));
        if (scalar !== '' && scalar != null) rootData[listKey].push(scalar);
        continue;
      }
      var key = line.match(/^\s*([A-Za-z0-9_]+)\s*:\s*(.*?)\s*$/);
      if (!key) throw new Error('Не понял строку ' + (i + 1) + ': ' + trimmed);
      listKey = null;
      var name = key[1];
      var rawValue = stripComment(key[2]);
      if (rawValue === '' || rawValue === '|' || rawValue === '>') {
        rootData[name] = [];
        listKey = name;
        continue;
      }
      if (rawValue.charAt(0) === '[' && rawValue.charAt(rawValue.length - 1) === ']') {
        var inner = rawValue.slice(1, -1).trim();
        rootData[name] = inner
          ? inner.split(',').map(function (part) { return parseScalar(part.trim()); }).filter(function (part) { return part !== '' && part != null; })
          : [];
        continue;
      }
      rootData[name] = parseScalar(rawValue);
    }
    return rootData;
  }

  function isVisible(data) {
    if (!data) return false;
    var value = data.visible;
    if (value === true) return true;
    if (typeof value === 'string' && value.toLowerCase() === 'true') return true;
    return false;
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
    var fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Moscow',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    return fmt.format(dt);
  }

  function weekdayMon1(iso) {
    var js = new Date(iso + 'T12:00:00+03:00').getUTCDay();
    return js === 0 ? 7 : js;
  }

  function asList(value) {
    if (Array.isArray(value)) return value;
    if (typeof value === 'number') return [value];
    if (typeof value === 'string' && value.trim()) {
      return value.split(',').map(function (part) { return parseScalar(part.trim()); });
    }
    return null;
  }

  function dayTitle(iso) {
    var parts = iso.split('-');
    var wd = weekdayMon1(iso);
    return Number(parts[2]) + ' ' + MONTHS[Number(parts[1]) - 1] + ', ' + WEEKDAYS[wd - 1];
  }

  function messageFor(iso, time) {
    var parts = iso.split('-');
    return 'Здравствуйте! Хочу записаться на консультацию ' + parts[2] + '.' + parts[1] + ' в ' + time;
  }

  function telegramUrl(message) {
    return TELEGRAM + '?text=' + encodeURIComponent(message);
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

  function build(data, now) {
    var clock = moscowParts(now || new Date());
    var from = parseTime(data && data.hours_from) ;
    var to = parseTime(data && data.hours_to);
    if (from == null) from = 8 * 60;
    if (to == null) to = 18 * 60;
    var slot = Number(data && data.slot_minutes);
    if (!isFinite(slot) || slot < 15 || slot > 240) slot = 30;
    var ahead = Number(data && data.days_ahead);
    if (!isFinite(ahead) || ahead < 7 || ahead > 28) ahead = 21;
    var working = asList(data && data.working_days);
    var workingDays = (working || [1, 2, 3, 4, 5]).map(Number).filter(function (n) { return n >= 1 && n <= 7; });
    if (!workingDays.length) workingDays = [1, 2, 3, 4, 5];
    var busy = {};
    (asList(data && data.busy) || []).forEach(function (entry) {
      var key = normalizeBusy(entry);
      if (key) busy[key] = true;
    });
    var off = {};
    (asList(data && data.days_off) || []).forEach(function (entry) {
      var key = normalizeOff(entry);
      if (key) off[key] = true;
    });

    function dayRecord(iso, slots, isOff, past) {
      var wd = weekdayMon1(iso);
      return {
        iso: iso,
        weekday: wd,
        weekStart: addIsoDays(iso, 1 - wd),
        title: dayTitle(iso),
        shortWeekday: WEEKDAYS_SHORT[wd - 1],
        off: isOff,
        past: !!past,
        today: iso === clock.iso,
        slots: isOff || past ? [] : slots
      };
    }

    var days = [];
    var weekMonday = addIsoDays(clock.iso, 1 - weekdayMon1(clock.iso));
    for (var cursor = weekMonday; cursor < clock.iso; cursor = addIsoDays(cursor, 1)) {
      days.push(dayRecord(cursor, [], false, true));
    }
    for (var offset = 0; offset < ahead; offset++) {
      var iso = addIsoDays(clock.iso, offset);
      var wd = weekdayMon1(iso);
      var isOff = !!off[iso] || workingDays.indexOf(wd) === -1;
      var slots = [];
      if (!isOff && from < to) {
        for (var start = from; start + slot <= to; start += slot) {
          if (iso === clock.iso && start <= clock.minutes) continue;
          var time = formatTime(start);
          var message = messageFor(iso, time);
          slots.push({
            time: time,
            busy: !!busy[iso + ' ' + time],
            message: message,
            url: telegramUrl(message)
          });
        }
      }
      var past = iso === clock.iso && !isOff && !slots.length;
      days.push(dayRecord(iso, slots, isOff, past));
    }

    var nowParts = clock.iso.split('-');
    return {
      visible: isVisible(data),
      today: clock.iso,
      nowLabel: Number(nowParts[2]) + ' ' + MONTHS[Number(nowParts[1]) - 1] + ', ' + formatTime(clock.minutes),
      hoursLabel: formatTime(from) + '–' + formatTime(to),
      slotMinutes: slot,
      days: days
    };
  }

  return {
    TELEGRAM: TELEGRAM,
    parse: parse,
    isVisible: isVisible,
    build: build,
    telegramUrl: telegramUrl,
    weekdayMon1: weekdayMon1,
    addIsoDays: addIsoDays
  };
});
