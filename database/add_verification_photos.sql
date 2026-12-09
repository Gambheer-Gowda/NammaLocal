-- Add mandatory store verification photo columns to public.businesses
alter table public.businesses
  add column if not exists geo_tag_photo_url text,
  add column if not exists license_photo_url text;
