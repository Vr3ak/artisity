create table public.posts (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  image_path text not null,
  image_count smallint not null default 1 check (image_count between 1 and 10),
  title text not null check (char_length(title) between 1 and 100),
  caption text not null default '' check (char_length(caption) <= 2000),
  category public.art_category,
  created_at timestamptz not null default now(),
  like_count integer not null default 0 check (like_count >= 0),
  check (
    image_path = artist_id::text || '/posts/' || id::text
    or image_path ~ ('^' || artist_id::text || '/portfolio/[0-9a-f-]{36}$')
  )
);

create index posts_artist_id_idx on public.posts (artist_id);
create index posts_created_at_idx on public.posts (created_at desc);

alter table public.posts enable row level security;

create policy "posts: select all" on public.posts
  for select to anon, authenticated
  using (true);

create policy "posts: insert own artist" on public.posts
  for insert to authenticated
  with check ((select auth.uid()) = artist_id and private.is_artist(artist_id));

create policy "posts: delete own" on public.posts
  for delete to authenticated
  using ((select auth.uid()) = artist_id);

create policy "posts: update own" on public.posts
  for update to authenticated
  using ((select auth.uid()) = artist_id)
  with check ((select auth.uid()) = artist_id);

revoke all on public.posts from anon, authenticated;
grant select on public.posts to anon;
grant select, delete on public.posts to authenticated;
grant insert (id, artist_id, image_path, image_count, title, caption, category, created_at) on public.posts to authenticated;
grant update (title, caption, category) on public.posts to authenticated;
