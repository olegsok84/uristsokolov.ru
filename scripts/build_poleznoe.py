#!/usr/bin/env python3
"""Собирает раздел «Полезное» из Markdown в content/poleznoe/.

Запуск из корня репозитория: python3 scripts/build_poleznoe.py
Файлы, имя которых начинается с «_», на сайт не попадают (образец и текст оглавления).
"""
from __future__ import annotations

import html
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "content" / "poleznoe"
OUT = ROOT / "poleznoe"
SITEMAP = ROOT / "sitemap.xml"
ZAPIS_YML = ROOT / "data" / "zapis.yml"
TG_SLOTS = ROOT / "tg-zapis" / "slots.json"
SITE = "https://uristsokolov.ru"

MONTHS = (
    "января", "февраля", "марта", "апреля", "мая", "июня",
    "июля", "августа", "сентября", "октября", "ноября", "декабря",
)

AUTHOR = {
    "@type": "Person",
    "@id": f"{SITE}/#sokolov",
    "name": "Соколов Олег Вячеславович",
    "jobTitle": "Юрист",
    "url": f"{SITE}/#about",
    "image": f"{SITE}/assets/portrait.jpg",
    "alumniOf": {
        "@type": "CollegeOrUniversity",
        "name": "КГТУ — Костромской государственный технологический университет",
    },
    "address": {
        "@type": "PostalAddress",
        "addressLocality": "Кострома",
        "addressCountry": "RU",
    },
    "description": (
        "Окончил КГТУ — Костромской государственный технологический университет в 2011 году, "
        "специальность «Юриспруденция». 2007–2014 — Ространснадзор. 2014–2026 — работа в "
        "нотариальной конторе, связанная с наследственными делами и сделками с недвижимостью. "
        "Направления: проверка недвижимости перед покупкой и наследство."
    ),
}

REQUIRED = (
    "title", "h1", "description", "og_title", "og_description",
    "date", "order", "tag", "crumb", "card", "cta_title", "cta_text",
)


def fail(message: str) -> None:
    print(message, file=sys.stderr)
    raise SystemExit(1)


def ru_date(iso: str) -> str:
    match = re.fullmatch(r"(\d{4})-(\d{2})-(\d{2})", iso.strip())
    if not match:
        fail(f"Дата должна быть в виде ГГГГ-ММ-ДД, сейчас: {iso}")
    year, month, day = match.groups()
    return f"{int(day)} {MONTHS[int(month) - 1]} {year}"


def parse_front_matter(text: str, path: Path) -> tuple[dict, str]:
    if not text.startswith("---\n"):
        fail(f"{path}: в начале файла нужна строка ---")
    end = text.find("\n---\n", 4)
    if end < 0:
        fail(f"{path}: не закрыт блок --- в начале файла")
    raw = text[4:end]
    body = text[end + 5 :]
    if body.startswith("\n"):
        body = body[1:]
    data: dict = {}
    related: list[str] = []
    in_related = False
    for line_no, line in enumerate(raw.splitlines(), start=2):
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        if stripped == "related:":
            in_related = True
            continue
        if in_related and (line.startswith("  - ") or line.startswith("- ")):
            related.append(stripped[2:].strip())
            continue
        in_related = False
        if ":" not in line:
            fail(f"{path}: строка {line_no} без двоеточия: {line}")
        key, value = line.split(":", 1)
        key = key.strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        data[key] = value
    data["related"] = related
    return data, body


def load_markdown(path: Path) -> dict:
    data, body = parse_front_matter(path.read_text(encoding="utf-8"), path)
    missing = [key for key in REQUIRED if not str(data.get(key, "")).strip()]
    if missing:
        fail(f"{path.name}: не заполнены строки: {', '.join(missing)}")
    slug = path.stem
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug):
        fail(f"{path.name}: имя файла — латиница и дефисы, например pokupka-doma.md")
    data["slug"] = slug
    data["body"] = body.strip()
    data["order_n"] = int(data["order"])
    return data


def inline(text: str) -> str:
    pieces = []
    position = 0
    for match in re.finditer(r"\[([^\]]+)\]\(([^)\s]+)\)", text):
        pieces.append(html.escape(text[position:match.start()]))
        pieces.append(f'<a href="{html.escape(match.group(2), quote=True)}">{html.escape(match.group(1))}</a>')
        position = match.end()
    pieces.append(html.escape(text[position:]))
    return "".join(pieces)


