---
name: radio-group
title: RadioGroup
kind: component
status: stable
summary: Выбор ровно одного варианта из 2–5, которые видны сразу. Выбранный — чёрный круг с белой точкой.
related:
  - component/select
  - component/checkbox
  - component/chip-group
---

# RadioGroup

## Назначение

Выбор одного варианта, когда их мало и пользователю важно сравнить их глазами, не открывая список: способ доставки с ценой и сроком, тариф, тип плательщика.

## Когда использовать

- 2–5 взаимоисключающих варианта, каждому нужна строка пояснения (цена, срок).
- Выбор влияет на остальную форму, и его должно быть видно сразу («Физлицо» / «Юрлицо»).

## Когда не использовать

- Больше 5 вариантов или короткие однотипные значения (город, месяц) — [Select](../select/select.component.md).
- Несколько вариантов сразу — [Checkbox](../checkbox/checkbox.component.md).
- Включить или выключить одну настройку — [Switch](../switch/switch.component.md).
- Фильтр, который можно снять или выбрать в нём несколько значений, — [ChipGroup](../chip-group/chip-group.component.md).

## Варианты

`RadioGroup` — группа с заголовком, подсказкой и ошибкой; внутри — `Radio`.

| Проп | Значения | По умолчанию | Когда |
|---|---|---|---|
| `label` | `string` | — | Заголовок группы. Обязателен, если нет `aria-label`. |
| `hint` | `ReactNode` | — | Подсказка под группой. |
| `error` | `string` | — | Ничего не выбрано при отправке. |
| `optional` | `boolean` | `false` | К заголовку добавляется «необязательно». |
| `orientation` | `vertical`, `horizontal` | `vertical` | `horizontal` — 2–3 коротких варианта без пояснений. |
| `appearance` | `default`, `segmented`, `chips` | `default` | `segmented` — 2–4 коротких варианта в плашке; `chips` — пилюли, когда ответ обязателен (размер, тариф). Фильтры, где выбор можно снять или выбрать несколько, — [ChipGroup](../chip-group/chip-group.component.md). |
| `size` | `m`, `s` | `m` | Только `segmented`: высота 40px (`m`) или 32px на десктопе (`s`), как у поля и кнопки того же размера. |
| `value` / `defaultValue` / `onValueChange` | `string` | — | Выбранный вариант. |
| `name` | `string` | — | Имя поля для отправки формы. |
| `disabled` | `boolean` | `false` | Вся группа недоступна. |

`Radio`: `value`, `label` (обязательна), `description`, `disabled`.

Правило, зашитое в типы: у группы либо `label`, либо `aria-label`; у каждого `Radio` есть `label`.

## Анатомия

Сверху вниз: заголовок · варианты (круг · подпись и пояснение) · подсказка или ошибка.

| Часть | Токены |
|---|---|
| Заголовок | `text-label-m text-text`, как подпись FormField |
| Круг | 20px (`size-250`), `rounded-full` |
| Точка | 8px (`size-100`), `bg-on-primary` |
| Подпись | `text-body-m text-text`, зазор от круга `gap-150` |
| Пояснение | `text-body-s text-text-muted` |
| Между вариантами | `gap-100` на десктопе; на мобилке строки по 44px |
| Подсказка / ошибка | как у FormField: `text-caption`, ошибка с иконкой `error` |

Круг выровнен по первой строке подписи. Радио круглое, флажок квадратный (`rounded-050`) — их не путают.

## Состояния

| Состояние | Что меняется |
|---|---|
| не выбран | круг `bg-sunken` с внутренней обводкой 1px `text-subtle` |
| hover | слой состояния 8% цвета текста поверх круга |
| выбран | `bg-primary`, точка `on-primary`; hover — `primary-hover` |
| focus-visible | кольцо фокуса 2px `accent-text` с отступом 2px вокруг круга |
| error | невыбранные круги с внутренней обводкой 1px `error`, сообщение под группой |
| disabled | `opacity` 0.4, курсор `not-allowed` |

## Поведение

- Клик по кругу или подписи выбирает вариант. Снять выбор кликом нельзя.
- Tab заходит в группу один раз (на выбранный вариант или первый), стрелки двигают выбор.
- Смена цвета за `duration-100 ease-100`; при `prefers-reduced-motion` сразу.
- На 375px подпись переносится, круг остаётся у первой строки; `horizontal` переносит варианты на новую строку.
- Выбор (#15): точка вырастает из центра (`animate-scale-in`).
- `appearance="segmented"` (#15): 2–4 коротких варианта в плашке; белая подложка переезжает к выбранному (`indicator`, 300ms) — тот же механизм, что у Tabs. Высота плашки как у Tabs: 40 (M) / 32 (S на десктопе) — в одном ряду с Select и Button того же размера.
- `appearance="chips"` (#15): пилюли того же вида, что [ChipGroup](../chip-group/chip-group.component.md) размера `s` (32px на десктопе, 40px на мобилке); выбранный раздувается (шире отступы) с лёгкой пружиной `ease-400`, соседи плавно сдвигаются. Выбор не снимается — это RadioGroup.

## Доступность

- Radix RadioGroup: `role="radiogroup"` с `aria-labelledby` на заголовок, варианты — `role="radio"` с `aria-checked`.
- Подсказка или ошибка — в `aria-describedby` группы, ошибка объявляется через `aria-live`.
- `error` → `aria-invalid="true"` у группы.
- Выбор не держится только на цвете: у выбранного есть точка.

## Do / Don't

- Do: `<RadioGroup label="Доставка" defaultValue="courier"><Radio value="courier" label="Курьером" description="Завтра, 300 ₽" />…</RadioGroup>`.
- Do: выбирать вариант по умолчанию, если один из них подходит большинству.
- Don't: RadioGroup на 8 городов — это Select.
- Don't: оборачивать в FormField: у группы свой заголовок.
- Don't: `accent` у выбранного варианта.

## Связи

- [Select](../select/select.component.md) — когда вариантов много.
- [Checkbox](../checkbox/checkbox.component.md) — несколько вариантов.
- [FormField](../form-field/form-field.component.md) — те же заголовок, подсказка и ошибка для текстовых полей.
