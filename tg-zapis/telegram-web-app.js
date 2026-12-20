/* Локальная обёртка Telegram Mini App.
   Если страница открыта внутри Telegram, WebView уже внедряет window.Telegram.WebApp —
   этот файл его не перезаписывает и ничего не загружает из сети.
   Вне Telegram даёт безопасную заглушку, чтобы превью в браузере не падало. */
(function (global) {
  var existing = global.Telegram && global.Telegram.WebApp;
  if (existing) {
    return;
  }

  function noop() {}

  var stub = {
    ready: noop,
    expand: noop,
    close: noop,
    sendData: null,
    initData: '',
    initDataUnsafe: {},
    colorScheme: 'light',
    themeParams: {},
    isExpanded: true,
    viewportHeight: global.innerHeight || 0,
    viewportStableHeight: global.innerHeight || 0,
    MainButton: {
      text: '',
      isVisible: false,
      isActive: true,
      show: noop,
      hide: noop,
      enable: noop,
      disable: noop,
      setText: noop,
      onClick: noop,
      offClick: noop,
      showProgress: noop,
      hideProgress: noop
    },
    BackButton: {
      isVisible: false,
      show: noop,
      hide: noop,
      onClick: noop,
      offClick: noop
    },
    HapticFeedback: {
      impactOccurred: noop,
      notificationOccurred: noop,
      selectionChanged: noop
    },
    onEvent: noop,
    offEvent: noop,
    setHeaderColor: noop,
    setBackgroundColor: noop
  };

  global.Telegram = global.Telegram || {};
  global.Telegram.WebApp = stub;
})(typeof window !== 'undefined' ? window : this);
