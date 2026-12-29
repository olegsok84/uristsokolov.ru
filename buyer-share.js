(function () {
  const TELEGRAM = 'https://t.me/Juristsokolov';

  function copyText(message) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(message);
    }
    return new Promise((resolve, reject) => {
      const area = document.createElement('textarea');
      area.value = message;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      document.body.append(area);
      area.select();
      try {
        if (document.execCommand('copy')) resolve();
        else reject(new Error('clipboard'));
      } catch (error) {
        reject(error);
      }
      area.remove();
    });
  }

  function mailtoBase() {
    const source = document.querySelector('.site-footer [data-contact="mailto"]');
    const href = source ? (source.getAttribute('href') || '') : '';
    if (href.indexOf('mailto:') === 0) return href.split('?')[0];
    return '';
  }

  function phoneText() {
    const source = document.querySelector('.site-footer [data-contact-text="phone"]');
    return source ? source.textContent.trim() : '';
  }

  window.BuyerShare = {
    copyText: copyText,
    telegramHref: function (message) {
      return TELEGRAM + '?text=' + encodeURIComponent(message);
    },
    mailtoHref: function (subject, body) {
      const base = mailtoBase();
      if (!base) return '/#contacts';
      return base + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    },
    phoneText: phoneText,
    maxNote: function () {
      const phone = phoneText();
      return phone
        ? ('Текст скопирован. Вставьте его в Max и отправьте сами. Ссылки на личный чат в Max на сайте нет — напишите на этот номер в приложении: ' + phone + '.')
        : 'Текст скопирован. Вставьте его в Max и отправьте сами. Ссылки на личный чат в Max на сайте нет — напишите на этот номер в приложении.';
    }
  };
})();
