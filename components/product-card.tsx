import Link from "next/link";
import { cn, formatPrice, postImagePaths, profileImageUrl } from "@/lib/utils";
import { ImageCarousel } from "@/components/image-carousel";

export const PRODUCT_COLUMNS = "id, title, price, currency, image_path, image_count, stock, sold_count, listed";
// Explicit FK: orders links products and profiles too, so a bare profiles(...) is ambiguous.
export const PRODUCT_CARD_COLUMNS = `${PRODUCT_COLUMNS}, artist:profiles!products_artist_id_fkey(display_name)`;

export type Product = {
  id: string;
  title: string;
  price: number;
  currency: string;
  image_path: string;
  image_count: number;
  stock: number | null;
  sold_count: number;
  listed: boolean;
  artist?: unknown;
};

export function StockBadge({ product, className }: { product: Pick<Product, "stock" | "listed">; className?: string }) {
  const [label, tone] = !product.listed
    ? ["Hidden", "bg-nav/85 text-foreground"]
    : product.stock === 0
      ? ["Sold out", "bg-nav/85 text-foreground"]
      : product.stock === 1
        ? ["1 of a kind", "bg-primary text-primary-foreground"]
        : [null, ""];
  if (!label) return null;
  return (
    <span className={cn("inline-flex h-7 items-center rounded-full px-3 text-xs font-semibold shadow-float", tone, className)}>
      {label}
    </span>
  );
}

export function ProductGrid({ products, showArtist = true }: { products: Product[]; showArtist?: boolean }) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 xl:grid-cols-4">
      {products.map((p) => (
        <ProductCard key={p.id} product={p} showArtist={showArtist} />
      ))}
    </ul>
  );
}

function ProductCard({ product: p, showArtist }: { product: Product; showArtist: boolean }) {
  const artist = p.artist as { display_name: string | null } | null | undefined;
  return (
    <li className="group/card">
      <Link
        href={`/shop/${p.id}`}
        className="flex flex-col gap-2 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
      >
        <div className="relative aspect-square overflow-hidden rounded-2xl bg-muted shadow-card transition-shadow duration-200 ease-out group-hover/card:shadow-raised motion-reduce:transition-none">
          <ImageCarousel images={postImagePaths(p.image_path, p.image_count).map(profileImageUrl)} alt="" />
          <StockBadge product={p} className="absolute left-2 top-2 z-20" />
        </div>
        <div className="flex flex-col gap-0.5 px-1">
          <p className="line-clamp-2 break-words font-semibold md:line-clamp-1">{p.title}</p>
          {showArtist && artist?.display_name && (
            <p className="truncate text-sm text-muted-foreground">{artist.display_name}</p>
          )}
          <p className="text-sm tabular-nums">
            <span className="font-semibold text-primary-ink">{formatPrice(p.price, p.price, p.currency)}</span>
            {p.sold_count > 0 && <span className="text-muted-foreground"> · {p.sold_count} sold</span>}
          </p>
        </div>
      </Link>
    </li>
  );
}
