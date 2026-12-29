(() => {
  const METRIKA_ID = 114937792;
  const COOKIE_KEY = 'cookie-choice';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const decode = (codes) => String.fromCharCode.apply(null, codes);
  const phoneText = decode([43, 55, 32, 57, 50, 48, 32, 51, 56, 50, 45, 57, 53, 45, 57, 51]);
  const phoneTel = decode([116, 101, 108, 58, 43, 55, 57, 50, 48, 51, 56, 50, 57, 53, 57, 51]);
  const emailText = decode([106, 117, 114, 105, 115, 116, 115, 111, 107, 111, 108, 111, 118, 64, 109, 97, 105, 108, 46, 114, 117]);
  const emailMailto = decode([109, 97, 105, 108, 116, 111, 58, 106, 117, 114, 105, 115, 116, 115, 111, 107, 111, 108, 111, 118, 64, 109, 97, 105, 108, 46, 114, 117]);

  document.documentElement.classList.add('js');

  $$('[data-contact="tel"]').forEach((node) => { node.href = phoneTel; });
  $$('[data-contact="mailto"]').forEach((node) => { node.href = emailMailto; });
  $$('[data-contact-text="phone"]').forEach((node) => { node.textContent = phoneText; });
  $$('[data-contact-text="email"]').forEach((node) => { node.textContent = emailText; });
  $$('[data-contact="copy"]').forEach((node) => { node.setAttribute('data-copy', phoneText); });
  $$('[data-contact-note="max"]').forEach((node) => {
    node.textContent = `Max: ${phoneText}. Ссылки на личный чат в Max на сайте нет — напишите на этот номер в приложении.`;
  });

  function loadMetrika() {
    if (!METRIKA_ID || window.__metrikaOn) return;
    window.__metrikaOn = true;
    const id = METRIKA_ID;
    (function (m, e, t, r, i, k, a) {
      m[i] = m[i] || function () { (m[i].a = m[i].a || []).push(arguments); };
      m[i].l = 1 * new Date();
      for (var j = 0; j < document.scripts.length; j++) { if (document.scripts[j].src === r) { return; } }
      k = e.createElement(t);
      a = e.getElementsByTagName(t)[0];
      k.async = 1;
      k.src = r;
      a.parentNode.insertBefore(k, a);
    }(window, document, 'script', 'https://mc.yandex.ru/metrika/tag.js?id=' + id, 'ym'));
    window.ym(id, 'init', {
      ssr: true,
      webvisor: true,
      clickmap: true,
      ecommerce: 'dataLayer',
      referrer: document.referrer,
      url: location.href,
      accurateTrackBounce: true,
      trackLinks: true
    });
  }

  function ensureBanner() {
    let banner = $('[data-cookie-banner]');
    if (banner) return banner;
    banner = document.createElement('div');
    banner.className = 'cookie-banner';
    banner.setAttribute('data-cookie-banner', '');
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Файлы cookie');
    banner.hidden = true;
    banner.innerHTML = '<p>Мы используем файлы cookie, чтобы запомнить этот выбор. Подробнее — в <a href="/privacy/">Политике</a>.</p><div class="cookie-banner__actions"><button type="button" class="btn btn--small" data-cookie-choice="accept">Принять</button><button type="button" class="btn btn--small btn--secondary" data-cookie-choice="decline">Отказаться</button></div>';
    document.body.append(banner);
    return banner;
  }

  function setBanner(open) {
    const banner = ensureBanner();
    banner.hidden = !open;
    document.body.classList.toggle('has-cookie-banner', open);
  }

  function storeChoice(value) {
    try { localStorage.setItem(COOKIE_KEY, value); } catch (error) { /* private mode */ }
    setBanner(false);
    if (value === 'accept') loadMetrika();
  }

  ensureBanner().addEventListener('click', (event) => {
    const button = event.target.closest('[data-cookie-choice]');
    if (!button) return;
    storeChoice(button.getAttribute('data-cookie-choice'));
  });
  document.addEventListener('click', (event) => {
    if (!event.target.closest('[data-cookie-open]')) return;
    event.preventDefault();
    setBanner(true);
  });

  let savedChoice = '';
  try { savedChoice = localStorage.getItem(COOKIE_KEY) || ''; } catch (error) { savedChoice = ''; }
  if (savedChoice === 'accept' || savedChoice === 'decline') {
    setBanner(false);
    if (savedChoice === 'accept') loadMetrika();
  } else {
    setBanner(true);
  }
  const year = $('[data-year]');
  if (year) year.textContent = new Date().getFullYear();

  const navToggle = $('[data-nav-toggle]');
  const nav = $('[data-nav]');
  if (navToggle && nav) {
    navToggle.addEventListener('click', () => {
      const open = nav.classList.toggle('is-open');
      navToggle.setAttribute('aria-expanded', String(open));
    });
    $$('a', nav).forEach((link) => link.addEventListener('click', () => {
      nav.classList.remove('is-open');
      navToggle.setAttribute('aria-expanded', 'false');
    }));
  }

  $$('[data-print]').forEach((button) => {
    button.addEventListener('click', () => window.print());
  });

  $$('[data-copy]').forEach((button) => {
    button.addEventListener('click', async () => {
      const value = button.getAttribute('data-copy') || '';
      const box = button.closest('.contact-actions');
      const status = box ? $('[data-copy-status]', box) : null;
      try {
        await navigator.clipboard.writeText(value);
        if (status) status.textContent = `Номер скопирован: ${value}`;
      } catch (error) {
        if (status) status.textContent = `Номер Max: ${value}`;
      }
    });
  });

  const TOPIC_LINKS = {
    'Покупка недвижимости': [
      ['/poleznoe/proverka-kvartiry/', 'Как проверить квартиру: подробный разбор'],
      ['/poleznoe/soglasie-supruga/', 'Согласие супруга на сделку'],
      ['/voprosy/proverka-kvartiry/', 'Как проверить квартиру перед покупкой'],
      ['/voprosy/soglasie-supruga-na-prodazhu/', 'Согласие супруга на продажу'],
      ['/voprosy/otkaznik-ot-privatizacii/', 'Отказник от приватизации'],
      ['/voprosy/kvartira-v-ipoteke-u-prodavca/', 'Квартира в ипотеке у продавца'],
      ['/voprosy/zadatok-ili-avans/', 'Задаток или аванс'],
      ['/voprosy/pokupka-u-pozhilogo-prodavca/', 'Покупка у пожилого продавца'],
      ['/voprosy/prodazha-po-doverennosti/', 'Квартиру продают по доверенности'],
      ['/proverit-kvartiru/', 'Проверить квартиру: порядок шагов'],
      ['/svetofor/', 'Светофор рисков'],
      ['/kalkulyator-ndfl/', 'Калькулятор НДФЛ при продаже'],
      ['/chek-list/', 'Чек-лист документов']
    ],
    'Наследство': [
      ['/poleznoe/prinyatie-nasledstva/', 'Как принять наследство и не пропустить срок'],
      ['/poleznoe/fakticheskoe-prinyatie/', 'Фактическое принятие наследства'],
      ['/poleznoe/dolgi-nasledodatelya/', 'Долги наследодателя'],
      ['/voprosy/kak-vstupit-v-nasledstvo/', 'Как вступить в наследство'],
      ['/voprosy/propushchen-srok-nasledstva/', 'Если срок принятия наследства пропущен'],
      ['/kalkulyator-doley/', 'Калькулятор долей наследников']
    ],
    'Брачный договор': [
      ['/voprosy/soglasie-supruga-na-prodazhu/', 'Согласие супруга на продажу'],
      ['/#prices', 'Цены консультаций']
    ],
    'Семейное имущество': [
      ['/poleznoe/razdel-imushchestva/', 'Раздел имущества при разводе'],
      ['/poleznoe/privatizaciya-i-razvod/', 'Приватизированная квартира при разводе'],
      ['/voprosy/soglasie-supruga-na-prodazhu/', 'Согласие супруга на продажу'],
      ['/#prices', 'Цены консультаций']
    ],
    'Другое': [['/#prices', 'Цены консультаций']]
  };

  const TOPIC_HINT = {
    'Покупка недвижимости': 'На сайте уже есть разборы проверки квартиры, согласия супруга, отказника от приватизации, ипотеки продавца, задатка, покупки у пожилого продавца и продажи по доверенности, плюс бесплатный тест рисков и список документов. Это общий ориентир, а не вывод по вашей квартире.',
    'Наследство': 'На сайте есть разборы, как вступить в наследство и что делать, если срок пропущен, и справочный калькулятор долей. Это общий ориентир, а не вывод по вашим документам.',
    'Брачный договор': 'Как брачный договор читают при покупке квартиры, есть в разборе про согласие супруга. Отдельной инструкции, как составить свой договор, на сайте нет. Первичная консультация — от 3 000 ₽, как в разделе цен.',
    'Семейное имущество': 'Как покупателю проверить согласие супруга, развод и брачный договор, разобрано отдельно. Первичная консультация по своему семейному вопросу — от 3 000 ₽, как в разделе цен.',
    'Другое': 'Отдельного разбора по этой теме на сайте нет. Первичная консультация — от 3 000 ₽, как в разделе цен.'
  };

  const CHANNEL_HINT = {
    Telegram: 'Вы выбрали Telegram — кнопка ниже открывает @Juristsokolov.',
    MAX: `Вы выбрали Max — напишите на номер ${phoneText}. Отдельной ссылки на чат на сайте нет.`,
    'Телефон': `Вы выбрали телефон — кнопка «Позвонить» набирает ${phoneText}.`,
    Email: `Вы выбрали почту — кнопка ниже открывает письмо на ${emailText}.`
  };

  $$('.js-quiz').forEach((quiz) => {
    const steps = $$('[data-step]', quiz);
    const progress = $('[data-quiz-progress]', quiz);
    const prev = $('[data-quiz-prev]', quiz);
    const next = $('[data-quiz-next]', quiz);
    const result = $('[data-quiz-result]', quiz);
    const summary = $('[data-quiz-summary]', quiz);
    const hint = $('[data-quiz-hint]', quiz);
    const links = $('[data-quiz-links]', quiz);
    const channelLine = $('[data-quiz-channel]', quiz);
    let current = 0;

    function selected(name) {
      const input = quiz.querySelector(`input[name="${name}"]:checked`);
      return input ? input.value : '';
    }

    function show(index) {
      current = Math.max(0, Math.min(index, steps.length - 1));
      quiz.classList.remove('is-result');
      if (result) result.hidden = true;
      steps.forEach((step, i) => step.classList.toggle('is-active', i === current));
      if (prev) prev.disabled = current === 0;
      if (next) next.textContent = current === steps.length - 1 ? 'Показать результат' : 'Далее';
      if (progress) progress.style.width = `${((current + 1) / steps.length) * 100}%`;
    }

    function validateStep() {
      const fields = $$('input, select, textarea', steps[current]);
      for (const field of fields) {
        if (!field.checkValidity()) {
          field.reportValidity();
          return false;
        }
      }
      return true;
    }

    function showResult() {
      const topic = selected('topic');
      const task = selected('task');
      const documents = selected('documents');
      const urgency = selected('urgency');
      const channel = selected('channel');
      if (summary) {
        summary.textContent = `Вы отметили: ${topic}. Нужно: ${task.charAt(0).toLowerCase()}${task.slice(1)}. Документы: ${documents}. Срочность: ${urgency}.`;
      }
      if (hint) hint.textContent = TOPIC_HINT[topic] || TOPIC_HINT['Другое'];
      if (links) {
        links.replaceChildren();
        (TOPIC_LINKS[topic] || []).forEach(([href, label]) => {
          const item = document.createElement('li');
          const anchor = document.createElement('a');
          anchor.href = href;
          anchor.textContent = label;
          item.append(anchor);
          links.append(item);
        });
      }
      if (channelLine) channelLine.textContent = CHANNEL_HINT[channel] || '';
      steps.forEach((step) => step.classList.remove('is-active'));
      quiz.classList.add('is-result');
      if (result) {
        result.hidden = false;
        const title = $('h3', result);
        if (title) {
          title.setAttribute('tabindex', '-1');
          title.focus();
        }
      }
      if (progress) progress.style.width = '100%';
    }

    if (prev) prev.addEventListener('click', () => show(current - 1));
    if (next) next.addEventListener('click', () => {
      if (!validateStep()) return;
      if (current === steps.length - 1) showResult();
      else show(current + 1);
    });
    const edit = $('[data-quiz-edit]', quiz);
    const restart = $('[data-quiz-restart]', quiz);
    if (edit) edit.addEventListener('click', () => show(steps.length - 1));
    if (restart) restart.addEventListener('click', () => {
      $$('input', quiz).forEach((input) => { input.checked = false; });
      show(0);
    });
    show(0);
  });

  $$('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (event) => {
      const id = anchor.getAttribute('href').slice(1);
      if (!id) return;
      const target = document.getElementById(id);
      if (!target) return;
      event.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      history.pushState(null, '', anchor.getAttribute('href'));
    });
  });

  /* Пункт «Запись» появляется только если в data/zapis.yml стоит visible: true.
     Страница читает тот же файл сама, без сборки. */
  function closeNav() {
    if (!navToggle || !nav) return;
    nav.classList.remove('is-open');
    navToggle.setAttribute('aria-expanded', 'false');
  }

  function onZapisPage() {
    return /\/zapis\/?$/.test(location.pathname.replace(/\/index\.html$/, ''));
  }

  function mountZapisLink(parent, before) {
    if (!parent || parent.querySelector(':scope > [data-zapis-link]')) return;
    const link = document.createElement('a');
    link.href = '/zapis/';
    link.textContent = 'Запись';
    link.setAttribute('data-zapis-link', '');
    if (onZapisPage()) link.setAttribute('aria-current', 'page');
    link.addEventListener('click', closeNav);
    if (before && before.parentNode === parent) parent.insertBefore(link, before);
    else parent.append(link);
  }

  function loadZapisLib() {
    if (window.ZapisLib) return Promise.resolve(window.ZapisLib);
    return new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = '/zapis/schedule.js';
      script.onload = () => resolve(window.ZapisLib || null);
      script.onerror = () => resolve(null);
      document.head.append(script);
    });
  }

  window.__zapisReady = loadZapisLib().then((lib) => {
    if (!lib) return null;
    return fetch('/data/zapis.yml', { cache: 'no-cache' })
      .then((response) => {
        if (!response.ok) throw new Error('schedule');
        return response.text();
      })
      .then((text) => ({ data: lib.parse(text), lib }))
      .catch(() => null);
  });

  window.__zapisReady.then((result) => {
    const visible = Boolean(result && result.lib.isVisible(result.data));
    document.querySelectorAll('[data-zapis-link]').forEach((link) => {
      link.hidden = !visible;
    });
    if (!visible) return;
    const headerNav = document.querySelector('[data-nav]');
    if (headerNav) {
      const contacts = Array.from(headerNav.querySelectorAll('a')).find((link) => {
        const href = link.getAttribute('href') || '';
        return href === '#contacts' || href.endsWith('#contacts');
      });
      mountZapisLink(headerNav, contacts || null);
    }
    document.querySelectorAll('footer nav').forEach((footerNav) => {
      mountZapisLink(footerNav, footerNav.querySelector('a[href="/privacy/"]'));
    });
  });
})();
