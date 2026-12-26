// Обложки курсов и уроков. Storage и колонка cover_url токену агента закрыты базой, поэтому пишет service_role —
// только после проверки прав в tools.ts и только в папку своей школы. Прежние файлы не удаляются.
import type { Client } from "../_shared/http.ts";

export class CoverError extends Error {}

const BUCKET = "school-assets";
const MAX = 5 * 1024 * 1024; // как у бакета
export const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
const UPLOADED = /^covers\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

/** Формат по первым байтам: заголовкам чужого сервера не верим. */
export function sniff(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  const tag = (from: number) => String.fromCharCode(...b.slice(from, from + 4));
  return tag(0) === "RIFF" && tag(8) === "WEBP" ? "webp" : null;
}

/** Только https на обычное доменное имя: адреса внутренней сети по IP и служебным именам не запрашиваем. */
export function publicUrl(input: string, base?: URL): URL {
  let url: URL;
  try {
    url = new URL(input, base);
  } catch {
    throw new CoverError("image_url — это ссылка на картинку");
  }
  const host = url.hostname;
  if (url.protocol !== "https:" || url.username || url.port || !host.includes(".") || host.startsWith("[") ||
    /^[\d.]+$/.test(host) || /\.(local|internal|localhost)\.?$/.test(host)) {
    throw new CoverError("Нужна обычная https-ссылка на картинку");
  }
  return url;
}

async function download(input: string): Promise<Uint8Array> {
  let url = publicUrl(input);
  for (let hop = 0; hop < 4; hop++) {
    const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(15_000) });
    const next = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && next) {
      url = publicUrl(next, url);
      continue;
    }
    if (!response.ok || !response.body) throw new CoverError("Картинка по ссылке не открылась");
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > MAX) throw new CoverError("Картинка больше 5 МБ");
      chunks.push(chunk);
    }
    const bytes = new Uint8Array(size);
    chunks.reduce((at, chunk) => (bytes.set(chunk, at), at + chunk.length), 0);
    return bytes;
  }
  throw new CoverError("Слишком много переадресаций по ссылке");
}

/** Одноразовая ссылка: по ней файл кладётся в папку школы без ключей и входа. */
export async function createUpload(admin: Client, schoolId: string, type: string) {
  const file = `covers/${crypto.randomUUID()}.${type}`;
  const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(`${schoolId}/${file}`);
  if (error) throw new Error(error.message);
  return { upload_id: file, upload_url: data.signedUrl as string };
}

/** Путь в бакете для файла, загруженного по одноразовой ссылке. */
export async function uploaded(admin: Client, schoolId: string, uploadId: string): Promise<string> {
  if (!UPLOADED.test(uploadId)) throw new CoverError("upload_id берётся из create_cover_upload");
  const name = uploadId.slice("covers/".length);
  const { data, error } = await admin.storage.from(BUCKET).list(`${schoolId}/covers`, { search: name });
  if (error) throw new Error(error.message);
  if (!data.some((f: { name: string }) => f.name === name)) throw new CoverError("Файл ещё не загружен по ссылке upload_url");
  return `${schoolId}/${uploadId}`;
}

/** Скачать картинку по ссылке и сохранить у себя: чужой адрес в обложку не попадает. */
export async function imported(admin: Client, schoolId: string, input: string): Promise<string> {
  const bytes = await download(input);
  const type = sniff(bytes);
  if (!type) throw new CoverError("По ссылке не картинка JPG, PNG или WebP (нужна прямая ссылка на файл)");
  const path = `${schoolId}/covers/${crypto.randomUUID()}.${type}`;
  const { error } = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: TYPES[type] });
  if (error) throw new Error(error.message);
  return path;
}

export const assetUrl = (base: string, path: string) => `${base}/storage/v1/object/public/${BUCKET}/${path}`;
