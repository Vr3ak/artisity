"use client";

import { createClient } from "@/lib/supabase/client";
import { CATEGORIES, CURRENCIES } from "@/lib/options";
import { compressImage } from "@/lib/upload";
import { cn, formatBytes, postImagePaths } from "@/lib/utils";
import { FormError } from "@/components/auth-parts";
import { Field, SelectField, fieldClass, pillClass } from "@/components/flow";
import { IMAGE_TYPES, ImageTile } from "@/components/profile-fields";
import { FileArchive, ImagePlus, Loader2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

const MAX_IMAGES = 10;
const MAX_GIF_BYTES = 7 * 1024 * 1024;
const MAX_INPUT_BYTES = 50 * 1024 * 1024;
const MAX_FILE_BYTES = 50 * 1024 * 1024; // shop-files bucket limit

export type EditableProduct = {
  id: string;
  title: string;
  description: string;
  category: string;
  price: number;
  currency: string;
  stock: number | null;
  imageUrls: string[];
  fileName: string;
};

type StockMode = "unlimited" | "one" | "limited";
const stockMode = (stock: number | null | undefined): StockMode =>
  stock == null ? "unlimited" : stock === 1 ? "one" : "limited";

export function ProductForm({
  userId,
  services,
  product,
}: {
  userId: string;
  services: string[];
  product?: EditableProduct;
}) {
  const [images, setImages] = useState<File[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState(product?.title ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [category, setCategory] = useState(product?.category ?? services[0] ?? CATEGORIES[0].value);
  const [price, setPrice] = useState(product ? String(product.price) : "");
  const [currency, setCurrency] = useState<string>(product?.currency ?? CURRENCIES[0]);
  const [mode, setMode] = useState<StockMode>(stockMode(product?.stock));
  const [count, setCount] = useState(product?.stock != null && product.stock !== 1 ? String(product.stock) : "5");
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const busy = progress !== null;

  const addImages = (picked: FileList | null | undefined) => {
    const all = Array.from(picked ?? []);
    const ok = all.filter(
      (f) =>
        IMAGE_TYPES.split(",").includes(f.type) &&
        f.size <= (f.type === "image/gif" ? MAX_GIF_BYTES : MAX_INPUT_BYTES),
    );
    if (ok.length < all.length) setError("Skipped files that aren't PNG, JPEG, WebP or GIF, or are too big (GIFs up to 7 MB).");
    else if (ok.length > MAX_IMAGES - images.length) setError(`A product can have up to ${MAX_IMAGES} images.`);
    else setError(null);
    setImages((fs) => [...fs, ...ok].slice(0, MAX_IMAGES));
  };

  const pickFile = (picked: File | undefined) => {
    if (!picked) return;
    if (picked.size > MAX_FILE_BYTES) return setError(`The download can be up to ${formatBytes(MAX_FILE_BYTES)}. Zip several files together, or share a link in chat instead.`);
    setError(null);
    setFile(picked);
  };

  // Validates the shared fields; returns the row values or an error message.
  const fields = () => {
    const amount = Number(price);
    const stock = mode === "unlimited" ? null : mode === "one" ? 1 : Number(count);
    if (!title.trim()) return "Give your product a title.";
    if (price.trim() === "" || !Number.isInteger(amount) || amount < 0) return "Set a price in whole numbers.";
    if (stock !== null && (!Number.isInteger(stock) || stock < 0)) return "Set how many are left for sale, in whole numbers.";
    return { title: title.trim(), description: description.trim(), category, price: amount, currency, stock };
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const row = fields();
    if (typeof row === "string") return setError(row);
    const supabase = createClient();
    setError(null);

    if (product) {
      setProgress("Saving…");
      const { error } = await supabase.from("products").update(row).eq("id", product.id);
      if (error) {
        setProgress(null);
        return setError(error.message);
      }
      router.push(`/shop/${product.id}`);
      return router.refresh();
    }

    if (!images.length) return setError("Add at least one image of what you're selling.");
    if (!file) return setError("Add the file buyers will download.");

    const id = crypto.randomUUID();
    const imagePaths = postImagePaths(`${userId}/products/${id}`, images.length);
    const filePath = `${userId}/${id}/${crypto.randomUUID()}`;
    const pictures = supabase.storage.from("profile-images");
    const downloads = supabase.storage.from("shop-files");
    const cleanup = () => Promise.all([pictures.remove(imagePaths), downloads.remove([filePath])]);
    try {
      let done = 0;
      setProgress(`Uploading 0/${images.length + 1}…`);
      const tick = () => setProgress(`Uploading ${++done}/${images.length + 1}…`);
      const results = await Promise.all([
        ...images.map(async (img, i) => {
          const small = await compressImage(img);
          const res = await pictures.upload(imagePaths[i], small, { contentType: small.type });
          tick();
          return res;
        }),
        downloads.upload(filePath, file, { contentType: file.type || "application/octet-stream" }).then((res) => {
          tick();
          return res;
        }),
      ]);
      setProgress("Listing…");
      const uploadError = results.find((r) => r.error)?.error;
      const { error } = uploadError
        ? { error: uploadError }
        : await supabase.from("products").insert({
            id,
            ...row,
            image_path: imagePaths[0],
            image_count: images.length,
            file_path: filePath,
            file_name: file.name.slice(0, 255),
            file_size: file.size,
          });
      if (error) {
        await cleanup();
        throw error;
      }
      router.push(`/shop/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your product wasn't listed. Try again.");
      setProgress(null);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6 rounded-3xl bg-nav p-6 shadow-card sm:p-8">
      {product ? (
        <div className="flex flex-col gap-2">
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {product.imageUrls.map((url, i) => (
              <li key={url} className="aspect-square overflow-hidden rounded-xl bg-secondary">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt={`Image ${i + 1}`} className="size-full object-cover" />
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">
            Images and the download ({product.fileName}) can&apos;t be changed. To replace them, hide this product and list a new one.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <ul
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!busy) addImages(e.dataTransfer.files);
              }}
              className="grid grid-cols-3 gap-2 sm:grid-cols-4"
            >
              {images.map((f, i) => (
                <ImageTile
                  key={`${f.name}-${f.lastModified}-${i}`}
                  file={f}
                  onRemove={() => !busy && setImages((fs) => fs.filter((_, j) => j !== i))}
                />
              ))}
              {images.length < MAX_IMAGES && (
                <li className={images.length ? "" : "col-span-full"}>
                  <label
                    className={cn(
                      "flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl bg-secondary p-2 text-center text-sm font-semibold hover:bg-accent focus-within:ring-2 focus-within:ring-ring",
                      images.length ? "aspect-square" : "aspect-video gap-2 rounded-2xl text-base",
                    )}
                  >
                    <ImagePlus className={images.length ? "size-6" : "size-8"} />
                    {images.length ? "Add" : "Add preview images"}
                    {!images.length && (
                      <span className="text-sm font-normal text-muted-foreground">
                        Show buyers what they get. Up to {MAX_IMAGES} PNG, JPEG, WebP or GIF images
                      </span>
                    )}
                    <input
                      type="file"
                      multiple
                      accept={IMAGE_TYPES}
                      disabled={busy}
                      className="sr-only"
                      onChange={(e) => {
                        addImages(e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </li>
              )}
            </ul>
            {images.length > 0 && (
              <p className="text-sm text-muted-foreground">
                {images.length}/{MAX_IMAGES} images. The first one is the cover in the shop.
              </p>
            )}
          </div>

          <Field
            label="Download"
            hint={`What buyers receive once you confirm their payment. One file up to ${formatBytes(MAX_FILE_BYTES)}; zip several files together.`}
          >
            {(id) =>
              file ? (
                <div className="flex h-14 items-center gap-3 rounded-xl bg-secondary px-4">
                  <FileArchive className="size-5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{file.name}</span>
                  <span className="shrink-0 text-sm tabular-nums text-muted-foreground">{formatBytes(file.size)}</span>
                  <button
                    type="button"
                    onClick={() => setFile(null)}
                    disabled={busy}
                    aria-label={`Remove ${file.name}`}
                    className="-mr-2 flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-accent"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ) : (
                <label className="flex h-14 cursor-pointer items-center gap-3 rounded-xl bg-secondary px-4 font-semibold hover:bg-accent focus-within:ring-2 focus-within:ring-ring">
                  <FileArchive className="size-5 text-muted-foreground" />
                  Choose a file
                  <input
                    id={id}
                    type="file"
                    disabled={busy}
                    className="sr-only"
                    onChange={(e) => {
                      pickFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
              )
            }
          </Field>
        </>
      )}

      <Field label="Title">
        {(id) => <input id={id} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} className={fieldClass} />}
      </Field>

      <Field label="Category">
        {(id) => (
          <SelectField id={id} value={category} onChange={(e) => setCategory(e.target.value)}>
            {[true, false].map((offered) => {
              const group = CATEGORIES.filter((c) => services.includes(c.value) === offered);
              return (
                group.length > 0 && (
                  <optgroup key={String(offered)} label={offered ? "Your services" : "Other categories"}>
                    {group.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </optgroup>
                )
              );
            })}
          </SelectField>
        )}
      </Field>

      <Field label="Price">
        {(id) => (
          <div className="grid grid-cols-[1fr_6rem] gap-2">
            <input
              id={id}
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className={cn(fieldClass, "tabular-nums")}
            />
            <SelectField aria-label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)} className="px-3 pr-8">
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </SelectField>
          </div>
        )}
      </Field>

      <Field label="How many are for sale?" hint="Each confirmed payment takes one. The product shows Sold out at zero.">
        {(id) => (
          <div className="grid grid-cols-[1fr_6rem] gap-2">
            <SelectField id={id} value={mode} onChange={(e) => setMode(e.target.value as StockMode)}>
              <option value="unlimited">Unlimited</option>
              <option value="one">1 of a kind</option>
              <option value="limited">A limited number</option>
            </SelectField>
            {mode === "limited" && (
              <input
                type="number"
                inputMode="numeric"
                aria-label="Number for sale"
                min={1}
                step={1}
                value={count}
                onChange={(e) => setCount(e.target.value)}
                className={cn(fieldClass, "tabular-nums")}
              />
            )}
          </div>
        )}
      </Field>

      <Field label="Description">
        {(id) => (
          <textarea
            id={id}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
            rows={5}
            placeholder="What's included, file formats and sizes, and how buyers may use it"
            className={cn(fieldClass, "h-auto resize-none py-3")}
          />
        )}
      </Field>

      <FormError message={error} />
      <button type="submit" disabled={busy} className={cn(pillClass.final, "gap-2")}>
        {busy && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />}
        {progress ?? (product ? "Save changes" : "List product")}
      </button>
    </form>
  );
}
