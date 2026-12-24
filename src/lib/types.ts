import type { Language } from "./languages";
export type School = { id: string; slug: string; name: string; description: string; promo_image_url: string | null; logo_url: string | null; logo_short_url: string | null; logo_light_url: string | null; logo_short_light_url: string | null };
export type Plan = "lite" | "pro" | "white_label";
/** Тариф школы и расход лимитов: функция базы school_usage. Лимит null — без ограничения. */
export type PlanUsage = {
  plan: Plan;
  period: "month" | "year" | null;
  paid_until: string | null;
  is_trial: boolean;
  state: "active" | "grace" | "expired";
  has_pro: boolean;
  students: number;
  student_limit: number | null;
  courses: number;
  course_limit: number | null;
};
/** Счёт Kaspi за тариф: таблица plan_payments. */
export type PlanPayment = {
  id: string;
  plan: "lite" | "pro";
  term: "month" | "year";
  amount: number;
  phone: string;
  status: "pending" | "completed" | "expired" | "failed" | "cancelled" | "refunded";
  created_at: string;
};
export type Role = "admin" | "student" | "staff";
/** Разделы сотрудника: «Курсы», «Студенты» с «Потоками», «Доступ». */
export type Permission = "content" | "students" | "access";
export type Membership = {
  school_id: string;
  user_id: string;
  role: Role;
  /** Разделы сотрудника; у админа и студента пусто. */
  permissions: Permission[];
  full_name: string;
  phone: string;
  is_active: boolean;
  created_at: string;
};
export type Course = { id: string; school_id: string; title: string; cover_url: string | null; is_published: boolean; sort_order: number; language: Language; certificate_enabled: boolean; certificate_director: string; agreement_enabled: boolean; renew_url: string | null };
export type Module = { id: string; school_id: string; course_id: string; title: string; description: string; sort_order: number };
export type VideoProvider = "youtube" | "kinescope";
/** Состояние видео в Kinescope: загружается, обрабатывается, готово или не обработалось. */
export type KinescopeStatus = "uploading" | "processing" | "ready" | "error";
export type Lesson = {
  id: string;
  school_id: string;
  module_id: string;
  title: string;
  description: string;
  cover_url: string | null;
  assignment: string;
  /** false — черновик: студенты урок не видят. */
  is_published: boolean;
  /** С какого момента урок открыт; null — сразу. */
  available_from: string | null;
  video_provider: VideoProvider | null;
  sort_order: number;
};
export type MaterialKind = "document" | "video" | "image" | "other";
/** Материал урока: ссылка на облако (url) или, у старых записей, файл в хранилище (storage_path). */
export type Attachment = {
  id: string;
  lesson_id: string;
  name: string;
  kind: MaterialKind;
  url: string | null;
  storage_path: string | null;
  size_bytes: number;
};
export type Playback = { provider: "youtube"; youtubeId: string } | { provider: "kinescope"; embedUrl: string };
/** Настройки Kinescope школы. Токены сюда не попадают: только последние символы. */
export type KinescopeSettings = {
  projectId: string | null;
  uploadTokenHint: string | null;
  manageTokenHint: string | null;
  webhookUrl: string | null;
  encryptionReady: boolean;
};
export type ActionResult = { error?: string; message?: string; password?: string } | void;

/** Школа в панели платформы: функция базы platform_schools. */
export type PlatformSchool = {
  id: string;
  slug: string;
  name: string;
  created_at: string;
  plan: Plan | null;
  period: "month" | "year" | null;
  paid_until: string | null;
  is_trial: boolean;
  state: "active" | "grace" | "expired";
  students: number;
  courses: number;
  admins: { id: string; email: string; name: string; active: boolean }[];
};
