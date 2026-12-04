import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Download, MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { categoryLabel } from "@/lib/options";
import { clip, formatBytes, formatPrice, loginHref, postImagePaths, profileHref, profileImageUrl } from "@/lib/utils";
import { Avatar } from "@/components/tab-bar";
import { BuyButton } from "@/components/buy-button";
import { Lightbox } from "@/components/lightbox";
import { Loading } from "@/components/loading";
import { MessageButton } from "@/components/message-button";
import { ProductOwnerActions } from "@/components/product-owner-actions";
import { StockBadge } from "@/components/product-card";
import { ShareButton } from "@/components/share-button";

type Artist = { id: string; username: string | null; display_name: string | null; avatar_url: string | null; commissions_open: boolean };

const pillClass = "inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors";
const circleClass =
  "flex size-11 shrink-0 items-center justify-center rounded-full bg-secondary transition-colors hover:bg-accent disabled:opacity-50";
const primary = `${pillClass} flex-1 bg-foreground text-background hover:bg-foreground/90`;

async function Product({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: product, error } = await supabase
    .from("products")
    .select(
      "id, title, description, category, price, currency, image_path, image_count, file_path, file_name, file_size, stock, sold_count, listed, created_at, artist:profiles!products_artist_id_fkey(id, username, display_name, avatar_url, commissions_open)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error && error.code !== "22P02") throw error;
  if (!product?.artist) notFound();

  const artist = product.artist as unknown as Artist;
  const name = artist.display_name ?? "Unnamed";
  const imagePaths = postImagePaths(product.image_path, product.image_count);
  const { data: claims } = await supabase.auth.getClaims();
  const viewerId = claims?.claims.sub;
  const isOwn = viewerId === artist.id;
  const { data: order } =
    viewerId && !isOwn
      ? await supabase
          .from("orders")
          .select("id, status")
          .eq("product_id", product.id)
          .eq("buyer_id", viewerId)
          .in("status", ["pending", "paid"])
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : { data: null };
  const forSale = product.listed && product.stock !== 0;
  const price = formatPrice(product.price, product.price, product.currency);
  const requestPath = `/requests/new?artist=${artist.id}&category=${product.category}`;

  const image = (i: number) => (
    <button
      key={imagePaths[i]}
      type="button"
      data-lightbox={i}
      aria-label={`View ${imagePaths.length > 1 ? `image ${i + 1}` : "image"} full screen`}
      className="block w-full cursor-zoom-in overflow-hidden rounded-3xl bg-secondary shadow-card outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background md:col-start-1"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={profileImageUrl(imagePaths[i])}
        alt={imagePaths.length > 1 ? `${product.title}, image ${i + 1} of ${imagePaths.length}` : product.title}
        loading={i ? "lazy" : undefined}
        className="max-h-[80dvh] w-full object-contain"
      />
    </button>
  );

  return (
    <article className="grid gap-6 md:grid-cols-[3fr_2fr] md:gap-x-12 md:gap-y-3">
      <Lightbox images={imagePaths.map(profileImageUrl)} alt={product.title} />
      {image(0)}
      {imagePaths.length > 1 && (
        <div className="flex flex-col gap-3 max-md:order-last md:col-start-1 md:row-start-2">
          {imagePaths.slice(1).map((_, i) => image(i + 1))}
        </div>
      )}

      <div className="flex flex-col gap-5 md:sticky md:top-20 md:col-start-2 md:row-span-2 md:row-start-1 md:self-start">
        <Link href={profileHref(artist)} className="flex w-fit items-center gap-3 rounded-full py-1 pl-1 pr-4 hover:bg-secondary">
          <span className="flex size-10 items-center justify-center overflow-hidden rounded-full bg-secondary">
            <Avatar url={artist.avatar_url} className="size-10" />
          </span>
          <span className="flex flex-col">
            <span className="font-semibold leading-tight">{name}</span>
            {artist.username && <span className="text-sm text-muted-foreground">@{artist.username}</span>}
          </span>
        </Link>

        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-bold leading-tight tracking-tight">{product.title}</h1>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="text-2xl font-bold tabular-nums text-primary-ink">{price}</span>
            <StockBadge product={product} className="shadow-none" />
          </p>
          <p className="text-sm text-muted-foreground">
            {categoryLabel(product.category)}
            {product.sold_count > 0 && <> · {product.sold_count} sold</>}
            {product.stock != null && product.stock > 1 && <> · {product.stock} left</>}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 max-md:fixed max-md:inset-x-0 max-md:bottom-[calc(4rem+env(safe-area-inset-bottom))] max-md:z-10 max-md:flex-nowrap max-md:border-t max-md:bg-nav max-md:px-4 max-md:py-3">
          {isOwn ? (
            <>
              <Link href={`/shop/${product.id}/edit`} className={primary}>
                Edit product
              </Link>
              <ProductOwnerActions
                productId={product.id}
                listed={product.listed}
                imagePaths={imagePaths}
                filePath={product.file_path}
                pillClass={`${pillClass} border border-input text-destructive hover:bg-secondary`}
                circleClass={circleClass}
              />
            </>
          ) : (
            <>
              {order ? (
                <Link href={`/orders/${order.id}`} className={primary}>
                  {order.status === "paid" ? "Go to your download" : "View your order"}
                </Link>
              ) : !forSale ? (
                <span aria-disabled className={`${pillClass} flex-1 cursor-not-allowed bg-secondary text-muted-foreground`}>
                  {product.listed ? "Sold out" : "Not for sale"}
                </span>
              ) : viewerId ? (
                <BuyButton productId={product.id} userId={viewerId} artistId={artist.id} label={`Buy for ${price}`} className={primary} />
              ) : (
                <Link href={loginHref(`/shop/${product.id}`)} className={primary}>
                  Buy for {price}
                </Link>
              )}
              {viewerId ? (
                <MessageButton userId={viewerId} artistId={artist.id} artistName={name} className={circleClass} />
              ) : (
                <Link href={loginHref(`/shop/${product.id}`)} aria-label={`Message ${name}`} title="Message" className={circleClass}>
                  <MessageCircle className="size-5" />
                </Link>
              )}
            </>
          )}
          <ShareButton title={product.title} path={`/shop/${product.id}`} className={circleClass} />
        </div>

        <div className="flex gap-3 rounded-2xl bg-card p-4 text-sm shadow-card">
          <Download aria-hidden className="mt-0.5 size-5 shrink-0 text-primary-ink" />
          <div className="flex min-w-0 flex-col gap-1">
            <p className="font-semibold">
              Digital download <span className="font-normal text-muted-foreground">· {formatBytes(product.file_size)}</span>
            </p>
            <p className="text-muted-foreground">
              Pay {name} as you agree in chat. Once they confirm your payment, the file unlocks on your order page.
            </p>
          </div>
        </div>

        {product.description && <p className="whitespace-pre-line leading-relaxed">{product.description}</p>}

        {!isOwn && artist.commissions_open && (
          <Link
            href={viewerId ? requestPath : loginHref(requestPath)}
            className="flex flex-col gap-0.5 rounded-2xl border border-input p-4 transition-colors hover:bg-secondary"
          >
            <span className="font-semibold">Want something made just for you?</span>
            <span className="text-sm text-muted-foreground">
              Request a custom commission from {name}.
            </span>
          </Link>
        )}
      </div>
    </article>
  );
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data: product } = await supabase
    .from("products")
    .select("title, description, image_path, artist:profiles!products_artist_id_fkey(display_name)")
    .eq("id", id)
    .maybeSingle();
  const artist = product?.artist as unknown as { display_name: string | null } | null;
  if (!product || !artist) return {};
  const title = `${product.title} by ${artist.display_name ?? "an artist"}`;
  const description = clip(product.description) ?? `A ready-made digital piece by ${artist.display_name ?? "a Cambodian artist"} on Artisity.`;
  const images = [profileImageUrl(product.image_path)];
  return {
    title,
    description,
    openGraph: { title, description, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-36 pt-6 md:px-6 md:pb-16 md:pt-10">
      <Suspense fallback={<Loading />}>
        <Product params={params} />
      </Suspense>
    </main>
  );
}
