import Image from "next/image";
import "./logo.css";

/** Логотип школы под текущую тему, а пока он не загружен — uschool. logo_url — для тёмного фона. */
export function SchoolLogo({ school }: { school: { name: string; logo_url?: string | null; logo_light_url?: string | null } }) {
  const { name, logo_url: dark, logo_light_url: light } = school;
  if (!dark && !light) return <Logo />;
  const className = "h-500 w-auto max-w-full object-contain object-left";
  return (
    <>
      {/* Без светлого варианта в обеих темах остаётся загруженный раньше. */}
      <picture data-logo="light" className="block min-w-0">
        <img src={light ?? dark ?? undefined} alt={name} className={className} />
      </picture>
      <picture data-logo="dark" className="min-w-0">
        <img src={dark ?? "/logo-dark.svg"} alt={name} className={className} />
      </picture>
    </>
  );
}

/** Знак uschool (буква «u») для узких мест: свёрнутое боковое меню. */
export function LogoMark() {
  return <Image src="/icon.svg" alt="uschool" width={33} height={43} unoptimized className="h-400 w-auto" />;
}

/** Фирменный логотип. В светлой теме — вариант с тёмными буквами. */
export function Logo({ className = "h-300 w-auto" }: { className?: string }) {
  return (
    <>
      <picture data-logo="light">
        <img src="/logo-light.svg" alt="uschool" width={207} height={44} className={className} />
      </picture>
      <picture data-logo="dark">
        <img src="/logo-dark.svg" alt="uschool" width={207} height={44} className={className} />
      </picture>
    </>
  );
}
