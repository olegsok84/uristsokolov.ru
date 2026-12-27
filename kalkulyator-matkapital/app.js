(function (root) {
  'use strict';

  var CTA_CONFIG = {
    eyebrow: 'Консультация',
    title: 'Проверить доли по документам до соглашения',
    text: 'Калькулятор даёт справочную схему. На соглашение влияют договор, ипотека, состав семьи на дату выделения и требования Росреестра.',
    price: 'Консультация — от 3 000 ₽',
    href: '/zapis/',
    label: 'Записаться'
  };

  var MK_PRESETS = [453026, 630380, 690267, 833024, 912162];

  var EXAMPLES = [
    {
      id: 'case1',
      title: '6 млн, капитал 600 тыс.',
      text: '60 м², супруги вместе, двое детей',
      state: { price: 6000000, mk: 600000, area: 60, married: true, children: 2, spouseMode: 'joint', format: 'simple' }
    },
    {
      id: 'case2',
      title: 'Капитал 630 380 ₽',
      text: '5 млн, 50 м², супруги вместе, двое детей',
      state: { price: 5000000, mk: 630380, area: 50, married: true, children: 2, spouseMode: 'joint', format: 'hundredths' }
    },
    {
      id: 'case3',
      title: 'Раздел между супругами',
      text: 'Тот же объект, доли супругов поровну',
      state: { price: 5000000, mk: 630380, area: 50, married: true, children: 2, spouseMode: 'split', format: 'simple' }
    },
    {
      id: 'case4',
      title: 'Капитал равен цене',
      text: '600 тыс., 40 м², один родитель, двое детей',
      state: { price: 600000, mk: 600000, area: 40, married: false, children: 2, spouseMode: 'joint', format: 'hundredths' }
    }
  ];

  function gcd(a, b) {
    a = Math.abs(a);
    b = Math.abs(b);
    while (b) {
      var t = a % b;
      a = b;
      b = t;
    }
    return a || 1;
  }

  function reduceFrac(n, d) {
    var g = gcd(n, d);
    return { n: n / g, d: d / g };
  }

  function fracText(n, d, withReduced) {
    var raw = n + '/' + d;
    if (!withReduced) return raw;
    var r = reduceFrac(n, d);
    if (r.n === n && r.d === d) return raw;
    return raw + ' (или ' + r.n + '/' + r.d + ')';
  }

  function parseMoney(value) {
    if (value === null || value === undefined) return null;
    var s = String(value).replace(/[^\d]/g, '');
    if (!s) return null;
    var n = Number(s);
    if (!isFinite(n) || n <= 0) return null;
    return n;
  }

  function parseArea(value) {
    if (value === null || value === undefined) return null;
    var s = String(value).trim().replace(/\s/g, '').replace(',', '.');
    if (!s) return null;
    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    var n = Number(s);
    if (!isFinite(n) || n <= 0) return null;
    return n;
  }

  function formatMoney(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₽';
  }

  function formatArea(n) {
    var rounded = Math.round((n + Number.EPSILON) * 100) / 100;
    var s = rounded.toFixed(2).replace(/\.?0+$/, '');
    return s.replace('.', ',');
  }

  function formatPct(share) {
    var pct = share * 100;
    var rounded = Math.round((pct + Number.EPSILON) * 100) / 100;
    var s = rounded.toFixed(2).replace(/\.?0+$/, '');
    return s.replace('.', ',') + ' %';
  }

  function defaultInput() {
    return {
      price: 5000000,
      mk: 630380,
      area: 50,
      married: true,
      children: 2,
      spouseMode: 'joint',
      format: 'hundredths'
    };
  }

  function equalShares(married, children, spouseMode) {
    var totalMembers = (married ? 2 : 1) + children;
    var child = { n: 1, d: totalMembers };
    var rows = [];
    var i;
    for (i = 1; i <= children; i++) {
      rows.push({ role: 'child', name: 'Ребёнок ' + i, n: child.n, d: child.d });
    }
    if (!married) {
      rows.push({ role: 'parent', name: 'Родитель', n: 1, d: totalMembers });
    } else if (spouseMode === 'split') {
      rows.push({ role: 'spouse', name: 'Супруг', n: 1, d: totalMembers });
      rows.push({ role: 'spouse', name: 'Супруга', n: 1, d: totalMembers });
    } else {
      var joint = reduceFrac(2, totalMembers);
      rows.push({ role: 'parents', name: 'Супруги (совместная собственность)', n: joint.n, d: joint.d, rawN: 2, rawD: totalMembers });
    }
    return { rows: rows, den: totalMembers, mode: 'equal' };
  }

  function hundredthsShares(minChildShare, married, children, spouseMode) {
    var den = 100;
    var num = Math.ceil(minChildShare * 100 - 1e-12);
    if (num * children >= 100) {
      den = 1000;
      num = Math.ceil(minChildShare * 1000 - 1e-12);
      if (num * children >= den) return null;
    }
    var parentsNum = den - num * children;
    if (parentsNum < 0) return null;
    if (married && spouseMode === 'split' && parentsNum % 2 === 1) {
      num *= 2;
      parentsNum *= 2;
      den *= 2;
    }
    var rows = [];
    var i;
    for (i = 1; i <= children; i++) {
      rows.push({ role: 'child', name: 'Ребёнок ' + i, n: num, d: den });
    }
    if (!married) {
      rows.push({ role: 'parent', name: 'Родитель', n: parentsNum, d: den });
    } else if (spouseMode === 'split') {
      rows.push({ role: 'spouse', name: 'Супруг', n: parentsNum / 2, d: den });
      rows.push({ role: 'spouse', name: 'Супруга', n: parentsNum / 2, d: den });
    } else {
      rows.push({ role: 'parents', name: 'Супруги (совместная собственность)', n: parentsNum, d: den });
    }
    return { rows: rows, den: den, mode: 'hundredths', childNum: num };
  }

  function simpleShares(minChildShare, married, children, spouseMode) {
    var den = Math.floor(1 / minChildShare + 1e-12);
    if (!isFinite(den) || den < 1) return null;
    var rem = den - children;
    if (rem < 0) return null;
    var rows = [];
    var i;
    var childN = 1;
    var childD = den;
    var parentN = rem;
    var parentD = den;
    if (married && spouseMode === 'split' && rem % 2 === 1) {
      childN = 2;
      childD = 2 * den;
      parentN = rem;
      parentD = 2 * den;
    } else if (married && spouseMode === 'split') {
      parentN = rem / 2;
      parentD = den;
    }
    for (i = 1; i <= children; i++) {
      rows.push({ role: 'child', name: 'Ребёнок ' + i, n: childN, d: childD });
    }
    if (!married) {
      rows.push({ role: 'parent', name: 'Родитель', n: rem, d: den });
    } else if (spouseMode === 'split') {
      rows.push({ role: 'spouse', name: 'Супруг', n: parentN, d: parentD });
      rows.push({ role: 'spouse', name: 'Супруга', n: parentN, d: parentD });
    } else {
      rows.push({ role: 'parents', name: 'Супруги (совместная собственность)', n: rem, d: den });
    }
    return { rows: rows, den: childD, mode: 'simple' };
  }

  function calculate(input) {
    var errors = [];
    var price = Number(input.price);
    var mk = Number(input.mk);
    var area = Number(input.area);
    var married = !!input.married;
    var children = parseInt(input.children, 10);
    var spouseMode = input.spouseMode === 'split' ? 'split' : 'joint';
    var format = input.format === 'simple' || input.format === 'equal' ? input.format : 'hundredths';

    if (!isFinite(price) || price <= 0) errors.push('Укажите стоимость недвижимости по договору.');
    if (!isFinite(mk) || mk <= 0) errors.push('Укажите сумму использованного материнского капитала.');
    if (!isFinite(area) || area <= 0) errors.push('Укажите общую площадь объекта.');
    if (!(children >= 1 && children <= 10)) errors.push('Количество детей — от 1 до 10.');
    if (errors.length) return { ok: false, errors: errors };

    var parentsCount = married ? 2 : 1;
    var totalMembers = parentsCount + children;
    var mkCapped = mk > price;
    var mkShare = Math.min(1, mk / price);
    var minChildShare = mkShare / totalMembers;
    var minChildArea = area * minChildShare;
    var forceEqual = format === 'equal' || mk >= price;
    var built;

    if (forceEqual) {
      built = equalShares(married, children, married ? spouseMode : 'joint');
    } else if (format === 'hundredths') {
      built = hundredthsShares(minChildShare, married, children, spouseMode);
      if (!built) built = equalShares(married, children, married ? spouseMode : 'joint');
    } else {
      built = simpleShares(minChildShare, married, children, spouseMode);
      if (!built) built = equalShares(married, children, married ? spouseMode : 'joint');
    }

    var showReduced = built.mode !== 'equal';
    var rows = built.rows.map(function (row) {
      var share = row.n / row.d;
      var minShare = row.role === 'parents' ? minChildShare * 2 : minChildShare;
      return {
        role: row.role,
        name: row.name,
        n: row.n,
        d: row.d,
        share: share,
        area: area * share,
        frac: fracText(row.n, row.d, showReduced && row.role !== 'parents' ? true : showReduced),
        fracPlain: row.n + '/' + row.d,
        reduced: reduceFrac(row.n, row.d),
        pct: formatPct(share),
        areaText: formatArea(area * share),
        minShare: minShare,
        minArea: area * minShare,
        minText: formatPct(minShare) + ' · ' + formatArea(area * minShare) + ' м²'
      };
    });

    if (!married || spouseMode !== 'split') {
      rows.forEach(function (row) {
        if (row.role === 'parents' || row.role === 'parent') {
          row.minShare = minChildShare * (row.role === 'parents' ? 2 : 1);
          row.minArea = area * row.minShare;
          row.minText = formatPct(row.minShare) + ' · ' + formatArea(row.minArea) + ' м²';
        }
      });
    }

    var sumShare = rows.reduce(function (s, r) { return s + r.share; }, 0);
    var sumArea = rows.reduce(function (s, r) { return s + r.area; }, 0);
    var childArea = rows.filter(function (r) { return r.role === 'child'; }).reduce(function (s, r) { return s + r.area; }, 0);
    var parentArea = area - childArea;
    var micro = rows.some(function (r) { return r.role === 'child' && r.area < 6 - 1e-12; });
    var notaryNeeded = married && spouseMode === 'split';
    var equalExtra = 0;
    if (format === 'equal' && mk < price) {
      equalExtra = (area / totalMembers - minChildArea) * children;
    }

    return {
      ok: true,
      errors: [],
      price: price,
      mk: mk,
      area: area,
      married: married,
      children: children,
      spouseMode: married ? spouseMode : 'joint',
      format: format,
      totalMembers: totalMembers,
      mkShare: mkShare,
      mkCapped: mkCapped,
      forceEqual: forceEqual,
      minChildShare: minChildShare,
      minChildArea: minChildArea,
      rows: rows,
      sumShare: sumShare,
      sumArea: sumArea,
      childArea: childArea,
      parentArea: parentArea,
      micro: micro,
      notaryNeeded: notaryNeeded,
      equalExtra: equalExtra,
      mode: built.mode
    };
  }

  function resultText(result) {
    if (!result || !result.ok) return '';
    var lines = [
      'Калькулятор выделения долей по материнскому капиталу',
      'Стоимость по договору: ' + formatMoney(result.price),
      'Материнский капитал: ' + formatMoney(result.mk),
      'Площадь: ' + formatArea(result.area) + ' м²',
      'Состав семьи: ' + (result.married ? '2 супруга' : 'один родитель') + ', детей: ' + result.children,
      ''
    ];
    result.rows.forEach(function (row) {
      lines.push(row.name + ': ' + row.frac + ', ' + row.pct + ', ' + row.areaText + ' м²');
    });
    lines.push('Итого: 1 (100 %), ' + formatArea(result.area) + ' м²');
    lines.push('');
    lines.push(result.notaryNeeded
      ? 'Требуется нотариальное удостоверение, ст. 38 СК РФ.'
      : 'Соглашение о долях можно оформить без нотариуса.');
    lines.push('Расчёт справочный и не заменяет консультацию.');
    return lines.join('\n');
  }

  var api = {
    CTA_CONFIG: CTA_CONFIG,
    MK_PRESETS: MK_PRESETS,
    EXAMPLES: EXAMPLES,
    calculate: calculate,
    parseMoney: parseMoney,
    parseArea: parseArea,
    formatMoney: formatMoney,
    formatArea: formatArea,
    formatPct: formatPct,
    defaultInput: defaultInput,
    resultText: resultText,
    gcd: gcd,
    reduceFrac: reduceFrac
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.MatkapitalCalc = api;

  if (typeof document === 'undefined') return;

  function $(sel, node) {
    return (node || document).querySelector(sel);
  }

  function $all(sel, node) {
    return Array.prototype.slice.call((node || document).querySelectorAll(sel));
  }

  function setMoneyValue(el, n) {
    el.value = formatMoney(n);
  }

  function readState(form) {
    var marriedEl = form.querySelector('[name="family"]:checked');
    var formatEl = form.querySelector('[name="format"]:checked');
    var spouseEl = form.querySelector('[name="spouseMode"]:checked');
    return {
      price: parseMoney(form.price.value),
      mk: parseMoney(form.mk.value),
      area: parseArea(form.area.value),
      married: !marriedEl || marriedEl.value === 'married',
      children: parseInt(form.children.value, 10) || 1,
      spouseMode: spouseEl ? spouseEl.value : 'joint',
      format: formatEl ? formatEl.value : 'hundredths'
    };
  }

  function applyState(form, state) {
    setMoneyValue(form.price, state.price);
    setMoneyValue(form.mk, state.mk);
    form.area.value = String(state.area).replace('.', ',');
    form.children.value = String(state.children);
    var family = form.querySelector('[name="family"][value="' + (state.married ? 'married' : 'single') + '"]');
    if (family) family.checked = true;
    var spouse = form.querySelector('[name="spouseMode"][value="' + (state.spouseMode || 'joint') + '"]');
    if (spouse) spouse.checked = true;
    var format = form.querySelector('[name="format"][value="' + (state.format || 'hundredths') + '"]');
    if (format) format.checked = true;
    syncMkButtons(form, state.mk);
    syncChildren(form);
    syncSpouseBlock(form);
  }

  function syncMkButtons(form, mk) {
    $all('[data-mk]', form).forEach(function (btn) {
      var val = btn.getAttribute('data-mk');
      var on = val !== 'custom' && Number(val) === mk;
      btn.classList.toggle('is-on', on);
    });
    var custom = form.querySelector('[data-mk="custom"]');
    if (custom) custom.classList.toggle('is-on', MK_PRESETS.indexOf(mk) === -1);
  }

  function syncChildren(form) {
    var n = parseInt(form.children.value, 10) || 1;
    if (n < 1) n = 1;
    if (n > 10) n = 10;
    form.children.value = String(n);
    var out = form.querySelector('[data-children-out]');
    if (out) out.textContent = String(n);
    var minus = form.querySelector('[data-children="-"]');
    var plus = form.querySelector('[data-children="+"]');
    if (minus) minus.disabled = n <= 1;
    if (plus) plus.disabled = n >= 10;
  }

  function syncSpouseBlock(form) {
    var married = form.querySelector('[name="family"]:checked');
    var block = form.querySelector('[data-spouse-block]');
    if (block) block.hidden = !(married && married.value === 'married');
  }

  function plaque(kind, text) {
    return '<p class="mk-plaque mk-plaque--' + kind + '">' + text + '</p>';
  }

  function renderResult(result) {
    var box = $('#mk-result');
    if (!box) return;
    if (!result.ok) {
      box.innerHTML = '<p class="mk-kicker">Результат</p><p>' + result.errors.join(' ') + '</p>' + ctaHtml();
      return;
    }

    var html = '<p class="mk-kicker">Рекомендуемые доли</p>';
    html += '<div class="mk-bar" role="img" aria-label="Распределение 100 процентов площади">';
    result.rows.forEach(function (row, idx) {
      var cls = row.role === 'child' ? 'mk-bar__child' : 'mk-bar__parent';
      html += '<span class="' + cls + '" style="width:' + (row.share * 100) + '%" title="' + row.name + '"></span>';
    });
    html += '</div>';
    html += '<p class="mk-legend"><span class="mk-dot mk-dot--child"></span> дети <span class="mk-dot mk-dot--parent"></span> родители</p>';

    if (result.mkCapped) {
      html += plaque('note', 'Сумма материнского капитала больше цены договора, поэтому доля капитала ограничена 100%. Дальше объект делится поровну между членами семьи.');
    } else if (result.forceEqual && result.format !== 'equal') {
      html += plaque('note', 'Материнский капитал покрывает всю цену договора, поэтому каждому члену семьи выделяется равная доля.');
    }

    html += result.notaryNeeded
      ? plaque('warn', 'Требуется нотариальное удостоверение, ст. 38 СК РФ.')
      : plaque('ok', 'Без нотариуса: соглашение о долях при совместной собственности супругов или у одного родителя обычно удостоверять не нужно.');

    if (result.micro) {
      html += plaque('info', 'Доля ребёнка меньше 6 м². Это законно: запрет части 1.1 статьи 30 ЖК РФ на выделение долей по материнскому капиталу не распространяется.');
    }

    if (result.format === 'equal') {
      html += plaque('warn', 'Режим «поровну на всех» даёт детям больше законного минимума. Лишняя площадь в детских долях: ' + formatArea(Math.max(0, result.equalExtra)) + ' м². При будущей продаже органы опеки смотрят, не ухудшились ли жилищные условия ребёнка, и большую детскую долю потом сложнее уменьшить.');
    }

    html += '<div class="mk-table-wrap"><table class="mk-table"><thead><tr><th>Участник</th><th>Рекомендуемая дробь</th><th>Доля в %</th><th>Площадь (м²)</th><th>Минимум по закону</th></tr></thead><tbody>';
    result.rows.forEach(function (row) {
      html += '<tr><td data-label="Участник">' + row.name + '</td><td data-label="Рекомендуемая дробь">' + row.frac + '</td><td data-label="Доля в %">' + row.pct + '</td><td data-label="Площадь (м²)">' + row.areaText + '</td><td data-label="Минимум по закону">' + row.minText + '</td></tr>';
    });
    html += '<tr class="mk-total"><th data-label="Участник">Итого</th><th data-label="Рекомендуемая дробь">1 (100 %)</th><th data-label="Доля в %">100 %</th><th data-label="Площадь (м²)">' + formatArea(result.area) + '</th><th data-label="Минимум по закону"></th></tr>';
    html += '</tbody></table></div>';

    html += '<div class="mk-actions noprint">';
    html += '<button type="button" class="btn" data-copy>Скопировать расчёт текстом</button>';
    html += '<button type="button" class="btn btn--secondary" data-print>Распечатать / Сохранить в PDF</button>';
    html += '<p class="mk-copy-status" data-copy-status role="status"></p>';
    html += '</div>';
    html += ctaHtml();
    html += '<p class="mk-disclaimer">Расчёт справочный. Размер долей стороны определяют соглашением, а регистратор и нотариус смотрят документы. Итог стоит проверить до подачи в Росреестр.</p>';
    box.innerHTML = html;
    root.__mkLast = result;
  }

  function ctaHtml() {
    var c = CTA_CONFIG;
    return '<aside class="mk-cta"><p class="eyebrow">' + c.eyebrow + '</p><h3>' + c.title + '</h3><p>' + c.text + '</p><p class="mk-cta__price">' + c.price + '</p><a class="btn" href="' + c.href + '">' + c.label + '</a></aside>';
  }

  function recalc() {
    var form = $('#mk-form');
    if (!form) return;
    syncSpouseBlock(form);
    syncChildren(form);
    var state = readState(form);
    if (state.mk) syncMkButtons(form, state.mk);
    renderResult(calculate(state));
  }

  function fallbackCopy(text, status) {
    var area = document.createElement('textarea');
    area.value = text;
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); } catch (err) { /* ignore */ }
    document.body.removeChild(area);
    if (status) status.textContent = 'Расчёт скопирован.';
  }

  function init() {
    var form = $('#mk-form');
    if (!form) return;
    applyState(form, defaultInput());

    form.addEventListener('input', function (e) {
      var t = e.target;
      if (t.classList.contains('js-money')) {
        var n = parseMoney(t.value);
        if (n) {
          var posFromEnd = t.value.length - t.selectionStart;
          t.value = formatMoney(n);
          var pos = Math.max(0, t.value.length - posFromEnd);
          try { t.setSelectionRange(pos, pos); } catch (err) { /* ignore */ }
        }
      }
      recalc();
    });
    form.addEventListener('change', recalc);

    form.addEventListener('click', function (e) {
      var mkBtn = e.target.closest('[data-mk]');
      if (mkBtn) {
        var val = mkBtn.getAttribute('data-mk');
        if (val === 'custom') {
          form.mk.focus();
          form.mk.select();
        } else {
          setMoneyValue(form.mk, Number(val));
        }
        recalc();
        return;
      }
      var step = e.target.closest('[data-children]');
      if (step) {
        var n = parseInt(form.children.value, 10) || 1;
        n += step.getAttribute('data-children') === '+' ? 1 : -1;
        form.children.value = String(n);
        recalc();
        return;
      }
      var preset = e.target.closest('[data-example]');
      if (preset) {
        var ex = EXAMPLES.filter(function (item) { return item.id === preset.getAttribute('data-example'); })[0];
        if (ex) applyState(form, ex.state);
        recalc();
      }
    });

    document.addEventListener('click', function (e) {
      if (e.target.closest('[data-print]')) {
        window.print();
        return;
      }
      var copyBtn = e.target.closest('[data-copy]');
      if (!copyBtn) return;
      var text = resultText(root.__mkLast);
      var status = $('[data-copy-status]');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          if (status) status.textContent = 'Расчёт скопирован.';
        }).catch(function () {
          fallbackCopy(text, status);
        });
      } else {
        fallbackCopy(text, status);
      }
    });

    recalc();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof globalThis !== 'undefined' ? globalThis : this);
