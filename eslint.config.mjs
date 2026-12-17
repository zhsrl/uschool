import css from "@eslint/css";
import iminovart from "@iminovart/eslint-plugin";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  ...iminovart.configs.recommended,
  { files: ["**/*.css"], language: "css/css", plugins: { css } },
  ...iminovart.configs.css,
  {
    settings: { iminovart: { entryPoint: "src/app/globals.css" } },
    rules: { "@iminovart/no-foreign-ui": ["error", { registryUrl: "https://iminov.art/r" }] },
  },
  // Компоненты из registry не правим (правило Iminovart), а часть правил React Compiler из
  // eslint-config-next они не проходят. Правила дизайн-системы на них по-прежнему действуют.
  {
    files: ["src/components/ui/**"],
    rules: {
      "react-hooks/refs": "off",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/exhaustive-deps": "off",
      "@next/next/no-img-element": "off",
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "supabase/**"]),
]);
