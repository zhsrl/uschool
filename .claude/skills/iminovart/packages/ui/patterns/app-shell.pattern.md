---
name: app-shell
title: AppShell
kind: pattern
status: draft
summary: Каркас экрана приложения — Sidebar-остров слева и содержимое не шире container-100; до bp-300 меню уходит в Sheet, кнопку меню ставит PageHeader.
related:
  - component/sidebar
  - pattern/page-header
  - pattern/page-states
---

# AppShell

## Назначение

Общая рама для каждого экрана приложения с меню: где стоит навигация, где содержимое, какие отступы между островами. Экран внутри может быть любым — каркас один.

## Когда использовать

- Админка, личный кабинет, Dashboard: всё, где есть 4+ раздела и меню слева.
- Любой новый экран такого приложения, даже если для него нет демо-экрана.

## Когда не использовать

- Витрина магазина для покупателя: шапка AppHeader вместо меню слева.
- Вход, регистрация, онбординг: одна форма по центру без меню.
- 2–3 раздела: Tabs в острове или ссылки в шапке, Sidebar не нужен.

## Состав

- `AppShell` (обязательно) — оборачивает экран целиком, внутри уже есть `SidebarProvider`.
- [Sidebar](../components/sidebar/sidebar.component.md) (обязательно) — в проп `sidebar`.
- [PageHeader](page-header.pattern.md) (обязательно) — первым в содержимом: заголовок экрана и кнопка меню на мобилке.
- Дальше — острова: [Card](../components/card/card.component.md), [KpiRow](kpi-row.pattern.md), [список данных](data-list.pattern.md).

```tsx
<AppShell sidebar={<Sidebar label="Ромашка: админка">…</Sidebar>}>
  <PageHeader title="Заказы" actions={<Button>Новый заказ</Button>} />
  <Card>…</Card>
</AppShell>
```

## Раскладка

- Фон всего экрана — `canvas`; отступ от краёв экрана и между Sidebar и содержимым — `gap-150` / `px-150` (12px), сверху и снизу — `py-150`.
- Содержимое — колонка островов с `gap-150`, не шире `max-w-container-100` (1280px), по центру оставшегося места.
- 1440: Sidebar 240px слева, содержимое ~1160px. 375: Sidebar скрыт, содержимое во всю ширину минус 12px с каждой стороны.
- Сетка внутри содержимого — обычный `grid gap-150`: например, `bp-400:grid-cols-3` и `bp-400:col-span-2` для графика рядом с кольцом.

## Состояния

Каркас не загружается и не ломается: Sidebar и PageHeader видны всегда, даже когда данные экрана грузятся или не пришли. Состояния живут в островах — см. [состояния страницы](page-states.pattern.md).

## Поведение

- До `bp-300` (1024px) Sidebar свёрнут; кнопку меню рисует PageHeader сам, потому что лежит внутри AppShell. Меню открывается Sheet слева, клик по пункту закрывает его.
- Sidebar прилипает к верху экрана и прокручивается отдельно от содержимого.

## Доступность

- Первый Tab — ссылка «Перейти к содержимому»: пропускает меню и ставит фокус в `<main>`.
- Ориентиры: `<nav>`/`<aside>` с подписью `label` у Sidebar, один `<main>`, `<header>` у PageHeader.
- Единственный `h1` — заголовок PageHeader; острова — `h2` (`CardTitle as="h2"`).

## Do / Don't

- Do: один AppShell на экран, PageHeader первым.
- Do: все данные — в островах на `canvas`; между островами только `gap-150`.
- Don't: свой `div` с `flex` и `SidebarProvider` вместо AppShell — кнопка меню и отступы разойдутся.
- Don't: шире `container-100` на больших экранах — строки таблиц становятся нечитаемыми.
- Don't: второй ряд меню (Tabs разделов) над содержимым вместо Sidebar.

## Связи

- [Sidebar](../components/sidebar/sidebar.component.md), [Sheet](../components/sheet/sheet.component.md)
- [PageHeader](page-header.pattern.md), [состояния страницы](page-states.pattern.md)
- [DESIGN.md — Layout](../../../DESIGN.md)
