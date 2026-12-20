---
name: table
title: Table
kind: component
status: stable
summary: Таблица в острове — шапка на canvas, строки через divider, числа в mono справа; сортировка по колонке, TableLoading и TableEmpty для загрузки, пусто и ошибки.
related:
  - component/card
  - component/pagination
  - component/badge
  - component/empty-state
  - component/skeleton
---

# Table

## Назначение

Показывает много однотипных записей так, чтобы их можно было сравнивать по колонкам: заказы, клиенты, товары, транзакции. Числа выровнены и набраны моноширинным шрифтом, поэтому суммы читаются столбиком.

## Когда использовать

- Список больше ~5 записей с несколькими полями: «Последние заказы», «Клиенты», «Склад».
- Нужно сравнивать записи или сортировать по колонке.
- Массовые действия над выбранными строками.

## Когда не использовать

- 1–5 записей с картинкой и действием — список в Card или ProductCard.
- Пара «поле: значение» одной записи (детали заказа) — список в Card, не таблица из двух колонок.
- Сетка товаров каталога — ProductCard.
- Список больше 20 строк — всё равно Table, а не карточки; плюс Pagination.

## Варианты

Составные части (имена как у shadcn): `Table`, `TableHeader`, `TableBody`, `TableFooter`, `TableRow`, `TableHead`, `TableCell`, `TableCaption`, а также `TableLoading` и `TableEmpty`.

