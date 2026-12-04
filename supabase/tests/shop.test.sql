begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

-- a = artist, c and d = clients
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'c@test.local'),
  ('00000000-0000-0000-0000-00000000000d', 'd@test.local');
update public.profiles set role = 'artist' where id = '00000000-0000-0000-0000-00000000000a';
update public.profiles set role = 'client' where id in ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000d');

-- The download, as the artist would upload it (storage writes go through the API, not SQL).
insert into storage.objects (bucket_id, name, owner_id)
values ('shop-files', '00000000-0000-0000-0000-00000000000a/00000000-0000-0000-0000-0000000000e1/pack', '00000000-0000-0000-0000-00000000000a');

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;

set local role authenticated;

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select lives_ok($$
  insert into public.products (id, title, category, price, currency, image_path, file_path, file_name, file_size, stock)
  values ('00000000-0000-0000-0000-0000000000e1', 'Cat emote pack', 'emote', 20, 'USD',
    '00000000-0000-0000-0000-00000000000a/products/00000000-0000-0000-0000-0000000000e1',
    '00000000-0000-0000-0000-00000000000a/00000000-0000-0000-0000-0000000000e1/pack', 'pack.zip', 1024, 1)
$$, 'artist lists a 1-of-a-kind product');
select lives_ok($$
  insert into public.products (id, title, category, price, image_path, file_path, file_name, file_size, listed)
  values ('00000000-0000-0000-0000-0000000000e2', 'Draft', 'emote', 5,
    '00000000-0000-0000-0000-00000000000a/products/00000000-0000-0000-0000-0000000000e2',
    '00000000-0000-0000-0000-00000000000a/00000000-0000-0000-0000-0000000000e2/x', 'x.zip', 1, false)
$$, 'artist lists a hidden product');
select throws_ok($$
  insert into public.products (id, title, category, price, image_path, file_path, file_name, file_size, sold_count)
  values ('00000000-0000-0000-0000-0000000000e3', 'Fake sales', 'emote', 5,
    '00000000-0000-0000-0000-00000000000a/products/00000000-0000-0000-0000-0000000000e3',
    '00000000-0000-0000-0000-00000000000a/00000000-0000-0000-0000-0000000000e3/x', 'x.zip', 1, 99)
$$, '42501', null, 'sold_count is not writable');
select throws_ok($$
  insert into public.orders (product_id) values ('00000000-0000-0000-0000-0000000000e1')
$$, '23514', null, 'artist cannot buy their own product');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select throws_ok($$
  insert into public.products (id, title, category, price, image_path, file_path, file_name, file_size)
  values ('00000000-0000-0000-0000-0000000000e4', 'Client item', 'emote', 5,
    '00000000-0000-0000-0000-00000000000c/products/00000000-0000-0000-0000-0000000000e4',
    '00000000-0000-0000-0000-00000000000c/00000000-0000-0000-0000-0000000000e4/x', 'x.zip', 1)
$$, '42501', null, 'clients cannot list products');
select throws_ok($$
  insert into public.orders (product_id) values ('00000000-0000-0000-0000-0000000000e2')
$$, '23514', null, 'hidden products cannot be ordered');
select lives_ok($$
  insert into public.orders (product_id) values ('00000000-0000-0000-0000-0000000000e1')
$$, 'client orders a product');
select is(
  (select (price, currency, artist_id)::text from public.orders where buyer_id = '00000000-0000-0000-0000-00000000000c'),
  '(20,USD,00000000-0000-0000-0000-00000000000a)', 'price and seller come from the product');
select throws_ok($$
  insert into public.orders (product_id) values ('00000000-0000-0000-0000-0000000000e1')
$$, '23505', null, 'one pending order per product');
select is((select count(*) from storage.objects where bucket_id = 'shop-files'), 0::bigint, 'download locked before payment');
select throws_ok($$
  update public.orders set status = 'paid' where buyer_id = '00000000-0000-0000-0000-00000000000c'
$$, '23514', null, 'buyer cannot mark their order paid');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select lives_ok($$
  insert into public.orders (product_id) values ('00000000-0000-0000-0000-0000000000e1')
$$, 'a second client orders the same item');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select lives_ok($$
  update public.orders set status = 'paid' where buyer_id = '00000000-0000-0000-0000-00000000000c'
$$, 'artist confirms payment');
select is(
  (select (stock, sold_count)::text from public.products where id = '00000000-0000-0000-0000-0000000000e1'),
  '(0,1)', 'payment takes the stock');
select throws_ok($$
  update public.orders set status = 'paid' where buyer_id = '00000000-0000-0000-0000-00000000000d'
$$, '23514', null, 'a sold-out item cannot be paid twice');
select throws_ok($$
  delete from public.products where id = '00000000-0000-0000-0000-0000000000e1'
$$, '23503', null, 'products with orders cannot be deleted');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is((select count(*) from storage.objects where bucket_id = 'shop-files'), 1::bigint, 'download unlocks after payment');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000d');
select throws_ok($$
  insert into public.orders (product_id) values ('00000000-0000-0000-0000-0000000000f0')
$$, '23514', null, 'unknown products cannot be ordered');

set local role anon;
select is((select count(*) from public.products), 1::bigint, 'anon sees only listed products');

select * from finish();
rollback;
