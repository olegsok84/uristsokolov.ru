(function (root) {
  'use strict';

  var MONTHS_GEN = [
    'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
  ];

  var ACQ = {
    dkp: {
      years: 5,
      close: false,
      hint: 'Срок владения считают от даты регистрации права в ЕГРН. Для покупки по ДКП на вторичном рынке минимальный срок, как правило, 5 лет.'
    },
    ddu: {
      years: 5,
      close: false,
      hint: 'Срок считают от даты полной оплаты по договору — без учёта доплаты за метры после обмеров. Минимальный срок, как правило, 5 лет.'
    },
    inherit_close: {
      years: 3,
      close: true,
      hint: 'Срок считают от даты смерти наследодателя, а не от свидетельства и не от записи в ЕГРН. Для наследства от близкого родственника минимальный срок — 3 года.'
    },
    gift_close: {
      years: 3,
      close: true,
      hint: 'Срок считают от даты регистрации права в ЕГРН. Дарение от близкого родственника даёт минимальный срок 3 года.'
    },
    privat: {
      years: 3,
      close: true,
      hint: 'Срок считают от даты регистрации права. Для приватизированного жилья минимальный срок — 3 года.'
    },
    rent: {
      years: 3,
      close: true,
      hint: 'Срок считают от даты регистрации права. Жильё, полученное по договору пожизненного содержания с иждивением, — минимальный срок 3 года.'
    },
    inherit_gift_other: {
      years: 5,
      close: false,
      hint: 'Наследство — от даты смерти наследодателя, дарение — от даты регистрации в ЕГРН. Если наследодатель или даритель не близкий родственник, минимальный срок, как правило, 5 лет.'
    }
  };

  var FAMILY_LABELS = [
    'В семье двое и более детей до 18 лет (до 24 лет при очном обучении либо любого возраста при признании судом недееспособными; учитываются дети, родившиеся после продажи до 30 апреля следующего года).',
    'Взамен куплено или будет куплено до 30 апреля следующего года другое жильё.',
    'Новое жильё больше по общей площади или по кадастровой стоимости.',
    'Кадастровая стоимость проданного жилья не больше 50 млн ₽.',
    'У семьи (супруги и дети) нет в совокупности больше 50% в другом жилье, которое больше покупаемого.'
  ];

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function isoToday() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function parseISO(value) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || '').trim());
    if (!m) return null;
    var y = Number(m[1]);
    var mo = Number(m[2]);
    var d = Number(m[3]);
    var dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return { y: y, m: mo, d: d };
  }

  function toISO(p) {
    return p.y + '-' + pad(p.m) + '-' + pad(p.d);
  }

  function cmpDate(a, b) {
    return a.y - b.y || a.m - b.m || a.d - b.d;
  }

  function daysInMonth(y, m) {
    return new Date(y, m, 0).getDate();
  }

  function addYears(p, n) {
    var y = p.y + n;
    return { y: y, m: p.m, d: Math.min(p.d, daysInMonth(y, p.m)) };
  }

  function addDays(p, n) {
    var dt = new Date(p.y, p.m - 1, p.d + n);
    return { y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() };
  }

  function toUtcDays(p) {
    return Date.UTC(p.y, p.m - 1, p.d) / 86400000;
  }

  function durationYMD(start, end) {
    if (cmpDate(end, start) < 0) return null;
    var y = end.y - start.y;
    var m = end.m - start.m;
    var d = end.d - start.d;
    if (d < 0) {
      m -= 1;
      var prevM = end.m === 1 ? 12 : end.m - 1;
      var prevY = end.m === 1 ? end.y - 1 : end.y;
      d += daysInMonth(prevY, prevM);
    }
    if (m < 0) {
      y -= 1;
      m += 12;
    }
    return { y: y, m: m, d: d };
  }

  function ruDate(p) {
    if (!p) return '';
    return p.d + ' ' + MONTHS_GEN[p.m - 1] + ' ' + p.y + ' г.';
  }

  function ruDuration(dur) {
    if (!dur) return '';
    var parts = [];
    if (dur.y) parts.push(dur.y + ' ' + plural(dur.y, 'год', 'года', 'лет'));
    if (dur.m) parts.push(dur.m + ' ' + plural(dur.m, 'месяц', 'месяца', 'месяцев'));
    if (dur.d || !parts.length) parts.push(dur.d + ' ' + plural(dur.d, 'день', 'дня', 'дней'));
    return parts.join(' ');
  }

  function plural(n, one, few, many) {
    var n10 = n % 10;
    var n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
    return many;
  }

  function parseMoney(value) {
    if (value === null || value === undefined) return null;
    var s = String(value).replace(/[\s\u00a0]/g, '').replace(',', '.');
    if (!s) return null;
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
    return Math.round(Number(s));
  }

  function formatMoney(n) {
    var sign = n < 0 ? '−' : '';
    var abs = Math.abs(Math.round(n));
    return sign + String(abs).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + '\u00a0₽';
  }

  function formatMoneyPlain(n) {
    return formatMoney(n).replace(/\u00a0/g, ' ');
  }

  function parseShare(value) {
    var s = String(value === undefined || value === null ? '100%' : value).trim().replace(',', '.');
    if (!s) return 1;
    var frac = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(s);
    if (frac) {
      var den = Number(frac[2]);
      if (!den) return null;
      var f = Number(frac[1]) / den;
      return f > 0 && f <= 1 ? f : null;
    }
    var pct = /^(\d+(?:\.\d+)?)\s*%$/.exec(s);
    if (pct) {
      var p = Number(pct[1]) / 100;
      return p > 0 && p <= 1 ? p : null;
    }
    if (!/^\d+(?:\.\d+)?$/.test(s)) return null;
    var n = Number(s);
    if (n > 1 && n <= 100) return n / 100;
    if (n > 0 && n <= 1) return n;
    return null;
  }

  function clampCoeff(value) {
    var n = Number(String(value).replace(',', '.'));
    if (!isFinite(n)) return 0.7;
    if (n < 0.7) return 0.7;
    if (n > 1) return 1;
    return Math.round(n * 1000) / 1000;
  }

  function residentTax(taxBase) {
    if (taxBase <= 0) return 0;
    if (taxBase <= 2400000) return Math.round(taxBase * 0.13);
    return Math.round(312000 + (taxBase - 2400000) * 0.15);
  }

  var PROGRESSIVE_BRACKETS = [
    { upTo: 2400000, rate: 0.13 },
    { upTo: 5000000, rate: 0.15 },
    { upTo: 20000000, rate: 0.18 },
    { upTo: 50000000, rate: 0.20 },
    { upTo: Infinity, rate: 0.22 }
  ];

  function parseIncomeYear(value) {
    var n = Number(String(value === undefined || value === null || value === '' ? 2027 : value).trim());
    if (!isFinite(n)) return 2027;
    n = Math.round(n);
    if (n < 2026) return 2026;
    return n;
  }

  function progressiveTax(income) {
    if (income <= 0) return 0;
    var tax = 0;
    var prev = 0;
    for (var i = 0; i < PROGRESSIVE_BRACKETS.length; i++) {
      var bracket = PROGRESSIVE_BRACKETS[i];
      var slice = Math.min(income, bracket.upTo) - prev;
      if (slice > 0) tax += slice * bracket.rate;
      if (income <= bracket.upTo) break;
      prev = bracket.upTo;
    }
    return Math.round(tax);
  }

  function saleTax2027(saleBase, otherIncome) {
    var other = Math.max(0, otherIncome || 0);
    var base = Math.max(0, saleBase || 0);
    return Math.max(0, progressiveTax(other + base) - progressiveTax(other));
  }

  function saleBracketParts(saleBase, otherIncome) {
    var start = Math.max(0, otherIncome || 0);
    var end = start + Math.max(0, saleBase || 0);
    var parts = [];
    var prev = 0;
    for (var i = 0; i < PROGRESSIVE_BRACKETS.length; i++) {
      var bracket = PROGRESSIVE_BRACKETS[i];
      var from = Math.max(start, prev);
      var to = Math.min(end, bracket.upTo);
      if (to > from) {
        parts.push({
          amount: to - from,
          rate: bracket.rate
        });
      }
      if (end <= bracket.upTo) break;
      prev = bracket.upTo;
    }
    return parts;
  }

  function formatSaleBrackets(parts, tax) {
    if (!parts.length) return 'Налог с продажи = 0 ₽.';
    var expr = parts.map(function (part) {
      return formatMoneyPlain(part.amount) + ' × ' + Math.round(part.rate * 100) + '%';
    }).join(' + ');
    return 'Налог с продажи по ступеням, в которые попала база продажи: ' + expr + ' = ' + formatMoneyPlain(tax) + '.';
  }

  function defaultInput() {
    return {
      propertyType: 'residential',
      resident: true,
      share: '100%',
      singleContract: true,
      acquisition: 'dkp',
      soleHousing: false,
      startDate: '',
      saleDate: isoToday(),
      continuous: true,
      familyToggle: false,
      family: [false, false, false, false, false],
      salePrice: '',
      cadastral: '',
      regionalCoeff: 0.7,
      expenses: '',
      buyDeductionOn: false,
      buyDeduction: '2000000',
      incomeYear: 2027,
      otherIncome: '0'
    };
  }

  function calculate(raw) {
    var input = Object.assign(defaultInput(), raw || {});
    var errors = [];
    var warnings = [];
    var residential = input.propertyType !== 'nonresidential';
    var resident = input.resident !== false && input.resident !== 'nonresident';
    var share = parseShare(input.share);
    if (share === null) {
      errors.push('Размер доли: укажите процент (например 50%) или дробь (1/2, 1/3).');
      share = 1;
    }
    var sharePartial = share < 0.999999;
    var singleContract = sharePartial ? input.singleContract !== false : true;
    var acq = ACQ[input.acquisition] || ACQ.dkp;
    var sole = residential && !!input.soleHousing;
    var minYears = (acq.close || sole) ? 3 : 5;
    var continuous = residential ? input.continuous !== false : true;
    var start = parseISO(input.startDate);
    var sale = parseISO(input.saleDate);
    if (!start) errors.push('Укажите дату начала владения.');
    if (!sale) errors.push('Укажите дату продажи.');
    if (start && sale && cmpDate(sale, start) < 0) {
      errors.push('Дата продажи не может быть раньше даты начала владения.');
    }

    var salePrice = parseMoney(input.salePrice);
    if (salePrice === null) {
      errors.push(String(input.salePrice || '').trim()
        ? 'Цена продажи: введите сумму в рублях.'
        : 'Укажите цену продажи по договору.');
      salePrice = 0;
    }
    var cadastralRaw = String(input.cadastral || '').trim();
    var cadastral = cadastralRaw ? parseMoney(input.cadastral) : 0;
    if (cadastralRaw && cadastral === null) {
      errors.push('Кадастровая стоимость: введите сумму в рублях или оставьте поле пустым.');
      cadastral = 0;
    }
    var coeff = clampCoeff(input.regionalCoeff);
    var expenses = String(input.expenses || '').trim() ? parseMoney(input.expenses) : 0;
    if (String(input.expenses || '').trim() && expenses === null) {
      errors.push('Расходы на покупку: введите сумму в рублях или оставьте поле пустым.');
      expenses = 0;
    }
    var incomeYear = parseIncomeYear(input.incomeYear);
    var progressiveYear = incomeYear >= 2027;
    var otherIncomeRaw = String(input.otherIncome === undefined || input.otherIncome === null ? '' : input.otherIncome).trim();
    var otherIncome = 0;
    if (progressiveYear && resident) {
      if (!otherIncomeRaw) {
        otherIncome = 0;
      } else {
        otherIncome = parseMoney(input.otherIncome);
        if (otherIncome === null) {
          errors.push('Другие доходы за год: введите сумму в рублях или оставьте 0.');
          otherIncome = 0;
        }
      }
    }
    var buyOn = residential && resident && !!input.buyDeductionOn;
    var buyDeduction = 0;
    if (buyOn) {
      buyDeduction = parseMoney(input.buyDeduction);
      if (buyDeduction === null) buyDeduction = 2000000;
      if (buyDeduction < 0) buyDeduction = 0;
      if (buyDeduction > 2000000) buyDeduction = 2000000;
    }

    var family = Array.isArray(input.family) ? input.family.slice(0, 5) : [false, false, false, false, false];
    while (family.length < 5) family.push(false);
    var familyOn = residential && !!input.familyToggle;
    var familyMet = familyOn && family.every(Boolean);
    var unmetFamily = [];
    if (familyOn && !familyMet) {
      family.forEach(function (ok, i) {
        if (!ok) unmetFamily.push(FAMILY_LABELS[i]);
      });
    }

    var duration = start && sale && cmpDate(sale, start) >= 0 ? durationYMD(start, sale) : null;
    var taxFreeDate = start ? addYears(start, minYears) : null;
    var firstFreeDate = taxFreeDate ? addDays(taxFreeDate, 1) : null;
    var holdingOk = !!(start && sale && taxFreeDate && cmpDate(sale, taxFreeDate) > 0);
    var holdingExempt = holdingOk && continuous;

    if (residential && !continuous) {
      warnings.push('С 2026 года освобождение по сроку владения применяется только при непрерывном владении. Пока галочка снята, калькулятор не освобождает продажу по сроку.');
    }

    var cadastralFloor = cadastral > 0 ? Math.round(cadastral * coeff * share) : 0;
    var cadastralWarning = cadastralFloor > salePrice && salePrice > 0;
    if (cadastralWarning) {
      warnings.push('Кадастровый минимум (' + formatMoneyPlain(cadastralFloor) + ') выше цены в договоре. Для налога доход берут не ниже этого минимума (ст. 214.10 НК РФ).');
    }

    var taxableIncome = Math.max(salePrice, cadastralFloor);
    var baseDeductionFull = residential ? 1000000 : 250000;
    var fixedDeduction = Math.round(baseDeductionFull * (singleContract && sharePartial ? share : 1));
    var bestDeduction = Math.max(fixedDeduction, expenses || 0);
    var deductionKind = (expenses || 0) > fixedDeduction ? 'expenses' : 'fixed';
    var savedByBest = Math.abs((expenses || 0) - fixedDeduction);

    var reason = 'standard';
    var tax = 0;
    var taxBase = 0;
    var need3ndfl = true;
    var formula = [];

    if (errors.length) {
      reason = 'error';
      need3ndfl = false;
    } else if (familyMet) {
      reason = 'family';
      tax = 0;
      taxBase = 0;
      need3ndfl = true;
      formula = [
        'Выполнены все пять условий освобождения для семей с двумя и более детьми (п. 2.1 ст. 217.1 НК РФ).',
        'Налог равен 0 ₽ независимо от срока владения.',
        'Льготу подтверждают документами: составом семьи, покупкой нового жилья и кадастровыми сведениями.',
        'Декларацию 3-НДФЛ обычно подают, чтобы инспекция увидела основание освобождения.'
      ];
    } else if (holdingExempt) {
      reason = 'holding';
      tax = 0;
      taxBase = 0;
      need3ndfl = false;
      formula = [
        'Минимальный срок владения — ' + minYears + ' ' + plural(minYears, 'год', 'года', 'лет') + '.',
        'Срок истекает ' + ruDate(taxFreeDate) + ', продажа без налога возможна с ' + ruDate(firstFreeDate),
        'Дата продажи позже этой границы, владение непрерывное.',
        'Доход освобождён от НДФЛ, декларация 3-НДФЛ по этой продаже не нужна.'
      ];
    } else if (!resident) {
      reason = 'nonresident';
      taxBase = taxableIncome;
      tax = Math.round(taxBase * 0.30);
      need3ndfl = true;
      formula = [
        'Доход для налога: max(цена договора ' + formatMoneyPlain(salePrice) + ', кадастровый минимум ' + formatMoneyPlain(cadastralFloor) + ') = ' + formatMoneyPlain(taxableIncome) + '.',
        'Нерезидент: имущественные вычеты и расходы не применяются.',
        'Налоговая база = ' + formatMoneyPlain(taxBase) + '.',
        'Налог = ' + formatMoneyPlain(taxBase) + ' × 30% = ' + formatMoneyPlain(tax) + '.'
      ];
    } else {
      reason = 'standard';
      taxBase = Math.max(0, taxableIncome - bestDeduction - buyDeduction);
      var threshold = residential ? 1000000 : 250000;
      formula = [
        'Доход для налога: max(цена договора ' + formatMoneyPlain(salePrice) + ', кадастровый минимум ' + formatMoneyPlain(cadastralFloor) + ') = ' + formatMoneyPlain(taxableIncome) + '.',
        'Вычет: фиксированный ' + formatMoneyPlain(fixedDeduction) + ' или расходы ' + formatMoneyPlain(expenses || 0) + '. Берём большее — ' + formatMoneyPlain(bestDeduction) + (deductionKind === 'expenses' ? ' (расходы)' : ' (фиксированный вычет)') + '.',
        buyDeduction ? 'Неиспользованный вычет на покупку жилья: ' + formatMoneyPlain(buyDeduction) + '.' : 'Вычет на покупку жилья в этом расчёте не применяется.',
        'Налоговая база = max(0, ' + formatMoneyPlain(taxableIncome) + ' − ' + formatMoneyPlain(bestDeduction) + (buyDeduction ? ' − ' + formatMoneyPlain(buyDeduction) : '') + ') = ' + formatMoneyPlain(taxBase) + '.'
      ];
      if (progressiveYear) {
        tax = saleTax2027(taxBase, otherIncome);
        var combined = otherIncome + taxBase;
        var taxOnCombined = progressiveTax(combined);
        var taxOnOther = progressiveTax(otherIncome);
        formula.push('С 2027 года ставка зависит от всех доходов за год. Базу продажи считают отдельно: вычет и расходы уменьшают только её.');
        formula.push(otherIncome
          ? 'Другие доходы за год: ' + formatMoneyPlain(otherIncome) + '. Для ставки складывают базы: ' + formatMoneyPlain(otherIncome) + ' + ' + formatMoneyPlain(taxBase) + ' = ' + formatMoneyPlain(combined) + '.'
          : 'Другие доходы за год не указаны, в расчёте они равны 0 ₽. Если есть зарплата или иной доход, ставка может стать выше.');
        formula.push('Налог с продажи = налог(' + formatMoneyPlain(combined) + ') − налог(' + formatMoneyPlain(otherIncome) + ') = ' + formatMoneyPlain(taxOnCombined) + ' − ' + formatMoneyPlain(taxOnOther) + ' = ' + formatMoneyPlain(tax) + '.');
        formula.push(formatSaleBrackets(saleBracketParts(taxBase, otherIncome), tax));
      } else {
        tax = residentTax(taxBase);
        formula.push(taxBase <= 2400000
          ? 'Налог = ' + formatMoneyPlain(taxBase) + ' × 13% = ' + formatMoneyPlain(tax) + ' (база не больше 2 400 000 ₽).'
          : 'Налог = 312 000 ₽ + (' + formatMoneyPlain(taxBase) + ' − 2 400 000 ₽) × 15% = ' + formatMoneyPlain(tax) + '.');
      }
      need3ndfl = !(tax === 0 && salePrice <= threshold && cadastralFloor <= threshold);
      if (tax === 0 && (salePrice > threshold || cadastralFloor > threshold)) need3ndfl = true;
    }

    var saleYear = sale ? sale.y : new Date().getFullYear();
    var wait = null;
    if (start && sale && firstFreeDate && reason !== 'family' && reason !== 'holding' && reason !== 'error') {
      var remain = cmpDate(firstFreeDate, sale) > 0 ? durationYMD(sale, firstFreeDate) : { y: 0, m: 0, d: 0 };
      var totalDays = Math.max(1, toUtcDays(firstFreeDate) - toUtcDays(start));
      var doneDays = Math.max(0, Math.min(totalDays, toUtcDays(sale) - toUtcDays(start)));
      wait = {
        firstFreeDate: toISO(firstFreeDate),
        firstFreeLabel: ruDate(firstFreeDate),
        taxFreeDate: toISO(taxFreeDate),
        remaining: remain,
        remainingLabel: ruDuration(remain),
        progress: Math.round((doneDays / totalDays) * 1000) / 10,
        savings: tax,
        blockedByContinuity: residential && !continuous
      };
    }

    return {
      ok: errors.length === 0,
      errors: errors,
      warnings: warnings,
      residential: residential,
      resident: resident,
      share: share,
      sharePartial: sharePartial,
      singleContract: singleContract,
      minYears: minYears,
      acquisitionHint: acq.hint,
      duration: duration,
      durationLabel: duration ? ruDuration(duration) : '',
      taxFreeDate: taxFreeDate ? toISO(taxFreeDate) : '',
      firstFreeDate: firstFreeDate ? toISO(firstFreeDate) : '',
      holdingOk: holdingOk,
      holdingExempt: holdingExempt,
      continuous: continuous,
      familyOn: familyOn,
      familyMet: familyMet,
      unmetFamily: unmetFamily,
      salePrice: salePrice,
      cadastral: cadastral || 0,
      regionalCoeff: coeff,
      cadastralFloor: cadastralFloor,
      cadastralWarning: cadastralWarning,
      taxableIncome: taxableIncome,
      fixedDeduction: resident ? fixedDeduction : 0,
      expenses: expenses || 0,
      bestDeduction: resident ? bestDeduction : 0,
      deductionKind: deductionKind,
      savedByBest: resident ? savedByBest : 0,
      buyDeduction: buyDeduction,
      taxBase: taxBase,
      tax: tax,
      reason: reason,
      need3ndfl: need3ndfl,
      formula: formula,
      incomeYear: incomeYear,
      otherIncome: progressiveYear && resident ? otherIncome : 0,
      progressiveYear: progressiveYear,
      saleYear: saleYear,
      deadline3ndfl: '30 апреля ' + (saleYear + 1) + ' г.',
      deadlinePay: '15 июля ' + (saleYear + 1) + ' г.',
      deadline3ndflBare: '30 апреля ' + (saleYear + 1),
      deadlinePayBare: '15 июля ' + (saleYear + 1),
      wait: wait,
      familyLabels: FAMILY_LABELS
    };
  }

  function resultText(result, input) {
    var lines = [
      'Калькулятор НДФЛ при продаже недвижимости в РФ (2026 и 2027 годы)',
      'Справочный расчёт, не налоговая консультация.',
      '',
      'Налог: ' + formatMoneyPlain(result.tax),
      'Основание: ' + reasonLabel(result),
      'Срок владения: ' + (result.durationLabel || '—') + ', минимум ' + result.minYears + ' г.',
      'Доход для налога: ' + formatMoneyPlain(result.taxableIncome),
      'Налоговая база: ' + formatMoneyPlain(result.taxBase)
    ];
    if (result.cadastralWarning) lines.push('Внимание: кадастровый минимум выше цены договора.');
    result.formula.forEach(function (line, i) {
      lines.push((i + 1) + '. ' + line);
    });
    if (result.need3ndfl) {
      lines.push('3-НДФЛ: до ' + result.deadline3ndflBare + ' г.');
      if (result.tax > 0) lines.push('Уплата налога: до ' + result.deadlinePayBare + ' г.');
    } else if (result.reason === 'holding') {
      lines.push('3-НДФЛ по этой продаже не нужна: срок владения выдержан.');
    }
    if (input) {
      lines.push('');
      lines.push('Цена договора: ' + formatMoneyPlain(result.salePrice));
    }
    return lines.join('\n');
  }

  function reasonLabel(result) {
    if (result.reason === 'family') return 'Освобождение для семей с 2+ детьми (п. 2.1 ст. 217.1 НК РФ)';
    if (result.reason === 'holding') return 'Освобождение по сроку владения (ст. 217.1 НК РФ)';
    if (result.reason === 'nonresident') return 'Нерезидент, ставка 30%';
    if (result.reason === 'error') return 'Недостаточно данных';
    return 'Общий расчёт после вычета';
  }

  var api = {
    ACQ: ACQ,
    FAMILY_LABELS: FAMILY_LABELS,
    calculate: calculate,
    defaultInput: defaultInput,
    parseShare: parseShare,
    parseMoney: parseMoney,
    formatMoney: formatMoney,
    formatMoneyPlain: formatMoneyPlain,
    resultText: resultText,
    reasonLabel: reasonLabel,
    isoToday: isoToday,
    residentTax: residentTax,
    progressiveTax: progressiveTax,
    saleTax2027: saleTax2027,
    saleBracketParts: saleBracketParts,
    parseIncomeYear: parseIncomeYear
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.NdflCalc = api;

  if (typeof document === 'undefined') return;

  function $(sel, node) {
    return (node || document).querySelector(sel);
  }
  function $$(sel, node) {
    return Array.prototype.slice.call((node || document).querySelectorAll(sel));
  }

  function formatMoneyInput(el) {
    var n = parseMoney(el.value);
    if (n === null) return;
    el.value = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }

  function readForm(form) {
    var family = [1, 2, 3, 4, 5].map(function (i) {
      var box = form.querySelector('[name="family' + i + '"]');
      return !!(box && box.checked);
    });
    var typeEl = form.querySelector('[name="propertyType"]:checked');
    var resEl = form.querySelector('[name="resident"]:checked');
    var contractEl = form.querySelector('[name="singleContract"]:checked');
    return {
      propertyType: typeEl ? typeEl.value : 'residential',
      resident: !resEl || resEl.value === 'resident',
      share: form.share.value,
      singleContract: !contractEl || contractEl.value === 'single',
      acquisition: form.acquisition.value,
      soleHousing: form.soleHousing.checked,
      startDate: form.startDate.value,
      saleDate: form.saleDate.value,
      continuous: form.continuous.checked,
      familyToggle: form.familyToggle.checked,
      family: family,
      salePrice: form.salePrice.value,
      cadastral: form.cadastral.value,
      regionalCoeff: form.regionalCoeff.value,
      expenses: form.expenses.value,
      buyDeductionOn: form.buyDeductionOn.checked,
      buyDeduction: form.buyDeduction.value,
      incomeYear: form.incomeYear ? form.incomeYear.value : 2027,
      otherIncome: form.otherIncome ? form.otherIncome.value : '0'
    };
  }

  function setHidden(el, hide) {
    if (!el) return;
    el.hidden = !!hide;
  }

  function syncUi(form, result) {
    var residential = result.residential;
    setHidden($('#sole-wrap', form), !residential);
    setHidden($('#continuous-wrap', form), !residential);
    setHidden($('#family-step', form), !residential);
    setHidden($('#buy-wrap', form), !(residential && result.resident));
    setHidden($('#buy-amount', form), !(residential && result.resident && form.buyDeductionOn.checked));
    setHidden($('#other-income-wrap', form), !(result.progressiveYear && result.resident));
    setHidden($('#share-mode', form), !result.sharePartial);
    setHidden($('#family-conditions', form), !form.familyToggle.checked);
    $('#acq-hint', form).textContent = result.acquisitionHint;
    $$('.coeff-btn', form).forEach(function (btn) {
      btn.classList.toggle('is-on', Number(btn.getAttribute('data-coeff')) === Number(form.regionalCoeff.value));
    });
  }

  function renderResult(result) {
    var panel = $('#ndfl-result');
    if (!panel) return;
    var taxClass = result.tax === 0 && result.ok ? 'is-zero' : 'is-due';
    var html = '';
    html += '<div class="ndfl-result__head">';
    html += '<p class="ndfl-kicker">Налог к уплате</p>';
    html += '<p class="ndfl-tax ' + taxClass + '" data-tax>' + (result.ok ? formatMoney(result.tax) : '—') + '</p>';
    html += '<p class="ndfl-reason">' + reasonLabel(result) + '</p>';
    html += '</div>';

    if (result.errors.length) {
      html += '<div class="ndfl-banner ndfl-banner--err"><b>Нужно уточнить данные</b><ul>' +
        result.errors.map(function (m) { return '<li>' + escapeHtml(m) + '</li>'; }).join('') +
        '</ul></div>';
    }
    if (result.cadastralWarning) {
      html += '<div class="ndfl-banner ndfl-banner--warn" data-cadastral-warning><b>Кадастровый минимум выше цены договора.</b> Для налога доход считают не ниже ' +
        formatMoney(result.cadastralFloor) + ' (кадастровая стоимость × коэффициент × доля). Занижать цену в договоре рискованно.</div>';
    }
    result.warnings.forEach(function (w) {
      if (result.cadastralWarning && w.indexOf('Кадастровый минимум') === 0) return;
      html += '<div class="ndfl-banner ndfl-banner--warn">' + escapeHtml(w) + '</div>';
    });
    if (result.familyOn && !result.familyMet && result.unmetFamily.length) {
      html += '<div class="ndfl-banner ndfl-banner--note"><b>Льгота для семей пока не применяется.</b> Не отмечены условия:<ul>' +
        result.unmetFamily.map(function (m) { return '<li>' + escapeHtml(m) + '</li>'; }).join('') +
        '</ul>Дальше идёт обычный расчёт.</div>';
    }
    if (result.familyMet) {
      html += '<div class="ndfl-banner ndfl-banner--ok"><b>Освобождение для семей с 2+ детьми (п. 2.1 ст. 217.1 НК РФ).</b> Налог 0 ₽ независимо от срока владения.</div>';
    }

    if (result.ok && result.resident && result.reason === 'standard') {
      html += '<div class="ndfl-block"><h3>Какой вычет выгоднее</h3>';
      html += '<p>Фиксированный вычет: <b>' + formatMoney(result.fixedDeduction) + '</b>. Подтверждённые расходы: <b>' + formatMoney(result.expenses) + '</b>.</p>';
      html += '<p>В расчёт взят ' + (result.deductionKind === 'expenses' ? 'вариант с расходами' : 'фиксированный вычет') +
        '. Разница между вариантами — ' + formatMoney(result.savedByBest) + ' дохода, который не попадёт в базу при выборе большего вычета.</p></div>';
    }

    if (result.wait) {
      html += '<div class="ndfl-block"><h3>Сколько подождать до 0 ₽</h3>';
      if (result.wait.blockedByContinuity) {
        html += '<p>Если владение было с перерывом, ожидание само по себе не даёт освобождения по сроку в правилах 2026 года.</p>';
      }
      html += '<div class="ndfl-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + result.wait.progress + '"><span style="width:' + result.wait.progress + '%"></span></div>';
      html += '<p>Без налога по сроку владения продажа возможна с <b>' + escapeHtml(result.wait.firstFreeLabel) + '</b></p>';
      html += '<p>От указанной даты продажи осталось: <b>' + escapeHtml(result.wait.remainingLabel) + '</b>.</p>';
      html += '<p>Если дождаться этой даты и сохранить остальные условия, налог может стать 0 ₽. Сейчас расчёт показывает ' + formatMoney(result.wait.savings) + '.</p></div>';
    } else if (result.reason === 'holding') {
      html += '<div class="ndfl-block"><h3>Срок владения выдержан</h3><p>Продажа освобождена от НДФЛ. Ждать дальше не нужно.</p></div>';
    }

    if (result.ok && result.formula.length) {
      html += '<div class="ndfl-block"><h3>Как получилась сумма</h3><ol class="ndfl-formula">';
      result.formula.forEach(function (line) {
        html += '<li>' + escapeHtml(line) + '</li>';
      });
      html += '</ol></div>';
    }

    if (result.ok) {
      html += '<div class="ndfl-block"><h3>Сроки отчётности</h3>';
      if (!result.need3ndfl && result.reason === 'holding') {
        html += '<p>Декларация 3-НДФЛ по этой продаже не нужна: минимальный срок владения истёк.</p>';
      } else {
        html += '<p>Декларацию 3-НДФЛ подают до <b>' + escapeHtml(result.deadline3ndflBare) + ' г.</b></p>';
        if (result.tax === 0) {
          html += '<p>Если налог стал нулевым из‑за расходов или вычета, а цена продажи выше ' +
            (result.residential ? '1 000 000 ₽' : '250 000 ₽') +
            ', декларацию всё равно подают — чтобы показать вычет.</p>';
        } else {
          html += '<p>Налог уплачивают до <b>' + escapeHtml(result.deadlinePayBare) + ' г.</b></p>';
        }
        if (result.reason === 'family') {
          html += '<p>По семейной льготе декларацию обычно подают вместе с документами, которые подтверждают условия п. 2.1 ст. 217.1 НК РФ.</p>';
        }
      }
      html += '</div>';
    }

    html += '<div class="ndfl-actions noprint">';
    html += '<button type="button" class="btn btn--secondary" data-copy-calc>Скопировать расчёт текстом</button>';
    html += '<button type="button" class="btn btn--secondary" data-print-calc>Распечатать / Сохранить в PDF</button>';
    html += '<p class="ndfl-copy-status" data-copy-status role="status"></p>';
    html += '</div>';

    html += '<aside class="ndfl-cta">';
    html += '<p class="eyebrow">Консультация</p>';
    html += '<h3>Сложная сделка, продажа долей или маткапитал?</h3>';
    html += '<p>Проверьте риски и законные способы снижения налога на консультации.</p>';
    html += '<p class="ndfl-cta__price">Консультация — от 3 000 ₽</p>';
    html += '<a class="btn" href="/zapis/">Записаться</a>';
    html += '</aside>';
    html += '<p class="ndfl-disclaimer">Расчёт справочный и не заменяет проверку документов. ' +
      (result.progressiveYear && result.resident
        ? 'Для 2027 года и позже калькулятор учитывает указанные другие доходы только чтобы выбрать ставку. '
        : 'Для 2026 года калькулятор считает ставку только по доходу от продажи и не учитывает другие доходы за год. ') +
      'Калькулятор не учитывает региональное уменьшение срока владения, продажу имущества в предпринимательской деятельности и особые ставки. Итог сверяйте с действующей редакцией НК РФ.</p>';

    panel.innerHTML = html;
    panel.setAttribute('data-reason', result.reason);
    panel.setAttribute('data-tax-value', String(result.tax));
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function recalc() {
    var form = $('#ndfl-form');
    if (!form) return;
    var input = readForm(form);
    var result = calculate(input);
    syncUi(form, result);
    renderResult(result);
    root.__ndflLast = { input: input, result: result };
  }

  function init() {
    var form = $('#ndfl-form');
    if (!form) return;
    if (!form.saleDate.value) form.saleDate.value = isoToday();
    if (!form.share.value) form.share.value = '100%';
    if (!form.regionalCoeff.value) form.regionalCoeff.value = '0.7';
    if (!form.buyDeduction.value) form.buyDeduction.value = '2 000 000';
    if (form.incomeYear && !form.incomeYear.value) form.incomeYear.value = '2027';
    if (form.otherIncome && !String(form.otherIncome.value || '').trim()) form.otherIncome.value = '0';

    form.addEventListener('input', function (e) {
      var t = e.target;
      if (t && t.classList && t.classList.contains('js-money') && t.value) {
        var caret = t.selectionStart;
        var before = t.value;
        formatMoneyInput(t);
        if (document.activeElement === t && caret !== null) {
          var diff = t.value.length - before.length;
          try { t.setSelectionRange(caret + diff, caret + diff); } catch (err) { /* ignore */ }
        }
      }
      recalc();
    });
    form.addEventListener('change', recalc);

    $$('.coeff-btn', form).forEach(function (btn) {
      btn.addEventListener('click', function () {
        form.regionalCoeff.value = btn.getAttribute('data-coeff');
        recalc();
      });
    });

    document.addEventListener('click', function (e) {
      var copyBtn = e.target.closest('[data-copy-calc]');
      var printBtn = e.target.closest('[data-print-calc]');
      if (printBtn) {
        window.print();
        return;
      }
      if (!copyBtn) return;
      var last = root.__ndflLast;
      var text = last ? resultText(last.result, last.input) : '';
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

  function fallbackCopy(text, status) {
    var area = document.createElement('textarea');
    area.value = text;
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); } catch (err) { /* ignore */ }
    document.body.removeChild(area);
    if (status) status.textContent = 'Расчёт скопирован.';
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof globalThis !== 'undefined' ? globalThis : this);
