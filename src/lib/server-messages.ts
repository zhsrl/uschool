import "server-only";
import { getTranslations } from "next-intl/server";
import ru from "../../messages/ru.json";

type Key = keyof typeof ru.Server;

// Edge Functions и база отвечают по-русски: переводим по тексту, а незнакомое показываем как есть.
const KEYS = new Map(Object.entries(ru.Server).map(([key, text]) => [text, key as Key]));

export async function serverMessage(message: string) {
  const t = await getTranslations("Server");
  const key = KEYS.get(message);
  if (key) return t(key);
  // «Не удалось создать аккаунт: <причина>» — переводим начало, причину оставляем.
  const colon = message.indexOf(": ");
  const head = colon > 0 ? KEYS.get(message.slice(0, colon)) : undefined;
  return head ? `${t(head)}${message.slice(colon)}` : message;
}
