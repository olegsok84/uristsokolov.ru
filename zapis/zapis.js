(() => {
  const loading = document.querySelector('[data-zapis-loading]');
  const visibleBox = document.querySelector('[data-zapis-visible]');
  const hiddenBox = document.querySelector('[data-zapis-hidden]');
  const calendar = document.querySelector('[data-zapis-calendar]');
  const robots = document.querySelector('[data-zapis-robots]');
  const status = document.querySelector('[data-zapis-status]');
  const nowLine = document.querySelector('[data-zapis-now]');
  const ready = window.__zapisReady || Promise.resolve(null);

  function showHidden() {
    if (loading) loading.hidden = true;
    if (visibleBox) visibleBox.hidden = true;
    if (hiddenBox) hiddenBox.hidden = false;
    if (robots) robots.setAttribute('content', 'noindex, nofollow');
  }

  function monthName(iso) {
    const names = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
    const parts = iso.split('-');
    return Number(parts[2]) + ' ' + names[Number(parts[1]) - 1];
  }

  function weekLabel(startIso) {
    const endIso = window.ZapisLib.addIsoDays(startIso, 6);
    const sameMonth = startIso.slice(0, 7) === endIso.slice(0, 7);
    if (sameMonth) {
      return Number(startIso.slice(8)) + '–' + monthName(endIso);
    }
    return monthName(startIso) + ' – ' + monthName(endIso);
  }

  function setStatus(copied, message) {
    if (!status) return;
    status.textContent = copied
      ? 'Открыт Telegram. Текст скопирован: «' + message + '». Если поле пустое — вставьте его. Слот подтверждается после ответа юриста.'
      : 'Открыт Telegram с текстом «' + message + '». Если поле пустое, выделите эту фразу и вставьте её. Слот подтверждается после ответа юриста.';
  }

  function render(model) {
    if (nowLine) {
      nowLine.textContent = 'Сейчас по Москве ' + model.nowLabel + '. Показаны ближайшие дни, ' + model.hoursLabel + ', окно ' + model.slotMinutes + ' мин. Прошедшие слоты скрыты.';
    }
    calendar.replaceChildren();
    if (!model.days.length) {
      const empty = document.createElement('p');
      empty.className = 'zapis-empty';
      empty.textContent = 'В ближайшие недели окон нет. Напишите в Telegram — договоримся о времени.';
      calendar.append(empty);
      return;
    }

    const weeks = new Map();
    model.days.forEach((day) => {
      if (!weeks.has(day.weekStart)) weeks.set(day.weekStart, []);
      weeks.get(day.weekStart).push(day);
    });

    const dow = document.createElement('div');
    dow.className = 'zapis-dow';
    dow.setAttribute('aria-hidden', 'true');
    ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].forEach((name) => {
      const cell = document.createElement('span');
      cell.textContent = name;
      dow.append(cell);
    });
    calendar.append(dow);

    weeks.forEach((days, startIso) => {
      const block = document.createElement('section');
      block.className = 'zapis-week-block';
      const title = document.createElement('h2');
      title.className = 'zapis-week-title';
      title.textContent = weekLabel(startIso);
      const grid = document.createElement('div');
      grid.className = 'zapis-week';
      days.forEach((day) => {
        const card = document.createElement('article');
        card.className = 'zapis-day' + (day.off ? ' zapis-day--off' : '') + (day.past ? ' zapis-day--past' : '') + (day.today && !day.past ? ' zapis-day--today' : '');
        card.style.setProperty('--col', String(day.weekday));
        const heading = document.createElement('h3');
        heading.textContent = day.today ? day.title + ', сегодня' : day.title;
        card.append(heading);
        if (day.past) {
          const past = document.createElement('p');
          past.className = 'zapis-off';
          past.textContent = 'уже прошло';
          card.append(past);
        } else if (day.off) {
          const off = document.createElement('p');
          off.className = 'zapis-off';
          off.textContent = 'выходной';
          card.append(off);
        } else if (!day.slots.length) {
          const none = document.createElement('p');
          none.className = 'zapis-empty';
          none.textContent = 'Нет окон';
          card.append(none);
        } else {
          const list = document.createElement('div');
          list.className = 'zapis-slots';
          day.slots.forEach((slot) => {
            if (slot.busy) {
              const busy = document.createElement('span');
              busy.className = 'zapis-slot zapis-slot--busy';
              busy.setAttribute('aria-label', slot.time + ', занято');
              const time = document.createElement('span');
              time.className = 'zapis-slot__time';
              time.textContent = slot.time;
              const mark = document.createElement('span');
              mark.className = 'zapis-slot__mark';
              mark.textContent = 'занято';
              busy.append(time, mark);
              list.append(busy);
            } else {
              const link = document.createElement('a');
              link.className = 'zapis-slot zapis-slot--free';
              link.href = slot.url;
              link.target = '_blank';
              link.rel = 'noopener noreferrer';
              link.dataset.goal = 'click_telegram';
              link.textContent = slot.time;
              link.setAttribute('aria-label', 'Свободно, ' + day.title + ', ' + slot.time + '. Откроется Telegram');
              link.addEventListener('click', () => {
                const write = navigator.clipboard && navigator.clipboard.writeText
                  ? navigator.clipboard.writeText(slot.message)
                  : Promise.reject(new Error('clipboard'));
                write.then(() => setStatus(true, slot.message), () => setStatus(false, slot.message));
              });
              list.append(link);
            }
          });
          card.append(list);
        }
        grid.append(card);
      });
      block.append(title, grid);
      calendar.append(block);
    });
  }

  ready.then((result) => {
    if (!result || !result.lib || !result.lib.isVisible(result.data)) {
      showHidden();
      return;
    }
    let model;
    try {
      model = result.lib.build(result.data, new Date());
    } catch (error) {
      showHidden();
      return;
    }
    if (loading) loading.hidden = true;
    if (hiddenBox) hiddenBox.hidden = true;
    if (visibleBox) visibleBox.hidden = false;
    if (robots) robots.setAttribute('content', 'index, follow');
    render(model);
  }).catch(() => showHidden());
})();
