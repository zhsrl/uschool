@AGENTS.md

# uschool

Мультитенантная LMS: каждая школа живёт по адресу `/:schoolname`. Интерфейс и общение с владельцем проекта — на русском.

Роли: **админ** ведёт контент и студентов только своей школы; **студент** видит только назначенные ему опубликованные курсы. Студентов добавляет админ (общий начальный пароль школы) или они регистрируются сами по коду потока, если их email в списке потока. Вход по email и паролю. **super** — владелец платформы, роль вне школ (см. «Панель платформы»).

## Стек

- Next.js 16 (App Router, Turbopack), React 19, TypeScript. Серверные действия вместо отдельного API.
- Supabase — единственный backend: Postgres + RLS, Auth, Storage, Edge Functions. Другие базы и серверы не добавлять.
- Дизайн-система Iminovart (Tailwind v4 + Radix), иконки `lucide-react`, плеер Plyr.

README.md описывает маршруты, развёртывание и пределы защиты видео.

## Команды

```bash
npm run dev
```

```bash
npx tsc --noEmit --incremental false
```

```bash
npm run lint
```

```bash
npm run build
```

Проверки RLS и функций базы на временном PostgreSQL (без Docker):

```bash
LC_ALL=en_US.UTF-8 PGBIN="$(brew --prefix postgresql@15)/bin" scripts/test-rls.sh
```

Локального стека Supabase нет, поэтому команды CLI идут с `--remote` — это **рабочая** база.

## Структура

```
src/app/[school]/(student)/   кабинет студента: курсы, урок, упражнение
src/app/[school]/admin/       админка; все действия — в actions.ts
src/app/[school]/login, register, set-password, attachments/  вход, регистрация по коду потока, смена пароля, выдача файлов
src/components/ui/            компоненты Iminovart из registry — не редактировать
src/components/patterns/      паттерны Iminovart (AppShell, PageHeader)
src/components/app/           компоненты приложения
src/components/player/        защищённый плеер, водяной знак
src/lib/                      tenant.ts (доступ), exercise.ts, schedule.ts, supabase/
src/proxy.ts                  только обновляет сессию Supabase, прав не проверяет
supabase/migrations/          схема, политики, функции
supabase/functions/           lesson-media (ссылки на видео и файлы), manage-students (аккаунты), account (регистрация по коду, смена пароля), billing и kaspi-webhook (оплата тарифа), platform (панель /super)
supabase/tests/rls.sql        проверки доступа
scripts/create-school.*       заведение школы и первого админа
```

## Доступ и безопасность

- Защита живёт в базе (RLS и функции). Проверки в приложении её дублируют, но не заменяют.
- Страницы: `requireMember` / `requireAdmin` из `src/lib/tenant.ts`. Админские действия: `context(slug)` и фильтр по `school_id`.
- У таблиц контента есть `school_id` и составные внешние ключи: связать строки разных школ нельзя. Новые таблицы делать так же.
- Функции `security definer`: `set search_path = ''`, `revoke all … from public, anon`, затем `grant execute … to authenticated, service_role`.
- Правильные ответы упражнений студенту не отдаются. Они лежат в `exercise_contents` (читает только админ), проверяет база.
- Источник видео — в `lesson_videos`, студенту недоступен. Приватные файлы и видео выдаёт `lesson-media` подписанными ссылками.
- Урок закрыт, если он черновик (`is_published = false`) или `available_from` в будущем (`private.can_access_lesson`). Закрытые по дате студент видит в списке под замком через `locked_lessons` (только название, обложка и дата). Черновики не видны.
- Даты задаются и показываются в поясе `Asia/Almaty` (`src/lib/schedule.ts`).

## Пароли и потоки

