import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/layout/page-header";
import { getSessionUser } from "@/components/layout/session";
import { Card, CardContent } from "@/components/ui/card";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { saveProductAction } from "../actions";
import { DetailSkeleton } from "../_components/skeletons";
import { ProductForm } from "../_components/product-form";
import { getNavItem } from "../_lib/nav-item";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("masterData.product.new.title") };
}

export default function Page() {
  return (
    <Suspense fallback={<DetailSkeleton cards={1} />}>
      <NewProduct />
    </Suspense>
  );
}

async function NewProduct() {
  const [user, t] = await Promise.all([getSessionUser(), getT()]);
  const nav = getNavItem("/products");
  if (!can(user, "product.write")) return <AccessDenied />;
  const supabase = await createClient();
  const [brands, categories] = await Promise.all([
    supabase.from("brands").select("id, name").eq("is_active", true).order("name"),
    supabase.from("categories").select("id, name").eq("is_active", true).order("sort_order"),
  ]);
  return (
    <>
      <PageHeader
        title={t("masterData.product.new.title")}
        titleJa={nav.labelJa}
        description={t("masterData.product.new.description")}
        actions={
          <Link href="/products" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-muted hover:text-ink">
            <ArrowLeft aria-hidden="true" className="size-4" />
            {t("masterData.shared.backToList")}
          </Link>
        }
      />
      <Card>
        <CardContent className="pt-5">
          <ProductForm action={saveProductAction} brands={brands.data ?? []} categories={categories.data ?? []} />
        </CardContent>
      </Card>
    </>
  );
}
