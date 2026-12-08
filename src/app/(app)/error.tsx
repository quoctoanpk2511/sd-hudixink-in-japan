"use client";

import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Card>
      <EmptyState
        icon={TriangleAlert}
        title="Đã có lỗi xảy ra"
        description="Không thể tải nội dung này. Hãy thử lại; nếu lỗi còn tiếp diễn, báo cho quản trị viên."
        action={<Button onClick={reset}>Thử lại</Button>}
      />
    </Card>
  );
}
