import type messages from "../../messages/ru.json";
import type { Locale } from "./config";

// Ключи переводов проверяет TypeScript; эталон — русский файл.
declare module "next-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: typeof messages;
  }
}