def render_body(markdown: str) -> tuple[str, list[tuple[str, str]]]:
    """Возвращает HTML тела статьи и пары вопрос-ответ для разметки FAQ."""
    lines = markdown.replace("\r\n", "\n").split("\n")
    blocks: list[tuple[str, str]] = []
    paragraph: list[str] = []
    items: list[str] = []

    def flush_paragraph() -> None:
        if paragraph:
            blocks.append(("p", " ".join(part.strip() for part in paragraph if part.strip())))
            paragraph.clear()

    def flush_items() -> None:
        if items:
            blocks.append(("ul", list(items)))
            items.clear()

    for line in lines:
        if line.startswith("### "):
            flush_paragraph()
            flush_items()
            blocks.append(("h3", line[4:].strip()))
        elif line.startswith("## "):
            flush_paragraph()
            flush_items()
            blocks.append(("h2", line[3:].strip()))
        elif line.startswith("- "):
            flush_paragraph()
            items.append(line[2:].strip())
        elif not line.strip():
            flush_paragraph()
        else:
            flush_items()
            paragraph.append(line.strip())
    flush_paragraph()
    flush_items()

    html_parts: list[str] = []
    faqs: list[tuple[str, str]] = []
    answer: list[str] = []
    mode = "lead"
    faq_question = ""
    faq_parts: list[str] = []
    faq_html_index = -1

    def close_question() -> None:
        nonlocal faq_question, faq_parts
        if faq_question:
            faqs.append((faq_question, " ".join(part for part in faq_parts if part).strip()))
            faq_question = ""
            faq_parts = []

    def close_faq_section() -> None:
        close_question()
        if faq_html_index >= 0:
            html_parts[faq_html_index] = close_faq_box(html_parts[faq_html_index], faqs)

    for kind, value in blocks:
        if kind == "h2" and value.strip().lower() == "частые вопросы":
            if mode == "lead":
                html_parts.append(answer_box(answer))
                answer = []
            mode = "faq"
            faq_html_index = len(html_parts)
            html_parts.append('\n        <h2>Частые вопросы</h2>\n        <div class="faq-list">')
            continue
        if mode == "lead":
            if kind == "h2":
                html_parts.append(answer_box(answer))
                answer = []
                mode = "body"
                html_parts.append(f"\n        <h2>{inline(value)}</h2>")
            elif kind == "p":
                answer.append(value)
            else:
                fail("До первого заголовка ## можно писать только обычные абзацы.")
            continue
        if mode == "faq":
            if kind == "h3":
                close_question()
                faq_question = value
            elif kind == "p" and faq_question and not faq_parts:
                faq_parts.append(value)
            elif kind == "p" and faq_question:
                close_faq_section()
                mode = "after"
                html_parts.append(f"\n        <p>{inline(value)}</p>")
            elif kind == "p":
                close_faq_section()
                mode = "after"
                html_parts.append(f"\n        <p>{inline(value)}</p>")
            else:
                fail(f"В блоке «Частые вопросы» нужен подзаголовок ### и ответ абзацем. Сейчас: {value}")
            continue
        if kind == "h2":
            html_parts.append(f"\n        <h2>{inline(value)}</h2>")
        elif kind == "p":
            html_parts.append(f"        <p>{inline(value)}</p>")
        elif kind == "ul":
            lis = "\n".join(f"          <li>{inline(item)}</li>" for item in value)
            html_parts.append(f'        <ul class="check-list">\n{lis}\n        </ul>')
        else:
            fail("Подзаголовок ### используется только в частых вопросах.")

    if mode == "lead":
        html_parts.append(answer_box(answer))
    elif mode == "faq":
        close_faq_section()
    return "\n".join(part for part in html_parts if part), faqs


def answer_box(paragraphs: list[str]) -> str:
    inner = "\n".join(f"          <p>{inline(paragraph)}</p>" for paragraph in paragraphs if paragraph)
    return f'        <div class="article__answer">\n{inner}\n        </div>'


def close_faq_box(opening: str, faqs: list[tuple[str, str]]) -> str:
    details = []
    for question, reply in faqs:
        details.append(
            "          <details>\n"
            f"            <summary>{inline(question)}</summary>\n"
            f"            <p>{inline(reply)}</p>\n"
            "          </details>"
        )
    body = "\n".join(details)
    return opening + "\n" + body + "\n        </div>"


