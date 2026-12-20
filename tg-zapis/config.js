/* Настройки записи через Telegram Mini App.
   Секреты бота сюда не пишите: токен и CHAT_ID живут только на сервере бота. */
window.TG_ZAPIS_CONFIG = {
  /* webapp — внутри Telegram отправляет заявку боту через sendData.
     api — POST JSON на apiUrl.
     demo — только превью, без отправки. */
  mode: 'webapp',
  apiUrl: '',
  hoursFrom: '08:00',
  hoursTo: '18:00',
  slotMinutes: 30,
  workingDaysAhead: 14,
  workingDays: [1, 2, 3, 4, 5],
  daysOff: [],
  busy: []
};
