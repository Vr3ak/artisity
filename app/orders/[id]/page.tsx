import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { formatBytes, formatPrice, profileHref, profileImageUrl } from "@/lib/utils";
import { loadChat } from "@/lib/chat";
import { findConversation } from "@/lib/conversations";
import { RequestStatus } from "@/components/request-status";
import { RealtimeChat } from "@/components/realtime-chat";
import { OrderActions } from "@/components/order-actions";
import { Loading } from "@/components/loading";

export const metadata: Metadata = { title: "Order" };

async function Order({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;
  if (!user) redirect("/auth/login");

  const { data: order, error } = await supabase
    .from("orders")
    .select(
      "id, buyer_id, artist_id, price, currency, status, created_at, product:products(id, title, image_path, file_path, file_name, file_size), buyer:profiles!orders_buyer_id_fkey(display_name), artist:profiles!orders_artist_id_fkey(display_name, username)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error && error.code !== "22P02") throw error;
  if (!order) notFound();

  const side = order.artist_id === user.sub ? "artist" : "buyer";
  const product = order.product as unknown as {
    id: string;
    title: string;
    image_path: string;
    file_path: string;
    file_name: string;
    file_size: number;
  } | null;
  const other = (side === "artist" ? order.buyer : order.artist) as unknown as { display_name: string | null; username?: string | null } | null;
  const otherName = other?.display_name ?? (side === "artist" ? "Buyer" : "Artist");
  const conversationId = await findConversation(supabase, order.buyer_id, order.artist_id);
  const chat = conversationId && (await loadChat(supabase, conversationId));

  return (
    <>
      <Link
        href="/orders"
        className="-ml-2 inline-flex w-fit items-center gap-1 rounded-full py-1 pl-1 pr-3 text-sm font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground"
      >
        <ChevronLeft className="size-4" />
        All orders
      </Link>

      <article className="flex flex-col gap-6 rounded-3xl bg-card p-6 shadow-card sm:p-8">
        <header className="flex gap-4">
          {product && (
            <Link href={`/shop/${product.id}`} className="size-20 shrink-0 overflow-hidden rounded-2xl bg-secondary sm:size-24">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={profileImageUrl(product.image_path)} alt="" className="size-full object-cover" />
            </Link>
          )}
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{product?.title ?? "Product"}</h1>
              <RequestStatus status={order.status} />
            </div>
            <p className="text-muted-foreground">
              <span className="font-semibold tabular-nums text-primary-ink">{formatPrice(order.price, order.price, order.currency)}</span>
              {" · "}
              {side === "artist" ? "Bought by " : "Sold by "}
              {side === "buyer" && other ? (
                <Link
                  href={profileHref({ id: order.artist_id, username: other.username })}
                  className="font-semibold text-foreground underline-offset-4 hover:underline"
                >
                  {otherName}
                </Link>
              ) : (
                <span className="font-semibold text-foreground">{otherName}</span>
              )}
              {" · "}
              {new Date(order.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })}
            </p>
            {product && (
              <p className="text-sm text-muted-foreground">
                {product.file_name} · {formatBytes(product.file_size)}
              </p>
            )}
          </div>
        </header>

        <OrderActions
          orderId={order.id}
          status={order.status}
          side={side}
          file={product ? { path: product.file_path, name: product.file_name } : null}
        />
      </article>

      {chat && conversationId && (
        <section aria-label={`Chat with ${otherName}`} className="flex h-[32rem] flex-col overflow-hidden rounded-3xl bg-card shadow-card">
          <RealtimeChat conversationId={conversationId} userId={user.sub} partnerName={otherName} messages={chat.messages} />
        </section>
      )}
    </>
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 md:py-10">
      <Suspense fallback={<Loading />}>
        <Order params={params} />
      </Suspense>
    </main>
  );
}
