---
name: catalog
title: Catalog
kind: template
status: draft
summary: Демо-экран «Каталог» магазина — шапка сайта, фильтры с сортировкой, сетка товаров, страницы. Пример того, как блоки и паттерны Shop стыкуются; целиком не копировать.
related:
  - component/app-header
  - component/product-card
  - pattern/page-header
  - pattern/filter-bar
  - pattern/product-grid
  - pattern/page-states
---

# Catalog

## Назначение

Каталог магазина посуды «Ромашка»: покупатель сужает 36 товаров фильтрами, сортирует и кладёт в корзину прямо из сетки. Режим Operate с элементами Persuade (DESIGN.md).

Это **пример сборки, а не заготовка** (решение `docs/decisions/0013-patterns-over-recipes.md`). Свой магазин собирайте из паттернов под свой ассортимент: берите отсюда стыки — порядок блоков, ширины, состояния, — а не категории и фильтры.

## Когда использовать

- Как образец страницы со списком товаров: каталог, категория, поиск.

## Когда не использовать

- Страница товара — [блок покупки](../../patterns/buy-box.pattern.md); корзина — [сводка заказа](../../patterns/order-summary.pattern.md).
- Товары в админке — [список данных](../../patterns/data-list.pattern.md) в [AppShell](../../patterns/app-shell.pattern.md).

## Структура

1. Страница `bg-canvas px-150 py-150`, колонка `max-w-container-100 mx-auto gap-150`; первой — ссылка «Перейти к содержимому».
2. [AppHeader](../../components/app-header/app-header.component.md) — «Ромашка», разделы (текущий «Каталог»), поиск по магазину, «Профиль» и корзина со счётчиком.
3. `<main>`: [PageHeader](../../patterns/page-header.pattern.md) «Каталог» с описанием «Посуда и текстиль для дома · 36 товаров»; кнопок нет.
4. Остров с [FilterBar](../../patterns/filter-bar.pattern.md): поиск, «Категория», «Цена»; справа сортировка ([сетка товаров](../../patterns/product-grid.pattern.md)).
5. `ProductGrid` из 12 [ProductCard](../../components/product-card/product-card.component.md): метки «Новинка» / «Хит», скидки, «Нет в наличии»; «В корзину» secondary.
6. `DataListFooter` — «1–12 из 36» и страницы.

## Адаптив

- 1440: разделы и поиск в шапке в одну строку; 4 карточки в ряд.
- 1024–1279: 3 карточки в ряд.
- 768–1023: разделы в меню слева, поиск второй строкой шапки; фильтры в строку; 2 карточки.
- 375: в FilterBar поиск и «Фильтры» (Sheet снизу), сортировка следующей строкой; 2 карточки в ряд; страницы под счётчиком. Горизонтального скролла у страницы нет.

## Состояния

- Загрузка: шапка и фильтры активны, вместо карточек — 12 заглушек; страниц нет; в описании без числа товаров.
- Пусто (ничего не нашли): остров «Ничего не нашли» и «Сбросить фильтры» вместо сетки; в описании «0 товаров».
- Ошибка: шапка и заголовок на месте, вместо фильтров и сетки — один остров с ошибкой и «Повторить» ([состояния страницы](../../patterns/page-states.pattern.md)).

## Do / Don't

- Do: брать отсюда порядок «шапка → заголовок → фильтры → сетка → страницы» и ширины.
- Do: заменить категории, фильтры и сортировки на свои.
- Don't: accent на этом экране — главного действия у каталога нет, «В корзину» в сетке secondary.
- Don't: копировать «Ромашку» с её товарами, если вы продаёте другое.
- Don't: hero-баннер выше фильтров на каждой странице каталога — максимум один баннер на экран и только на главной категории.

## Связи

- Компоненты: [AppHeader](../../components/app-header/app-header.component.md), [ProductCard](../../components/product-card/product-card.component.md), [PriceTag](../../components/price-tag/price-tag.component.md)
- Паттерны: [PageHeader](../../patterns/page-header.pattern.md), [FilterBar](../../patterns/filter-bar.pattern.md), [сетка товаров](../../patterns/product-grid.pattern.md), [состояния страницы](../../patterns/page-states.pattern.md), [список данных](../../patterns/data-list.pattern.md)
- [DESIGN.md](../../../../DESIGN.md)
