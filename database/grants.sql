-- ============================================================================
-- Local Business Promotion & Market Analytics Portal
-- Minimal Privileges (Least-Privilege GRANTs) for anon and authenticated
-- Matches PRD.md and RLS policies in database/schema.sql
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Schema Usage
-- ----------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant usage on schema private to authenticated;

-- ----------------------------------------------------------------------------
-- 2. Reset Any Existing Table Privileges for PUBLIC, anon, authenticated
-- ----------------------------------------------------------------------------
revoke all on all tables in schema public from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. Public-Readable Tables (anon + authenticated)
-- ----------------------------------------------------------------------------

-- categories: public reads active; admin manages via RLS
grant select on public.categories to anon;
grant select, insert, update, delete on public.categories to authenticated;

-- businesses: public reads approved; owner registers & edits own details (never status/owner_id/rejection_reason)
grant select on public.businesses to anon;
grant select, insert, delete on public.businesses to authenticated;
grant update (
  category_id,
  name,
  description,
  owner_name,
  phone,
  whatsapp_number,
  address,
  locality,
  latitude,
  longitude,
  image_url
) on public.businesses to authenticated;

-- business_hours: public reads approved business hours; owner manages own via RLS
grant select on public.business_hours to anon;
grant select, insert, update, delete on public.business_hours to authenticated;

-- products: public reads active products of approved businesses; owner manages own via RLS
grant select on public.products to anon;
grant select, insert, update, delete on public.products to authenticated;

-- offers: public reads current offers of approved businesses; owner manages own via RLS
grant select on public.offers to anon;
grant select, insert, update, delete on public.offers to authenticated;

-- reviews: public reads visible reviews of approved businesses; customers insert/edit own; admin hides via RLS
grant select on public.reviews to anon;
grant select, insert on public.reviews to authenticated;
grant update (reviewer_name, rating, comment, is_hidden) on public.reviews to authenticated;

-- ----------------------------------------------------------------------------
-- 4. Private / Authenticated-Only Tables (no anon access)
-- ----------------------------------------------------------------------------

-- profiles: user reads/updates own profile (never role); created by handle_new_user trigger
grant select on public.profiles to authenticated;
grant update (full_name, email, phone) on public.profiles to authenticated;

-- bills & bill_items: owner reads own; mutations only via create_bill() and cancel_bill() RPCs
grant select on public.bills to authenticated;
grant select on public.bill_items to authenticated;

-- credit_customers & credit_entries: private to business owner via RLS
grant select, insert, update, delete on public.credit_customers to authenticated;
grant select, insert, update, delete on public.credit_entries to authenticated;

-- expenses: private to business owner via RLS
grant select, insert, update, delete on public.expenses to authenticated;

-- ----------------------------------------------------------------------------
-- 5. Function Privileges
-- ----------------------------------------------------------------------------

-- Private RLS helper functions
revoke execute on function private.is_admin() from public, anon;
revoke execute on function private.is_owner_or_admin() from public, anon;
revoke execute on function private.owns_business(uuid) from public, anon;

grant execute on function private.is_admin() to authenticated;
grant execute on function private.is_owner_or_admin() to authenticated;
grant execute on function private.owns_business(uuid) to authenticated;

-- Application RPC functions
revoke execute on function public.resubmit_business(uuid) from public, anon;
revoke execute on function public.create_bill(uuid, jsonb, numeric, text, uuid) from public, anon;
revoke execute on function public.cancel_bill(uuid) from public, anon;

grant execute on function public.resubmit_business(uuid) to authenticated;
grant execute on function public.create_bill(uuid, jsonb, numeric, text, uuid) to authenticated;
grant execute on function public.cancel_bill(uuid) to authenticated;

-- Trigger functions should not be directly callable over RPC
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.prevent_profile_role_change() from public, anon, authenticated;
revoke execute on function public.protect_business_admin_fields() from public, anon, authenticated;
revoke execute on function public.protect_review_fields() from public, anon, authenticated;
