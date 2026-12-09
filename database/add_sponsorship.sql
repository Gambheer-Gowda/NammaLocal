-- Add sponsorship columns to public.businesses
alter table public.businesses
  add column if not exists sponsored_until timestamptz,
  add column if not exists sponsorship_plan text check (sponsorship_plan in ('weekly', 'monthly'));