- **Начальный пароль** школы лежит открытым текстом в `school_secrets` (читает только админ; задаётся в «Школа → Настройки»). Студенту при создании он копируется в обычный хеш, поэтому смена пароля в настройках на уже добавленных не влияет. Сброс пароля студента ставит ему текущий начальный.
- `profiles.must_change_password`: пока `true`, `private.is_school_member` возвращает `false`, школа закрыта, открывается только `/set-password`. Флаг снимает единственное место — Edge Function `account` (`change_password`): она проверяет пароль (≥ 8, не равен начальному), меняет его и снимает флаг. Существующим студентам флаг `false`.
- **Поток** = состав (`stream_members`) + курсы (`stream_courses`) + приглашения (`stream_invites`, список разрешённых email). Студент может быть в нескольких потоках. Доступ к курсу = `course_enrollments` ∪ курсы его потоков (`private.can_access_course`, `my_course_ids`).
- Приглашения применяет `private.apply_invites`: при сохранении списка (`save_stream_invites`, существующие аккаунты попадают в поток сразу), при регистрации по коду и при ручном добавлении студента. Принятое приглашение остаётся (`accepted_at`), поэтому вручную убранного из потока студента повторное сохранение списка не вернёт.
- **Регистрация по коду** (`account`, `register`): код `XXXX-XXXX`, затем email в списке этого потока, подтверждение email не нужно. Список клиенту не отдаётся, Auth-регистрация выключена (`enable_signup = false`). Неудачные попытки считаются на школу (`registration_failures`, 20 за 10 минут).

## Панель платформы

- `/super`: школы, создание школы и первого админа, тарифы, счета, новый пароль админу, блокировка. Код — `src/app/super/` (экраны с сайдбаром — в `(panel)/`, меню — `components/app/super-nav.tsx`), `src/lib/super.ts`.
- super — строка в `platform_admins`, назначается только `./scripts/create-super.sh <email>`. Данных школ (курсы, студенты) super через RLS не видит: только функции `platform_*`, каждая начинается с `require_super()`. Второго фактора нет (владелец убрал его), вход по email и паролю.
- Создание школы и сброс пароля админа — Edge Function `platform`.
- Блокировка — `school_blocks`. Её учитывают `is_school_member` / `is_school_admin` и триггеры `private.reject_blocked`; новая функция базы, читающая `school_memberships` напрямую, должна проверять `is_school_blocked`. Проверка сертификата по номеру работает и у заблокированной школы.
- Адрес `super` школам запрещён.

## Тарифы

- `school_plans`: `lite` / `pro` / `white_label`, `paid_until` (null — бессрочно), `is_trial`. Админ только читает (RPC `school_usage`), меняет владелец платформы: `./scripts/set-plan.sh <slug> <тариф> <month|year|forever>`. Новая школа получает 14 дней Pro.
- Оплата: счёт Kaspi Pay API на телефон (`plan_payments`, функции `billing` и `kaspi-webhook`). Цену задаёт `private.plan_price` (подписи в `src/lib/plans.ts` менять вместе с ней). Срок включает только `settle_plan_payment` по состоянию, запрошенному у Kaspi, а не из тела вебхука. White-label онлайн не оплачивается.
- Lite: 100 активных студентов и 3 курса; после срока — 7 дней отсрочки (пробный без неё), затем добавлять нельзя и функции Pro выключены. Всё это проверяет база, отказ — SQLSTATE `US001` с готовым текстом.
- Функции Pro проверять через `private.has_pro` (в приложении — `has_pro` из `school_usage`). Свой логотип без Pro не показывается (`get_school_public`), файл не удаляется.
- Договор курса (Pro) — публичная оферта: тексты в `agreement_versions`, принятые копии в `agreement_acceptances`, освобождённые («только новые») в `agreement_exemptions`; пишут только `save_agreement` и `accept_agreement`. Пока договор не принят, `private.can_access_module` закрывает уроки. Подстановки дублируются в `src/lib/agreement.ts`.
- Сайт школы, раздел «Материалы», свой домен ещё не сделаны: на вкладке «Тариф» помечены «скоро».
- Сертификат (Pro) выдаёт только база (`private.issue_certificate`): все опубликованные уроки пройдены, включён у курса, указан директор и имя студента. Имя и название копируются в `certificates`. Публичная проверка — `/:school/certificate/:id` (`get_certificate`), PDF — печать браузера.

## Входы и устройства

- `login_events`: адрес и User-Agent пишет `signIn` / `register` через RPC `record_login` (адрес из `x-forwarded-for`). Читает только админ школы, вкладка «Входы и устройства» у студента. Подпись устройства — `src/lib/devices.ts`. История ведётся только с момента применения миграции.

