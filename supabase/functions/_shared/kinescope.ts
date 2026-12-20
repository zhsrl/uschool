// Общий код для Kinescope: шифрование токенов школы и обращения к API. Клиенты Supabase передаются снаружи.
import type { Client, Deps } from "./http.ts";

export const API = "https://api.kinescope.io";
export const UPLOADER = "https://uploader.kinescope.io";
/** Предел размера файла: 2 ГБ. */
export const MAX_SIZE = 2 * 1024 * 1024 * 1024;

export type Settings = {
  project_id: string | null;
  upload_token: string | null;
  manage_token: string | null;
  upload_token_hint: string | null;
  manage_token_hint: string | null;
  webhook_secret: string;
};

export type Status = "uploading" | "processing" | "ready" | "error";

/** Статус Kinescope → статус для интерфейса. */
export function toStatus(value: unknown): Status {
  switch (value) {
    case "done":
      return "ready";
    case "pre-processing":
    case "processing":
      return "processing";
    case "aborted":
    case "error":
    case "suspended":
      return "error";
    default:
      return "uploading"; // pending, uploading
  }
}

export class KinescopeError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// ───── Шифрование: AES-GCM, ключ — 32 байта в base64 из секрета KINESCOPE_ENCRYPTION_KEY ─────

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function aesKey(env: Deps["env"]): Promise<CryptoKey | null> {
  const secret = env("KINESCOPE_ENCRYPTION_KEY");
  if (!secret) return null;
  const raw = unb64(secret);
  if (raw.length !== 32) return null;
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encrypt(plain: string, env: Deps["env"]): Promise<string | null> {
  const key = await aesKey(env);
  if (!key) return null;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(plain));
  return `${b64(iv)}.${b64(new Uint8Array(data))}`;
}

export async function decrypt(cipher: string | null, env: Deps["env"]): Promise<string | null> {
  const key = await aesKey(env);
  if (!key || !cipher) return null;
  const [iv, data] = cipher.split(".");
  if (!iv || !data) return null;
  try {
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, key, unb64(data));
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}

// ───── Настройки школы ─────

export async function loadSettings(adminClient: Client, schoolId: string): Promise<Settings | null> {
  const { data, error } = await adminClient.from("school_kinescope").select("*").eq("school_id", schoolId).maybeSingle();
  if (error) throw error;
  return data;
}

/** Токены школы в открытом виде; null, если не заданы или ключ шифрования не настроен. */
export async function tokens(settings: Settings | null, env: Deps["env"]) {
  return {
    upload: await decrypt(settings?.upload_token ?? null, env),
    manage: await decrypt(settings?.manage_token ?? null, env),
  };
}

// ───── API ─────

export async function api<T>(path: string, token: string, init: RequestInit = {}, base = API): Promise<T> {
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
  });
  if (!response.ok) throw new KinescopeError(response.status, `Kinescope ${response.status} ${path}`);
  const body = await response.json().catch(() => null);
  return (body?.data ?? body) as T;
}

export type Video = { id: string; status: string; embed_link?: string; play_link?: string };

/** Ссылку для встраивания берём у самого Kinescope: короткий ID плеера может отличаться от ID в API. */
export function embedUrl(video: Video): string | null {
  const link = video.embed_link || video.play_link;
  if (link && /^https:\/\/kinescope\.io\//.test(link)) return link;
  return null;
}

export const getVideo = (id: string, token: string) => api<Video>(`/v1/videos/${encodeURIComponent(id)}`, token);

/** Удаляет видео; «не найдено» — не ошибка. */
export async function deleteVideo(id: string, token: string): Promise<boolean> {
  try {
    await api(`/v1/videos/${encodeURIComponent(id)}`, token, { method: "DELETE" });
    return true;
  } catch (error) {
    if (error instanceof KinescopeError && error.status === 404) return true;
    console.error(error);
    return false;
  }
}
