---
name: overview
title: Overview
kind: template
status: draft
summary: Демо-экран «Обзор» админки — ряд KPI, выручка по дням, каналы продаж, последние заказы. Пример того, как паттерны стыкуются; целиком не копировать.
related:
  - pattern/app-shell
  - pattern/page-header
  - pattern/kpi-row
  - pattern/data-list
  - pattern/page-states
  - component/area-chart
  - component/donut-chart
  - component/table
---

# Overview

## Назначение

Первый экран админки магазина: владелец за 5 секунд видит, как идут дела за период, и переходит к заказам. Режим Operate (DESIGN.md).

Это **пример сборки, а не заготовка** (решение `docs/decisions/0013-patterns-over-recipes.md`). Свой экран собирайте из паттернов под свою задачу: берите отсюда стыки — порядок блоков, сетку, состояния, — а не набор показателей.

## Когда использовать

- Как образец, если нужен обзорный экран: главные числа, один-два графика, короткий список последнего.

## Когда не использовать

- Экран работы со списком (все заказы, клиенты) — [список данных](../../patterns/data-list.pattern.md) с фильтрами и страницами.
- Отчёт с десятком графиков — отдельный экран аналитики, не обзор.

## Структура

1. [AppShell](../../patterns/app-shell.pattern.md) — Sidebar «Ромашка» слева, активный пункт «Обзор».
2. [PageHeader](../../patterns/page-header.pattern.md) — «Обзор», магазин и месяц; справа Select периода и **единственная primary** «Новый заказ».
3. [KpiRow](../../patterns/kpi-row.pattern.md) — 4 KpiCard: выручка (зелёный тренд — главный показатель), заказы, средний чек, возвраты (`goodDirection="down"`).
4. Сетка `grid gap-150 bp-400:grid-cols-3`: Card с [AreaChart](../../components/area-chart/area-chart.component.md) «Выручка по дням» (`size="l"`, `bp-400:col-span-2`) и Card с [DonutChart](../../components/donut-chart/donut-chart.component.md) «Каналы продаж».
5. Card «Последние заказы» — короткий вариант [списка данных](../../patterns/data-list.pattern.md): [Table](../../components/table/table.component.md) из 5 строк, без фильтров и страниц; справа ghost-ссылка «Все заказы» со стрелкой.

## Адаптив

- 1440: KPI в ряд по 4; график и кольцо рядом (2 : 1); Sidebar слева.
- 1024–1279: KPI по 2 в ряд; график и кольцо друг под другом.
- 375: Sidebar в Sheet за кнопкой меню; KPI в одну колонку; Select периода и «Новый заказ» под заголовком; в таблице скрыта дата. Горизонтального скролла у страницы нет.

## Состояния

- Загрузка: все острова на местах, внутри плашки (`loading` у KpiCard и графиков, `TableLoading`).
- Пусто (новый магазин): KPI — `0` без дельты, графики — «Здесь появится выручка…», таблица — «Заказов пока нет»; «Новый заказ» в шапке остаётся.
- Ошибка: не загрузилось ничего — одна ошибка на весь экран с «Повторить» вместо всех островов ([состояния страницы](../../patterns/page-states.pattern.md)).

## Do / Don't

- Do: брать отсюда порядок «числа → динамика → последнее» и сетку островов.
- Do: заменить показатели и графики на свои — у вашего продукта свои главные числа.
- Don't: копировать экран целиком с «Ромашкой», каналами и возвратами, если они не про ваш продукт.
- Don't: добавлять второй график рядом с кольцом или пятую KPI — обзор перестаёт читаться за 5 секунд.

## Связи

- Паттерны: [AppShell](../../patterns/app-shell.pattern.md), [PageHeader](../../patterns/page-header.pattern.md), [KpiRow](../../patterns/kpi-row.pattern.md), [список данных](../../patterns/data-list.pattern.md), [состояния страницы](../../patterns/page-states.pattern.md)
- Компоненты: [KpiCard](../../components/kpi-card/kpi-card.component.md), [AreaChart](../../components/area-chart/area-chart.component.md), [DonutChart](../../components/donut-chart/donut-chart.component.md), [Table](../../components/table/table.component.md)
- [DESIGN.md](../../../../DESIGN.md)
