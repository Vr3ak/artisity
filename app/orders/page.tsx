import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { formatPrice, profileImageUrl } from "@/lib/utils";
import { RequestStatus } from "@/components/request-status";
import { RequestListSkeleton } from "@/components/skeletons";

export const metadata: Metadata = { title: "Orders" };

type Order = {
  id: string;
  buyer_id: string;
  price: number;
  currency: string;
  status: string;
  created_at: string;
  product: { title: string; image_path: string } | null;
  buyer: { display_name: string | null } | null;
  artist: { display_name: string | null } | null;
};

function OrderList({ title, orders, other, empty }: { title: string; orders: Order[]; other: "buyer" | "artist"; empty: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
        {title}
        <span className="ml-1.5 align-middle text-sm font-semibold tabular-nums text-muted-foreground">{orders.length}</span>
      </h2>
      {orders.length === 0 ? (
        empty
      ) : (
        <ul className="flex flex-col gap-2">
          {orders.map((o) => (
            <li key={o.id}>
              <Link
                href={`/orders/${o.id}`}
                className="flex items-center gap-4 rounded-2xl bg-card py-3 pl-3 pr-5 shadow-card transition-[background-color,box-shadow,transform] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-raised motion-reduce:transition-none motion-reduce:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="size-14 shrink-0 overflow-hidden rounded-xl bg-secondary">
                  {o.product && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={profileImageUrl(o.product.image_path)} alt="" className="size-full object-cover" />
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate font-semibold">{o.product?.title ?? "Product"}</span>
                  <span className="truncate text-sm text-muted-foreground">
                    {other === "buyer" ? "To " : "From "}
                    {o[other]?.display_name ?? (other === "buyer" ? "Buyer" : "Artist")}
                    {" · "}
                    {formatPrice(o.price, o.price, o.currency)}
                    {" · "}
                    {new Date(o.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })}
                  </span>
                </span>
                <RequestStatus status={o.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function Orders() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;
  if (!user) redirect("/auth/login");

  const { data: orders, error } = await supabase
    .from("orders")
    .select(
      "id, buyer_id, price, currency, status, created_at, product:products(title, image_path), buyer:profiles!orders_buyer_id_fkey(display_name), artist:profiles!orders_artist_id_fkey(display_name)",
    )
    .order("updated_at", { ascending: false });
  if (error) throw error;

  const all = orders as unknown as Order[];
  const sales = all.filter((o) => o.buyer_id !== user.sub);
  const purchases = all.filter((o) => o.buyer_id === user.sub);

  return (
    <>
      {sales.length > 0 && <OrderList title="Sales" orders={sales} other="buyer" empty={null} />}
      <OrderList
        title="Purchases"
        orders={purchases}
        other="artist"
        empty={
          <div className="flex flex-col items-start gap-3 rounded-2xl bg-card p-5 shadow-card">
            <p className="text-muted-foreground">You haven&apos;t bought anything yet.</p>
            <Link href="/shop" className="inline-flex h-10 items-center rounded-full bg-foreground px-5 text-sm font-semibold text-background hover:bg-foreground/90">
              Browse the shop
            </Link>
          </div>
        }
      />
    </>
  );
}

export default function Page() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-6 md:py-10">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Orders</h1>
      <Suspense fallback={<RequestListSkeleton />}>
        <Orders />
      </Suspense>
    </main>
  );
}