def jdump(obj) -> str:
    return json.dumps(obj, ensure_ascii=False, indent=2)


def header(current: bool) -> str:
    mark = ' aria-current="page"' if current else ""
    return f"""  <a class="skip-link" href="#main">Перейти к содержанию</a>

  <header class="site-header" data-header>
    <div class="container header__inner">
      <a class="brand" href="/" aria-label="На главную">
        <span class="brand__mark">ЮС</span>
        <span class="brand__text"><strong>Олег Соколов</strong><small>юрист по недвижимости и наследству</small></span>
      </a>
      <button class="nav-toggle" type="button" aria-label="Открыть меню" aria-expanded="false" data-nav-toggle>
        <span></span><span></span><span></span>
      </button>
      <nav class="main-nav" aria-label="Основная навигация" data-nav>
        <a href="/#services">Услуги</a>
        <a href="/#process">Как работаю</a>
        <a href="/#about">Обо мне</a>
        <a href="/#prices">Цены</a>
        <a href="/#faq">FAQ</a>
        <a href="/voprosy/">Вопросы</a>
        <a href="/poleznoe/"{mark}>Полезное</a>
        <a href="/proverit-kvartiru/">Проверить</a>
        <a href="/svetofor/">Светофор</a>
        <a href="/kalkulyator-doley/">Доли</a>
        <a href="/kalkulyator-ndfl/">НДФЛ</a>
        <a href="/kalkulyator-matkapital/" title="Калькулятор выделения долей по материнскому капиталу">МК</a>
        <a href="/zapis/" data-zapis-link>Запись</a>
        <a href="/#contacts">Контакты</a>
      </nav>
      <div class="header-actions">
        <a class="text-link" href="https://t.me/Juristsokolov" data-goal="click_telegram" target="_blank" rel="noopener noreferrer">Telegram</a>
      </div>
    </div>
  </header>"""


def footer(index: bool) -> str:
    mark = ' aria-current="page"' if index else ""
    return f"""  <footer class="site-footer">
    <div class="container footer__grid">
      <div>
        <a class="brand brand--footer" href="/"><span class="brand__mark">ЮС</span><span class="brand__text"><strong>Олег Соколов</strong><small>юрист по недвижимости и наследству</small></span></a>
        <p>Информация на сайте носит справочный характер и не является индивидуальной юридической консультацией. Точные рекомендации возможны после изучения документов и обстоятельств.</p>
        <div class="footer__contacts">
          <a data-contact="tel" href="/#contacts"><span data-contact-text="phone"></span></a>
          <a href="https://t.me/Juristsokolov" target="_blank" rel="noopener noreferrer">Telegram</a>
          <span class="js-phone">Max: <span data-contact-text="phone"></span></span>
          <a data-contact="mailto" href="/#contacts"><span data-contact-text="email"></span></a>
          <noscript><span class="noscript-contacts">Телефон: +7 920 382 95 93 (замените пробелы). Почта: jurist и sokolov, затем @mail.ru.</span></noscript>
          <span>Кострома · приём по записи и онлайн</span>
          <span>8:00–18:00, по записи</span>
          <span class="footer__requisites">Соколов Олег Вячеславович, ИНН 440124298308</span>
        </div>
      </div>
      <nav aria-label="Дополнительная навигация">
        <a href="/#services">Услуги</a>
        <a href="/#prices">Цены</a>
        <a href="/#faq">FAQ</a>
        <a href="/voprosy/">Вопросы</a>
        <a href="/poleznoe/"{mark}>Полезное</a>
        <a href="/proverit-kvartiru/">Проверить квартиру</a>
        <a href="/proverka-prodavca/">Проверка продавца</a>
        <a href="/chek-list/">Чек-лист документов</a>
        <a href="/kalkulyator-rashodov/">Расходы на сделку</a>
        <a href="/srok-vladeniya/">Срок владения</a>
        <a href="/shablony/">Шаблоны документов</a>
        <a href="/soprovozhdenie-sdelki/">Сопровождение сделки</a>
        <a href="/imushchestvennyj-vychet/">Имущественный вычет</a>
        <a href="/voprosy-prodavcu/">Вопросы продавцу</a>
        <a href="/razbory/">Разборы ситуаций</a>
        <a href="/slovar/">Словарь</a>
        <a href="/kto-nasleduet/">Кто наследует</a>
        <a href="/sroki-nasledstva/">Сроки наследства</a>
        <a href="/notarialnye-rashody-nasledstvo/">Расходы на наследство</a>
        <a href="/nalog-darenie-nasledstvo/">Налог при дарении</a>
        <a href="/svetofor/">Светофор рисков</a>
        <a href="/kalkulyator-doley/">Калькулятор долей</a>
        <a href="/kalkulyator-ndfl/">Калькулятор НДФЛ</a>
        <a href="/kalkulyator-matkapital/">Калькулятор маткапитала</a>
        <a href="/zapis/" data-zapis-link>Запись</a>
        <a href="/privacy/">Политика персональных данных</a>
        <a href="/soglasie/">Согласие на обработку персональных данных</a>
        <button type="button" class="footer-cookie" data-cookie-open>Настройки cookie</button>
      </nav>
      <div class="footer__legal">
        <p>© <span data-year></span> Олег Соколов. Все права защищены.</p>
        <p>Кострома · приём по записи и онлайн</p>
      </div>
    </div>
  </footer>"""


