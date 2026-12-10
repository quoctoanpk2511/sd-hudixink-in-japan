"use client";

import Link from "next/link";
import { useT } from "@/i18n/client";
import { ShieldAlert } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function AccessDenied() {
  const t = useT();
  return (
    <Card>
      <EmptyState
        icon={ShieldAlert}
        title={t("common.accessDeniedTitle")}
        description={t("ui.accessDeniedBody")}
        action={
          <Link href="/" className={buttonVariants({ variant: "outline" })}>
            {t("ui.backHome")}
          </Link>
        }
      />
    </Card>
  );
}