| Проп | Значения | По умолчанию | Когда |
|---|---|---|---|
| `label` (у `Table`) | `string` | — | Имя таблицы для скринридера, если над ней нет CardTitle. Есть заголовок — `aria-labelledby`. |
| `numeric` (у `TableHead`, `TableCell`) | `boolean` | `false` | Суммы, количества: справа, mono, `tabular-nums`. Заголовок колонки — тоже `numeric`. |
| `mono` (у `TableCell`) | `boolean` | `false` | Номер заказа, артикул, дата: mono, выравнивание слева. |
| `sort` + `onSort` (у `TableHead`) | `asc`, `desc`, `false` + функция | — | Колонка сортируется. `false` — можно, но сейчас не по ней. Оба пропа вместе или ни одного (тип). |
| `hint` (у `TableHead`) | `ReactNode` | — | Пояснение к колонке (#41): иконка ⓘ рядом с заголовком, текст — в подсказке. Работает и у сортируемой колонки. |
| `selected` (у `TableRow`) | `boolean` | `false` | Строка выбрана чекбоксом. |
| `columns`, `rows`, `numericColumns`, `label` (у `TableLoading`) | — | `rows` 5 | Строки-заглушки. |
| `columns` + пропсы EmptyState (у `TableEmpty`) | — | — | Пусто или ошибка вместо строк. |

## Анатомия

Сверху вниз: шапка · строки · итог (необязательно) · подпись (необязательно).

| Часть | Токены |
|---|---|
| Обёртка | прокрутка по горизонтали, если таблица шире острова |
| Шапка | ячейки `bg-canvas`, крайние скруглены `rounded-l-200` / `rounded-r-200`; `h-500`, `px-200`, `text-label-s text-text-muted` |
| Строка | ячейки `px-200 py-150`, `text-body-m text-text`, снизу 1px `border-divider`; у последней строки линии нет |
| Числа | `font-mono text-code-m tabular-nums`, справа |
| Сортировка | кнопка в заголовке: текст + иконка `size-200`; активная колонка `text-text`, неактивная иконка `text-text-subtle` |
| Пояснение | `InfoHint`: иконка ⓘ `size-200 text-text-subtle`, hover — `text-text`, зазор `gap-050`; у сортируемой колонки — сразу за кнопкой сортировки, у `numeric` — слева от заголовка |
| Итог | `text-label-m` |
| Подпись | снизу, `text-caption text-text-muted` |

Таблица лежит в Card; своего фона и радиуса у неё нет.

## Состояния

| Состояние | Что меняется |
|---|---|
| hover строки | ячейки `bg-hover`, `duration-200` |
| выбрана | ячейки `bg-hover`, `aria-selected` |
| hover заголовка с сортировкой | текст `text-text` |
| focus-visible заголовка | кольцо фокуса базового слоя |
| сортировка asc / desc | стрелка вверх / вниз, текст заголовка `text-text` |
| загрузка | `TableLoading`: шапка видна, вместо строк — заглушки по колонкам |
| пусто | `TableEmpty`: EmptyState размера s на все колонки |
| ошибка | `TableEmpty tone="error"` с действием «Повторить» |

## Поведение

- Сортировку считает экран: `TableHead` только показывает направление и зовёт `onSort`. Обычный порядок: первый клик — `asc`, дальше переключение `asc` ↔ `desc`.
- Пустое после фильтра и пустое «данных нет» — разные тексты в `TableEmpty`.
- На 375px таблица прокручивается внутри острова по горизонтали; на мобилке лучше 2–3 главные колонки, остальные — в деталях записи.
- Пояснение (#41): ⓘ — отдельная кнопка рядом с кнопкой сортировки, не внутри неё. Наведение и фокус показывают подсказку, нажатие тоже — на мобилке наведения нет. Клик по ⓘ не сортирует.
- Строка целиком не кликается: переход — ссылка в первой ячейке, действия — DropdownMenu в последней.
- Строки (#15): `TableBody` показывает строки каскадом сверху вниз (`stagger-children`, шаг 50ms, до 12 строк). `stagger={false}` — для таблиц, которые обновляются постоянно.
- Сортировка (#15): строки переезжают на новые места, а не перерисовываются (FLIP, 300ms).

## Доступность

- Настоящая `<table>`: скринридер читает заголовки колонок; `TableHead` — `scope="col"`.
- Сортируемая колонка — `aria-sort` (`ascending`, `descending`, `none`); кнопка в заголовке доступна с клавиатуры.
- ⓘ — кнопка с именем «Пояснение: <заголовок>»; текст пояснения связан через `aria-describedby`.
- `TableLoading` объявляет загрузку (`role="status"`), заглушки скрыты от скринридера.
- Контраст APCA: `text` на `island` — Lc 105 / 100; `text-muted` на `canvas` (шапка) — Lc 72 / 65, порог 60.

## Do / Don't

- Do: `<TableHead numeric hint="Медиана, дни" sort={sort} onSort={toggle}>TTM</TableHead>` — пояснение у сортируемой колонки.
- Don't: IconButton или Tooltip внутри заголовка с сортировкой — кнопка в кнопке; для этого есть `hint`.
- Do: `<TableCell numeric>12 480 ₽</TableCell>` и `<TableHead numeric>Сумма</TableHead>` — заголовок там же, где числа.
- Do: статус — `<Badge tone="warning">Ждёт отправки</Badge>` в ячейке.
- Do: больше 20 строк — Pagination под таблицей.
- Don't: обводка вокруг таблицы и вертикальные линии между колонками.
- Don't: суммы обычным шрифтом слева — столбик не читается.
- Don't: спиннер вместо строк — `TableLoading`.
- Don't: таблица вне острова, прямо на `canvas`.

## Связи

- [Card](../card/card.component.md) — остров вокруг таблицы.
- [Pagination](../pagination/pagination.component.md) — страницы под таблицей.
- [Badge](../badge/badge.component.md) — статус в ячейке.
- [EmptyState](../empty-state/empty-state.component.md) — основа `TableEmpty`.
- [Skeleton](../skeleton/skeleton.component.md) — основа `TableLoading`.
- [DropdownMenu](../dropdown-menu/dropdown-menu.component.md) — действия со строкой.
- [Checkbox](../checkbox/checkbox.component.md) — выбор строк.
- [DESIGN.md](../../../../DESIGN.md) — Typography (Medeo Mono для сумм и номеров), Elevation (разделители `divider`).
