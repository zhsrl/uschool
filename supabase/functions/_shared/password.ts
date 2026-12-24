/** Временный пароль: 16 случайных символов (12 байт). */
export const temporaryPassword = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(12)))).replaceAll("+", "-").replaceAll("/", "_");