def cta_block(title: str, text: str, with_eyebrow: bool) -> str:
    eyebrow = '          <p class="eyebrow">Кострома · онлайн</p>\n' if with_eyebrow else ""
    return f"""        <aside class="article-cta">
{eyebrow}          <h2>{html.escape(title)}</h2>
          <p>{html.escape(text)}</p>
          <div class="article-cta__actions">
            <a class="btn" href="/zapis/">Запись на приём</a>
            <a class="btn btn--secondary" href="https://t.me/Juristsokolov" data-goal="click_telegram" target="_blank" rel="noopener noreferrer">Написать в Telegram</a>
            <a class="btn btn--secondary" href="/#contacts">Контакты</a>
          </div>
          <p class="article-cta__contacts">
            <a data-contact="tel" data-goal="click_phone" href="/#contacts"><span data-contact-text="phone">+7 920 382 95 93 (замените пробелы)</span></a>
            <a href="https://t.me/Juristsokolov" data-goal="click_telegram" target="_blank" rel="noopener noreferrer">Telegram @Juristsokolov</a>
          </p>
        </aside>"""


def related_links(article: dict, by_slug: dict) -> str:
    lines = ['        <div class="related">', "          <h2>Ещё по теме</h2>"]
    for item in article["related"]:
        if " | " in item:
            url, label = item.split(" | ", 1)
            url, label = url.strip(), label.strip()
        else:
            slug = item.strip().strip("/")
            if slug not in by_slug:
                fail(f"{article['slug']}.md: в related нет статьи {slug}")
            url = f"/poleznoe/{slug}/"
            label = by_slug[slug]["h1"]
        lines.append(f'          <a href="{html.escape(url, quote=True)}">{html.escape(label)}</a>')
    lines.append("        </div>")
    return "\n".join(lines)


