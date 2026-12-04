-- MORS ART: Behind the Canvas visibility setting
-- Run once in Supabase SQL Editor.
ALTER TABLE public.site_profile
ADD COLUMN IF NOT EXISTS show_behind_canvas boolean NOT NULL DEFAULT true;
