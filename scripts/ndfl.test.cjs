const assert = require('assert');
const fs = require('fs');
const path = require('path');
const calc = require('../kalkulyator-ndfl/app.js');

function base(extra) {
  return Object.assign({
    propertyType: 'residential',
    resident: true,
    share: '100%',
    singleContract: true,
    acquisition: 'dkp',
    soleHousing: false,
    startDate: '2024-01-15',
    saleDate: '2026-01-15',
    continuous: true,
    familyToggle: false,
    family: [false, false, false, false, false],
    salePrice: '8000000',
    cadastral: '7000000',
    regionalCoeff: 0.7,
    expenses: '',
    buyDeductionOn: false,
    buyDeduction: '2000000',
    incomeYear: 2026,
    otherIncome: '0'
  }, extra || {});
}

function saleBaseInput(extra) {
  return base(Object.assign({
    salePrice: '4000000',
    cadastral: '',
    expenses: '',
    startDate: '2024-01-15',
    saleDate: '2026-06-01'
  }, extra || {}));
}

// 1) 8M sale, 7M cadastral (0.7), 2 yrs, non-sole, no expenses → 1 002 000 ₽ in 2026
const c1 = calc.calculate(base());
assert.strictEqual(c1.ok, true, c1.errors.join('; '));
assert.strictEqual(c1.cadastralFloor, 4900000);
assert.strictEqual(c1.taxableIncome, 8000000);
assert.strictEqual(c1.taxBase, 7000000);
assert.strictEqual(c1.tax, 1002000);
assert.strictEqual(c1.reason, 'standard');
assert.ok(c1.formula.some(function (line) {
  return line.indexOf('312 000 ₽ + (7 000 000 ₽ − 2 400 000 ₽) × 15%') !== -1;
}));

// 2) 2.5M sale, 4M cadastral (0.7 → 2.8M), no expenses → 234 000 ₽ + cadastral warning
const c2 = calc.calculate(base({
  salePrice: '2500000',
  cadastral: '4000000',
  startDate: '2023-06-01',
  saleDate: '2026-06-01'
}));
assert.strictEqual(c2.ok, true, c2.errors.join('; '));
assert.strictEqual(c2.cadastralFloor, 2800000);
assert.strictEqual(c2.taxableIncome, 2800000);
assert.strictEqual(c2.cadastralWarning, true);
assert.strictEqual(c2.taxBase, 1800000);
assert.strictEqual(c2.tax, 234000);

// 3) 5M buy, 6M sale, 7.2M cadastral (0.7), 1 yr → 130 000 ₽
const c3 = calc.calculate(base({
  salePrice: '6000000',
  cadastral: '7200000',
  expenses: '5000000',
  startDate: '2025-03-01',
  saleDate: '2026-03-01'
}));
assert.strictEqual(c3.ok, true, c3.errors.join('; '));
assert.strictEqual(c3.cadastralFloor, 5040000);
assert.strictEqual(c3.taxableIncome, 6000000);
assert.strictEqual(c3.bestDeduction, 5000000);
assert.strictEqual(c3.taxBase, 1000000);
assert.strictEqual(c3.tax, 130000);

// 4) DKP 3 yrs + 1 day, sole housing → 0 ₽ (no 3-NDFL)
const c4 = calc.calculate(base({
  soleHousing: true,
  startDate: '2023-01-10',
  saleDate: '2026-01-11',
  salePrice: '8000000',
  cadastral: '7000000',
  expenses: ''
}));
assert.strictEqual(c4.ok, true, c4.errors.join('; '));
assert.strictEqual(c4.minYears, 3);
assert.strictEqual(c4.taxFreeDate, '2026-01-10');
assert.strictEqual(c4.firstFreeDate, '2026-01-11');
assert.strictEqual(c4.tax, 0);
assert.strictEqual(c4.reason, 'holding');
assert.strictEqual(c4.need3ndfl, false);

assert.strictEqual(calc.parseShare('1/2'), 0.5);
assert.strictEqual(calc.parseShare('1/3') > 0.333 && calc.parseShare('1/3') < 0.334, true);
assert.strictEqual(calc.parseShare('50%'), 0.5);

assert.strictEqual(calc.residentTax(3000000), 402000);
assert.strictEqual(calc.progressiveTax(2400000), 312000);
assert.strictEqual(calc.progressiveTax(5000000), 702000);
assert.strictEqual(calc.progressiveTax(2000000), 260000);
assert.strictEqual(calc.progressiveTax(20000000), 3402000);
assert.strictEqual(calc.progressiveTax(50000000), 9402000);
assert.strictEqual(calc.saleTax2027(3000000, 2000000), 442000);

const y2026 = calc.calculate(saleBaseInput({ incomeYear: 2026, otherIncome: '2000000' }));
assert.strictEqual(y2026.ok, true, y2026.errors.join('; '));
assert.strictEqual(y2026.taxBase, 3000000);
assert.strictEqual(y2026.tax, 402000);
assert.strictEqual(y2026.progressiveYear, false);
assert.ok(y2026.formula.some(function (line) {
  return line.indexOf('312 000 ₽ + (3 000 000 ₽ − 2 400 000 ₽) × 15%') !== -1;
}));