## Упражнения

Общие таблицы: `exercises` (type, title, sort_order), `exercise_contents` (content jsonb), `exercise_submissions` (review jsonb, score, max_score; одна строка на студента). Сохранение — RPC `save_exercise`, свои результаты — `my_exercise_results`. Админ в предпросмотре проверяет без записи и может сбросить ответ студента («Разрешить пересдать»).

| type | Название | Проверка |
|---|---|---|
| `quiz` | Тест | одна отправка всех ответов |
| `words` | Сопоставить слово из букв | каждое слово один раз |
| `sentences` | Предложение из слов | каждое предложение один раз |
| `pairs` | Сопоставить слова | сразу, можно повторять; балл за первую попытку |
| `columns` | Отсортируй слова по колонкам | кнопка «Проверить», один раз |
| `gaps` | Перенести слова к пропуску (`[слово]` в тексте) | кнопка «Проверить», один раз |
| `truefalse` | Ложь или Истина | кнопка «Проверить», один раз |
| `essay` | Сочинение | преподаватель: 0–10 и комментарий; до проверки `score` пуст |

Новые типы по умолчанию проверяются кнопкой «Проверить»: так владелец просил в последних типах. Перетаскивание плиток — `use-tile-drag.ts`, сортировка списков — `sortable.tsx`, рамка редактора — `exercise-editor.tsx`.

### Как добавить тип

1. Миграция: ограничения `exercises_type_check` и `exercise_contents_content_check`, функции `get_<type>` и `submit_<type>`.
2. Блок проверок в `supabase/tests/rls.sql` перед «приостановленный студент».
3. `src/lib/exercise.ts`: название, типы, `parse<Type>`.
4. Компоненты `<type>-editor.tsx`, `<type>-player.tsx`, разбор ответа в `exercise-answers.tsx`.
5. Действия: `save<Type>` в `admin/actions.ts`, `submit<Type>` в `lessons/[lessonId]/actions.ts`.
6. Подключить: `exercise-icon.tsx`, `TYPES` в `exercise-list.tsx`, страницы `exercises/new`, `exercises/[exerciseId]` (админ и студент), `size()` на странице урока в админке.

## Интерфейс

Правила дизайн-системы — `.claude/skills/iminovart/SKILL.md` (сначала паттерны и спеки компонентов, потом код). `npm run lint` их проверяет; `eslint-disable` не использовать.

Особенности, о которые уже спотыкались:

- Карточка внутри карточки запрещена; вложенный блок — `rounded-300` на `bg-canvas` или `bg-sunken`.
- `style` — только объект с CSS-переменными. Чего нет в теме (смещение при перетаскивании, `field-sizing`), — в небольшом CSS-файле с селектором по `data-`атрибуту.
- `Input`: `className` уходит на обёртку, `data-*` — на сам `input` (отсюда `data-center`, `data-fit`).
- `max-h` у `DialogContent` не срабатывает — прокручиваемое тело диалога оборачивать в `DialogScroll`.
- `FormField`, `Button asChild`, `Breadcrumb linkComponent` — не из серверного компонента; обёртки в `fields.tsx` и `crumbs.tsx`.
- Экраны проверять и на ширине 375 px.

## Правила работы

- **Миграции в рабочую базу — только после явного «да» на каждую.** Согласие на одну не распространяется на следующую.
- Применённые миграции не менять, а добавлять новые. Имя должно сортироваться после последней (`YYYYMMDD000000_…`; даты в именах могут опережать календарь).
- Порядок применения:
  ```bash
  supabase db push --remote --dry-run </dev/null
  ```
  ```bash
  supabase db push --remote --yes </dev/null
  ```
  Проверять после этого запросом только на чтение: `supabase db query --remote --read-only "…"`.
- Тестовые данные в рабочую базу не записывать. Интерфейс без базы проверять на временной странице `src/app/zz-…` с заглушками и удалять её сразу после проверки.
- Ключ `service_role`, пароль базы и пароли аккаунтов в чат не просить и не выводить. `.env*` не коммитить.
- Коммитить и пушить только по просьбе.
- Перед сдачей: типы, линт, а при изменениях базы — `test-rls.sh`. Прямо говорить, что не проверено.
