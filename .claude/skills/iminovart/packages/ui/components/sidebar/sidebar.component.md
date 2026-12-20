---
name: sidebar
title: Sidebar
kind: component
status: stable
summary: Навигация приложения — остров слева во всю высоту; активный пункт на canvas с точкой accent-text; до bp-300 сворачивается в Sheet слева.
related:
  - component/sheet
  - component/badge
  - component/icon-button
---

# Sidebar

## Назначение

Главное меню приложения: разделы админки или личного кабинета всегда под рукой слева. На телефоне меню прячется и открывается кнопкой в шапке как Sheet слева — то же содержимое, без второй разметки.

## Когда использовать

- Приложение с 4+ разделами: Dashboard, админка магазина, личный кабинет.
- Нужны группы разделов («Магазин», «Настройки») и счётчики у пунктов.

## Когда не использовать

- Витрина магазина для покупателя — шапка (AppHeader) с меню.
- 2–3 раздела — Tabs или ссылки в шапке.
- Фильтры каталога — Sheet справа на мобилке, остров слева на desktop, но не Sidebar.
- Действия над объектом — DropdownMenu.

## Варианты

| Часть | Проп | Когда |
|---|---|---|
| `SidebarProvider` | — | Обёртка раскладки: общее состояние Sidebar и кнопки меню. |
| `Sidebar` | `label` (обязателен) | Остров навигации; `label` — подпись навигации и заголовок Sheet. |
| `SidebarTrigger` | `label` («Открыть меню») | Кнопка меню в шапке экрана; видна только до `bp-300`. |
| `SidebarHeader` | — | Логотип и название продукта. |
| `SidebarContent` | — | Группы пунктов; прижимает `SidebarFooter` к низу. |
| `SidebarGroup` | `title` | Группа пунктов с подписью: «Магазин». |
| `SidebarItem` | `icon`, `active`, `badge`, `asChild`, `href` | Пункт-ссылка. `asChild` — ссылка роутера (Next.js `Link`). `badge` — Counter. |
| `SidebarFooter` | — | Низ: настройки, профиль, помощь. |

## Анатомия

Сверху вниз: шапка (логотип) · группы пунктов · низ.

| Часть | Токены |
|---|---|
| Остров | `bg-island`, `rounded-400`, `p-200`, `gap-300`; ширина `w-overlay-100`; во всю высоту экрана с отступом `py-150`, прилипает при прокрутке |
| Шапка | `min-h-500`, `px-100`, `gap-150` |
| Подпись группы | `text-label-s text-text-subtle`, `px-150` |
| Пункт | `h-500`, `px-150`, `gap-150`, `rounded-200`, `text-label-m text-text-muted`; иконка `size-250` |
| Активный пункт | `bg-canvas`, `text-text`, справа точка `size-100 rounded-full bg-accent-text` |
| Счётчик | Counter справа |
| Мобилка (до `bp-300`) | остров скрыт; Sheet `side="left"` с тем же содержимым |

Раскладка экрана: `<div className="flex gap-150 px-150"><Sidebar/><main className="flex-1 py-150"/></div>`.

## Состояния

| Состояние | Что меняется |
|---|---|
| hover пункта | фон `bg-hover`, текст `text-text` |
| focus-visible | кольцо фокуса базового слоя |
| active (текущий раздел) | `bg-canvas`, `text-text`, точка `accent-text`, `aria-current="page"` |
| мобилка, меню открыто | Sheet слева, подложка `scrim`; клик по пункту закрывает меню |

## Поведение

- Текущий раздел — `active` ровно у одного пункта.
- Длинное меню прокручивается внутри острова, остров стоит на месте.
- До `bp-300` (1024px) остров скрыт; `SidebarTrigger` в шапке открывает Sheet слева. Пункт в Sheet закрывает его и ведёт в раздел; Escape и крестик закрывают без перехода.
- Анимация Sheet — как у Sheet (`animate-slide-in-left`, 400ms).
- Активный пункт (#15): подложка переезжает к новому пункту, и между группами тоже.
- Сворачивание (#15): `SidebarCollapseTrigger` сворачивает остров до иконок — ширина и отступы меняются за 300ms, подписи гаснут. Только desktop.
- Иконка пункта (#15) при наведении сдвигается на 4px и чуть наклоняется — как в DropdownMenu.

## Доступность

- Остров — `<aside aria-label>`, в Sheet — `<nav aria-label>` с тем же `label`; группы — `role="group"` с подписью.
- Активный пункт — `aria-current="page"`.
- `SidebarTrigger` подписан и сообщает `aria-expanded`.
- Иконки пунктов декоративные: смысл несёт текст.
- Контраст APCA: `text-muted` на `island` — пункты; `text` на `canvas` — активный.

## Do / Don't

- Do: `<SidebarItem asChild active icon={<Package />}><Link href="/orders">Заказы</Link></SidebarItem>`.
- Do: счётчик новых — `badge={<Counter value={12} label="новых заказов" />}`.
- Do: 5–9 пунктов в 1–3 группах.
- Don't: зелёная заливка `accent` у активного пункта — только `canvas` и точка `accent-text`.
- Don't: отдельная мобильная разметка меню — Sidebar сам сворачивается в Sheet.
- Don't: Sidebar без отступа, прилипший к краю экрана: это тоже остров.

## Связи

- [Sheet](../sheet/sheet.component.md) — меню на мобилке.
- [Badge](../badge/badge.component.md) — Counter у пункта.
- [IconButton](../icon-button/icon-button.component.md) — кнопка меню.
- [DESIGN.md](../../../../DESIGN.md) — Layout («сайдбар — тоже остров, на мобилке сворачивается в Sheet»), Components (активный пункт).