const y2027zero = calc.calculate(saleBaseInput({
  incomeYear: 2027,
  saleDate: '2027-06-01',
  otherIncome: '0'
}));
assert.strictEqual(y2027zero.ok, true, y2027zero.errors.join('; '));
assert.strictEqual(y2027zero.taxBase, 3000000);
assert.strictEqual(y2027zero.tax, 402000);
assert.strictEqual(y2027zero.progressiveYear, true);
assert.ok(y2027zero.formula.some(function (line) {
  return line.indexOf('С 2027 года ставка зависит от всех доходов за год') !== -1;
}));
assert.ok(y2027zero.formula.some(function (line) {
  return line.indexOf('2 400 000 ₽ × 13% + 600 000 ₽ × 15%') !== -1;
}));

const y2027salary = calc.calculate(saleBaseInput({
  incomeYear: 2027,
  saleDate: '2027-06-01',
  otherIncome: '2000000'
}));
assert.strictEqual(y2027salary.ok, true, y2027salary.errors.join('; '));
assert.strictEqual(y2027salary.taxBase, 3000000);
assert.strictEqual(y2027salary.otherIncome, 2000000);
assert.strictEqual(y2027salary.tax, 442000);
assert.ok(y2027salary.formula.some(function (line) {
  return line.indexOf('400 000 ₽ × 13% + 2 600 000 ₽ × 15%') !== -1;
}));

const y2027high = calc.calculate(base({
  incomeYear: 2027,
  saleDate: '2027-01-15',
  otherIncome: '0'
}));
assert.strictEqual(y2027high.ok, true, y2027high.errors.join('; '));
assert.strictEqual(y2027high.taxBase, 7000000);
assert.strictEqual(y2027high.tax, 1062000);

const y2028 = calc.calculate(saleBaseInput({
  incomeYear: 2028,
  saleDate: '2028-06-01',
  otherIncome: '2000000'
}));
assert.strictEqual(y2028.tax, 442000);
assert.strictEqual(y2028.progressiveYear, true);

const defaultYear = calc.calculate(saleBaseInput({
  incomeYear: undefined,
  saleDate: '2027-06-01',
  otherIncome: '2000000'
}));
assert.strictEqual(calc.defaultInput().incomeYear, 2027);
assert.strictEqual(defaultYear.incomeYear, 2027);
assert.strictEqual(defaultYear.tax, 442000);

const nonres = calc.calculate(saleBaseInput({
  resident: false,
  incomeYear: 2027,
  saleDate: '2027-06-01',
  otherIncome: '2000000'
}));
assert.strictEqual(nonres.reason, 'nonresident');
assert.strictEqual(nonres.taxBase, 4000000);
assert.strictEqual(nonres.tax, 1200000);

const html = fs.readFileSync(path.join(__dirname, '../kalkulyator-ndfl/index.html'), 'utf8');
assert.ok(html.includes('Калькулятор НДФЛ при продаже недвижимости в РФ (2026 и 2027 годы)'));
assert.ok(html.includes('Год продажи (получения дохода)'));
assert.ok(html.includes('Другие доходы за год (зарплата и прочее), ₽'));
assert.ok(html.includes('value="2027" selected'));
assert.ok(html.includes('Консультация — от 3 000 ₽'));
assert.ok(html.includes('href="/zapis/"'));
assert.ok(!html.includes('juristsokolov@mail.ru'));
assert.ok(!html.includes('+7 920 382-95-93'));
assert.ok(!html.toLowerCase().includes('due diligence'));
assert.ok(!/cdn\.|googleapis|fonts.google/i.test(html));
assert.ok(html.includes('/kalkulyator-ndfl/app.js'));
assert.ok(html.includes('/kalkulyator-ndfl/app.css'));
assert.ok(!html.includes('актуально на 2026 год'));

const sitemap = fs.readFileSync(path.join(__dirname, '../sitemap.xml'), 'utf8');
assert.ok(sitemap.includes('/kalkulyator-ndfl/'));

const privacy = fs.readFileSync(path.join(__dirname, '../privacy/index.html'), 'utf8');
assert.ok(privacy.includes('калькуляторе НДФЛ') || privacy.includes('калькулятор НДФЛ'));

console.log('ndfl tests ok');
console.log('case1', c1.tax);
console.log('case2', c2.tax, 'warning', c2.cadastralWarning);
console.log('case3', c3.tax);
console.log('case4', c4.tax, c4.reason, '3ndfl', c4.need3ndfl);
console.log('2026 base 3m', y2026.tax);
console.log('2027 base 3m other 0', y2027zero.tax);
console.log('2027 base 3m salary 2m', y2027salary.tax);
console.log('2027 base 7m', y2027high.tax);
