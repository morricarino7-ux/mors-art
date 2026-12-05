-- MORS ART — BEHIND THE CANVAS PHOTO GALLERY
-- Run once in Supabase > SQL Editor after deploying the website changes.
-- Photos are stored in the existing public portfolio-images bucket.
-- Each row belongs to one artwork and is displayed only on that artwork's page.

create table if not exists public.behind_canvas_images (
  id uuid primary key default gen_random_uuid(),
  artwork_id uuid not null references public.artworks(id) on delete cascade,
  image_path text not null,
  caption text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists behind_canvas_images_artwork_sort_idx
  on public.behind_canvas_images (artwork_id, sort_order);

alter table public.behind_canvas_images enable row level security;

drop policy if exists "Public can view Behind the Canvas photos" on public.behind_canvas_images;
create policy "Public can view Behind the Canvas photos"
  on public.behind_canvas_images for select
  to anon, authenticated
  using (true);

drop policy if exists "Admin manages Behind the Canvas photos" on public.behind_canvas_images;
create policy "Admin manages Behind the Canvas photos"
  on public.behind_canvas_images for all
  to authenticated
  using ((auth.jwt() ->> 'email') = 'morricarino7@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'morricarino7@gmail.com');
