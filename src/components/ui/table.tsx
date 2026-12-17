"use client";
import { useTranslations } from "next-intl";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { type ComponentProps, forwardRef, type ReactNode } from "react";

import { mergeRefs } from "@/lib/merge-refs";
import { useFlip } from "@/lib/use-flip";
import { cn } from "@/lib/utils";
import { EmptyState, type EmptyStateProps } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { InfoHint } from "@/components/ui/tooltip";

// @iminovart/ui table

// Спека: ./table.component.md. Таблица внутри острова: шапка на canvas со скруглением,
// строки разделены divider, суммы и номера — mono с tabular-nums. Имена частей как у shadcn.

export type TableProps = ComponentProps<"table"> & {
  /** Подпись таблицы для скринридера, если над ней нет CardTitle (тогда — aria-labelledby). */
  label?: string;
};

/**
 * Обёртка прокручивается по горизонтали: на мобилке широкая таблица не ломает остров.
 * `relative` — чтобы absolute-элементы внутри (`sr-only` в заголовке колонки, статус загрузки) не вылезали
 * из прокрутки и не растягивали страницу: найдено в evals, страница на 375 px становилась шириной 651.
 */
export const Table = forwardRef<HTMLTableElement, TableProps>(function Table({ label, className, ...props }: TableProps, ref) {
  // overflow-y-hidden: строки въезжают каскадом со сдвигом 4px (#15) — без мигающей вертикальной прокрутки.
  return (
    <div className="relative w-full min-w-0 overflow-x-auto overflow-y-hidden">
      <table
        aria-label={label}
        className={cn("w-full border-separate border-spacing-0 text-left text-body-m text-text", className)}
        ref={ref}
        {...props}
      />
    </div>
  );
});

export const TableHeader = forwardRef<HTMLTableSectionElement, ComponentProps<"thead">>(function TableHeader({ className, ...props }: ComponentProps<"thead">, ref) {
  return <thead className={className} ref={ref} {...props} />;
});

export type TableBodyProps = ComponentProps<"tbody"> & {
  /** Строки появляются по очереди сверху вниз (#15). false — для таблиц, которые обновляются каждую секунду. */
  stagger?: boolean;
};

/** Тело таблицы. При сортировке строки переезжают на новые места, а не перерисовываются (#15). */
export const TableBody = forwardRef<HTMLTableSectionElement, TableBodyProps>(function TableBody({ stagger = true, className, ...props }: TableBodyProps, ref) {
  const flip = useFlip<HTMLTableSectionElement>();
  return <tbody ref={mergeRefs(flip, ref)} className={cn(stagger && "stagger-children", className)} {...props} />;
});

/** Итоговая строка: «Итого 248 300 ₽». */
export const TableFooter = forwardRef<HTMLTableSectionElement, ComponentProps<"tfoot">>(function TableFooter({ className, ...props }: ComponentProps<"tfoot">, ref) {
  return <tfoot className={cn("text-label-m", className)} ref={ref} {...props} />;
});

export type TableRowProps = ComponentProps<"tr"> & {
  /** Строка выбрана чекбоксом (массовые действия). */
  selected?: boolean;
};

export const TableRow = forwardRef<HTMLTableRowElement, TableRowProps>(function TableRow({ selected, className, ...props }: TableRowProps, ref) {
  return (
    <tr
      data-state={selected ? "selected" : undefined}
      aria-selected={selected || undefined}
      className={cn("group/row", className)}
      ref={ref}
      {...props}
    />
  );
});

export type SortDirection = "asc" | "desc";

type HeadSortProps =
  | { sort?: never; onSort?: never }
  | {
      /** Текущая сортировка по колонке: asc, desc или false — колонка сортируется, но сейчас не по ней. */
      sort: SortDirection | false;
      /** Клик по заголовку. Порядок переключения решает экран: обычно asc → desc → asc. */
      onSort: () => void;
    };

export type TableHeadProps = Omit<ComponentProps<"th">, "children"> &
  HeadSortProps & {
    /** Числа, суммы, даты справа — выравнивание по правому краю. */
    numeric?: boolean;
    /**
     * Пояснение к колонке (#41): иконка ⓘ рядом с заголовком, текст — в подсказке.
     * У сортируемой колонки ⓘ стоит рядом с кнопкой сортировки, а не внутри неё (кнопка в кнопке недопустима).
     */
    hint?: ReactNode;
    children?: ReactNode;
  };

const SORT_ICON = { asc: ArrowUp, desc: ArrowDown } as const;
const ARIA_SORT = { asc: "ascending", desc: "descending" } as const;

