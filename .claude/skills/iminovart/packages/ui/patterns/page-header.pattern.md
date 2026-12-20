---
name: page-header
title: PageHeader
kind: pattern
status: draft
summary: Заголовок экрана на canvas — h1, строка пояснения и действия справа (одна primary); в AppShell сам ставит кнопку меню на мобилке.
related:
  - pattern/app-shell
  - component/button
  - component/select
---

# PageHeader

## Назначение

Отвечает на вопрос «где я и что здесь главное сделать». Один на экран, всегда первым.

## Когда использовать

- Каждый экран внутри [AppShell](app-shell.pattern.md).
- Когда у экрана есть главное действие («Новый заказ») или общий для всех островов выбор (период).

## Когда не использовать

- Заголовок отдельного острова — это `CardTitle` в [Card](../components/card/card.component.md), не PageHeader.
- Диалог и Sheet — у них свои `DialogTitle` / `SheetTitle`.

## Состав

- `title` (обязательно) — название экрана, становится `h1`.
- `description` — одна строка: период, магазин, число записей («248 заказов»).
- `actions` — справа: максимум одна [Button](../components/button/button.component.md) primary, остальные secondary или ghost; общий фильтр экрана — [Select](../components/select/select.component.md) размера s.
- Кнопка меню (`SidebarTrigger`) — добавляется сама внутри AppShell, руками не ставится.

## Раскладка

- Лежит прямо на `canvas`, без острова: это подпись к островам ниже.
- Заголовок `heading-l` на desktop, `heading-m` до `bp-200`; пояснение `body-m` `text-muted`.
- Действия справа в ряд с `gap-100`; до `bp-200` — всегда отдельной строкой под заголовком, по левому краю: длинное слово заголовка не уезжает под кнопку.
- Поле в шапке (Select периода) стоит на `canvas`, а его обычный фон тоже `canvas` — поэтому ему нужен `className="bg-island"`, иначе поле не видно.

## Состояния

- Загрузка: заголовок и действия видны сразу, пояснение с числами можно не показывать до прихода данных.
- Ошибка и пусто: PageHeader не меняется — главное действие («Новый заказ») остаётся доступным.

## Поведение

- Select периода в `actions` меняет данные во всех островах экрана сразу.
- На мобилке кнопка меню слева от заголовка открывает Sidebar в Sheet.

## Доступность

- Один `h1` на страницу — этот.
- Порядок Tab: кнопка меню → действия → содержимое.

## Do / Don't

- Do: короткое имя экрана, совпадающее с пунктом меню.
- Do: одно главное действие справа.
- Don't: две primary-кнопки или accent в шапке Dashboard.
- Don't: класть PageHeader в Card — получится остров с одним заголовком.
- Don't: хлебные крошки, поиск и фильтры списка в шапке — фильтры живут над таблицей ([панель фильтров](filter-bar.pattern.md)).

## Связи

- [AppShell](app-shell.pattern.md), [панель фильтров](filter-bar.pattern.md)
- [Button](../components/button/button.component.md), [Select](../components/select/select.component.md)
- [DESIGN.md — Typography](../../../DESIGN.md)
