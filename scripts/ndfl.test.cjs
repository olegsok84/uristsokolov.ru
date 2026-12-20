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
    buyDeduction: '2000000'
  }, extra || {});
}

// 1) 8M sale, 7M cadastral (0.7), 2 yrs, non-sole, no expenses → 1 002 000 ₽
const c1 = calc.calculate(base());
assert.strictEqual(c1.ok, true, c1.errors.join('; '));
assert.strictEqual(c1.cadastralFloor, 4900000);
assert.strictEqual(c1.taxableIncome, 8000000);
assert.strictEqual(c1.taxBase, 7000000);
assert.strictEqual(c1.tax, 1002000);
assert.strictEqual(c1.reason, 'standard');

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

const html = fs.readFileSync(path.join(__dirname, '../kalkulyator-ndfl/index.html'), 'utf8');
assert.ok(html.includes('Калькулятор НДФЛ при продаже недвижимости в РФ (актуально на 2026 год)'));
assert.ok(html.includes('Консультация — от 3 000 ₽'));
assert.ok(html.includes('href="/zapis/"'));
assert.ok(!html.includes('juristsokolov@mail.ru'));
assert.ok(!html.includes('+7 920 382-95-93'));
assert.ok(!html.toLowerCase().includes('due diligence'));
assert.ok(!/cdn\.|googleapis|fonts.google/i.test(html));
assert.ok(html.includes('/kalkulyator-ndfl/app.js'));
assert.ok(html.includes('/kalkulyator-ndfl/app.css'));

const sitemap = fs.readFileSync(path.join(__dirname, '../sitemap.xml'), 'utf8');
assert.ok(sitemap.includes('/kalkulyator-ndfl/'));

const privacy = fs.readFileSync(path.join(__dirname, '../privacy/index.html'), 'utf8');
assert.ok(privacy.includes('калькуляторе НДФЛ') || privacy.includes('калькулятор НДФЛ'));

console.log('ndfl tests ok');
console.log('case1', c1.tax);
console.log('case2', c2.tax, 'warning', c2.cadastralWarning);
console.log('case3', c3.tax);
console.log('case4', c4.tax, c4.reason, '3ndfl', c4.need3ndfl);
