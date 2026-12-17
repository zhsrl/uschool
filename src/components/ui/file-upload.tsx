"use client";

import { useTranslations } from "next-intl";
import { FileText, Paperclip, RotateCw, Upload, X } from "lucide-react";
import {
  type DragEvent,
  forwardRef,
  type HTMLAttributes,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { DrawnCheck, Spinner } from "@/lib/spinner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { isInvalid } from "@/components/ui/input";

// @iminovart/ui file-upload

// Спека: ./file-upload.component.md. Зона перетаскивания (углубление canvas, как поле) или кнопка
// «Прикрепить»; под ней — список файлов: превью картинки или значок файла, имя, размер и крестик.

/** Почему файл не принят: не тот тип, слишком большой, файлов больше, чем можно. */
export type FileRejectReason = "type" | "size" | "count";

export type FileRejection = { file: File; reason: FileRejectReason };

/**
 * Как идёт загрузка файла на сервер. Загружает приложение, компонент только показывает:
 * uploading — полоса (progress 0–100) или крутилка, если процент неизвестен; done — галочка; error — красная строка.
 */
export type FileStatus =
  | { state: "uploading"; progress?: number }
  | { state: "done" }
  | { state: "error"; message?: string };

type NativeProps = Omit<HTMLAttributes<HTMLDivElement>, "defaultValue" | "onChange" | "children">;

export type FileUploadProps = NativeProps & {
  /** dropzone — зона перетаскивания на всю ширину; button — компактная кнопка «Прикрепить» (форма обратной связи, чат). */
  appearance?: "dropzone" | "button";
  /** Какие файлы можно выбрать — как у нативного input: "image/*", ".csv", "image/png,application/pdf". */
  accept?: string;
  /** Можно прикрепить несколько файлов. Без него новый файл заменяет прежний. */
  multiple?: boolean;
  /** Сколько файлов можно прикрепить всего (с multiple). */
  maxFiles?: number;
  /** Самый большой размер файла в байтах: 5 * 1024 * 1024 — 5 МБ. */
  maxSize?: number;
  /** Прикреплённые файлы — управляемое значение. */
  value?: File[];
  defaultValue?: File[];
  onValueChange?: (files: File[]) => void;
  /** Файлы, которые не прошли accept, maxSize или maxFiles. Покажи ошибку через FormField error. */
  onReject?: (rejections: FileRejection[]) => void;
  /** Текст кнопки или зоны. По умолчанию «Прикрепить файл» / «Перетащите файлы или выберите». */
  label?: string;
  /** Подсказка в зоне: форматы и размер — «PNG или JPG до 5 МБ». Внутри FormField лучше hint поля. */
  hint?: ReactNode;
  /** Состояние загрузки каждого файла: (file) => ({ state: "uploading", progress: 45 }). Без него — просто список. */
  getStatus?: (file: File) => FileStatus | undefined;
  /**
   * Сколько мс новый файл показывает загрузку, даже если сервер ответил раньше: иначе полоса мелькает
   * и человек не успевает понять, что файл ушёл. 0 — без задержки. Работает с getStatus.
   */
  minUploadTime?: number;
  /** Повторить загрузку файла с ошибкой: у строки появляется кнопка «Повторить». */
  onRetry?: (file: File) => void;
  /** Имя для отправки обычной формой: файлы попадают в нативный input. */
  name?: string;
  /** Состояние ошибки. Внутри FormField ставится само из error. */
  invalid?: boolean;
  disabled?: boolean;
};

/** Размер файла по-русски: «340 КБ», «1,2 МБ». */
export function formatFileSize(bytes: number, units: string[] = ["Б", "КБ", "МБ", "ГБ"]): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  // До 10 — с одним знаком после запятой («1,5 МБ»), дальше и целые — без него («340 КБ», «5 МБ»).
  const rounded = value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${String(rounded).replace(".", ",")} ${units[unit]}`;
}

/** Подходит ли файл под accept: расширение (.csv), точный тип (image/png) или группа (image/*). */
export function matchesAccept(file: File, accept: string | undefined): boolean {
  if (!accept) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return accept
    .split(",")
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean)
    .some((rule) => {
      if (rule.startsWith(".")) return name.endsWith(rule);
      if (rule.endsWith("/*")) return type.startsWith(rule.slice(0, -1));
      return type === rule;
    });
}

const sameFile = (a: File, b: File) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

export const FileUpload = forwardRef<HTMLDivElement, FileUploadProps>(function FileUpload(props: FileUploadProps, ref) {
  const t = useTranslations("Ui");
  const {
    appearance = "dropzone",
    accept,
    multiple = false,
    maxFiles,
    maxSize,
    value,
    defaultValue,
    onValueChange,
    onReject,
    label,
    hint,
    name,
    getStatus,
    minUploadTime = 800,
    onRetry,
    invalid = false,
    disabled = false,
    id,
    className,
    "aria-describedby": describedBy,
    "aria-invalid": ariaInvalid,
    ...rest
  } = props;

  const autoId = useId();
  const triggerId = id ?? autoId;
  const hintId = `${triggerId}-hint`;
  const inputRef = useRef<HTMLInputElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [inner, setInner] = useState<File[]>(defaultValue ?? []);
  const files = value ?? inner;
  const [dragging, setDragging] = useState(false);
  // Файлы, которые человек добавил сейчас (не defaultValue): только им положена минимальная загрузка.
  const fresh = useRef(new WeakSet<File>());
  const error = isInvalid(invalid, ariaInvalid);

  const commit = (next: File[]) => {
    if (value === undefined) setInner(next);
    onValueChange?.(next);
  };

  /** Проверить новые файлы и добавить принятые: с multiple — к прежним, без — вместо. */
  const add = (incoming: File[]) => {
    if (disabled || incoming.length === 0) return;
    const rejected: FileRejection[] = [];
    const accepted: File[] = [];
    const kept = multiple ? files : [];
    const limit = multiple ? (maxFiles ?? Number.POSITIVE_INFINITY) : 1;
    for (const file of incoming) {
      if (!matchesAccept(file, accept)) rejected.push({ file, reason: "type" });
      else if (maxSize !== undefined && file.size > maxSize) rejected.push({ file, reason: "size" });
      else if ([...kept, ...accepted].some((f) => sameFile(f, file))) continue;
      else if (kept.length + accepted.length >= limit) rejected.push({ file, reason: "count" });
      else accepted.push(file);
    }
    for (const file of accepted) fresh.current.add(file);
    if (accepted.length > 0) commit([...kept, ...accepted]);
    if (rejected.length > 0) onReject?.(rejected);
  };

  const remove = (file: File) => {
    commit(files.filter((f) => f !== file));
    // Строка с крестиком исчезла — фокус возвращается к кнопке выбора, а не в никуда.
    triggerRef.current?.focus();
  };

  // Для отправки обычной формой: нативный input держит те же файлы, что и список.
  useEffect(() => {
    const input = inputRef.current;
    if (!input || !name || typeof DataTransfer === "undefined") return;
    try {
      const transfer = new DataTransfer();
      for (const file of files) transfer.items.add(file);
      input.files = transfer.files;
    } catch {
      // Старый браузер без конструктора DataTransfer: форма уйдёт без файлов, onValueChange всё равно работает.
    }
  }, [files, name]);

  const dropHandlers = {
    onDragEnter: (event: DragEvent) => {
      if (disabled || !event.dataTransfer.types.includes("Files")) return;
      event.preventDefault();
      setDragging(true);
    },
    onDragOver: (event: DragEvent) => {
      if (disabled) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    },
    onDragLeave: (event: DragEvent) => {
      // Переход на дочерний элемент — не уход из зоны.
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      setDragging(false);
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      setDragging(false);
      add(Array.from(event.dataTransfer.files));
    },
  };

  const describedByAll = [describedBy, hint && appearance === "dropzone" ? hintId : undefined].filter(Boolean).join(" ") || undefined;
  const common = {
    ref: triggerRef,
    id: triggerId,
    disabled,
    "aria-describedby": describedByAll,
    "aria-invalid": error || undefined,
    onClick: () => inputRef.current?.click(),
  };

  return (
    <div ref={ref} className={cn("flex w-full min-w-0 flex-col gap-100", className)} {...rest}>
      <input
        ref={inputRef}
        type="file"
        tabIndex={-1}
        aria-hidden="true"
        hidden
        accept={accept}
        multiple={multiple}
        name={name}
        disabled={disabled}
        onChange={(event) => {
          const picked = Array.from(event.currentTarget.files ?? []);
          // Сбросить, чтобы тот же файл можно было выбрать снова после удаления.
          if (!name) event.currentTarget.value = "";
          add(picked);
        }}
      />

      {appearance === "button" ? (
        <div className="flex" {...dropHandlers}>
          <Button
            {...common}
            variant="secondary"
            iconStart={<Paperclip />}
            className={cn(
              error && "inset-ring inset-ring-error",
              dragging && "outline-2 outline-offset-2 outline-accent-text outline-dashed",
            )}
          >
            {label ?? (multiple ? t("attachFiles") : t("attachFile"))}
          </Button>
        </div>
      ) : (
        <button
          type="button"
          {...common}
          {...dropHandlers}
          data-dragging={dragging || undefined}
          className={cn(
            "flex w-full cursor-pointer flex-col items-center justify-center gap-100 rounded-300 bg-canvas px-300 py-400 text-center",
            "transition duration-200 ease-100 not-disabled:hover:bg-sunken",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text",
            // Над зоной тащат файл — пунктир accent-text и мягкий зелёный фон: «отпускай сюда».
            "data-dragging:bg-accent-subtle data-dragging:outline-2 data-dragging:-outline-offset-2 data-dragging:outline-accent-text data-dragging:outline-dashed data-dragging:hover:bg-accent-subtle",
            "aria-invalid:inset-ring aria-invalid:inset-ring-error",
            "disabled:cursor-not-allowed disabled:opacity-40",
          )}
        >
          <span aria-hidden="true" className="inline-flex size-500 items-center justify-center rounded-full bg-island text-text-muted">
            <Upload className="size-250" />
          </span>
          <span className="text-label-m text-text">
            {label ?? (
              <>
                {t.rich(multiple ? "dropFiles" : "dropFile", { accent: (chunks) => <span className="text-accent-text">{chunks}</span> })}
              </>
            )}
          </span>
          {hint ? (
            <span id={hintId} className="text-body-s text-text-muted">
              {hint}
            </span>
          ) : null}
        </button>
      )}

      {files.length > 0 ? (
        <ul aria-label={t("attached")} className="flex flex-col gap-100">
          {files.map((file) => (
            <FileRow
              key={`${file.name}-${file.size}-${file.lastModified}`}
              file={file}
              status={getStatus?.(file)}
              holdFor={getStatus && fresh.current.has(file) ? minUploadTime : 0}
              disabled={disabled}
              onRemove={() => remove(file)}
              onRetry={onRetry ? () => onRetry(file) : undefined}
            />
          ))}
        </ul>
      ) : null}
    </div>
  );
});

type FileRowProps = {
  file: File;
  status: FileStatus | undefined;
  /** Мс, сколько строка точно показывает загрузку после появления. */
  holdFor: number;
  disabled: boolean;
  onRemove: () => void;
  onRetry?: () => void;
};

function FileRow({ file, status: reported, holdFor, disabled, onRemove, onRetry }: FileRowProps) {
  const t = useTranslations("Ui");
  const units = [t("bytes"), t("kb"), t("mb"), t("gb")];
  const isImage = file.type.startsWith("image/");
  const [preview, setPreview] = useState<string | null>(null);
  const [held, setHeld] = useState(holdFor > 0);

  // Минимальная загрузка: пока не прошло holdFor, «готово» показывается полной полосой, а не галочкой.
  // Ошибку не задерживаем — о ней нужно сказать сразу.
  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => setHeld(false), holdFor);
    return () => clearTimeout(timer);
    // Таймер ставится один раз при появлении строки.
  }, []);
  const status: FileStatus | undefined =
    held && reported?.state !== "error"
      ? { state: "uploading", progress: reported?.state === "done" ? 100 : reported?.state === "uploading" ? reported.progress : 0 }
      : reported;
  const uploading = status?.state === "uploading";
  const failed = status?.state === "error";
  const progress = uploading && status.progress !== undefined ? Math.min(Math.max(status.progress, 0), 100) : undefined;

  // Превью картинки — временная ссылка на файл; убирается вместе со строкой.
  useEffect(() => {
    if (!isImage || typeof URL.createObjectURL !== "function") return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file, isImage]);

  return (
    <li
      data-state={status?.state}
      className={cn(
        "flex animate-enter items-center gap-150 rounded-200 bg-canvas p-100 transition duration-200 ease-100",
        failed && "inset-ring inset-ring-error",
      )}
    >
      {preview ? (
        <img
          src={preview}
          alt=""
          className={cn("size-500 shrink-0 rounded-100 object-cover transition-opacity duration-200 ease-100", uploading && "opacity-60")}
        />
      ) : (
        <span aria-hidden="true" className="inline-flex size-500 shrink-0 items-center justify-center rounded-100 bg-island text-text-muted">
          <FileText className="size-250" />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-050">
        <span className="truncate text-label-m text-text">{file.name}</span>
        {uploading ? (
          progress !== undefined ? (
            // Полоса на месте размера: тонкая дорожка island на строке canvas, заливка primary растёт плавно.
            <span className="flex items-center gap-100">
              <span
                role="progressbar"
                aria-label={t("uploadingFile", { name: file.name })}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress)}
                aria-valuetext={`${Math.round(progress)} %`}
                className="h-050 min-w-0 flex-1 overflow-hidden rounded-full bg-island"
              >
                <span className="progress-fill block h-050 rounded-full bg-primary motion-reduce:transition-none" style={{ "--progress": `${progress}%` }} />
              </span>
              <span aria-hidden="true" className="shrink-0 text-body-s text-text-muted tabular-nums">
                {Math.round(progress)} %
              </span>
            </span>
          ) : (
            <span role="status" className="flex items-center gap-050 text-body-s text-text-muted">
              <span aria-hidden="true" className="inline-flex size-200 shrink-0 *:size-full">
                <Spinner />
              </span>
              {t("loading")}
            </span>
          )
        ) : failed ? (
          <span role="alert" className="truncate text-body-s text-error">
            {status.message ?? t("uploadFailed")}
          </span>
        ) : status?.state === "done" ? (
          <span role="status" className="flex items-center gap-050 text-body-s text-text-muted">
            {formatFileSize(file.size, units).replace(",", t("decimal"))}
            <span aria-hidden="true" className="inline-flex size-200 shrink-0 text-success *:size-full">
              <DrawnCheck />
            </span>
            <span className="sr-only">{t("uploaded")}</span>
          </span>
        ) : (
          <span className="text-body-s text-text-muted">{formatFileSize(file.size, units).replace(",", t("decimal"))}</span>
        )}
      </span>
      {failed && onRetry ? (
        <IconButton label={t("retry", { name: file.name })} icon={<RotateCw />} size="s" tooltip={false} disabled={disabled} onClick={onRetry} />
      ) : null}
      <IconButton
        label={t(uploading ? "cancelUpload" : "removeFile", { name: file.name })}
        icon={<X />}
        size="s"
        tooltip={false}
        disabled={disabled}
        onClick={onRemove}
      />
    </li>
  );
}
