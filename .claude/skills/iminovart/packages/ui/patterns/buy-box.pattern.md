---
name: buy-box
title: Блок покупки
kind: pattern
status: draft
summary: Верх страницы товара — остров с галереей и остров с названием, ценой, наличием, вариантами, количеством и единственной accent-кнопкой «В корзину»; рядом с 1024px, друг под другом на мобилке.
related:
  - component/price-tag
  - component/quantity-stepper
  - component/product-card
  - component/button
  - component/badge
  - pattern/page-states
---

# Блок покупки

## Назначение

Всё, что нужно для решения «беру», на первом экране страницы товара: как выглядит, сколько стоит, есть ли, какой вариант и сколько штук.

## Когда использовать

- Страница товара.
- Быстрый просмотр товара в Dialog — тот же состав, галерея меньше.

## Когда не использовать

- Товар в списке — [ProductCard](../components/product-card/product-card.component.md).
- Тариф или подписка — блок тарифа на лендинге: там период и сравнение, а не варианты и количество.

## Состав

- `ProductGallery` — главное фото ([ProductImage](../components/product-card/product-card.component.md)) и миниатюры 64px.
- Название `h1`, строка над ним (`eyebrow`: категория, артикул).
- [PriceTag](../components/price-tag/price-tag.component.md) `l` со скидкой и [Badge](../components/badge/badge.component.md) наличия: «В наличии» success, «Осталось мало» warning, «Нет в наличии» neutral.
- `VariantPicker` — 1–2 выбора чипами («Цвет», «Объём»): выбранный — `bg-primary`, недоступный — зачёркнут.
- [QuantityStepper](../components/quantity-stepper/quantity-stepper.component.md) `m` и [Button](../components/button/button.component.md) `accent` «В корзину».
- `details` — 2–3 строки про доставку и возврат с иконками.
- `BuyBoxSkeleton` — загрузка.

```tsx
<BuyBox
  title="Кружка «Утро»" eyebrow="Кружки · арт. 101" images={photos}
  price={690} oldPrice={890} stock="in"
  variants={<VariantPicker label="Цвет" value={color} onValueChange={setColor} options={colors} />}
  quantity={qty} onQuantityChange={setQty} max={stock}
  onAddToCart={add} adding={pending} inCart={inCart} cartHref="/cart"
/>
```

## Раскладка

- Два острова: галерея (`p-100`, фото `rounded-300`) и покупка (`p-300`, на мобилке `p-200`), зазор `gap-150`.
- С bp-300 — рядом 1 : 1, по верхнему краю; до bp-300 — фото сверху, покупка под ним.
- Внутри острова покупки группы через `gap-300`: заголовок и цена → варианты → количество и кнопка → детали.
- 375: «В корзину» растягивается на всю ширину рядом с количеством.
- Ниже блока покупки — острова описания, характеристик, отзывов и [сетка](product-grid.pattern.md) «Похожие товары».

## Состояния

| Состояние | Как выглядит |
|---|---|
| Загрузка | `BuyBoxSkeleton`: те же два острова, плашки фото, названия, цены, чипов и кнопки |
| Пусто: товара нет | один остров EmptyState «Товар не найден» и ссылка «В каталог» вместо блока |
| Ошибка | один остров EmptyState `tone="error"` и «Повторить» ([состояния страницы](page-states.pattern.md)) |
| Нет в наличии | Badge «Нет в наличии», количества нет, кнопка выключена с текстом «Нет в наличии» |
| В корзине | под кнопкой «Товар в корзине. Перейти в корзину» (`aria-live`) |

## Поведение

- Смена варианта меняет цену, фото и наличие этого варианта; выбранный вариант виден в подписи: «Цвет: Графит».
- Недоступный вариант виден, но не выбирается.
- «В корзину» во время запроса — `adding` (спиннер), после — ссылка на корзину; ошибка — Toast, кнопка снова активна.
- Количество ограничено остатком (`max`).

## Доступность

- Название — единственный `h1` страницы: PageHeader над блоком покупки не ставится.
- Миниатюры и варианты — радиогруппы: стрелки переключают, у миниатюры подпись «Фото 2 из 3: …».
- Недоступный вариант читается как «Шалфей, нет в наличии».
- Сообщение «Товар в корзине» объявляется скринридеру.

## Do / Don't

- Do: одна accent-кнопка на экране — «В корзину»; остальные кнопки страницы secondary или ghost.
- Do: показать скидку чипом «−N %» здесь (`showDiscount`), а не в сетке.
- Don't: выпадающий Select для 2–6 вариантов — чипы видны сразу.
- Don't: вторую большую кнопку «Купить в 1 клик» рядом с accent — максимум ghost-ссылка.
- Don't: описание на три экрана внутри острова покупки — это отдельный остров ниже.

## Связи

- [PriceTag](../components/price-tag/price-tag.component.md), [QuantityStepper](../components/quantity-stepper/quantity-stepper.component.md), [ProductCard](../components/product-card/product-card.component.md) (ProductImage), [Button](../components/button/button.component.md), [Badge](../components/badge/badge.component.md)
- [Состояния страницы](page-states.pattern.md), [сетка товаров](product-grid.pattern.md)
- [DESIGN.md](../../../DESIGN.md) — accent: «В корзину» на странице товара.
