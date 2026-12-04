-- Apply only after every site that shares this bucket uses the server upload endpoint.
begin;
create policy server_only_member_bucket_insert on storage.objects as restrictive
for insert to anon, authenticated with check (bucket_id <> 'members');
create policy server_only_member_bucket_update on storage.objects as restrictive
for update to anon, authenticated using (bucket_id <> 'members') with check (bucket_id <> 'members');
create policy server_only_member_bucket_delete on storage.objects as restrictive
for delete to anon, authenticated using (bucket_id <> 'members');
commit;
