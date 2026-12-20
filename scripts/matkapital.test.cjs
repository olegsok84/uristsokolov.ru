const assert = require('assert');
const fs = require('fs');
const path = require('path');
const calc = require('../kalkulyator-matkapital/app.js');

function almost(a, b, eps) {
  assert.ok(Math.abs(a - b) <= (eps || 1e-9), a + ' != ' + b);
}

function checkInvariant(result) {
  assert.strictEqual(result.ok, true, (result.errors || []).join('; '));
  almost(result.sumShare, 1, 1e-12);
  almost(result.sumArea, result.area, 1e-9);
  const fracSum = result.rows.reduce(function (s, row) { return s + row.n / row.d; }, 0);
  almost(fracSum, 1, 1e-12);
}

function childRows(result) {
  return result.rows.filter(function (row) { return row.role === 'child'; });
}

function parentRows(result) {
  return result.rows.filter(function (row) { return row.role !== 'child'; });
}

// Case 1: 6 000 000 / 600 000 / 60 m², married joint, 2 children
const c1simple = calc.calculate({
  price: 6000000, mk: 600000, area: 60, married: true, children: 2, spouseMode: 'joint', format: 'simple'
});
checkInvariant(c1simple);
childRows(c1simple).forEach(function (row) {
  assert.strictEqual(row.fracPlain, '1/40');
  assert.strictEqual(row.areaText, '1,5');
});
assert.strictEqual(parentRows(c1simple)[0].fracPlain, '38/40');
assert.strictEqual(parentRows(c1simple)[0].reduced.n + '/' + parentRows(c1simple)[0].reduced.d, '19/20');
assert.strictEqual(parentRows(c1simple)[0].areaText, '57');
assert.strictEqual(c1simple.micro, true);
assert.strictEqual(c1simple.notaryNeeded, false);

const c1hundred = calc.calculate({
  price: 6000000, mk: 600000, area: 60, married: true, children: 2, spouseMode: 'joint', format: 'hundredths'
});
checkInvariant(c1hundred);
childRows(c1hundred).forEach(function (row) {
  assert.strictEqual(row.fracPlain, '3/100');
  assert.strictEqual(row.areaText, '1,8');
});
assert.strictEqual(parentRows(c1hundred)[0].fracPlain, '94/100');
assert.strictEqual(parentRows(c1hundred)[0].reduced.n + '/' + parentRows(c1hundred)[0].reduced.d, '47/50');
assert.strictEqual(parentRows(c1hundred)[0].areaText, '56,4');

// Case 2: 5 000 000 / 630 380 / 50 m², married joint, 2 children
const c2hundred = calc.calculate({
  price: 5000000, mk: 630380, area: 50, married: true, children: 2, spouseMode: 'joint', format: 'hundredths'
});
checkInvariant(c2hundred);
childRows(c2hundred).forEach(function (row) {
  assert.strictEqual(row.fracPlain, '4/100');
  assert.strictEqual(row.frac, '4/100 (или 1/25)');
  assert.strictEqual(row.areaText, '2');
});
assert.strictEqual(parentRows(c2hundred)[0].fracPlain, '92/100');
assert.strictEqual(parentRows(c2hundred)[0].frac, '92/100 (или 23/25)');
assert.strictEqual(parentRows(c2hundred)[0].areaText, '46');

const c2simple = calc.calculate({
  price: 5000000, mk: 630380, area: 50, married: true, children: 2, spouseMode: 'joint', format: 'simple'
});
checkInvariant(c2simple);
childRows(c2simple).forEach(function (row) {
  assert.strictEqual(row.fracPlain, '1/31');
  assert.strictEqual(row.areaText, '1,61');
});
assert.strictEqual(parentRows(c2simple)[0].fracPlain, '29/31');
assert.strictEqual(parentRows(c2simple)[0].areaText, '46,77');

// Case 3: case 2 simple + split spouses
const c3 = calc.calculate({
  price: 5000000, mk: 630380, area: 50, married: true, children: 2, spouseMode: 'split', format: 'simple'
});
checkInvariant(c3);
childRows(c3).forEach(function (row) {
  assert.strictEqual(row.fracPlain, '2/62');
  assert.strictEqual(row.frac, '2/62 (или 1/31)');
});
parentRows(c3).forEach(function (row) {
  assert.strictEqual(row.fracPlain, '29/62');
});
assert.strictEqual(c3.notaryNeeded, true);
almost(c3.rows.reduce(function (s, row) { return s + row.n; }, 0) / 62, 1);

// Case 4: MK equals price, one parent, 2 children
const c4 = calc.calculate({
  price: 600000, mk: 600000, area: 40, married: false, children: 2, spouseMode: 'joint', format: 'hundredths'
});
checkInvariant(c4);
c4.rows.forEach(function (row) {
  assert.strictEqual(row.fracPlain, '1/3');
  assert.strictEqual(row.areaText, '13,33');
});
assert.strictEqual(c4.notaryNeeded, false);

// Extra guards
assert.strictEqual(calc.parseArea('54,6'), 54.6);
assert.strictEqual(calc.parseArea('54.6'), 54.6);
assert.strictEqual(calc.parseMoney('630 380 ₽'), 630380);

const capped = calc.calculate({
  price: 500000, mk: 630380, area: 40, married: true, children: 2, spouseMode: 'joint', format: 'hundredths'
});
checkInvariant(capped);
assert.strictEqual(capped.mkCapped, true);
assert.strictEqual(capped.mkShare, 1);
childRows(capped).forEach(function (row) {
  assert.strictEqual(row.fracPlain, '1/4');
});

const html = fs.readFileSync(path.join(__dirname, '../kalkulyator-matkapital/index.html'), 'utf8');
assert.ok(html.includes('Расчёт выполняется локально в браузере, данные никуда не передаются и не сохраняются.'));
assert.ok(html.includes('href="/zapis/"'));
assert.ok(!html.toLowerCase().includes('due diligence'));
assert.ok(!html.includes('juristsokolov@mail.ru'));
assert.ok(!html.includes('+7 920 382-95-93'));
assert.ok(!/cdn\.|googleapis|fonts.google/i.test(html));
assert.ok(html.includes('/kalkulyator-matkapital/app.js'));
assert.ok(html.includes('/kalkulyator-matkapital/app.css'));
assert.ok(calc.CTA_CONFIG.href === '/zapis/');
assert.ok(calc.CTA_CONFIG.price === 'Консультация — от 3 000 ₽');

const sitemap = fs.readFileSync(path.join(__dirname, '../sitemap.xml'), 'utf8');
assert.ok(sitemap.includes('/kalkulyator-matkapital/'));

const privacy = fs.readFileSync(path.join(__dirname, '../privacy/index.html'), 'utf8');
assert.ok(privacy.includes('калькулятор') && privacy.toLowerCase().includes('материнск'));

console.log('matkapital tests ok');
console.log('case1 simple', childRows(c1simple)[0].fracPlain, parentRows(c1simple)[0].fracPlain);
console.log('case1 hundredths', childRows(c1hundred)[0].fracPlain, parentRows(c1hundred)[0].fracPlain);
console.log('case2 hundredths', childRows(c2hundred)[0].frac, parentRows(c2hundred)[0].frac);
console.log('case2 simple', childRows(c2simple)[0].fracPlain, parentRows(c2simple)[0].fracPlain);
console.log('case3', childRows(c3)[0].fracPlain, parentRows(c3)[0].fracPlain);
console.log('case4', c4.rows[0].fracPlain, c4.rows[0].areaText);
