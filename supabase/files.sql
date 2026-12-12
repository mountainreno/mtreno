-- MTreno · Job files storage
-- Run this once in Supabase: SQL Editor → New query → paste → Run.
-- Creates a PRIVATE bucket "files" (max 50 MB per file). Only you, signed in, can upload, open or delete your files;
-- each file lives under your own user id, so nobody else (customers included) can list or read them.

insert into storage.buckets (id, name, public, file_size_limit)
values ('files', 'files', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;

drop policy if exists "files: own read"   on storage.objects;
drop policy if exists "files: own upload" on storage.objects;
drop policy if exists "files: own update" on storage.objects;
drop policy if exists "files: own delete" on storage.objects;

create policy "files: own read" on storage.objects for select to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "files: own upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "files: own update" on storage.objects for update to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "files: own delete" on storage.objects for delete to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = auth.uid()::text);
