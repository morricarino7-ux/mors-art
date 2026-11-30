-- MORS ART database setup
-- 1) Replace morricarino7@gmail.com with the exact Google email that will administer the site.
-- 2) Run this entire script in Supabase > SQL Editor.
-- 3) Create a public Storage bucket named portfolio-images (instructions in README).

create extension if not exists pgcrypto;

create table if not exists public.artworks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text default 'Painting',
  year text,
  dimensions text,
  medium text,
  image_path text,
  image_alt text,
  description text,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  date_label text,
  body text,
  image_path text,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.awards (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  organization text,
  year text,
  recognition text,
  description text,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.site_profile (
  id integer primary key check (id = 1),
  artist_name text,
  hero_intro text,
  bio text,
  updated_at timestamptz not null default now()
);

insert into public.site_profile (id, artist_name, hero_intro, bio)
values (1, 'MORS ART.', 'An exploration of ideas, stories, and the human experience through art.', 'I create works that explore the relationship between people, society, and the ideas that shape our everyday lives. Through symbolism and visual storytelling, each work becomes an invitation to look closer and think deeper.')
on conflict (id) do nothing;

create table if not exists public.inquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  subject text,
  message text not null,
  created_at timestamptz not null default now()
);

alter table public.artworks enable row level security;
alter table public.stories enable row level security;
alter table public.awards enable row level security;
alter table public.site_profile enable row level security;
alter table public.inquiries enable row level security;

-- Public visitors can read only published content.
drop policy if exists "Public reads published artworks" on public.artworks;
create policy "Public reads published artworks" on public.artworks for select using (published = true);
drop policy if exists "Admin manages artworks" on public.artworks;
create policy "Admin manages artworks" on public.artworks for all to authenticated
using ((auth.jwt() ->> 'email') = 'morricarino7@gmail.com')
with check ((auth.jwt() ->> 'email') = 'morricarino7@gmail.com');

drop policy if exists "Public reads published stories" on public.stories;
create policy "Public reads published stories" on public.stories for select using (published = true);
drop policy if exists "Admin manages stories" on public.stories;
create policy "Admin manages stories" on public.stories for all to authenticated
using ((auth.jwt() ->> 'email') = 'morricarino7@gmail.com')
with check ((auth.jwt() ->> 'email') = 'morricarino7@gmail.com');

drop policy if exists "Public reads published awards" on public.awards;
create policy "Public reads published awards" on public.awards for select using (published = true);
drop policy if exists "Admin manages awards" on public.awards;
create policy "Admin manages awards" on public.awards for all to authenticated
using ((auth.jwt() ->> 'email') = 'morricarino7@gmail.com')
with check ((auth.jwt() ->> 'email') = 'morricarino7@gmail.com');

drop policy if exists "Public reads profile" on public.site_profile;
create policy "Public reads profile" on public.site_profile for select using (true);
drop policy if exists "Admin manages profile" on public.site_profile;
create policy "Admin manages profile" on public.site_profile for all to authenticated
using ((auth.jwt() ->> 'email') = 'morricarino7@gmail.com')
with check ((auth.jwt() ->> 'email') = 'morricarino7@gmail.com');

-- Anyone can send an inquiry; only the admin can read/delete inquiries.
drop policy if exists "Visitors submit inquiries" on public.inquiries;
create policy "Visitors submit inquiries" on public.inquiries for insert with check (
  length(trim(name)) between 1 and 100 and
  length(trim(email)) between 3 and 200 and
  length(trim(message)) between 1 and 4000
);
drop policy if exists "Admin reads inquiries" on public.inquiries;
create policy "Admin reads inquiries" on public.inquiries for select to authenticated
using ((auth.jwt() ->> 'email') = 'morricarino7@gmail.com');
drop policy if exists "Admin deletes inquiries" on public.inquiries;
create policy "Admin deletes inquiries" on public.inquiries for delete to authenticated
using ((auth.jwt() ->> 'email') = 'morricarino7@gmail.com');

-- Storage policies for the public portfolio-images bucket.
-- Create the bucket manually as PUBLIC in Storage first.
drop policy if exists "Public views portfolio images" on storage.objects;
create policy "Public views portfolio images" on storage.objects for select
using (bucket_id = 'portfolio-images');
drop policy if exists "Admin uploads portfolio images" on storage.objects;
create policy "Admin uploads portfolio images" on storage.objects for insert to authenticated
with check (bucket_id = 'portfolio-images' and (auth.jwt() ->> 'email') = 'morricarino7@gmail.com');
drop policy if exists "Admin updates portfolio images" on storage.objects;
create policy "Admin updates portfolio images" on storage.objects for update to authenticated
using (bucket_id = 'portfolio-images' and (auth.jwt() ->> 'email') = 'morricarino7@gmail.com')
with check (bucket_id = 'portfolio-images' and (auth.jwt() ->> 'email') = 'morricarino7@gmail.com');
drop policy if exists "Admin deletes portfolio images" on storage.objects;
create policy "Admin deletes portfolio images" on storage.objects for delete to authenticated
using (bucket_id = 'portfolio-images' and (auth.jwt() ->> 'email') = 'morricarino7@gmail.com');
