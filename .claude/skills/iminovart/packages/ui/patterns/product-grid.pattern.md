---
name: product-grid
title: Сетка товаров
kind: pattern
status: draft
summary: Каталог — остров с поиском, фильтрами и сортировкой, под ним сетка карточек-островов (2 → 3 → 4 колонки) и страницы; пусто и ошибка — один остров с EmptyState вместо сетки.
related:
  - component/product-card
  - pattern/filter-bar
  - pattern/data-list
  - pattern/page-states
  - component/select
---

# Сетка товаров

## Назначение

Помогает покупателю найти товар среди десятков: сузить фильтрами, упорядочить и пролистать страницами, сразу положив нужное в корзину.

## Когда использовать

- Каталог, категория, результаты поиска по магазину.
- Короткая подборка «Похожие товары» — та же `ProductGrid` без фильтров и страниц.

## Когда не использовать

- Список товаров в админке (остатки, артикулы, статусы) — [список данных](data-list.pattern.md) с таблицей.
- 1–3 товара на лендинге — отдельные блоки, не сетка.

## Состав

- Остров с [FilterBar](filter-bar.pattern.md): поиск, 1–3 фильтра (Select «Категория», «Цена»), справа в `actions` — `ProductSort` (Select «Сортировка»).
- `ProductGrid` — сетка [ProductCard](../components/product-card/product-card.component.md); `loading` рисует `ProductCardSkeleton`, `empty` — что показать без карточек.
- `DataListFooter` из [списка данных](data-list.pattern.md) — «1–12 из 36» и страницы.
- `productCount(36)` → «36 товаров» — для описания в PageHeader.

```tsx
<Card className="gap-0 p-150 bp-200:p-200">
  <FilterBar search={…} activeCount={n} onReset={reset} actions={<ProductSort value={sort} onValueChange={setSort} />}>
    <Select size="s" aria-label="Категория" …>…</Select>
  </FilterBar>
</Card>
<ProductGrid loading={loading} empty={<Card><EmptyState title="Ничего не нашли" … /></Card>}>
  {items.map((p) => <ProductCard key={p.id} … />)}
</ProductGrid>
<DataListFooter page={page} pageSize={12} total={total} onPageChange={setPage} />
```

## Раскладка

- Всё прямо на canvas, зазор `gap-150`: остров фильтров, сетка, низ со страницами. Карточки — сами острова, поэтому сетка не лежит в Card.
- Остров фильтров плотнее обычного: `p-150`, с bp-200 — `p-200`, без `gap`.
- Колонки: 2 на мобилке, 3 с bp-300, 4 с bp-400 (`columns={4}`, по умолчанию). Рядом с колонкой фильтров слева — `columns={3}`.
- Размер страницы — кратный 12 (делится на 2, 3 и 4): ряды без дырок.
- 375: в FilterBar поиск и кнопка «Фильтры», сортировка — следующей строкой во всю ширину.

## Состояния

| Состояние | Как выглядит |
|---|---|
| Загрузка | остров фильтров активен, вместо карточек — заглушки по числу на странице (`skeletonCount`); страниц нет |
| Пусто после фильтров | остров с EmptyState «Ничего не нашли» и «Сбросить фильтры» вместо сетки |
| Каталог пуст | EmptyState «Товары скоро появятся» без кнопки сброса; фильтры прячутся |
| Ошибка | один остров с EmptyState `tone="error"` и «Повторить» вместо фильтров и сетки ([состояния страницы](page-states.pattern.md)) |

## Поведение

- Фильтры и сортировка применяются сразу и возвращают на первую страницу.
- Сортировка по умолчанию — «Сначала популярные» (`PRODUCT_SORTS`); свой список — проп `options`.
- Страница меняется без прокрутки к началу сетки — если нужно, прокрутите к `<main>` сами.
- Число найденных — в описании PageHeader: «Посуда для дома · 36 товаров».

## Доступность

- Сетка — `<ul aria-label="Товары">`, каждая карточка — `<li>`.
- Названия карточек — `h3`: между ними и `h1` страницы нужен `h2` (можно `sr-only` «Товары» над сеткой), иначе уровни заголовков прыгают.
- Загрузка — `role="status"` с текстом «Загрузка: товары».
- У Select сортировки — `aria-label="Сортировка"`.

## Do / Don't

- Do: одинаковые квадратные фото — ряды ровные.
- Do: 12 товаров на странице — делится на 2, 3 и 4 колонки.
- Don't: accent на кнопках карточек — в сетке все «В корзину» secondary.
- Don't: сетку в Card — остров в острове.
- Don't: сортировку отдельной строкой над сеткой — она в панели фильтров.

## Связи

- [ProductCard](../components/product-card/product-card.component.md), [Select](../components/select/select.component.md)
- [FilterBar](filter-bar.pattern.md), [список данных](data-list.pattern.md), [состояния страницы](page-states.pattern.md)
- [Catalog](../recipes/catalog/catalog.template.md) — сетка на демо-экране.
