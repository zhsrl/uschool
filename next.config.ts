import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  // Только для `next dev`: открыть сайт с телефона по адресу компьютера в домашней сети (192.168.x.x:3000).
  // Без этого dev-сервер блокирует скрипты страницы для чужого адреса, и форма входа не работает.
  allowedDevOrigins: ["192.168.*.*"],
  // Cache Components выключен намеренно: каждая страница зависит от сессии и RLS, кэшировать между
  // пользователями нечего, а случайный общий кэш в мультитенантной системе — это утечка.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          // не no-referrer: без origin плеер YouTube отказывается встраиваться
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default createNextIntlPlugin()(nextConfig);
