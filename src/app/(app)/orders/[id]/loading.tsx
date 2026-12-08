import { DetailPageSkeleton } from "@/components/layout/page-skeletons";

export default function Loading() {
  return <DetailPageSkeleton cards={2} label="Đang tải đơn hàng…" />;
}
