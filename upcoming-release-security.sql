-- MORS ART — UPCOMING RELEASE IMAGE SECURITY MIGRATION
-- Run this once in Supabase > SQL Editor after the website code is deployed.
-- This creates a private bucket for original artwork files and adds the storage path column.

alter table public.artworks
  add column if not exists original_image_path text;

-- Create (or enforce) a PRIVATE bucket for full-resolution originals.
insert into storage.buckets (id, name, public)
values ('artwork-originals', 'artwork-originals', false)
on conflict (id) do update set public = false;

-- Only the authorized admin can view/download original artwork files.
drop policy if exists "Admin reads private artwork originals" on storage.objects;
create policy "Admin reads private artwork originals"
on storage.objects for select to authenticated
using (
  bucket_id = 'artwork-originals'
  and (auth.jwt() ->> 'email') = 'morricarino7@gmail.com'
);

drop policy if exists "Admin uploads private artwork originals" on storage.objects;
create policy "Admin uploads private artwork originals"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'artwork-originals'
  and (auth.jwt() ->> 'email') = 'morricarino7@gmail.com'
);

drop policy if exists "Admin updates private artwork originals" on storage.objects;
create policy "Admin updates private artwork originals"
on storage.objects for update to authenticated
using (
  bucket_id = 'artwork-originals'
  and (auth.jwt() ->> 'email') = 'morricarino7@gmail.com'
)
with check (
  bucket_id = 'artwork-originals'
  and (auth.jwt() ->> 'email') = 'morricarino7@gmail.com'
);

drop policy if exists "Admin deletes private artwork originals" on storage.objects;
create policy "Admin deletes private artwork originals"
on storage.objects for delete to authenticated
using (
  bucket_id = 'artwork-originals'
  and (auth.jwt() ->> 'email') = 'morricarino7@gmail.com'
);

-- IMPORTANT:
-- Existing images already stored in the public portfolio-images bucket remain public.
-- Re-open each existing Upcoming Release artwork in Admin and re-upload its main image
-- after running this migration. The new upload will create a private original plus a
-- blurred public preview. Do not delete old public files until the new preview is verified.