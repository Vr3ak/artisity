-- Shop: ready-made digital products. Images live in the public profile-images bucket
-- (<artist_id>/products/<id>, extras at -1 … -9); the download lives in the private
-- shop-files bucket (<artist_id>/<id>/<uuid>) and unlocks for buyers with a paid order.
create table public.products (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  description text not null default '' check (char_length(description) <= 2000),
  category public.art_category not null,
  price integer not null check (price >= 0),
  currency text not null default 'USD' check (currency in ('USD', 'KHR')),
  image_path text not null,
  image_count smallint not null default 1 check (image_count between 1 and 10),
  file_path text not null,
  file_name text not null check (char_length(file_name) between 1 and 255),
  file_size bigint not null check (file_size > 0),
  stock integer check (stock >= 0),
  sold_count integer not null default 0 check (sold_count >= 0),
  listed boolean not null default true,
  created_at timestamptz not null default now(),
  check (image_path = artist_id::text || '/products/' || id::text),
  check (file_path ~ ('^' || artist_id::text || '/' || id::text || '/[^/]+$'))
);

create index products_artist_id_idx on public.products (artist_id);
create index products_created_at_idx on public.products (created_at desc) where listed;

alter table public.products enable row level security;

-- Listed products are public; owners see their hidden ones; buyers keep seeing what they
-- ordered. Separate anon policy because anon has no grant on orders.
create policy "products: select listed" on public.products
  for select to anon
  using (listed);

create policy "products: select listed, own or ordered" on public.products
  for select to authenticated
  using (
    listed
    or (select auth.uid()) = artist_id
    or exists (
      select 1 from public.orders o
      where o.product_id = products.id and o.buyer_id = (select auth.uid())
    )
  );

create policy "products: insert own artist" on public.products
  for insert to authenticated
  with check ((select auth.uid()) = artist_id and private.is_artist(artist_id));

create policy "products: update own" on public.products
  for update to authenticated
  using ((select auth.uid()) = artist_id)
  with check ((select auth.uid()) = artist_id);

create policy "products: delete own" on public.products
  for delete to authenticated
  using ((select auth.uid()) = artist_id);

revoke all on public.products from anon, authenticated;
grant select on public.products to anon;
grant select, delete on public.products to authenticated;
grant insert (
  id, artist_id, title, description, category, price, currency,
  image_path, image_count, file_path, file_name, file_size, stock, listed
) on public.products to authenticated;
grant update (title, description, category, price, currency, stock, listed) on public.products to authenticated;
