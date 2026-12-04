import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { loginHref, postImagePaths, profileImageUrl } from "@/lib/utils";
import { ProductForm } from "@/components/product-form";
import { Loading } from "@/components/loading";

export const metadata: Metadata = { title: "Edit product" };

async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;
  if (!user) redirect(loginHref(`/shop/${id}/edit`));

  const [{ data: product, error }, { data: me }] = await Promise.all([
    supabase
      .from("products")
      .select("id, artist_id, title, description, category, price, currency, stock, image_path, image_count, file_name")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("profiles").select("categories").eq("id", user.sub).maybeSingle(),
  ]);
  if (error && error.code !== "22P02") throw error;
  if (!product || product.artist_id !== user.sub) notFound();

  return (
    <ProductForm
      userId={user.sub}
      services={(me?.categories as string[] | undefined) ?? []}
      product={{
        id: product.id,
        title: product.title,
        description: product.description,
        category: product.category,
        price: product.price,
        currency: product.currency,
        stock: product.stock,
        imageUrls: postImagePaths(product.image_path, product.image_count).map(profileImageUrl),
        fileName: product.file_name,
      }}
    />
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-6 md:py-10">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Edit product</h1>
      <Suspense fallback={<Loading />}>
        <EditProduct params={params} />
      </Suspense>
    </main>
  );
}
