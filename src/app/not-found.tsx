import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-6 text-center">
      <Logo />
      <p lang="ja" className="mt-12 font-jp text-6xl font-semibold text-line-strong">
        迷子
      </p>
      <h1 className="mt-4 font-serif text-2xl font-semibold">Không tìm thấy trang · Page not found</h1>
      <p className="mt-2 text-sm text-ink-muted">Đường dẫn này không tồn tại hoặc đã được di chuyển. This page does not exist or has been moved.</p>
      <Link href="/" className={buttonVariants({ className: "mt-8" })}>
        Về trang tổng quan · Back to overview
      </Link>
    </main>
  );
}
