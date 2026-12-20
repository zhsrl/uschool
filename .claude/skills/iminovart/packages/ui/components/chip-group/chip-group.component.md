---
name: chip-group
title: ChipGroup
kind: component
status: stable
summary: Чипсы-фильтры — пилюли в ряд; один выбор с возможностью снять или несколько; выбранный — primary и чуть шире. Размеры s и m.
related:
  - component/radio-group
  - component/multi-select
  - component/badge
---

# ChipGroup

## Назначение

Быстрые фильтры, которые видны сразу и переключаются одним нажатием: «Продукт: kolesa.kz · krisha.kz · market.kz», «Статус: Новые · В работе». Выбранный чип — значение фильтра, а не действие.

## Когда использовать

- 2–8 коротких значений фильтра над таблицей, списком или на справочной странице.
- Можно ничего не выбрать (показать всё) — `type="single"`: повторный клик снимает выбор.
- Можно выбрать несколько значений сразу — `type="multiple"`.

## Когда не использовать

- Вопрос формы, на который нужен ровно один ответ (размер, тариф, способ доставки) — [RadioGroup](../radio-group/radio-group.component.md), в том числе `appearance="chips"`.
- Значений больше 8 или они длинные — [Select](../select/select.component.md) или [MultiSelect](../multi-select/multi-select.component.md).
- Действие («Экспорт», «Обновить») — Button.
- Статус, который нельзя нажать, — [Badge](../badge/badge.component.md).

## Варианты

`ChipGroup` — ряд; внутри — `Chip`.

| Проп | Значения | По умолчанию | Когда |
|---|---|---|---|
| `type` | `single`, `multiple` | — | Обязателен. `single` — один или ни одного (повторный клик снимает); `multiple` — сколько угодно. |
| `label` | `string` | — | Обязателен. Имя группы для скринридера: «Продукт». Видимую подпись («Продукт:») ставь рядом текстом. |
| `value` / `defaultValue` / `onValueChange` | `string` (single, `""` — ничего) или `string[]` (multiple) | — | Выбранные значения. |
| `size` | `s`, `m` | `m` | `m` — 40px; `s` — 32px на десктопе, для тулбаров и фильтров над таблицей; на мобилке становится `m`. |
| `disabled` | `boolean` | `false` | Вся группа недоступна. |

`Chip`: `value` (обязателен), `children` — подпись, `icon` — иконка или счётчик перед подписью, `disabled`.

## Анатомия

| Часть | `size="s"` | `size="m"` |
|---|---|---|
| Чип | `h-400` (32px) на десктопе, `px-150`; выбранный `px-250` | `h-500` (40px), `px-200`; выбранный `px-300` |
| Форма | `rounded-full` | то же |
| Подпись | `text-label-m` | то же |
| Иконка | 16px (`size-200`), зазор `gap-050` | то же |
| Ряд | `gap-100`, переносится на следующую строку | то же |

Обычный чип — `bg-sunken` и `text`; выбранный — `bg-primary` и `text-on-primary`. Тот же вид у RadioGroup `appearance="chips"` (общий `chipVariants`).

## Состояния

| Состояние | Что меняется |
|---|---|
| default | `bg-sunken` |
| hover | затемнение `text/8` поверх фона |
| выбран | `bg-primary`, `text-on-primary`, шире отступы; hover — `primary-hover` |
| focus | кольцо фокуса базового слоя |
| disabled | `opacity` 0.4, курсор `not-allowed` |

## Поведение

- Выбранный чип раздувается (шире отступы) с лёгкой пружиной `ease-400`, соседи плавно сдвигаются; при `prefers-reduced-motion` без движения.
- `single`: клик по выбранному снимает выбор (`onValueChange("")`).
- Клавиатура: Tab — в группу и из неё, стрелки — между чипами, Space и Enter — выбрать или снять.
- На 375px чипы переносятся на следующую строку, а не прокручиваются.

## Доступность

- Имя группы — `aria-label` из `label`.
- `single` — группа `role="radiogroup"`, чипы `role="radio"` с `aria-checked`; `multiple` — группа `role="toolbar"`, чипы-кнопки с `aria-pressed`. Это даёт Radix ToggleGroup.
- Выбранный отличается не только цветом: заливка `primary` против `sunken` и ширина.
- Иконка декоративная (`aria-hidden`).

## Do / Don't

- Do: `<ChipGroup type="single" label="Продукт" size="s" value={product} onValueChange={setProduct}>…</ChipGroup>`.
- Do: видимая подпись «Продукт:» текстом `text-label-m text-text-muted` слева от ряда.
- Don't: Button `primary` как выбранный фильтр — главное действие экрана одно, а фильтр — не действие.
- Don't: чипы разной высоты в одном ряду или рядом с кнопками другого размера.
- Don't: свои цвета через `className` (`bg-accent`) — выбранный всегда `primary`.

## Связи

- [RadioGroup](../radio-group/radio-group.component.md) — тот же вид, когда ответ обязателен.
- [MultiSelect](../multi-select/multi-select.component.md) — много значений в выпадающем списке.
- [Badge](../badge/badge.component.md) — пастельный статус, не нажимается.
- [DESIGN.md](../../../../DESIGN.md) — радиусы (`full` у чипов), шкала высот S 32 / M 40.
