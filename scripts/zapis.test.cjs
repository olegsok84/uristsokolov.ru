const assert = require('assert');
const fs = require('fs');
const path = require('path');
const lib = require('../zapis/schedule.js');

const yaml = fs.readFileSync(path.join(__dirname, '../data/zapis.yml'), 'utf8');
const data = lib.parse(yaml);

assert.strictEqual(lib.isVisible(data), true);
assert.strictEqual(data.hours_from, '08:00');
assert.strictEqual(data.hours_to, '18:00');
assert.strictEqual(data.slot_minutes, 30);
assert.strictEqual(data.days_ahead, 21);
assert.deepStrictEqual(data.working_days, [1, 2, 3, 4, 5]);
assert.ok(data.days_off.includes('2026-12-23'));
assert.deepStrictEqual(data.busy, []);

const evening = new Date('2026-12-14T15:43:00Z');
const model = lib.build(data, evening);
assert.strictEqual(model.today, '2026-12-14');
assert.strictEqual(model.nowLabel, '14 декабря, 18:43');
const monday = model.days.find((day) => day.iso === '2026-12-14');
assert.ok(monday && monday.past && monday.slots.length === 0, 'у понедельника нет прошедших слотов');
assert.ok(!model.days.some((day) => day.iso === '2026-12-10'), 'прошлая дата из файла не показывается');
assert.ok(!JSON.stringify(model).includes('имя') && !JSON.stringify(model.days).includes('@'));

const tuesday = model.days.find((day) => day.iso === '2026-12-15');
assert.ok(tuesday);
assert.strictEqual(tuesday.weekday, 2);
assert.deepStrictEqual(tuesday.slots.map((slot) => slot.time), [
  '08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '12:00', '12:30', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30',
  '16:00', '16:30', '17:00', '17:30'
]);
assert.strictEqual(tuesday.slots.find((slot) => slot.time === '10:00').busy, false);
assert.strictEqual(tuesday.slots.find((slot) => slot.time === '10:30').busy, false);
assert.strictEqual(tuesday.slots.find((slot) => slot.time === '15:00').busy, false);
assert.strictEqual(tuesday.slots.find((slot) => slot.time === '15:30').busy, false);
assert.strictEqual(tuesday.slots.find((slot) => slot.time === '08:00').busy, false);
assert.strictEqual(
  tuesday.slots.find((slot) => slot.time === '10:30').message,
  'Здравствуйте! Хочу записаться на консультацию 15.12 в 10:30'
);
assert.strictEqual(
  tuesday.slots.find((slot) => slot.time === '08:00').message,
  'Здравствуйте! Хочу записаться на консультацию 15.12 в 08:00'
);
assert.ok(tuesday.slots[0].url.startsWith('https://t.me/Juristsokolov?text='));
assert.strictEqual(
  decodeURIComponent(tuesday.slots[0].url.split('?text=')[1]),
  'Здравствуйте! Хочу записаться на консультацию 15.12 в 08:00'
);
assert.ok(!tuesday.slots.some((slot) => slot.time === '18:00'));
assert.strictEqual(tuesday.slots[tuesday.slots.length - 1].time, '17:30');

const saturday = model.days.find((day) => day.iso === '2026-12-19');
assert.strictEqual(saturday.off, true);
assert.strictEqual(saturday.slots.length, 0);

const dayOff = model.days.find((day) => day.iso === '2026-12-23');
assert.strictEqual(dayOff.off, true);

const last = model.days[model.days.length - 1];
assert.strictEqual(last.iso, '2027-01-03');

const morning = lib.build(data, new Date('2026-12-15T06:30:00Z'));
const sameMorning = morning.days.find((day) => day.iso === '2026-12-15');
assert.strictEqual(sameMorning.slots[0].time, '10:00');
assert.strictEqual(sameMorning.slots[0].busy, false);
assert.strictEqual(sameMorning.slots.find((slot) => slot.time === '09:30'), undefined);
assert.strictEqual(sameMorning.slots[sameMorning.slots.length - 1].time, '17:30');

