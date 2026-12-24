"use client";

import { usePathname } from "next/navigation";
import { Card } from "@/components/ui/card";
import { SidebarTrigger, useHasSidebar } from "@/components/ui/sidebar";
import { Skeleton, SkeletonGroup, SkeletonText } from "@/components/ui/skeleton";

type Kind = "grid" | "list" | "tabs" | "course" | "lesson" | "card" | "auth";

/** Форму экрана берём из адреса, куда переходят: тот же скелетон годится для любой границы загрузки. */
function kindOf(path: string): Kind {
  const [first, section, third, fourth] = path.split("/").filter(Boolean);
  if (first === "super") {
    if (section === "login") return "auth";
    if (section === "schools") return "tabs";
    return section === "settings" ? "card" : "grid";
  }
  if (section === "admin") {
    if (!third || third === "access") return "tabs";
    if (third === "courses") return fourth ? "tabs" : "grid";
    if (third === "lessons") return "tabs";
    if (third === "students" || third === "streams") return fourth ? "tabs" : "list";
    return "list";
  }
  if (section === "login" || section === "register" || section === "set-password") return "auth";
  if (section === "courses") return third ? "course" : "grid";
  if (section === "lessons") return fourth ? "card" : "lesson";
  return "card";
}

function Header() {
  const hasSidebar = useHasSidebar();
  return (
    <div className="flex items-start gap-150 pt-100 pb-050">
      {/* Кнопка меню настоящая: на телефоне из загружающегося экрана можно уйти в другой раздел. */}
      {hasSidebar && <SidebarTrigger className="shrink-0" />}
      <div className="flex min-h-500 flex-1 flex-col justify-center gap-100">
        <Skeleton className="h-300 w-1/2 bp-200:w-1/3" />
      </div>
    </div>
  );
}

function Rows({ count = 4 }: { count?: number }) {
  return (
    <Card className="flex flex-col gap-200 p-200 bp-200:p-300">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-150">
          <Skeleton shape="circle" />
          <SkeletonText lines={2} />
        </div>
      ))}
    </Card>
  );
}

function Body({ kind }: { kind: Kind }) {
  if (kind === "grid") {
    return (
      <div className="grid gap-150 bp-100:grid-cols-2 bp-300:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Card key={i} className="flex flex-col gap-150 p-150 bp-200:p-150">
            <Skeleton shape="block" className="aspect-16/9 h-auto" />
            <SkeletonText lines={2} />
          </Card>
        ))}
      </div>
    );
  }
  if (kind === "list") return <Rows />;
  if (kind === "tabs") {
    return (
      <>
        <Skeleton shape="block" className="h-500 min-h-0 w-2/3 rounded-full" />
        <Rows count={3} />
      </>
    );
  }
  if (kind === "lesson") {
    return (
      <>
        <Skeleton shape="block" className="aspect-16/9 h-auto rounded-400" />
        <Card className="p-200 bp-200:p-300">
          <SkeletonText />
        </Card>
      </>
    );
  }
  if (kind === "course") {
    return (
      <>
        {[0, 1].map((i) => (
          <Card key={i} className="flex flex-col gap-150 p-200 bp-200:p-300">
            <Skeleton className="h-300 w-1/3" />
            <Skeleton shape="block" />
            <Skeleton shape="block" />
          </Card>
        ))}
      </>
    );
  }
  return (
    <Card className="flex flex-col gap-150 p-200 bp-200:p-300">
      <SkeletonText />
      <Skeleton shape="block" />
    </Card>
  );
}

/**
 * Заглушка экрана на время перехода.
 * shell — каркас раздела (меню или шапка) ещё не отрисован, его место тоже занимаем заглушкой.
 */
export function RouteSkeleton({ shell = false }: { shell?: boolean }) {
  const path = usePathname();
  const kind = kindOf(path);

  if (kind === "auth") {
    return (
      <SkeletonGroup className="mx-auto min-h-screen w-full max-w-overlay-300 justify-center p-200">
        <Card className="flex flex-col gap-300 p-300">
          <Skeleton className="h-500 w-1/2" />
          <Skeleton shape="block" />
          <Skeleton shape="block" />
          <Skeleton shape="block" />
        </Card>
      </SkeletonGroup>
    );
  }

  const [first, section] = path.split("/").filter(Boolean);
  const content = (
    <>
      {/* У курсов ученика над заголовком хлебные крошки. */}
      {kind === "course" && <Skeleton className="w-1/3" />}
      <Header />
      <Body kind={kind} />
    </>
  );
  if (!shell) return <SkeletonGroup>{content}</SkeletonGroup>;

  if (first === "super" || section === "admin") {
    return (
      <div className="flex min-h-dvh gap-150 bg-canvas px-150">
        <div className="hidden w-overlay-100 shrink-0 py-150 bp-300:block">
          <Skeleton shape="block" className="rounded-400" />
        </div>
        <SkeletonGroup className="mx-auto w-full max-w-container-100 min-w-0 flex-1 py-150">{content}</SkeletonGroup>
      </div>
    );
  }
  return (
    <SkeletonGroup className="mx-auto w-full max-w-container-100 p-150">
      <Skeleton shape="block" className="h-800 rounded-400" />
      {content}
    </SkeletonGroup>
  );
}
