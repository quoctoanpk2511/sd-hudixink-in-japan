import { Suspense } from "react";
import { Hammer } from "lucide-react";
import { can } from "@/lib/auth";
import { getSessionUser } from "@/components/layout/session";
import { vi } from "@/i18n/messages/vi";
import { NAV_GROUPS } from "@/lib/nav";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { AccessDenied } from "./access-denied";
import { PageHeader } from "./page-header";

type ModulePageProps = {
  /** Đường dẫn trong NAV_GROUPS, ví dụ "/orders". */
  href: string;
  description: string;
  /** 2–4 ý về việc module sẽ làm. */
  bullets: string[];
  phase?: string;
};

function findItem(href: string) {
  for (const group of NAV_GROUPS) {
    const item = group.items.find((i) => i.href === href);
    if (item) return { ...item, label: vi.nav[item.labelKey] };
  }
  throw new Error(`Không tìm thấy mục menu cho ${href}`);
}

async function Guard({ href, bullets, phase }: Pick<ModulePageProps, "href" | "bullets" | "phase">) {
  const item = findItem(href);
  const user = await getSessionUser();
  if (!can(user, item.permission)) return <AccessDenied />;
  return (
    <Card>
      <EmptyState
        icon={Hammer}
        title={`Đang xây dựng — ${phase ?? "Giai đoạn 1"}`}
        description="Module này sẽ có trong các giai đoạn tới. Dưới đây là những gì nó sẽ làm."
      />
      <CardContent className="mx-auto max-w-xl pb-8">
        <ul className="space-y-2.5 border-t border-line pt-5 text-sm">
          {bullets.map((b) => (
            <li key={b} className="flex gap-3">
              <span aria-hidden="true" className="mt-[7px] size-1.5 shrink-0 rotate-45 bg-shu" />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function GuardSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-40" />
      </CardHeader>
      <CardContent className="space-y-3">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-4 w-3/5" />
      </CardContent>
    </Card>
  );
}

export function ModulePage({ href, description, bullets, phase }: ModulePageProps) {
  const item = findItem(href);
  return (
    <>
      <PageHeader
        title={item.label}
        titleJa={item.labelJa}
        description={description}
        actions={<Badge variant="yamabuki">{phase ?? "Giai đoạn 1"}</Badge>}
      />
      <Suspense fallback={<GuardSkeleton />}>
        <Guard href={href} bullets={bullets} phase={phase} />
      </Suspense>
    </>
  );
}

