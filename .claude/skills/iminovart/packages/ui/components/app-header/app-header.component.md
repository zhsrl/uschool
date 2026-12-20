---
name: app-header
title: AppHeader
kind: component
status: draft
summary: Шапка сайта без сайдбара (магазин, лендинг) — остров во всю ширину; логотип, разделы в строку с 1024px и в Sheet до него, поиск, иконки и корзина со счётчиком.
related:
  - component/icon-button
  - component/sheet
  - component/badge
  - component/sidebar
---

# AppHeader

## Назначение

Верх каждой страницы магазина: где я, куда можно пойти, сколько в корзине. Для приложений с меню слева — [Sidebar](../sidebar/sidebar.component.md) и [AppShell](../../patterns/app-shell.pattern.md), не AppHeader.

## Когда использовать

- Магазин, лендинг, сайт с 3–6 разделами: навигация сверху.

## Когда не использовать

- Админка и кабинет с 5+ разделами — Sidebar в AppShell.
- Шапка внутри экрана («Заказы» и кнопки) — [PageHeader](../../patterns/page-header.pattern.md); AppHeader — над ним, одна на сайт.

## Варианты

| Проп | Значения | По умолчанию | Когда |
|---|---|---|---|
| `brand` | узел | — | Логотип и название; становится ссылкой на `homeHref`. |
| `homeHref` | строка | `/` | Главная. |
| `brandLabel` | строка | — | Подпись ссылки, если в `brand` только картинка: «Ромашка, на главную». |
| `nav` | `{ label, href, active? }[]` | — | 3–6 разделов; текущий — `active`. |
| `search` | узел | — | [Input](../input/input.component.md) `type="search"` `size="s"`. |
| `actions` | узел | — | Справа: [IconButton](../icon-button/icon-button.component.md) ghost и `CartButton`, не больше трёх. |

`CartButton` — `{ count, href?, onClick? }`: иконка корзины и [Counter](../badge/badge.component.md) `primary` в углу; 0 — без счётчика.

## Анатомия

Остров `rounded-400 bg-island px-150 py-150` (с bp-200 — `px-200`), строка с переносом, `gap-x-200 gap-y-150`:

| Часть | Токены |
|---|---|
| Кнопка меню | IconButton ghost `Menu`, только до bp-300 |
| Логотип | ссылка `text-title-m text-text`, знак — `size-450 rounded-200` |
| Разделы | ссылки `h-500 rounded-200 px-150 text-label-m`: текущий — `bg-canvas text-text`, остальные — `text-text-muted`, hover — слой `bg-text/8` |
| Поиск | с bp-300 — в строке справа, `w-overlay-200` (360px); до — второй строкой во всю ширину |
| Действия | `gap-050`, прижаты вправо |

## Состояния

| Состояние | Что меняется |
|---|---|
| default | разделы в строку (с bp-300) |
| мобилка | разделы в [Sheet](../sheet/sheet.component.md) слева за кнопкой «Открыть меню» |
| в корзине товары | счётчик `primary` на иконке, подпись «Корзина, товаров: 3» |

Загрузки и ошибки у шапки нет: она видна всегда, в любом состоянии страницы.

## Поведение

- Страница магазина: `bg-canvas px-150 py-150`, внутри колонка `max-w-container-100 mx-auto gap-150` — AppHeader, затем `<main>` с PageHeader и островами. Это делает демо-экран [Catalog](../../recipes/catalog/catalog.template.md).
- Пункт в Sheet закрывает его при переходе.
- Шапка не прилипает к верху: в магазине важнее место для товаров. Если нужна — `sticky top-150` на острове.
- `hideOnScroll` (#15): шапка прилипает к верху, прячется при прокрутке вниз (дальше 80px) и возвращается при прокрутке вверх. С фокусом внутри всегда видна.

## Доступность

- `<header>`, разделы — `<nav aria-label="Разделы">`, текущий — `aria-current="page"`.
- Кнопка меню сообщает `aria-expanded`; Sheet возвращает фокус на неё.
- Счётчик корзины скрыт от скринридера: число уже в подписи кнопки.
- Ссылку «Перейти к содержимому» ставит страница первой (как в AppShell).

## Do / Don't

- Do: 3–6 разделов; текущий отмечен.
- Do: корзина — последней справа.
- Don't: primary- или accent-кнопка в шапке — главное действие на самой странице.
- Don't: AppHeader и Sidebar на одном экране.
- Don't: больше трёх иконок справа.

## Связи

- [IconButton](../icon-button/icon-button.component.md), [Sheet](../sheet/sheet.component.md), [Badge](../badge/badge.component.md) (Counter), [Input](../input/input.component.md)
- [Sidebar](../sidebar/sidebar.component.md) — навигация для приложений.
- [Catalog](../../recipes/catalog/catalog.template.md) — шапка на демо-экране.
