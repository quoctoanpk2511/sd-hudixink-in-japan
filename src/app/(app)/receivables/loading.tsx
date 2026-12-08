import { ListPageSkeleton } from "@/components/layout/page-skeletons";

export default function Loading() {
  return <ListPageSkeleton columns={6} stats={3} actions={false} label="Đang tải công nợ…" />;
}