const hidden = lib.parse('visible: false\nhours_from: "09:00"\nhours_to: "12:00"\nslot_minutes: 30\ndays_ahead: 14\nworking_days: [1, 2, 3, 4, 5]\n');
assert.strictEqual(lib.isVisible(hidden), false);
const short = lib.build(hidden, evening);
const firstOpen = short.days.find((day) => day.slots.length);
assert.strictEqual(firstOpen.slots[0].time, '09:00');
assert.strictEqual(firstOpen.slots.length, 6);
assert.strictEqual(short.days[short.days.length - 1].iso, '2026-12-27');

assert.strictEqual(lib.isVisible(lib.parse('visible: true # открыто\n')), true);
assert.strictEqual(lib.isVisible(lib.parse('# комментарий\nvisible: false\n')), false);
assert.throws(() => lib.parse('это не расписание\n'));

const html = fs.readFileSync(path.join(__dirname, '../zapis/index.html'), 'utf8');
assert.ok(!/<form[\s>]/i.test(html));
assert.ok(!/<input[\s>]/i.test(html));
assert.ok(!/<textarea[\s>]/i.test(html));
assert.ok(!/<select[\s>]/i.test(html));
assert.ok(!html.includes('juristsokolov@mail.ru'));
assert.ok(!html.includes('+7 920 382-95-93'));
assert.ok(!html.includes('+79203829593'));
assert.ok(html.includes('+7 920 382 95 93 (замените пробелы)'));
assert.ok(html.includes('jurist и sokolov, затем @mail.ru'));
assert.ok(html.includes('Консультация — от 3 000 ₽'));
assert.ok(html.includes('Проверка объекта недвижимости — 30 000 ₽. Точную стоимость называю после знакомства с ситуацией и фиксирую до начала работы — в процессе цена не меняется.'));
assert.ok(html.includes('Запись через сайт временно недоступна — напишите в Telegram'));
assert.ok(html.includes('index, follow'));
assert.ok(html.includes('data-zapis-robots'));
assert.ok(fs.readFileSync(path.join(__dirname, '../zapis/zapis.js'), 'utf8').includes('noindex, nofollow'));
assert.ok(fs.readFileSync(path.join(__dirname, '../sitemap.xml'), 'utf8').includes('/zapis/'));
assert.ok(!fs.readFileSync(path.join(__dirname, '../sitemap.xml'), 'utf8').includes('/thank-you/'));
assert.ok(!fs.readFileSync(path.join(__dirname, '../sitemap.xml'), 'utf8').includes('/tg-zapis/'));

const tgHtml = fs.readFileSync(path.join(__dirname, '../tg-zapis/index.html'), 'utf8');
assert.ok(tgHtml.includes('noindex, nofollow'));
assert.ok(tgHtml.includes('Консультация — от 3 000 ₽'));
assert.ok(tgHtml.includes('Проверка объекта недвижимости — 30 000 ₽. Точную стоимость называю после знакомства с ситуацией и фиксирую до начала работы — в процессе цена не меняется.'));
assert.ok(tgHtml.includes('Онлайн'));
assert.ok(tgHtml.includes('Очно в Костроме'));
assert.ok(tgHtml.includes('https://uristsokolov.ru/privacy/'));
assert.ok(!tgHtml.includes('juristsokolov@mail.ru'));
assert.ok(!tgHtml.includes('+7 920 382-95-93'));
assert.ok(!tgHtml.includes('+79203829593'));
assert.ok(!/cdn\.|googleapis|telegram\.org\/js/i.test(tgHtml));
assert.ok(tgHtml.includes('./telegram-web-app.js'));

const slots = JSON.parse(fs.readFileSync(path.join(__dirname, '../tg-zapis/slots.json'), 'utf8'));
assert.strictEqual(slots.hours_from, '08:00');
assert.strictEqual(slots.hours_to, '18:00');
assert.strictEqual(slots.slot_minutes, 30);
assert.deepStrictEqual(slots.busy, []);
assert.ok(!JSON.stringify(slots).includes('@'));

const privacy = fs.readFileSync(path.join(__dirname, '../privacy/index.html'), 'utf8');
assert.ok(privacy.includes('Обычные страницы сайта'));
assert.ok(privacy.includes('/tg-zapis/'));
assert.ok(privacy.includes('152-ФЗ'));
assert.ok(!privacy.toLowerCase().includes('due diligence'));

console.log('zapis tests ok');
