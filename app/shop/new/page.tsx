import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { loginHref } from "@/lib/utils";
import { ProductForm } from "@/components/product-form";
import { Loading } from "@/components/loading";

export const metadata: Metadata = { title: "New product" };

async function NewProduct() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;
  if (!user) redirect(loginHref("/shop/new"));

  const { data: profile, error } = await supabase.from("profiles").select("role, categories").eq("id", user.sub).maybeSingle();
  if (error) throw error;
  if (!profile) redirect("/auth/login");
  if (!profile.role) redirect("/onboarding");
  if (profile.role !== "artist") notFound();

  return <ProductForm userId={user.sub} services={profile.categories as string[]} />;
}

export default function Page() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-6 md:py-10">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">New product</h1>
        <p className="text-muted-foreground">Sell a digital piece you&apos;ve already made. Buyers download it once you confirm their payment.</p>
      </div>
      <Suspense fallback={<Loading />}>
        <NewProduct />
      </Suspense>
    </main>
  );
}
