---
name: order-summary
title: Сводка заказа
kind: pattern
status: draft
summary: Корзина — остров с позициями (фото, вариант, количество, сумма, «Удалить») и остров итога с единственной accent-кнопкой «Оформить заказ»; рядом с 1024px, пустая корзина — EmptyState со ссылкой в каталог.
related:
  - component/quantity-stepper
  - component/price-tag
  - component/product-card
  - component/empty-state
  - pattern/page-states
---

# Сводка заказа

## Назначение

Показывает, что покупатель берёт и сколько это стоит, даёт поправить количество и довести до оформления.

## Когда использовать

- Страница корзины.
- Шаг подтверждения при оформлении — позиции без степпера и «Удалить», итог с кнопкой «Оплатить».
- Мини-корзина в Sheet справа — только `OrderLine` и `OrderTotals` столбиком, без `OrderSummary`.

## Когда не использовать

- Заказ в админке (состав, статус, клиент) — [список данных](data-list.pattern.md) и Card с таблицей.
- История заказов покупателя — список заказов, а не позиции.

## Состав

- `OrderSummary` — раскладка: остров позиций с заголовком «Корзина · 3 товара» и действием справа («Очистить», Button ghost s), остров итога; `loading` и `empty`.
- `OrderLine` — позиция: [ProductImage](../components/product-card/product-card.component.md) 64px, название-ссылка, вариант, [QuantityStepper](../components/quantity-stepper/quantity-stepper.component.md) `s`, сумма строки [PriceTag](../components/price-tag/price-tag.component.md) и «690 ₽ за шт.» при количестве больше 1, IconButton «Удалить».
- `OrderTotals` — «Ваш заказ»: «Товары, 3 товара», «Скидка» (success), «Доставка», крупное «Итого», кнопка и примечание.

```tsx
<OrderSummary count={3} action={<Button variant="ghost" size="s">Очистить</Button>}
  empty={<Card><EmptyState title="В корзине пусто" action={…} /></Card>}
  totals={<OrderTotals count={3} subtotal={5970} discount={1100} delivery={0} total={4870}
    action={<Button variant="accent">Оформить заказ</Button>} />}>
  {lines.map((l) => <OrderLine key={l.id} … onQuantityChange={…} onRemove={…} />)}
</OrderSummary>
```

## Раскладка

- С bp-300: позиции 2/3 слева, итог 1/3 справа, по верхнему краю; зазор `gap-150`.
- До bp-300: итог под позициями, кнопка оформления на всю ширину.
- Позиции разделены линией `divider`; в строке — фото слева, справа название сверху, количество и сумма снизу.
- 375: фото 64px, название в две строки, количество и сумма в одной строке, сумма прижата вправо.

## Состояния

| Состояние | Как выглядит |
|---|---|
| Загрузка | те же два острова: плашки трёх строк и итога |
| Пусто | один остров EmptyState «В корзине пусто» с иконкой корзины и primary-ссылкой «Перейти в каталог» |
| Ошибка | один остров EmptyState `tone="error"`: «Не удалось загрузить корзину», товары сохранены, «Повторить» |
| Доставка не известна | `delivery={null}` — «На следующем шаге» |

## Поведение

- Смена количества пересчитывает строку и итог сразу; запрос — у родителя, при ошибке — Toast и прежнее число.
- «Удалить» убирает строку сразу; Toast «Товар удалён» с «Вернуть» — по желанию родителя.
- Скидка — разница старых и новых цен (`subtotal − total`), зелёным со знаком «−».
- Бесплатная доставка от суммы — в примечании под кнопкой: «Бесплатная доставка от 3 000 ₽».

## Доступность

- Позиции — список `<ul>`, итог — `<dl>`; заголовки островов — `h2`.
- У «Удалить» и степпера подпись с названием товара.
- Удаление позиции не уводит фокус в начало страницы: родитель ставит фокус на следующую строку или заголовок.

## Do / Don't

- Do: одна accent-кнопка — «Оформить заказ»; «Очистить» — ghost.
- Do: в пустой корзине — путь обратно в каталог.
- Don't: ноль в степпере как способ удалить — для этого иконка.
- Don't: итог без строки доставки, если она платная, — покупатель увидит другую сумму при оплате.
- Don't: позиции карточками ProductCard — в корзине строки.

## Связи

- [QuantityStepper](../components/quantity-stepper/quantity-stepper.component.md), [PriceTag](../components/price-tag/price-tag.component.md), [ProductCard](../components/product-card/product-card.component.md) (ProductImage), [EmptyState](../components/empty-state/empty-state.component.md)
- [Состояния страницы](page-states.pattern.md), [блок покупки](buy-box.pattern.md)
- [DESIGN.md](../../../DESIGN.md) — accent: «Оформить» в корзине.