def render_article(article: dict, by_slug: dict) -> str:
    url = f"{SITE}/poleznoe/{article['slug']}/"
    body_html, faqs = render_body(article["body"])
    graph = [
        {
            "@type": "Article",
            "headline": article["h1"],
            "description": article["description"],
            "inLanguage": "ru",
            "datePublished": article["date"],
            "dateModified": article["date"],
            "image": f"{SITE}/assets/social-preview.png",
            "author": AUTHOR,
            "publisher": {"@type": "Organization", "name": "Соколов Олег Вячеславович", "url": f"{SITE}/"},
            "mainEntityOfPage": {"@type": "WebPage", "@id": url},
        },
        {
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "Главная", "item": f"{SITE}/"},
                {"@type": "ListItem", "position": 2, "name": "Полезное", "item": f"{SITE}/poleznoe/"},
                {"@type": "ListItem", "position": 3, "name": article["h1"], "item": url},
            ],
        },
    ]
    if faqs:
        graph.append({
            "@type": "FAQPage",
            "mainEntity": [
                {
                    "@type": "Question",
                    "name": question,
                    "acceptedAnswer": {"@type": "Answer", "text": re.sub(r"<[^>]+>", "", inline(answer))},
                }
                for question, answer in faqs
            ],
        })
    return f"""<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{html.escape(article['title'])}</title>
  <meta name="description" content="{html.escape(article['description'])}">
  <meta name="robots" content="index, follow">
  <link rel="canonical" href="{url}">
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
  <link rel="preload" href="/styles.css" as="style">
  <link rel="stylesheet" href="/styles.css">
  <meta name="theme-color" content="#183c45">
  <meta property="og:type" content="article">
  <meta property="og:locale" content="ru_RU">
  <meta property="og:title" content="{html.escape(article['og_title'])}">
  <meta property="og:description" content="{html.escape(article['og_description'])}">
  <meta property="og:url" content="{url}">
  <meta property="og:image" content="{SITE}/assets/social-preview.png">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="{SITE}/assets/social-preview.png">
  <meta property="article:published_time" content="{article['date']}">
  <meta property="article:modified_time" content="{article['date']}">
  <meta property="article:author" content="Соколов Олег Вячеславович">
  <script type="application/ld+json">
  {jdump({"@context": "https://schema.org", "@graph": graph})}
  </script>
</head>
<body>
{header(True)}

  <main id="main">
    <article class="section article">
      <div class="container article__wrap">
        <nav class="breadcrumbs" aria-label="Хлебные крошки">
          <a href="/">Главная</a>
          <span aria-hidden="true">/</span>
          <a href="/poleznoe/">Полезное</a>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{html.escape(article['crumb'])}</span>
        </nav>
        <p class="eyebrow">{html.escape(article['tag'])} · Кострома</p>
        <h1>{html.escape(article['h1'])}</h1>
        <aside class="author-box" aria-label="Автор">
          <p class="author-box__label">Автор</p>
          <p class="author-box__name">Соколов Олег Вячеславович</p>
          <p class="author-box__meta">Юрист · КГТУ, 2011 · опыт с 2007 года</p>
          <a href="/#about">Раздел «Обо мне»</a>
        </aside>
        <p class="article__byline">Обновлено <time datetime="{article['date']}">{ru_date(article['date'])}</time></p>
{body_html}

{cta_block(article['cta_title'], article['cta_text'], True)}

{related_links(article, by_slug)}
      </div>
    </article>
  </main>

{footer(False)}

  <script src="/script.js" defer></script>
  <script src="/slovar-tooltip.js" defer></script>
</body>
</html>
"""


def render_index(section: dict, articles: list[dict]) -> str:
    url = f"{SITE}/poleznoe/"
    lead = render_lead(section["body"])
    cards = []
    items = []
    for position, article in enumerate(articles, start=1):
        href = f"/poleznoe/{article['slug']}/"
        items.append({
            "@type": "ListItem",
            "position": position,
            "name": article["h1"],
            "url": f"{SITE}{href}",
        })
        cards.append(
            "          <a class=\"article-card\" href=\"%s\">\n"
            "            <span class=\"article-card__tag\">%s</span>\n"
            "            <h2>%s</h2>\n"
            "            <p>%s</p>\n"
            "            <span class=\"card-link\">Читать статью</span>\n"
            "          </a>" % (
                href,
                html.escape(article.get("card_tag") or article["tag"]),
                html.escape(article["h1"]),
                html.escape(article["card"]),
            )
        )
    graph = [
        {
            "@type": "CollectionPage",
            "@id": url,
            "url": url,
            "name": section.get("schema_name") or section["h1"],
            "description": section.get("schema_description") or section["description"],
            "inLanguage": "ru",
            "author": AUTHOR,
            "isPartOf": {"@type": "WebSite", "name": "Соколов Олег Вячеславович", "url": f"{SITE}/"},
        },
        {
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "Главная", "item": f"{SITE}/"},
                {"@type": "ListItem", "position": 2, "name": "Полезное", "item": url},
            ],
        },
        {"@type": "ItemList", "itemListElement": items},
    ]
    return f"""<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{html.escape(section['title'])}</title>
  <meta name="description" content="{html.escape(section['description'])}">
  <meta name="robots" content="index, follow">
  <link rel="canonical" href="{url}">
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
  <link rel="preload" href="/styles.css" as="style">
  <link rel="stylesheet" href="/styles.css">
  <meta name="theme-color" content="#183c45">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="ru_RU">
  <meta property="og:title" content="{html.escape(section['og_title'])}">
  <meta property="og:description" content="{html.escape(section['og_description'])}">
  <meta property="og:url" content="{url}">
  <meta property="og:image" content="{SITE}/assets/social-preview.png">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="{SITE}/assets/social-preview.png">
  <script type="application/ld+json">
  {jdump({"@context": "https://schema.org", "@graph": graph})}
  </script>
</head>
<body>
{header(True)}

  <main id="main">
    <section class="section">
      <div class="container page-intro">
        <nav class="breadcrumbs" aria-label="Хлебные крошки">
          <a href="/">Главная</a>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Полезное</span>
        </nav>
        <p class="eyebrow">Кострома · онлайн</p>
        <h1>{html.escape(section['h1'])}</h1>
{lead}
        <aside class="author-box" aria-label="Автор">
          <p class="author-box__label">Автор</p>
          <p class="author-box__name">Соколов Олег Вячеславович</p>
          <p class="author-box__meta">Юрист · КГТУ, 2011 · опыт с 2007 года</p>
          <a href="/#about">Раздел «Обо мне»</a>
        </aside>
        <p class="article__byline">Обновлено <time datetime="{section['date']}">{ru_date(section['date'])}</time></p>
        <div class="article-cards">
{chr(10).join(cards)}
        </div>
{cta_block(section['cta_title'], section['cta_text'], False)}
      </div>
    </section>
  </main>

{footer(True)}

  <script src="/script.js" defer></script>
  <script src="/slovar-tooltip.js" defer></script>
</body>
</html>
"""


