# Telegram Mini App: запись на приём

Страница записи: `https://uristsokolov.ru/tg-zapis/`

Она не входит в меню сайта и закрыта от поиска. Обычная запись на сайте остаётся на `/zapis/`.

Занятые окна правятся в одном файле: `data/zapis.yml`. Страница `/zapis/` читает его сразу. Для Mini App тот же файл собирается в `tg-zapis/slots.json` командой `python3 scripts/build_poleznoe.py`. Пока сборка не запущена, Mini App дополнительно пытается прочитать `data/zapis.yml` напрямую.

Секреты бота в репозиторий не кладите. Нужны только переменные окружения `BOT_TOKEN` и `LAWYER_CHAT_ID`.

## 1. Создать бота

1. Откройте Telegram и найдите `@BotFather`.
2. Отправьте `/newbot`.
3. Задайте имя и username. BotFather пришлёт токен — это `BOT_TOKEN`.
4. Узнайте свой числовой chat id, например через `@userinfobot`. Это `LAWYER_CHAT_ID`. Сначала напишите своему боту любое сообщение, иначе он не сможет вам ответить.

## 2. Повесить Mini App на кнопку

В `@BotFather`:

1. `/mybots` → ваш бот → **Bot Settings** → **Menu Button** → **Configure menu button**.
2. Текст кнопки: `Запись`.
3. URL: `https://uristsokolov.ru/tg-zapis/`

Либо команда `/newapp` и тот же адрес.

Чтобы заявка приходила боту через `web_app_data`, Mini App нужно открывать кнопкой клавиатуры типа `web_app`. Menu Button открывает страницу, но `sendData` в этом режиме Telegram не вызывает. Ниже бот при `/start` показывает такую кнопку.

В `tg-zapis/config.js` по умолчанию стоит `mode: 'webapp'`. Если открыть страницу в обычном Chrome, включится превью с подписью «Демо-режим (открыто вне Telegram)».

## 3. Бот, который пересылает карточку записи

Сохраните файл `bot.py` на VPS или домашнем компьютере. Нужен Python 3 и исходящий доступ к `api.telegram.org`. Сторонние пакеты не требуются.

```python
#!/usr/bin/env python3
import json
import os
import urllib.parse
import urllib.request

TOKEN = os.environ["BOT_TOKEN"]
LAWYER_CHAT_ID = str(os.environ["LAWYER_CHAT_ID"])
API = "https://api.telegram.org/bot" + TOKEN + "/"
WEBAPP = "https://uristsokolov.ru/tg-zapis/"


def call(method, payload):
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        API + method,
        data=data,
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=60) as response:
        return json.loads(response.read().decode("utf-8"))


def send(chat_id, text, reply_markup=None):
    body = {"chat_id": chat_id, "text": text}
    if reply_markup is not None:
        body["reply_markup"] = reply_markup
    return call("sendMessage", body)


def booking_card(data, user):
    username = ("@" + user["username"]) if user.get("username") else "без username"
    lines = [
        "Новая запись через Mini App",
        "Услуга: " + data.get("service", "—"),
        "Формат: " + data.get("format", "—"),
        "Дата и время: " + data.get("date", "—") + " " + data.get("time", "—"),
        "Имя: " + data.get("name", "—"),
        "Телефон: " + data.get("phone", "—"),
        "Связь: " + data.get("contact", "—"),
        "Ситуация: " + (data.get("note") or "не указана"),
        "Telegram: " + username + ", id " + str(user.get("id", "—")),
    ]
    return "\n".join(lines)


def lawyer_keyboard(client_id, date, time):
    stamp = date.replace("-", "") + time.replace(":", "")
    return {
        "inline_keyboard": [[
            {"text": "✅ Подтвердить запись", "callback_data": "ok:%s:%s" % (client_id, stamp)},
            {"text": "🕒 Предложить другое время", "callback_data": "no:%s:%s" % (client_id, stamp)},
        ]]
    }


def start_keyboard():
    return {
        "keyboard": [[{
            "text": "Записаться",
            "web_app": {"url": WEBAPP},
        }]],
        "resize_keyboard": True,
    }


def handle_message(message):
    chat_id = message["chat"]["id"]
    if message.get("web_app_data"):
        raw = message["web_app_data"].get("data") or "{}"
        try:
            data = json.loads(raw)
        except json.JSONDecodeError:
            send(chat_id, "Не получилось прочитать заявку. Откройте запись ещё раз.")
            return
        user = message.get("from") or {}
        send(
            LAWYER_CHAT_ID,
            booking_card(data, user),
            lawyer_keyboard(user.get("id"), data.get("date", ""), data.get("time", "")),
        )
        send(chat_id, "Заявку получил. Подтвержу время отдельным сообщением.")
        return
    text = (message.get("text") or "").strip()
    if text.startswith("/start"):
        send(
            chat_id,
            "Здравствуйте! Нажмите «Записаться», выберите услугу и свободное время.",
            start_keyboard(),
        )


def handle_callback(query):
    data = query.get("data") or ""
    call("answerCallbackQuery", {"callback_query_id": query["id"]})
    parts = data.split(":")
    if len(parts) != 3:
        return
    action, client_id, stamp = parts
    if action == "ok":
        send(client_id, "Запись подтверждена. Жду вас в выбранное время.")
        send(LAWYER_CHAT_ID, "Запись подтверждена, клиенту отправлено сообщение.")
    elif action == "no":
        send(client_id, "Это время предложить не получится. Напишите, пожалуйста, другое удобное окно.")
        send(LAWYER_CHAT_ID, "Клиенту предложено выбрать другое время.")


def main():
    offset = 0
    print("Бот запущен")
    while True:
        result = call("getUpdates", {"timeout": 50, "offset": offset})
        for update in result.get("result") or []:
            offset = update["update_id"] + 1
            if "message" in update:
                handle_message(update["message"])
            elif "callback_query" in update:
                handle_callback(update["callback_query"])


if __name__ == "__main__":
    main()
```

Запуск:

```bash
export BOT_TOKEN="токен от BotFather"
export LAWYER_CHAT_ID="ваш числовой id"
python3 bot.py
```

После подтверждения записи отметьте окно занятым в `data/zapis.yml`, как в `ИНСТРУКЦИЯ_ЗАПИСЬ.md`. Имена клиентов в этот файл не пишите.

## 4. Если нужен webhook

На VPS тот же разбор `web_app_data` можно повесить на HTTPS-адрес и вызвать `setWebhook`. На Cloudflare Workers достаточно принять POST от Telegram, проверить, что это ваш бот, и вызвать `sendMessage` с `BOT_TOKEN` из секретов воркера. Токен в код страницы Mini App не кладётся: GitHub Pages отдаёт только статику.

Для `aiogram` схема та же: обработчик `message.web_app_data`, карточка юристу, две inline-кнопки.

## 5. Режим API вместо Telegram

Если заявки нужно принимать своим сервером, в `tg-zapis/config.js` поставьте `mode: 'api'` и укажите `apiUrl`. Страница отправит тот же JSON методом POST.
