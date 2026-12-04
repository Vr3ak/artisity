"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CATEGORIES, type Category } from "@/lib/options";
import { cn } from "@/lib/utils";

// Tile artwork (400×200 center crops in public/services/, named by category).
// Unmapped tiles show the brand placeholder gradient.
const CATEGORY_IMAGES: Partial<Record<Category | "all", string>> = {
  illustration: "/services/illustration.jpg",
  branding_graphic: "/services/branding_graphic.jpg",
  model_3d_2d: "/services/model_3d_2d.jpg",
  video_animation: "/services/video_animation.jpg",
  game_asset: "/services/game_asset.jpg",
  emote: "/services/emote.jpg",
  scene_concept_art: "/services/scene_concept_art.jpg",
  ui_ux: "/services/ui_ux.jpg",
  fine_art: "/services/fine_art.jpg",
};

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

// Behance's creative-field tab: 44px tall, hugs its label, 6px radius, art under a 70% black scrim
// that turns accent on hover and when selected.
function Tile({ label, image, on }: { label: string; image?: string; on: boolean }) {
  return (
    <span className="relative flex h-11 items-center justify-center overflow-hidden rounded-md bg-gradient-to-br from-brand-brown to-brand-orange px-8">
      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
      )}
      <span
        aria-hidden
        className={cn(
          "absolute inset-0 transition-colors duration-150 motion-reduce:transition-none",
          on ? "bg-primary/90" : "bg-black/70 group-hover:bg-primary/90",
        )}
      />
      <span
        className={cn(
          "relative whitespace-nowrap text-sm font-semibold transition-colors duration-150 motion-reduce:transition-none",
          on ? "text-primary-foreground" : "text-white group-hover:text-primary-foreground",
        )}
      >
        {label}
      </span>
    </span>
  );
}

export function CategoryChips({
  active,
  withAll = false,
  bleed = "-mx-4 px-4",
  large = false,
  row = false,
  feed = false,
  base,
}: {
  active?: string;
  withAll?: boolean;
  bleed?: string;
  large?: boolean;
  row?: boolean;
  feed?: boolean;
  base?: string;
}) {
  const scroller = row || large;
  const nav = useRef<HTMLElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });
  const measure = () => {
    const el = nav.current;
    if (el) setEdge({ start: el.scrollLeft <= 1, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 });
  };
  useEffect(() => {
    const el = nav.current;
    const chip = el?.querySelector('[aria-current="page"]');
    if (!el || !chip) return;
    const box = el.getBoundingClientRect();
    const c = chip.getBoundingClientRect();
    el.scrollTo({ left: el.scrollLeft + c.left - box.left - (box.width - c.width) / 2 });
  }, [active]);
  useEffect(() => {
    if (!scroller || !nav.current) return;
    const observer = new ResizeObserver(measure);
    observer.observe(nav.current);
    return () => observer.disconnect();
  }, [scroller]);
  const page = (dir: 1 | -1) => nav.current?.scrollBy({ left: dir * nav.current.clientWidth * 0.8, behavior: "smooth" });

  const items = [
    ...(withAll ? [{ value: undefined, label: "All" }] : []),
    ...CATEGORIES.map((c) => ({ value: c.value, label: c.label })),
  ];
  const chips = (
    <nav
      ref={nav}
      aria-label="Categories"
      onScroll={scroller ? measure : undefined}
      className={cn(
        "flex overflow-x-auto py-1 [scrollbar-width:none]",
        large && "snap-x scroll-px-4",
        "gap-2",
        !scroller && "md:mx-0 md:flex-wrap md:px-0",
        bleed,
      )}
    >
      {items.map(({ value, label }) => {
        const on = withAll && active === value;
        return (
          <Link
            key={label}
            href={(base ?? (feed ? "/" : "/artists")) + (value ? `?category=${value}` : "")}
            scroll={!feed}
            aria-current={on ? "page" : undefined}
            className={cn(
              "group shrink-0",
              focusRing,
              large
                ? "snap-start rounded-md focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                : cn(
                    "flex h-9 items-center whitespace-nowrap rounded-full border px-4 text-sm font-medium transition-colors",
                    on ? "border-foreground bg-foreground text-background" : "border-border hover:bg-secondary",
                  ),
            )}
          >
            {large ? <Tile label={label} image={CATEGORY_IMAGES[value ?? "all"]} on={on} /> : label}
          </Link>
        );
      })}
    </nav>
  );
  if (!scroller) return chips;
  const arrow = "absolute inset-y-0 z-10 hidden items-center from-background from-60% to-transparent [@media(hover:hover)]:flex";
  const button = "flex size-9 items-center justify-center rounded-full bg-secondary text-secondary-foreground shadow-float transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  return (
    <div className="relative min-w-0">
      {chips}
      {!edge.start && (
        <div className={cn(arrow, "left-0 bg-gradient-to-r pr-8")}>
          <button type="button" aria-label="Scroll categories left" onClick={() => page(-1)} className={button}>
            <ChevronLeft className="size-5" />
          </button>
        </div>
      )}
      {!edge.end && (
        <div className={cn(arrow, "right-0 bg-gradient-to-l pl-8")}>
          <button type="button" aria-label="Scroll categories right" onClick={() => page(1)} className={button}>
            <ChevronRight className="size-5" />
          </button>
        </div>
      )}
    </div>
  );
}
