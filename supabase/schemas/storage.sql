create policy "profile-images: insert own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "profile-images: select own" on storage.objects
  for select to authenticated
  using (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "profile-images: update own" on storage.objects
  for update to authenticated
  using (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "profile-images: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "chat-attachments: insert participant" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'chat-attachments'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and (storage.foldername(name))[1] in (select id::text from public.conversations)
  );

create policy "chat-attachments: select participant" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'chat-attachments'
    and (storage.foldername(name))[1] in (select id::text from public.conversations)
  );

create policy "chat-attachments: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'chat-attachments' and (storage.foldername(name))[2] = (select auth.uid())::text);

create policy "shop-files: insert own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'shop-files' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- The seller, or a buyer whose order for this product (folder 2) is paid.
create policy "shop-files: select own or paid" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'shop-files'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1 from public.orders o
        where o.product_id::text = (storage.foldername(name))[2]
          and o.buyer_id = (select auth.uid())
          and o.status = 'paid'
      )
    )
  );

create policy "shop-files: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'shop-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
