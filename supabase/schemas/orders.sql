-- A buyer's order for a product. Payment happens off-platform (agreed in chat); the
-- artist confirms it by moving the order to paid, which unlocks the download.
create type public.order_status as enum ('pending', 'paid', 'cancelled');

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  -- No cascade: a product someone ordered can't be deleted (hide it instead).
  -- Account deletion still works because the artist_id cascade removes these rows first.
  product_id uuid not null references public.products (id),
  buyer_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  artist_id uuid not null references public.profiles (id) on delete cascade,
  price integer not null check (price >= 0),
  currency text not null check (currency in ('USD', 'KHR')),
  status public.order_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (buyer_id <> artist_id)
);

create index orders_product_id_idx on public.orders (product_id);
create index orders_buyer_id_idx on public.orders (buyer_id);
create index orders_artist_id_idx on public.orders (artist_id);
create unique index orders_one_pending_idx on public.orders (buyer_id, product_id) where status = 'pending';

alter table public.orders enable row level security;

create policy "orders: select participant" on public.orders
  for select to authenticated
  using ((select auth.uid()) in (buyer_id, artist_id));

-- artist_id/price/currency come from private.fill_order, which runs before this check.
create policy "orders: insert own" on public.orders
  for insert to authenticated
  with check (
    (select auth.uid()) = buyer_id
    and status = 'pending'
    and not private.is_blocked(buyer_id, artist_id)
  );

create policy "orders: update participant" on public.orders
  for update to authenticated
  using ((select auth.uid()) in (buyer_id, artist_id))
  with check ((select auth.uid()) in (buyer_id, artist_id));

revoke all on public.orders from anon, authenticated;
grant select on public.orders to authenticated;
grant insert (product_id) on public.orders to authenticated;
grant update (status) on public.orders to authenticated;

-- Copy the seller and price from the product so buyers can't set them, and refuse
-- hidden or sold-out products.
create function private.fill_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.products;
begin
  select * into p from public.products where id = new.product_id;
  if not found or not p.listed then
    raise exception 'This product is not for sale' using errcode = 'check_violation';
  end if;
  if p.stock = 0 then
    raise exception 'This product is sold out' using errcode = 'check_violation';
  end if;
  new.artist_id := p.artist_id;
  new.price := p.price;
  new.currency := p.currency;
  new.status := 'pending';
  return new;
end;
$$;

revoke execute on function private.fill_order() from public, anon;

create trigger on_order_created
  before insert on public.orders
  for each row execute function private.fill_order();

-- artist: pending>paid, pending>cancelled; buyer: pending>cancelled. Paying takes one
-- unit of stock (security definer: sold_count isn't writable by users).
create function private.check_order_transition()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  step text := old.status || '>' || new.status;
begin
  if new.status is distinct from old.status and not (
    (actor = old.artist_id and step in ('pending>paid', 'pending>cancelled'))
    or (actor = old.buyer_id and step = 'pending>cancelled')
  ) then
    raise exception 'Cannot change order from % to %', old.status, new.status
      using errcode = 'check_violation';
  end if;
  if step = 'pending>paid' then
    update public.products
      set stock = stock - 1, sold_count = sold_count + 1
      where id = old.product_id and (stock is null or stock > 0);
    if not found then
      raise exception 'This product is sold out' using errcode = 'check_violation';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function private.check_order_transition() from public, anon;

create trigger on_order_updated
  before update on public.orders
  for each row execute function private.check_order_transition();
