SET local check_function_bodies = off;

CREATE TABLE "public"."orders" (
  "id"         uuid    NOT NULL DEFAULT gen_random_uuid(),
  "product_id" uuid    NOT NULL,
  "artist_id"  uuid    NOT NULL,
  "price"      integer NOT NULL,
  "currency"   text    NOT NULL,
  CONSTRAINT "orders_currency_check" CHECK ((currency = ANY (ARRAY['USD'::text, 'KHR'::text]))),
  CONSTRAINT "orders_pkey" PRIMARY KEY (id),
  CONSTRAINT "orders_price_check" CHECK ((price >= 0)),
  "buyer_id"   uuid    NOT NULL DEFAULT auth.uid(),
  CONSTRAINT "orders_check" CHECK ((buyer_id <> artist_id))
);

ALTER TABLE "public"."orders"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."orders" FROM "anon";

CREATE TABLE "public"."products" (
  "id"          uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "title"       text                     NOT NULL,
  "description" text                     NOT NULL DEFAULT ''::text,
  "category"    public.art_category      NOT NULL,
  "price"       integer                  NOT NULL,
  "currency"    text                     NOT NULL DEFAULT 'USD'::text,
  "image_path"  text                     NOT NULL,
  "image_count" smallint                 NOT NULL DEFAULT 1,
  "file_path"   text                     NOT NULL,
  "file_name"   text                     NOT NULL,
  "file_size"   bigint                   NOT NULL,
  "stock"       integer,
  "sold_count"  integer                  NOT NULL DEFAULT 0,
  "listed"      boolean                  NOT NULL DEFAULT true,
  "created_at"  timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "products_currency_check" CHECK ((currency = ANY (ARRAY['USD'::text, 'KHR'::text]))),
  CONSTRAINT "products_description_check" CHECK ((char_length(description) <= 2000)),
  CONSTRAINT "products_file_name_check" CHECK (((char_length(file_name) >= 1) AND (char_length(file_name) <= 255))),
  CONSTRAINT "products_file_size_check" CHECK ((file_size > 0)),
  CONSTRAINT "products_image_count_check" CHECK (((image_count >= 1) AND (image_count <= 10))),
  CONSTRAINT "products_pkey" PRIMARY KEY (id),
  CONSTRAINT "products_price_check" CHECK ((price >= 0)),
  CONSTRAINT "products_sold_count_check" CHECK ((sold_count >= 0)),
  CONSTRAINT "products_stock_check" CHECK ((stock >= 0)),
  CONSTRAINT "products_title_check" CHECK (((char_length(title) >= 1) AND (char_length(title) <= 100))),
  "artist_id"   uuid                     NOT NULL DEFAULT auth.uid(),
  CONSTRAINT "products_check1" CHECK ((file_path ~ (((('^'::text || (artist_id)::text) || '/'::text) || (id)::text) || '/[^/]+$'::text))),
  CONSTRAINT "products_check" CHECK ((image_path = (((artist_id)::text || '/products/'::text) || (id)::text)))
);

ALTER TABLE "public"."products"
  ENABLE ROW LEVEL SECURITY;

CREATE TYPE "public"."order_status" AS ENUM (
  'pending',
  'paid',
  'cancelled'
);

ALTER TABLE "public"."orders"
  ADD COLUMN "status" public.order_status NOT NULL DEFAULT 'pending'::public.order_status;

ALTER TABLE "public"."orders"
  ADD COLUMN "created_at" timestamp WITH time zone NOT NULL DEFAULT now();

ALTER TABLE "public"."orders"
  ADD COLUMN "updated_at" timestamp WITH time zone NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION private.check_order_transition()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.fill_order()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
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
$function$;

