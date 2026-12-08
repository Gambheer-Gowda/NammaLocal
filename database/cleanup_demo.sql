-- ============================================================================
-- Local Business Promotion & Market Analytics Portal
-- Safe Demo Data Cleanup Script
--
-- Scope:
--   - Identifies demo businesses via their explicit [DEMO:BIZ:*] marker.
--   - Deletes ONLY those demo businesses and ALL of their dependent records
--     (business_hours, products, offers, reviews, bills, bill_items,
--      credit_customers, credit_entries, expenses), including any data
--     subsequently added to those demo businesses.
--   - NEVER deletes owner/customer profiles, auth.users, categories, or real businesses.
--   - Safe to run multiple times.
-- ============================================================================

begin;

with demo_businesses as (
  select id
  from public.businesses
  where description like '[DEMO:BIZ:%'
)
-- 1. Remove demo bills belonging to demo businesses (cascades to bill_items)
delete from public.bills
where business_id in (select id from demo_businesses)
  and bill_number like 'DEMO-INV-%';

with demo_businesses as (
  select id
  from public.businesses
  where description like '[DEMO:BIZ:%'
)
-- 2. Remove demo credit customers belonging to demo businesses (cascades to credit_entries)
delete from public.credit_customers
where business_id in (select id from demo_businesses)
  and name like '%(Demo)';

with demo_businesses as (
  select id
  from public.businesses
  where description like '[DEMO:BIZ:%'
)
-- 3. Remove demo expenses belonging to demo businesses
delete from public.expenses
where business_id in (select id from demo_businesses)
  and description like '[DEMO]%';

-- 4. Remove demo businesses (cascades to business_hours, products, offers, reviews)
delete from public.businesses
where description like '[DEMO:BIZ:%';

commit;
