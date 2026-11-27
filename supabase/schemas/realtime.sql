create policy "realtime: read online presence" on realtime.messages
  for select to authenticated
  using ((select realtime.topic()) = 'online');

create policy "realtime: track online presence" on realtime.messages
  for insert to authenticated
  with check ((select realtime.topic()) = 'online' and extension = 'presence');