ALTER TABLE "public"."orders"
  ADD CONSTRAINT "orders_artist_id_fkey" FOREIGN KEY (artist_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE "public"."orders"
  ADD CONSTRAINT "orders_product_id_fkey" FOREIGN KEY (product_id) REFERENCES public.products(id);

CREATE INDEX orders_artist_id_idx ON public.orders USING btree (artist_id);

CREATE INDEX orders_product_id_idx ON public.orders USING btree (product_id);

CREATE INDEX products_created_at_idx ON public.products USING btree (created_at DESC)
  WHERE listed;

CREATE TRIGGER on_order_created
  BEFORE INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION private.fill_order();

CREATE TRIGGER on_order_updated
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION private.check_order_transition();

CREATE POLICY "products: select listed" ON "public"."products"
  FOR SELECT
  TO "anon"
  USING (listed);

CREATE POLICY "shop-files: delete own" ON "storage"."objects"
  FOR DELETE
  TO "authenticated"
  USING (((bucket_id = 'shop-files'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));

CREATE POLICY "shop-files: insert own" ON "storage"."objects"
  FOR INSERT
  TO "authenticated"
  WITH CHECK (((bucket_id = 'shop-files'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));

REVOKE ALL ON FUNCTION "private"."check_order_transition"() FROM PUBLIC;

REVOKE ALL ON FUNCTION "private"."fill_order"() FROM PUBLIC;

REVOKE ALL ON TABLE "public"."orders" FROM "authenticated";

REVOKE ALL ("product_id") ON TABLE "public"."orders" FROM "authenticated";

GRANT INSERT ("product_id") ON TABLE "public"."orders" TO "authenticated";

REVOKE ALL ("status") ON TABLE "public"."orders" FROM "authenticated";

GRANT UPDATE ("status") ON TABLE "public"."orders" TO "authenticated";

GRANT SELECT ON TABLE "public"."orders" TO "authenticated";




REVOKE ALL ON TABLE "public"."products" FROM "anon";

GRANT SELECT ON TABLE "public"."products" TO "anon";

REVOKE ALL ON TABLE "public"."products" FROM "authenticated";

REVOKE ALL ("category") ON TABLE "public"."products" FROM "authenticated";

GRANT INSERT ("category"), UPDATE ("category") ON TABLE "public"."products" TO "authenticated";

REVOKE ALL ("currency") ON TABLE "public"."products" FROM "authenticated";

GRANT INSERT ("currency"), UPDATE ("currency") ON TABLE "public"."products" TO "authenticated";

REVOKE ALL ("description") ON TABLE "public"."products" FROM "authenticated";

GRANT INSERT ("description"), UPDATE ("description") ON TABLE "public"."products" TO "authenticated";

REVOKE ALL ("file_name") ON TABLE "public"."products" FROM "authenticated";

GRANT INSERT ("file_name") ON TABLE "public"."products" TO "authenticated";

REVOKE ALL ("file_path") ON TABLE "public"."products" FROM "authenticated";

GRANT INSERT ("file_path") ON TABLE "public"."products" TO "authenticated";

REVOKE ALL ("file_size") ON TABLE "public"."products" FROM "authenticated";

GRANT INSERT ("file_size") ON TABLE "public"."products" TO "authenticated";

REVOKE ALL ("id") ON TABLE "public"."products" FROM "authenticated";

GRANT INSERT ("id") ON TABLE "public"."products" TO "authenticated";

REVOKE ALL ("image_count") ON TABLE "public"."products" FROM "authenticated";

GRANT INSERT ("image_count") ON TABLE "public"."products" TO "authenticated";

REVOKE ALL ("image_path") ON TABLE "public"."products" FROM "authenticated";

GRANT INSERT ("image_path") ON TABLE "public"."products" TO "authenticated";

REVOKE ALL ("listed") ON TABLE "public"."products" FROM "authenticated";

GRANT INSERT ("listed"), UPDATE ("listed") ON TABLE "public"."products" TO "authenticated";

REVOKE ALL ("price") ON TABLE "public"."products" FROM "authenticated";

GRANT INSERT ("price"), UPDATE ("price") ON TABLE "public"."products" TO "authenticated";

REVOKE ALL ("stock") ON TABLE "public"."products" FROM "authenticated";

GRANT INSERT ("stock"), UPDATE ("stock") ON TABLE "public"."products" TO "authenticated";

REVOKE ALL ("title") ON TABLE "public"."products" FROM "authenticated";

GRANT INSERT ("title"), UPDATE ("title") ON TABLE "public"."products" TO "authenticated";

GRANT DELETE, SELECT ON TABLE "public"."products" TO "authenticated";




ALTER TABLE "public"."orders"
  ADD CONSTRAINT "orders_buyer_id_fkey" FOREIGN KEY (buyer_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

CREATE INDEX orders_buyer_id_idx ON public.orders USING btree (buyer_id);

CREATE UNIQUE INDEX orders_one_pending_idx ON public.orders USING btree (buyer_id, product_id)
  WHERE (status = 'pending'::public.order_status);

CREATE POLICY "orders: insert own" ON "public"."orders"
  FOR INSERT
  TO "authenticated"
  WITH CHECK (((( SELECT auth.uid() AS uid) = buyer_id) AND (status = 'pending'::public.order_status) AND (NOT private.is_blocked(buyer_id, artist_id))));

CREATE POLICY "orders: select participant" ON "public"."orders"
  FOR SELECT
  TO "authenticated"
  USING (((( SELECT auth.uid() AS uid) = buyer_id) OR (( SELECT auth.uid() AS uid) = artist_id)));

CREATE POLICY "orders: update participant" ON "public"."orders"
  FOR UPDATE
  TO "authenticated"
  USING (((( SELECT auth.uid() AS uid) = buyer_id) OR (( SELECT auth.uid() AS uid) = artist_id)))
  WITH CHECK (((( SELECT auth.uid() AS uid) = buyer_id) OR (( SELECT auth.uid() AS uid) = artist_id)));

CREATE POLICY "shop-files: select own or paid" ON "storage"."objects"
  FOR SELECT
  TO "authenticated"
  USING (((bucket_id = 'shop-files'::text) AND (((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text) OR (EXISTS ( SELECT 1
   FROM public.orders o
  WHERE (((o.product_id)::text = (storage.foldername(objects.name))[2]) AND (o.buyer_id = ( SELECT auth.uid() AS uid)) AND (o.status = 'paid'::public.order_status)))))));

ALTER TABLE "public"."products"
  ADD CONSTRAINT "products_artist_id_fkey" FOREIGN KEY (artist_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

CREATE INDEX products_artist_id_idx ON public.products USING btree (artist_id);

CREATE POLICY "products: delete own" ON "public"."products"
  FOR DELETE
  TO "authenticated"
  USING ((( SELECT auth.uid() AS uid) = artist_id));

CREATE POLICY "products: insert own artist" ON "public"."products"
  FOR INSERT
  TO "authenticated"
  WITH CHECK (((( SELECT auth.uid() AS uid) = artist_id) AND private.is_artist(artist_id)));

CREATE POLICY "products: select listed, own or ordered" ON "public"."products"
  FOR SELECT
  TO "authenticated"
  USING ((listed OR (( SELECT auth.uid() AS uid) = artist_id) OR (EXISTS ( SELECT 1
   FROM public.orders o
  WHERE ((o.product_id = products.id) AND (o.buyer_id = ( SELECT auth.uid() AS uid)))))));

CREATE POLICY "products: update own" ON "public"."products"
  FOR UPDATE
  TO "authenticated"
  USING ((( SELECT auth.uid() AS uid) = artist_id))
  WITH CHECK ((( SELECT auth.uid() AS uid) = artist_id));

REVOKE ALL ("artist_id") ON TABLE "public"."products" FROM "authenticated";

GRANT INSERT ("artist_id") ON TABLE "public"."products" TO "authenticated";
