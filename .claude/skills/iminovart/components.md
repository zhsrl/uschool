# Компоненты

<!-- Файл генерируется из front-matter спек (`pnpm rules`). Руками не правится: правь спеку и перегенерируй. -->

Все компоненты системы. Открывай спеку компонента перед тем, как его использовать: в ней варианты, когда что выбирать и запреты.

| Компонент | Что это и когда | Спека |
|---|---|---|
| Accordion | Раскрывающиеся блоки — заголовок-кнопка с шевроном и плавное раскрытие; один открытый или несколько, разделители divider внутри острова. | [accordion](packages/ui/components/accordion/accordion.component.md) |
| Alert | Сообщение на странице, которое не исчезает само — пастельная плашка тона (neutral, success, warning, error) с иконкой, заголовком, текстом, действием и крестиком. | [alert](packages/ui/components/alert/alert.component.md) |
| AppHeader | Шапка сайта без сайдбара (магазин, лендинг) — остров во всю ширину; логотип, разделы в строку с 1024px и в Sheet до него, поиск, иконки и корзина со счётчиком. | [app-header](packages/ui/components/app-header/app-header.component.md) |
| AreaChart | График-область — объём во времени (выручка, трафик); stacked показывает, из чего складывается итог; до четырёх серий. | [area-chart](packages/ui/components/area-chart/area-chart.component.md) |
| Avatar | Круглое фото человека или компании; без фото — инициалы на sunken. Размеры 28 / 36 / 48. | [avatar](packages/ui/components/avatar/avatar.component.md) |
| Badge | Пастельный чип статуса или тега с точкой; в том же файле Counter — счётчик primary. Акцента у статусов нет. | [badge](packages/ui/components/badge/badge.component.md) |
| BarChart | Столбчатый график — сравнение величин по категориям или коротким периодам (заказы по дням недели, продажи по категориям); до четырёх серий, stacked для частей итога; числа над столбцами, вторая величина чертой, пометка «мало данных», линия нормы; выбор столбца (onSelect). | [bar-chart](packages/ui/components/bar-chart/bar-chart.component.md) |
| BoxPlot | Ящик с усами — распределение по периодам из готовой статистики (Q1–Q3, медиана, усы по Тьюки, выбросы точками); тултипы ящика и отдельных точек, линия нормы. | [box-plot](packages/ui/components/box-plot/box-plot.component.md) |
| Breadcrumb | Хлебные крошки — путь к странице над заголовком («База знаний › Люди › Отдел дизайна»); последний пункт — текущая страница, на мобилке середина длинного пути сворачивается в «…». | [breadcrumb](packages/ui/components/breadcrumb/breadcrumb.component.md) |
| Button | Кнопка действия или перехода; четыре варианта (primary, accent, secondary, ghost), иконка слева у действия или стрелка справа у перехода. | [button](packages/ui/components/button/button.component.md) |
| Card | Остров — белый блок rounded-400 на фоне canvas, без обводки и тени; заголовок с действием, контент, низ. Вложенный блок — CardInset. | [card](packages/ui/components/card/card.component.md) |
| Chart | Общая основа графиков (LineChart, AreaChart, BarChart, ScatterChart, BoxPlot, DonutChart) — цвета серий, легенда, тултип, линия нормы, состояния загрузки / пусто / ошибка, таблица для скринридера. Напрямую в экранах не используется. | [chart](packages/ui/components/chart/chart.component.md) |
| Checkbox | Флажок с подписью справа; выбор, который применяется по кнопке формы. Отмечен — чёрный квадрат с галочкой. | [checkbox](packages/ui/components/checkbox/checkbox.component.md) |
| ChipGroup | Чипсы-фильтры — пилюли в ряд; один выбор с возможностью снять или несколько; выбранный — primary и чуть шире. Размеры s и m. | [chip-group](packages/ui/components/chip-group/chip-group.component.md) |
| Combobox | Поиск с подсказками — поле и всплывающий список совпадений (заголовок и сниппет), стрелки и Enter, пустое состояние «Ничего не нашлось». | [combobox](packages/ui/components/combobox/combobox.component.md) |
| DatePicker | Выбор даты или периода «с — по» в календаре; поле как Input, календарь — оверлей-остров с тенью. | [date-picker](packages/ui/components/date-picker/date-picker.component.md) |
| Dialog | Модальное окно — остров по центру экрана поверх подложки scrim; подтверждение, короткая форма, важная информация. | [dialog](packages/ui/components/dialog/dialog.component.md) |
| DonutChart | Кольцевая диаграмма долей одного целого (каналы продаж, способы оплаты) с итогом в центре и легендой с процентами; до четырёх частей + «Другое». | [donut-chart](packages/ui/components/donut-chart/donut-chart.component.md) |
| DropdownMenu | Меню действий над объектом в оверлее-острове с тенью; вид как у списка Select, пункт danger — для удаления. | [dropdown-menu](packages/ui/components/dropdown-menu/dropdown-menu.component.md) |
| EmptyState | Пусто или ошибка внутри острова — иконка в круге, заголовок, пояснение и одно действие; tone error для «не загрузилось». | [empty-state](packages/ui/components/empty-state/empty-state.component.md) |
| FileUpload | Загрузка файла — зона перетаскивания или кнопка «Прикрепить»; accept, один или несколько файлов, список с превью, именем, размером, крестиком и ходом загрузки на сервер. | [file-upload](packages/ui/components/file-upload/file-upload.component.md) |
| FormField | Обёртка поля формы — подпись сверху, поле, подсказка или ошибка снизу; сама связывает их для скринридера. | [form-field](packages/ui/components/form-field/form-field.component.md) |
| IconButton | Квадратная кнопка только с иконкой (закрыть, меню, свернуть); подпись label обязательна по типу. | [icon-button](packages/ui/components/icon-button/icon-button.component.md) |
| Input | Однострочное текстовое поле на фоне canvas без обводки; размеры s и m, иконка слева, единица внутри поля (prefix, suffix), состояние ошибки от FormField. | [input](packages/ui/components/input/input.component.md) |
| KpiCard | Карточка-остров ключевого показателя — крупное число, дельта к прошлому периоду пастельным чипом и Sparkline, пояснение ⓘ и статус по порогу; ряд KPI в начале Dashboard. | [kpi-card](packages/ui/components/kpi-card/kpi-card.component.md) |
| LineChart | Линейный график изменения во времени — выручка по дням, посещения по неделям; до четырёх серий. | [line-chart](packages/ui/components/line-chart/line-chart.component.md) |
| MultiSelect | Выбор нескольких значений из списка; выбранное — чипы внутри поля, список с галочками и поиском — оверлей-остров с тенью. | [multi-select](packages/ui/components/multi-select/multi-select.component.md) |
| Pagination | Страницы под таблицей или каталогом — «назад», номера с многоточиями, «вперёд»; на мобилке «3 из 12». Кнопки или ссылки. | [pagination](packages/ui/components/pagination/pagination.component.md) |
| PriceTag | Цена товара — текущая крупно, старая зачёркнута рядом, скидка пастельным чипом peach; три размера для сетки, итога и блока покупки. | [price-tag](packages/ui/components/price-tag/price-tag.component.md) |
| ProductCard | Карточка товара в сетке — сама остров; квадратное фото, название ссылкой на всю карточку, цена и «В корзину» secondary, который после добавления становится количеством. | [product-card](packages/ui/components/product-card/product-card.component.md) |
| Progress | Линейная полоса прогресса на дорожке sunken — подпись слева, «7 из 20» или «45 %» справа, тоны neutral и success. | [progress](packages/ui/components/progress/progress.component.md) |
| QuantityStepper | Количество товара «− 2 +» — углубление canvas, как поле; число можно набрать, вне min…max подрезается; s в корзине, m в блоке покупки. | [quantity-stepper](packages/ui/components/quantity-stepper/quantity-stepper.component.md) |
| RadioGroup | Выбор ровно одного варианта из 2–5, которые видны сразу. Выбранный — чёрный круг с белой точкой. | [radio-group](packages/ui/components/radio-group/radio-group.component.md) |
| ScatterChart | Точечный график — каждая запись точкой (задача, сделка) по категориям X; цвет по группе (chart-1…8 по кругу, можно закрепить за группой), выбор группы в легенде выделяет её точки; разброс по ширине колонки; линия среднего с точками и линия нормы. | [scatter-chart](packages/ui/components/scatter-chart/scatter-chart.component.md) |
| Select | Выбор одного значения из списка; триггер выглядит как Input, список — оверлей-остров с тенью (Radix Select). | [select](packages/ui/components/select/select.component.md) |
| Sheet | Панель-остров, выезжающая от края экрана поверх подложки — фильтры, детали записи, мобильная навигация. | [sheet](packages/ui/components/sheet/sheet.component.md) |
| Sidebar | Навигация приложения — остров слева во всю высоту; активный пункт на canvas с точкой accent-text; до bp-300 сворачивается в Sheet слева. | [sidebar](packages/ui/components/sidebar/sidebar.component.md) |
| Skateboard | 3D-дека скейтборда профиля Medium — стоит принтом к зрителю, при наведении крутится вокруг своей оси и мягко возвращается; свой принт картинкой, верхний слой — грип или краска цвета роли. | [skateboard](packages/ui/components/skateboard/skateboard.component.md) |
| Skeleton | Серые блоки sunken на месте контента, пока он грузится; SkeletonText — абзац, SkeletonGroup — подпись для скринридера. | [skeleton](packages/ui/components/skeleton/skeleton.component.md) |
| Sparkline | Мини-линия тренда без осей и подписей — в KpiCard и строке таблицы; приглушённая по умолчанию. | [sparkline](packages/ui/components/sparkline/sparkline.component.md) |
| Switch | Переключатель вкл/выкл с подписью слева; изменение применяется сразу, без кнопки «Сохранить». | [switch](packages/ui/components/switch/switch.component.md) |
| Table | Таблица в острове — шапка на canvas, строки через divider, числа в mono справа; сортировка по колонке, TableLoading и TableEmpty для загрузки, пусто и ошибки. | [table](packages/ui/components/table/table.component.md) |
| TableOfContents | Оглавление длинной страницы — sticky-остров со ссылками на разделы; клик плавно прокручивает, текущий раздел подсвечивается фоном canvas; на телефоне (до 768px) скрыто. | [table-of-contents](packages/ui/components/table-of-contents/table-of-contents.component.md) |
| Tabs | Переключатель видов одного блока — углубление canvas, активная вкладка плашкой island; стрелки и Home / End с клавиатуры. | [tabs](packages/ui/components/tabs/tabs.component.md) |
| Textarea | Многострочное поле в том же виде, что Input — фон canvas без обводки, фокус и ошибка от FormField; растёт по высоте под текст. | [textarea](packages/ui/components/textarea/textarea.component.md) |
| Toast | Короткое уведомление о результате действия — остров с тенью внизу экрана; вызов `toast({ title })`, `<Toaster />` один раз в layout. | [toast](packages/ui/components/toast/toast.component.md) |
| Tooltip | Короткая подсказка к элементу при наведении и фокусе — тёмная плашка primary без тени; у IconButton включена сама. | [tooltip](packages/ui/components/tooltip/tooltip.component.md) |

Всего: 47.
