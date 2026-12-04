import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { categoryLabel, isCategory } from "@/lib/options";
import { CategoryChips } from "@/components/category-chips";
import { PRODUCT_CARD_COLUMNS, ProductGrid, type Product } from "@/components/product-card";
import { TileGridSkeleton } from "@/components/skeletons";

export const metadata: Metadata = {
  title: "Shop",
  description: "Ready-made digital work by Cambodian artists. Order, pay the artist, then download.",
};

type Search = Promise<{ category?: string }>;
const PAGE = 48; // ponytail: no "Load more" yet; add cursor paging like home-feed once a category passes this

async function Products({ searchParams }: { searchParams: Search }) {
  const { category: raw } = await searchParams;
  const category = isCategory(raw) ? raw : undefined;
  const supabase = await createClient();
  let query = supabase
    .from("products")
    .select(PRODUCT_CARD_COLUMNS)
    .eq("listed", true)
    .order("created_at", { ascending: false })
    .limit(PAGE);
  if (category) query = query.eq("category", category);
  const { data, error } = await query;
  if (error) throw error;
  if (data.length === 0)
    return (
      <p className="rounded-3xl bg-card p-6 text-muted-foreground shadow-card">
        {category ? `Nothing for sale in ${categoryLabel(category)} yet.` : "Nothing for sale yet."}
      </p>
    );
  return <ProductGrid products={data as Product[]} />;
}

async function Tiles({ searchParams }: { searchParams: Search }) {
  const { category } = await searchParams;
  return <CategoryChips large feed base="/shop" withAll active={isCategory(category) ? category : undefined} />;
}

async function SellLink() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims.sub;
  if (!uid) return null;
  const { data: me } = await supabase.from("profiles").select("role").eq("id", uid).maybeSingle();
  if (me?.role !== "artist") return null;
  return (
    <Link
      href="/shop/new"
      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-primary pl-3 pr-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
    >
      <Plus className="size-5" />
      List a product
    </Link>
  );
}

export default function Page({ searchParams }: { searchParams: Search }) {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-8 p-4 pb-16">
      <header className="flex flex-col gap-3 pt-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex max-w-2xl flex-col gap-2">
          <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">Shop ready-made work</h1>
        </div>
        <Suspense fallback={null}>
          <SellLink />
        </Suspense>
      </header>
      <Suspense fallback={<CategoryChips large feed base="/shop" withAll />}>
        <Tiles searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<TileGridSkeleton count={8} />}>
        <Products searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