def render_lead(markdown: str) -> str:
    paragraphs = [part.strip() for part in re.split(r"\n\s*\n", markdown.strip()) if part.strip()]
    if not paragraphs:
        fail("content/poleznoe/_razdel.md: напишите вводный абзац под блоком ---")
    return "\n".join(f'        <p class="lead">{inline(part)}</p>' for part in paragraphs)


def update_sitemap(articles: list[dict], section_date: str) -> None:
    text = SITEMAP.read_text(encoding="utf-8")
    block = [f"  <url><loc>{SITE}/poleznoe/</loc><lastmod>{section_date}</lastmod><priority>0.7</priority></url>\n"]
    for article in articles:
        block.append(
            f"  <url><loc>{SITE}/poleznoe/{article['slug']}/</loc>"
            f"<lastmod>{article['date']}</lastmod><priority>0.8</priority></url>\n"
        )
    zapis_line = f"  <url><loc>{SITE}/zapis/</loc><lastmod>2026-12-19</lastmod><priority>0.7</priority></url>\n"
    lines = []
    inserted = False
    has_zapis = False
    for line in text.splitlines(keepends=True):
        if "/poleznoe/" in line or "/thank-you/" in line or "/tg-zapis/" in line:
            continue
        if "/zapis/" in line:
            has_zapis = True
        lines.append(line)
        if not inserted and line.startswith("  <url><loc>https://uristsokolov.ru/voprosy/</loc>"):
            lines.extend(block)
            inserted = True
    if not inserted:
        fail("В sitemap.xml не найдена строка раздела «Вопросы», некуда добавить статьи.")
    if not has_zapis:
        rebuilt = []
        placed = False
        for line in lines:
            rebuilt.append(line)
            if not placed and "/kalkulyator-ndfl/" in line:
                rebuilt.append(zapis_line)
                placed = True
            elif not placed and "/kalkulyator-doley/" in line:
                rebuilt.append(zapis_line)
                placed = True
        if not placed:
            rebuilt.insert(-1, zapis_line)
        lines = rebuilt
    SITEMAP.write_text("".join(lines), encoding="utf-8")


def remove_stale(slugs: set[str]) -> None:
    if not OUT.exists():
        return
    for child in OUT.iterdir():
        if child.is_dir() and child.name not in slugs:
            shutil.rmtree(child)


def parse_zapis_scalar(value: str):
    text = value.strip()
    if len(text) >= 2 and text[0] == text[-1] and text[0] in "\"'":
        text = text[1:-1]
    if text in ("true", "True", "TRUE"):
        return True
    if text in ("false", "False", "FALSE"):
        return False
    if re.fullmatch(r"-?\d+", text):
        return int(text)
    return text


def strip_zapis_comment(value: str) -> str:
    out = []
    quote = ""
    for index, char in enumerate(value):
        if quote:
            out.append(char)
            if char == quote and (index == 0 or value[index - 1] != "\\"):
                quote = ""
            continue
        if char in "\"'":
            quote = char
            out.append(char)
            continue
        if char == "#":
            break
        out.append(char)
    return "".join(out).strip()