/** Заголовок колонки: text-label-s на canvas, крайние ячейки скруглены rounded-200. */
export const TableHead = forwardRef<HTMLTableCellElement, TableHeadProps>(function TableHead({ numeric, hint, sort, onSort, className, children, ...props }: TableHeadProps, ref) {
  const t = useTranslations("Ui");
  const sortable = onSort !== undefined;
  const Icon = sort ? SORT_ICON[sort] : ChevronsUpDown;
  const title = sortable ? (
    <button
      type="button"
      onClick={onSort}
      className={cn(
        "-mx-100 inline-flex cursor-pointer items-center gap-050 rounded-100 px-100 py-050 transition-colors duration-200 hover:text-text",
        numeric && "flex-row-reverse",
        sort && "text-text",
      )}
    >
      {children}
      <Icon aria-hidden="true" className={cn("size-200 shrink-0", !sort && "text-text-subtle")} />
    </button>
  ) : (
    children
  );
  const hintLabel = typeof children === "string" ? t("columnHintFor", { name: children }) : t("columnHint");
  return (
    <th
      scope="col"
      aria-sort={sortable ? (sort ? ARIA_SORT[sort] : "none") : undefined}
      className={cn(
        "h-500 bg-canvas px-200 align-middle text-label-s whitespace-nowrap text-text-muted first:rounded-l-200 last:rounded-r-200",
        numeric && "text-right",
        className,
      )}
      ref={ref}
      {...props}
    >
      {hint ? (
        // Числовая колонка прижата вправо: ⓘ слева от заголовка, чтобы заголовок стоял над числами.
        <span className={cn("inline-flex items-center gap-050 align-middle", numeric && "flex-row-reverse")}>
          {title}
          <InfoHint content={hint} label={hintLabel} />
        </span>
      ) : (
        title
      )}
    </th>
  );
});

export type TableCellProps = ComponentProps<"td"> & {
  /** Суммы, количества, номера: справа, Medeo Mono, tabular-nums. */
  numeric?: boolean;
  /** Номер заказа, артикул, дата: Medeo Mono, выравнивание как у текста. */
  mono?: boolean;
};

export const TableCell = forwardRef<HTMLTableCellElement, TableCellProps>(function TableCell({ numeric, mono, className, ...props }: TableCellProps, ref) {
  return (
    <td
      className={cn(
        "border-b border-divider px-200 py-150 align-middle transition-colors duration-200",
        "group-last/row:border-b-0 group-hover/row:bg-hover group-aria-selected/row:bg-hover",
        (numeric || mono) && "font-mono text-code-m tabular-nums",
        numeric && "text-right whitespace-nowrap",
        className,
      )}
      ref={ref}
      {...props}
    />
  );
});

export const TableCaption = forwardRef<HTMLTableCaptionElement, ComponentProps<"caption">>(function TableCaption({ className, ...props }: ComponentProps<"caption">, ref) {
  return <caption className={cn("caption-bottom pt-150 text-caption text-text-muted", className)} ref={ref} {...props} />;
});

export type TableEmptyProps = Omit<EmptyStateProps, "size"> & {
  /** Сколько колонок у таблицы: строка-сообщение растягивается на все. */
  columns: number;
};

/** Пусто или ошибка вместо строк: одна строка на все колонки с EmptyState размера s. */
export function TableEmpty({ columns, ...props }: TableEmptyProps) {
  return (
    <tr>
      <td colSpan={columns} className="border-b-0">
        <EmptyState size="s" {...props} />
      </td>
    </tr>
  );
}

export type TableLoadingProps = {
  columns: number;
  /** Сколько строк-заглушек. Столько, сколько обычно видно на экране, но не больше страницы. */
  rows?: number;
  /** Колонки с числами: их заглушка короче и прижата вправо. Номера колонок с 0. */
  numericColumns?: readonly number[];
  /** Для скринридера: «Загрузка заказов». */
  label?: string;
};

/** Строки-заглушки на время загрузки: шапка остаётся, ширина колонок не прыгает. */
export function TableLoading({ columns, rows = 5, numericColumns = [], label }: TableLoadingProps) {
  const t = useTranslations("Ui");
  label ??= t("loading");
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r} aria-hidden={r > 0 || undefined} data-state="loading" className="group/row">
          {Array.from({ length: columns }, (_, c) => {
            const numeric = numericColumns.includes(c);
            return (
              <td key={c} className="border-b border-divider px-200 py-150 group-last/row:border-b-0">
                {r === 0 && c === 0 && (
                  <span role="status" className="sr-only">
                    {label}
                  </span>
                )}
                <Skeleton className={numeric ? "ml-auto w-1/2" : c === 0 ? "w-3/4" : "w-2/3"} />
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}
