import { DetailPageSkeleton } from "@/components/layout/page-skeletons";

export default function Loading() {
  return <DetailPageSkeleton stats={3} cards={1} label="Đang tải sổ công nợ…" />;
}