def parse_zapis_yml(text: str) -> dict:
    data: dict = {}
    list_key = None
    for line_no, raw in enumerate(text.replace("\ufeff", "").splitlines(), start=1):
        line = raw.replace("\t", "  ")
        trimmed = line.strip()
        if not trimmed or trimmed.startswith("#"):
            continue
        item = re.match(r"^\s*-\s*(.*?)\s*$", line)
        if item:
            if not list_key:
                fail(f"data/zapis.yml: список без названия в строке {line_no}")
            scalar = parse_zapis_scalar(strip_zapis_comment(item.group(1)))
            if scalar != "" and scalar is not None:
                data[list_key].append(scalar)
            continue
        key = re.match(r"^\s*([A-Za-z0-9_]+)\s*:\s*(.*?)\s*$", line)
        if not key:
            fail(f"data/zapis.yml: не понял строку {line_no}: {trimmed}")
        list_key = None
        name = key.group(1)
        raw_value = strip_zapis_comment(key.group(2))
        if raw_value in ("", "|", ">"):
            data[name] = []
            list_key = name
            continue
        if raw_value.startswith("[") and raw_value.endswith("]"):
            inner = raw_value[1:-1].strip()
            data[name] = (
                [parse_zapis_scalar(part.strip()) for part in inner.split(",") if part.strip()]
                if inner
                else []
            )
            continue
        data[name] = parse_zapis_scalar(raw_value)
    return data


def write_tg_slots() -> None:
    if not ZAPIS_YML.exists():
        fail(f"Нет файла {ZAPIS_YML}")
    parsed = parse_zapis_yml(ZAPIS_YML.read_text(encoding="utf-8"))
    busy = []
    for entry in parsed.get("busy") or []:
        match = re.fullmatch(r"(\d{4}-\d{2}-\d{2})[ T](\d{1,2}:\d{2})", str(entry).strip())
        if not match:
            fail(f"data/zapis.yml: занятое окно пишите как ГГГГ-ММ-ДД ЧЧ:ММ, сейчас: {entry}")
        hour, minute = match.group(2).split(":")
        busy.append(f"{match.group(1)} {int(hour):02d}:{minute}")
    days_off = []
    for entry in parsed.get("days_off") or []:
        match = re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(entry).strip())
        if not match:
            fail(f"data/zapis.yml: выходной пишите как ГГГГ-ММ-ДД, сейчас: {entry}")
        days_off.append(match.group(0))
    working = parsed.get("working_days") or [1, 2, 3, 4, 5]
    if not isinstance(working, list):
        working = [working]
    payload = {
        "hours_from": str(parsed.get("hours_from") or "08:00"),
        "hours_to": str(parsed.get("hours_to") or "18:00"),
        "slot_minutes": int(parsed.get("slot_minutes") or 30),
        "working_days": [int(day) for day in working],
        "days_off": days_off,
        "busy": busy,
    }
    TG_SLOTS.parent.mkdir(parents=True, exist_ok=True)
    TG_SLOTS.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Записан {TG_SLOTS.relative_to(ROOT)}: занятых окон {len(busy)}")


def build() -> None:
    write_tg_slots()
    if not CONTENT.exists():
        fail(f"Нет папки {CONTENT}")
    section_path = CONTENT / "_razdel.md"
    if not section_path.exists():
        fail("Нет файла content/poleznoe/_razdel.md с текстом оглавления.")
    section, section_body = parse_front_matter(section_path.read_text(encoding="utf-8"), section_path)
    section["body"] = section_body.strip()
    for key in ("title", "h1", "description", "og_title", "og_description", "date", "cta_title", "cta_text"):
        if not str(section.get(key, "")).strip():
            fail(f"_razdel.md: не заполнена строка {key}")
    articles = []
    for path in sorted(CONTENT.glob("*.md")):
        if path.name.startswith("_"):
            continue
        articles.append(load_markdown(path))
    articles.sort(key=lambda item: (item["order_n"], item["slug"]))
    slugs = [item["slug"] for item in articles]
    if len(slugs) != len(set(slugs)):
        fail("Два файла статей называются одинаково.")
    by_slug = {item["slug"]: item for item in articles}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "index.html").write_text(render_index(section, articles), encoding="utf-8")
    for article in articles:
        folder = OUT / article["slug"]
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "index.html").write_text(render_article(article, by_slug), encoding="utf-8")
    remove_stale(set(slugs))
    update_sitemap(articles, section["date"])
    print(f"Собрано статей: {len(articles)}")


if __name__ == "__main__":
    build()
