-- ============================================================================
-- Phase 3: Admin Approval/Rejection RPCs & Default Categories Seed
-- Run this in Supabase SQL Editor after schema.sql and grants.sql
-- ============================================================================

-- 1. Controlled Admin RPC: Approve a pending business
create or replace function public.approve_business(business_id uuid)
returns public.businesses
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business public.businesses;
begin
  if auth.uid() is null or not private.is_admin() then
    raise exception 'Only admins can approve businesses.';
  end if;

  update public.businesses
  set status = 'approved',
      rejection_reason = null
  where id = approve_business.business_id
  returning * into v_business;

  if not found then
    raise exception 'Business not found.';
  end if;

  return v_business;
end;
$$;

-- 2. Controlled Admin RPC: Reject a business with a mandatory reason
create or replace function public.reject_business(business_id uuid, reason text)
returns public.businesses
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := trim(coalesce(reason, ''));
  v_business public.businesses;
begin
  if auth.uid() is null or not private.is_admin() then
    raise exception 'Only admins can reject businesses.';
  end if;

  if v_reason = '' then
    raise exception 'Rejection reason is required.';
  end if;

  update public.businesses
  set status = 'rejected',
      rejection_reason = v_reason
  where id = reject_business.business_id
  returning * into v_business;

  if not found then
    raise exception 'Business not found.';
  end if;

  return v_business;
end;
$$;

revoke execute on function public.approve_business(uuid) from public, anon;
revoke execute on function public.reject_business(uuid, text) from public, anon;

grant execute on function public.approve_business(uuid) to authenticated;
grant execute on function public.reject_business(uuid, text) to authenticated;

-- 3. Seed default active categories (idempotent)
insert into public.categories (name, description, is_active)
values
  ('Grocery & Kirana', 'Daily essentials, grains, snacks, and household items', true),
  ('Bakery & Sweets', 'Fresh bread, cakes, pastries, and traditional sweets', true),
  ('Pharmacy & Medical', 'Medicines, health supplies, and wellness products', true),
  ('Hardware & Electrical', 'Tools, plumbing, electricals, and building supplies', true),
  ('Salon & Tailoring', 'Personal grooming, tailoring, and alteration services', true),
  ('Electronics & Mobile', 'Mobile accessories, repairs, and home electronics', true),
  ('Restaurant & Cafe', 'Meals, snacks, tea, coffee, and takeaway', true),
  ('Other Local Services', 'Other neighbourhood shops and services', true)
on conflict (name) do nothing;
