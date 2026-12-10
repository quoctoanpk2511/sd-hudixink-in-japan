"use client";

import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { useT } from "@/i18n/client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT();
  return (
    <Card>
      <EmptyState
        icon={TriangleAlert}
        title={t("ui.errorTitle")}
        description={t("ui.errorBody")}
        action={<Button onClick={reset}>{t("ui.retry")}</Button>}
      />
    </Card>
  );
}
