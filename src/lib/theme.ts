/** Тема хранится в cookie браузера: корневой layout сразу отдаёт нужный data-theme, без мигания. Без cookie — как в системе. */
export type Theme = "light" | "dark";

export const THEME_COOKIE = "theme";

export function parseTheme(value: string | undefined): Theme | undefined {
  return value === "light" || value === "dark" ? value : undefined;
}

const DARK_QUERY = "(prefers-color-scheme: dark)";

/** "system" стирает выбор: снова как в системе. */
export type ThemeChoice = Theme | "system";

export function applyTheme(choice: ThemeChoice) {
  const theme = parseTheme(choice);
  if (theme) document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
  document.cookie = `${THEME_COOKIE}=${theme ?? ""}; path=/; max-age=${theme ? 31536000 : 0}; samesite=lax`;
}

export function themeChoice(): ThemeChoice {
  return parseTheme(document.documentElement.dataset.theme) ?? "system";
}

export function isDarkTheme() {
  const theme = parseTheme(document.documentElement.dataset.theme);
  return theme ? theme === "dark" : window.matchMedia(DARK_QUERY).matches;
}

export function subscribeTheme(onChange: () => void) {
  const media = window.matchMedia(DARK_QUERY);
  media.addEventListener("change", onChange);
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => {
    media.removeEventListener("change", onChange);
    observer.disconnect();
  };
}
