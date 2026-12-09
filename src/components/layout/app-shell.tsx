import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { Seigaiha } from "@/components/brand/seigaiha";
import {
  MobileNavLoader,
  MobileNavSkeleton,
  SidebarNavLoader,
  SidebarNavSkeleton,
  TopbarUser,
  TopbarUserSkeleton,
  UserCard,
  UserCardSkeleton,
} from "./nav-data";
import { LocaleBoundary } from "@/i18n/locale-boundary";
import { LanguageSwitchLoader } from "./language-switch-loader";
import { MainPending } from "./main-pending";
import { ListPageSkeleton } from "./page-skeletons";
import { SkipLink } from "./skip-link";
import { NavProgress } from "./nav-progress";

/** Khung tĩnh: render ngay; phần phụ thuộc session stream trong <Suspense>. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <NavProgress />
      <Suspense fallback={null}>
        <SkipLink />
      </Suspense>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col overflow-hidden bg-sidebar lg:flex">
        <Seigaiha color="#ffffff" base="var(--color-sidebar)" opacity={0.07} />
        <div className="relative flex h-full flex-col">
          <div className="flex items-start justify-between gap-2 pt-6 pr-3 pb-6 pl-5">
            <Link href="/" aria-label="Hudixink" className="inline-block rounded-md">
              <Logo inverted />
            </Link>
            <Suspense fallback={null}>
              <LanguageSwitchLoader tone="dark" />
            </Suspense>
          </div>
          <div className="flex-1 overflow-y-auto px-3 pb-4">
            <Suspense fallback={<SidebarNavSkeleton />}>
              <SidebarNavLoader />
            </Suspense>
          </div>
          <div className="border-t border-white/10 p-3">
            <Suspense fallback={<UserCardSkeleton />}>
              <UserCard />
            </Suspense>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-card/95 px-4 backdrop-blur lg:hidden">
        <Link href="/" aria-label="Hudixink" className="rounded-md">
          <Logo size="sm" />
        </Link>
        <Suspense fallback={<TopbarUserSkeleton />}>
          <TopbarUser />
        </Suspense>
      </header>

      <main id="main" className="pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0 lg:pl-64">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
          <MainPending>
            {/* Ngôn ngữ đọc từ cookie: nội dung trang render trong Suspense (fallback = skeleton theo trang). */}
            <Suspense fallback={<ListPageSkeleton />}>
              <LocaleBoundary>{children}</LocaleBoundary>
            </Suspense>
          </MainPending>
        </div>
      </main>

      {/* Mobile bottom nav */}
      <div className="pb-safe fixed inset-x-0 bottom-0 z-20 h-[calc(3.5rem+env(safe-area-inset-bottom))] border-t border-line bg-card/95 backdrop-blur lg:hidden">
        <Suspense fallback={<MobileNavSkeleton />}>
          <MobileNavLoader />
        </Suspense>
      </div>
    </div>
  );
}
