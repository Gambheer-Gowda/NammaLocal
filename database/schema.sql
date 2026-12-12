-- ============================================================================
-- Local Business Promotion & Market Analytics Portal
-- Phase 1: Database Schema, Constraints, RLS, Triggers, Functions & Storage
-- Target: Supabase (PostgreSQL 15+)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Extensions & Private Schema
-- ----------------------------------------------------------------------------
create extension if not exists pgcrypto;

create schema if not exists private;
grant usage on schema private to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. Tables
-- ----------------------------------------------------------------------------

-- Profiles (mirrors auth.users; role restricted to customer/owner on signup)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text,
  phone text,
  role text not null default 'customer' check (role in ('customer', 'owner', 'admin')),
  created_at timestamptz not null default now()
);

-- Business categories (managed by admin)
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Businesses (registered by owners, approved/rejected by admin)
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  category_id uuid references public.categories (id) on delete set null,
  name text not null,
  description text,
  owner_name text not null,
  phone text not null,
  whatsapp_number text not null,
  address text not null,
  locality text not null,
  latitude numeric(9,6) check (latitude is null or (latitude between -90 and 90)),
  longitude numeric(9,6) check (longitude is null or (longitude between -180 and 180)),
  image_url text,
  geo_tag_photo_url text,
  license_photo_url text,
  sponsored_until timestamptz,
  sponsorship_plan text check (sponsorship_plan in ('weekly', 'monthly')),
  is_temporarily_closed boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  rejection_reason text,
  created_at timestamptz not null default now()
);

-- Business operating hours (day 0 = Sunday .. 6 = Saturday, Asia/Kolkata)
create table if not exists public.business_hours (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  day smallint not null check (day between 0 and 6),
  opens_at time,
  closes_at time,
  is_closed boolean not null default false,
  created_at timestamptz not null default now(),
  constraint business_hours_business_day_unique unique (business_id, day),
  constraint business_hours_times_check check (
    is_closed or (opens_at is not null and closes_at is not null)
  )
);

-- Products & services catalogue
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null,
  description text,
  category text,
  price numeric(10,2) not null check (price >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  stock_updated_at timestamptz default now(),
  image_url text,
  availability text not null default 'available',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.set_products_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
  before update on public.products
  for each row
  execute function public.set_products_updated_at();

-- Promotional offers
create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  title text not null,
  description text,
  starts_on date not null,
  ends_on date not null,
  created_at timestamptz not null default now(),
  constraint offers_date_range_check check (ends_on >= starts_on)
);

-- Bills (created/cancelled via RPC functions)
create table if not exists public.bills (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete restrict,
  bill_number text not null,
  subtotal numeric(10,2) not null check (subtotal >= 0),
  discount numeric(10,2) not null default 0 check (discount >= 0),
  total_amount numeric(10,2) not null constraint bills_total_amount_nonnegative_check check (total_amount >= 0),
  payment_type text not null check (payment_type in ('paid', 'udhaar')),
  status text not null default 'completed' check (status in ('completed', 'cancelled')),
  created_at timestamptz not null default now(),
  constraint bills_business_bill_number_unique unique (business_id, bill_number),
  constraint bills_discount_lte_subtotal_check check (discount <= subtotal),
  constraint bills_total_amount_equation_check check (total_amount = subtotal - discount)
);

-- Bill line items (snapshot of item name and unit price at billing time)
create table if not exists public.bill_items (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  item_name text not null,
  quantity numeric(10,2) not null check (quantity > 0),
  unit_price numeric(10,2) not null check (unit_price >= 0),
  line_total numeric(10,2) not null check (line_total >= 0),
  created_at timestamptz not null default now()
);

-- Udhaar credit customers
create table if not exists public.credit_customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null,
  phone text,
  created_at timestamptz not null default now()
);

-- Udhaar credit & payment ledger entries
create table if not exists public.credit_entries (
  id uuid primary key default gen_random_uuid(),
  credit_customer_id uuid not null references public.credit_customers (id) on delete cascade,
  bill_id uuid references public.bills (id) on delete set null,
  type text not null check (type in ('credit', 'payment')),
  amount numeric(10,2) not null check (amount > 0),
  created_at timestamptz not null default now()
);

-- Business expenses
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  title text not null,
  category text not null check (
    category in ('rent', 'electricity', 'stock', 'transport', 'maintenance', 'other')
  ),
  amount numeric(10,2) not null check (amount > 0),
  expense_date date not null default (timezone('Asia/Kolkata', now()))::date,
  description text,
  receipt_url text,
  created_at timestamptz not null default now()
);

-- Customer reviews (one per customer per business)
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid not null references public.profiles (id) on delete cascade,
  reviewer_name text not null,
  rating smallint not null check (rating between 1 and 5),
  comment text,
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  constraint reviews_business_customer_unique unique (business_id, customer_id)
);

-- ----------------------------------------------------------------------------
-- 3. Indexes (Foreign Keys, RLS Predicates & Common Queries)
-- ----------------------------------------------------------------------------
create index if not exists businesses_owner_id_idx on public.businesses (owner_id);
create index if not exists businesses_category_id_idx on public.businesses (category_id);
create index if not exists businesses_status_locality_idx on public.businesses (status, locality);

create index if not exists products_business_id_active_idx on public.products (business_id, is_active);

create index if not exists offers_business_id_dates_idx on public.offers (business_id, starts_on, ends_on);

create index if not exists bills_business_id_status_created_idx on public.bills (business_id, status, created_at desc);
create index if not exists bills_created_by_idx on public.bills (created_by);

create index if not exists bill_items_bill_id_idx on public.bill_items (bill_id);
create index if not exists bill_items_product_id_idx on public.bill_items (product_id);

create index if not exists credit_customers_business_id_idx on public.credit_customers (business_id);

create index if not exists credit_entries_customer_id_created_idx on public.credit_entries (credit_customer_id, created_at desc);
create index if not exists credit_entries_bill_id_idx on public.credit_entries (bill_id);

create index if not exists expenses_business_id_date_idx on public.expenses (business_id, expense_date desc);

create index if not exists reviews_business_id_visible_idx on public.reviews (business_id, is_hidden);
create index if not exists reviews_customer_id_idx on public.reviews (customer_id);

-- ----------------------------------------------------------------------------
-- 4. Private Security Helper Functions (for RLS)
-- ----------------------------------------------------------------------------
create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
  );
$$;

create or replace function private.is_owner_or_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role in ('owner', 'admin')
  );
$$;

create or replace function private.owns_business(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.businesses b
    where b.id = p_business_id
      and b.owner_id = (select auth.uid())
  );
$$;

revoke all on function private.is_admin() from public;
revoke all on function private.is_owner_or_admin() from public;
revoke all on function private.owns_business(uuid) from public;

grant execute on function private.is_admin() to authenticated;
grant execute on function private.is_owner_or_admin() to authenticated;
grant execute on function private.owns_business(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 5. Enable Row Level Security (Every Table)
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.businesses enable row level security;
alter table public.business_hours enable row level security;
alter table public.products enable row level security;
alter table public.offers enable row level security;
alter table public.bills enable row level security;
alter table public.bill_items enable row level security;
alter table public.credit_customers enable row level security;
alter table public.credit_entries enable row level security;
alter table public.expenses enable row level security;
alter table public.reviews enable row level security;

-- ----------------------------------------------------------------------------
-- 6. RLS Policies
-- ----------------------------------------------------------------------------

-- PROFILES
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "profiles_update_admin" on public.profiles;
create policy "profiles_update_admin"
  on public.profiles for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- CATEGORIES
drop policy if exists "categories_select_active_public" on public.categories;
create policy "categories_select_active_public"
  on public.categories for select
  to anon, authenticated
  using (is_active = true);

drop policy if exists "categories_select_admin" on public.categories;
create policy "categories_select_admin"
  on public.categories for select
  to authenticated
  using ((select private.is_admin()));

drop policy if exists "categories_insert_admin" on public.categories;
create policy "categories_insert_admin"
  on public.categories for insert
  to authenticated
  with check ((select private.is_admin()));

drop policy if exists "categories_update_admin" on public.categories;
create policy "categories_update_admin"
  on public.categories for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists "categories_delete_admin" on public.categories;
create policy "categories_delete_admin"
  on public.categories for delete
  to authenticated
  using ((select private.is_admin()));

-- BUSINESSES
drop policy if exists "businesses_select_approved_public" on public.businesses;
create policy "businesses_select_approved_public"
  on public.businesses for select
  to anon, authenticated
  using (status = 'approved');

drop policy if exists "businesses_select_own" on public.businesses;
create policy "businesses_select_own"
  on public.businesses for select
  to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "businesses_select_admin" on public.businesses;
create policy "businesses_select_admin"
  on public.businesses for select
  to authenticated
  using ((select private.is_admin()));

drop policy if exists "businesses_insert_owner" on public.businesses;
create policy "businesses_insert_owner"
  on public.businesses for insert
  to authenticated
  with check (
    owner_id = (select auth.uid())
    and status = 'pending'
    and rejection_reason is null
    and (select private.is_owner_or_admin())
  );

drop policy if exists "businesses_update_own" on public.businesses;
create policy "businesses_update_own"
  on public.businesses for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists "businesses_update_admin" on public.businesses;
create policy "businesses_update_admin"
  on public.businesses for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists "businesses_delete_admin" on public.businesses;
create policy "businesses_delete_admin"
  on public.businesses for delete
  to authenticated
  using ((select private.is_admin()));

-- BUSINESS_HOURS
drop policy if exists "business_hours_select_approved_public" on public.business_hours;
create policy "business_hours_select_approved_public"
  on public.business_hours for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.businesses b
      where b.id = business_id
        and b.status = 'approved'
    )
  );

drop policy if exists "business_hours_select_own_or_admin" on public.business_hours;
create policy "business_hours_select_own_or_admin"
  on public.business_hours for select
  to authenticated
  using ((select private.owns_business(business_id)) or (select private.is_admin()));

drop policy if exists "business_hours_insert_own" on public.business_hours;
create policy "business_hours_insert_own"
  on public.business_hours for insert
  to authenticated
  with check ((select private.owns_business(business_id)));

drop policy if exists "business_hours_update_own" on public.business_hours;
create policy "business_hours_update_own"
  on public.business_hours for update
  to authenticated
  using ((select private.owns_business(business_id)))
  with check ((select private.owns_business(business_id)));

drop policy if exists "business_hours_delete_own" on public.business_hours;
create policy "business_hours_delete_own"
  on public.business_hours for delete
  to authenticated
  using ((select private.owns_business(business_id)));

-- PRODUCTS
drop policy if exists "products_select_active_approved_public" on public.products;
create policy "products_select_active_approved_public"
  on public.products for select
  to anon, authenticated
  using (
    is_active = true
    and exists (
      select 1
      from public.businesses b
      where b.id = business_id
        and b.status = 'approved'
    )
  );

drop policy if exists "products_select_own_or_admin" on public.products;
create policy "products_select_own_or_admin"
  on public.products for select
  to authenticated
  using ((select private.owns_business(business_id)) or (select private.is_admin()));

drop policy if exists "products_insert_own" on public.products;
create policy "products_insert_own"
  on public.products for insert
  to authenticated
  with check ((select private.owns_business(business_id)));

drop policy if exists "products_update_own" on public.products;
create policy "products_update_own"
  on public.products for update
  to authenticated
  using ((select private.owns_business(business_id)))
  with check ((select private.owns_business(business_id)));

drop policy if exists "products_delete_own" on public.products;
create policy "products_delete_own"
  on public.products for delete
  to authenticated
  using ((select private.owns_business(business_id)));

-- OFFERS (expired & future offers hidden from public)
drop policy if exists "offers_select_current_approved_public" on public.offers;
create policy "offers_select_current_approved_public"
  on public.offers for select
  to anon, authenticated
  using (
    (timezone('Asia/Kolkata', now()))::date between starts_on and ends_on
    and exists (
      select 1
      from public.businesses b
      where b.id = business_id
        and b.status = 'approved'
    )
  );

drop policy if exists "offers_select_own_or_admin" on public.offers;
create policy "offers_select_own_or_admin"
  on public.offers for select
  to authenticated
  using ((select private.owns_business(business_id)) or (select private.is_admin()));

drop policy if exists "offers_insert_own" on public.offers;
create policy "offers_insert_own"
  on public.offers for insert
  to authenticated
  with check ((select private.owns_business(business_id)));

drop policy if exists "offers_update_own" on public.offers;
create policy "offers_update_own"
  on public.offers for update
  to authenticated
  using ((select private.owns_business(business_id)))
  with check ((select private.owns_business(business_id)));

drop policy if exists "offers_delete_own" on public.offers;
create policy "offers_delete_own"
  on public.offers for delete
  to authenticated
  using ((select private.owns_business(business_id)));

-- BILLS (private to the owner; created & cancelled via RPC functions)
drop policy if exists "bills_select_own" on public.bills;
create policy "bills_select_own"
  on public.bills for select
  to authenticated
  using ((select private.owns_business(business_id)));

-- BILL_ITEMS (private to the owner; created via create_bill RPC)
drop policy if exists "bill_items_select_own" on public.bill_items;
create policy "bill_items_select_own"
  on public.bill_items for select
  to authenticated
  using (
    exists (
      select 1
      from public.bills bl
      where bl.id = bill_id
        and (select private.owns_business(bl.business_id))
    )
  );

-- CREDIT_CUSTOMERS (private to the owner)
drop policy if exists "credit_customers_select_own" on public.credit_customers;
create policy "credit_customers_select_own"
  on public.credit_customers for select
  to authenticated
  using ((select private.owns_business(business_id)));

drop policy if exists "credit_customers_insert_own" on public.credit_customers;
create policy "credit_customers_insert_own"
  on public.credit_customers for insert
  to authenticated
  with check ((select private.owns_business(business_id)));

drop policy if exists "credit_customers_update_own" on public.credit_customers;
create policy "credit_customers_update_own"
  on public.credit_customers for update
  to authenticated
  using ((select private.owns_business(business_id)))
  with check ((select private.owns_business(business_id)));

drop policy if exists "credit_customers_delete_own" on public.credit_customers;
create policy "credit_customers_delete_own"
  on public.credit_customers for delete
  to authenticated
  using ((select private.owns_business(business_id)));

-- CREDIT_ENTRIES (private to the owner)
drop policy if exists "credit_entries_select_own" on public.credit_entries;
create policy "credit_entries_select_own"
  on public.credit_entries for select
  to authenticated
  using (
    exists (
      select 1
      from public.credit_customers cc
      where cc.id = credit_customer_id
        and (select private.owns_business(cc.business_id))
    )
  );

drop policy if exists "credit_entries_insert_own" on public.credit_entries;
create policy "credit_entries_insert_own"
  on public.credit_entries for insert
  to authenticated
  with check (
    bill_id is null
    and exists (
      select 1
      from public.credit_customers cc
      where cc.id = credit_customer_id
        and (select private.owns_business(cc.business_id))
    )
  );

drop policy if exists "credit_entries_update_own" on public.credit_entries;
create policy "credit_entries_update_own"
  on public.credit_entries for update
  to authenticated
  using (
    bill_id is null
    and exists (
      select 1
      from public.credit_customers cc
      where cc.id = credit_customer_id
        and (select private.owns_business(cc.business_id))
    )
  )
  with check (
    bill_id is null
    and exists (
      select 1
      from public.credit_customers cc
      where cc.id = credit_customer_id
        and (select private.owns_business(cc.business_id))
    )
  );

drop policy if exists "credit_entries_delete_own" on public.credit_entries;
create policy "credit_entries_delete_own"
  on public.credit_entries for delete
  to authenticated
  using (
    bill_id is null
    and exists (
      select 1
      from public.credit_customers cc
      where cc.id = credit_customer_id
        and (select private.owns_business(cc.business_id))
    )
  );

-- EXPENSES (private to the owner)
drop policy if exists "expenses_select_own" on public.expenses;
create policy "expenses_select_own"
  on public.expenses for select
  to authenticated
  using ((select private.owns_business(business_id)));

drop policy if exists "expenses_insert_own" on public.expenses;
create policy "expenses_insert_own"
  on public.expenses for insert
  to authenticated
  with check ((select private.owns_business(business_id)));

drop policy if exists "expenses_update_own" on public.expenses;
create policy "expenses_update_own"
  on public.expenses for update
  to authenticated
  using ((select private.owns_business(business_id)))
  with check ((select private.owns_business(business_id)));

drop policy if exists "expenses_delete_own" on public.expenses;
create policy "expenses_delete_own"
  on public.expenses for delete
  to authenticated
  using ((select private.owns_business(business_id)));

-- REVIEWS
drop policy if exists "reviews_select_visible_approved_public" on public.reviews;
create policy "reviews_select_visible_approved_public"
  on public.reviews for select
  to anon, authenticated
  using (
    is_hidden = false
    and exists (
      select 1
      from public.businesses b
      where b.id = business_id
        and b.status = 'approved'
    )
  );

drop policy if exists "reviews_select_own_or_admin" on public.reviews;
create policy "reviews_select_own_or_admin"
  on public.reviews for select
  to authenticated
  using (customer_id = (select auth.uid()) or (select private.is_admin()));

drop policy if exists "reviews_insert_customer" on public.reviews;
create policy "reviews_insert_customer"
  on public.reviews for insert
  to authenticated
  with check (
    customer_id = (select auth.uid())
    and is_hidden = false
    and exists (
      select 1
      from public.businesses b
      where b.id = business_id
        and b.status = 'approved'
        and b.owner_id <> (select auth.uid())
    )
  );

drop policy if exists "reviews_update_own" on public.reviews;
create policy "reviews_update_own"
  on public.reviews for update
  to authenticated
  using (customer_id = (select auth.uid()))
  with check (customer_id = (select auth.uid()));

drop policy if exists "reviews_update_admin" on public.reviews;
create policy "reviews_update_admin"
  on public.reviews for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- ----------------------------------------------------------------------------
-- 7. Triggers & Column-Protection Functions
-- ----------------------------------------------------------------------------

-- Create profile on signup; accept only 'customer' or 'owner'
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
begin
  v_role := coalesce(nullif(trim(new.raw_user_meta_data ->> 'role'), ''), 'customer');

  if v_role not in ('customer', 'owner') then
    raise exception 'Invalid signup role: %. Only customer or owner is allowed.', v_role;
  end if;

  insert into public.profiles (id, full_name, email, phone, role)
  values (
    new.id,
    coalesce(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    new.email,
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    v_role
  );

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Prevent non-admin users from changing their own role
create or replace function public.prevent_profile_role_change()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.role is distinct from old.role then
    -- Allow SQL Editor / service_role (where auth.uid() is null) or admins
    if auth.uid() is not null and not private.is_admin() then
      raise exception 'Users cannot change their own role.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_profiles_prevent_role_change on public.profiles;
create trigger trg_profiles_prevent_role_change
  before update on public.profiles
  for each row execute function public.prevent_profile_role_change();

-- Prevent owners from directly changing status, owner_id or rejection_reason
create or replace function public.protect_business_admin_fields()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is not null
     and not private.is_admin()
     and current_setting('app.allow_business_resubmit', true) is distinct from 'true' then
    if new.owner_id is distinct from old.owner_id then
      raise exception 'Owners cannot change owner_id.';
    end if;

    if new.status is distinct from old.status then
      raise exception 'Owners cannot directly change business status. Use resubmit_business() to resubmit a rejected listing.';
    end if;

    if new.rejection_reason is distinct from old.rejection_reason then
      raise exception 'Owners cannot modify rejection_reason.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_businesses_protect_admin_fields on public.businesses;
create trigger trg_businesses_protect_admin_fields
  before update on public.businesses
  for each row execute function public.protect_business_admin_fields();

-- Prevent non-admins from changing is_hidden, business_id, or customer_id on reviews
create or replace function public.protect_review_fields()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is not null and not private.is_admin() then
    if new.is_hidden is distinct from old.is_hidden then
      raise exception 'Only admins can hide or unhide reviews.';
    end if;

    if new.business_id is distinct from old.business_id
       or new.customer_id is distinct from old.customer_id then
      raise exception 'Review ownership and target business cannot be changed.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_reviews_protect_fields on public.reviews;
create trigger trg_reviews_protect_fields
  before update on public.reviews
  for each row execute function public.protect_review_fields();

-- ----------------------------------------------------------------------------
-- 8. Application RPC Functions
-- ----------------------------------------------------------------------------

-- Controlled function allowing an owner to resubmit a rejected business
create or replace function public.resubmit_business(business_id uuid)
returns public.businesses
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_business public.businesses;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select *
  into v_business
  from public.businesses b
  where b.id = resubmit_business.business_id
  for update;

  if not found then
    raise exception 'Business not found.';
  end if;

  if v_business.owner_id <> v_uid then
    raise exception 'You do not own this business.';
  end if;

  if v_business.status <> 'rejected' then
    raise exception 'Only rejected businesses can be resubmitted.';
  end if;

  perform set_config('app.allow_business_resubmit', 'true', true);

  update public.businesses
  set status = 'pending',
      rejection_reason = null
  where id = v_business.id
  returning * into v_business;

  return v_business;
end;
$$;

-- Create a bill, its line items, and optional udhaar credit entry atomically
create or replace function public.create_bill(
  p_business_id uuid,
  p_items jsonb,
  p_discount numeric(10,2) default 0,
  p_payment_type text default 'paid',
  p_credit_customer_id uuid default null
)
returns public.bills
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_business public.businesses;
  v_item jsonb;
  v_product_id uuid;
  v_product public.products;
  v_item_name text;
  v_quantity numeric(10,2);
  v_unit_price numeric(10,2);
  v_line_total numeric(10,2);
  v_subtotal numeric(10,2) := 0;
  v_discount numeric(10,2) := coalesce(p_discount, 0);
  v_total_amount numeric(10,2);
  v_next_seq integer;
  v_bill_number text;
  v_bill public.bills;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  -- Lock business row to verify ownership and serialize bill numbering
  select *
  into v_business
  from public.businesses b
  where b.id = p_business_id
  for update;

  if not found then
    raise exception 'Business not found.';
  end if;

  if v_business.owner_id <> v_uid then
    raise exception 'You do not own this business.';
  end if;

  if p_payment_type not in ('paid', 'udhaar') then
    raise exception 'Invalid payment_type: %. Must be paid or udhaar.', p_payment_type;
  end if;

  if v_discount < 0 then
    raise exception 'Discount cannot be negative.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Bill must contain at least one item.';
  end if;

  if p_payment_type = 'udhaar' then
    if p_credit_customer_id is null then
      raise exception 'A credit customer is required for udhaar bills.';
    end if;

    if not exists (
      select 1
      from public.credit_customers cc
      where cc.id = p_credit_customer_id
        and cc.business_id = p_business_id
    ) then
      raise exception 'Credit customer not found for this business.';
    end if;
  end if;

  -- Validate all items and compute subtotal on the server
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_product_id := nullif(trim(coalesce(v_item ->> 'product_id', '')), '')::uuid;
    v_quantity := (v_item ->> 'quantity')::numeric(10,2);

    if v_quantity is null or v_quantity <= 0 then
      raise exception 'Each item quantity must be greater than zero.';
    end if;

    if v_product_id is not null then
      select *
      into v_product
      from public.products p
      where p.id = v_product_id
        and p.business_id = p_business_id;

      if not found then
        raise exception 'Product % does not belong to this business.', v_product_id;
      end if;

      v_unit_price := v_product.price;
    else
      v_item_name := trim(coalesce(v_item ->> 'item_name', ''));
      if v_item_name = '' then
        raise exception 'Custom bill items must include item_name.';
      end if;

      v_unit_price := (v_item ->> 'unit_price')::numeric(10,2);
      if v_unit_price is null or v_unit_price < 0 then
        raise exception 'Each custom item must have a non-negative unit_price.';
      end if;
    end if;

    v_subtotal := v_subtotal + round(v_quantity * v_unit_price, 2);
  end loop;

  if v_discount > v_subtotal then
    raise exception 'Discount (%) cannot exceed subtotal (%).', v_discount, v_subtotal;
  end if;

  v_total_amount := v_subtotal - v_discount;

  -- Generate sequential bill number per business (e.g. BILL-0001)
  select coalesce(max(substring(b.bill_number from '^BILL-(\d+)$')::integer), 0) + 1
  into v_next_seq
  from public.bills b
  where b.business_id = p_business_id;

  v_bill_number := 'BILL-' || lpad(v_next_seq::text, 4, '0');

  insert into public.bills (
    business_id,
    created_by,
    bill_number,
    subtotal,
    discount,
    total_amount,
    payment_type,
    status
  )
  values (
    p_business_id,
    v_uid,
    v_bill_number,
    v_subtotal,
    v_discount,
    v_total_amount,
    p_payment_type,
    'completed'
  )
  returning * into v_bill;

  -- Insert bill line items with snapshotted name and price
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_product_id := nullif(trim(coalesce(v_item ->> 'product_id', '')), '')::uuid;
    v_quantity := (v_item ->> 'quantity')::numeric(10,2);

    if v_product_id is not null then
      select *
      into v_product
      from public.products p
      where p.id = v_product_id
        and p.business_id = p_business_id;

      v_item_name := coalesce(nullif(trim(coalesce(v_item ->> 'item_name', '')), ''), v_product.name);
      v_unit_price := v_product.price;
    else
      v_item_name := trim(coalesce(v_item ->> 'item_name', ''));
      if v_item_name = '' then
        raise exception 'Custom bill items must include item_name.';
      end if;
      v_unit_price := (v_item ->> 'unit_price')::numeric(10,2);
    end if;

    v_line_total := round(v_quantity * v_unit_price, 2);

    insert into public.bill_items (
      bill_id,
      product_id,
      item_name,
      quantity,
      unit_price,
      line_total
    )
    values (
      v_bill.id,
      v_product_id,
      v_item_name,
      v_quantity,
      v_unit_price,
      v_line_total
    );
  end loop;

  -- Record udhaar credit entry atomically if payment_type = 'udhaar'
  if p_payment_type = 'udhaar' and v_total_amount > 0 then
    insert into public.credit_entries (
      credit_customer_id,
      bill_id,
      type,
      amount
    )
    values (
      p_credit_customer_id,
      v_bill.id,
      'credit',
      v_total_amount
    );
  end if;

  return v_bill;
end;
$$;

-- Cancel an existing completed bill (cancelled bills & their udhaar entries are excluded in queries)
create or replace function public.cancel_bill(bill_id uuid)
returns public.bills
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_bill public.bills;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select bl.*
  into v_bill
  from public.bills bl
  join public.businesses b on b.id = bl.business_id
  where bl.id = cancel_bill.bill_id
    and b.owner_id = v_uid
  for update of bl;

  if not found then
    raise exception 'Bill not found or access denied.';
  end if;

  if v_bill.status = 'cancelled' then
    raise exception 'Bill is already cancelled.';
  end if;

  update public.bills
  set status = 'cancelled'
  where id = v_bill.id
  returning * into v_bill;

  return v_bill;
end;
$$;

revoke all on function public.resubmit_business(uuid) from public;
revoke all on function public.create_bill(uuid, jsonb, numeric, text, uuid) from public;
revoke all on function public.cancel_bill(uuid) from public;

grant execute on function public.resubmit_business(uuid) to authenticated;
grant execute on function public.create_bill(uuid, jsonb, numeric, text, uuid) to authenticated;
grant execute on function public.cancel_bill(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 9. Storage Buckets & Policies
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('business-images', 'business-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('product-images', 'product-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('receipts', 'receipts', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Public read for business-images and product-images
drop policy if exists "public_images_select" on storage.objects;
create policy "public_images_select"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id in ('business-images', 'product-images'));

-- Owner folder upload/update/delete for business-images and product-images (INSERT + SELECT + UPDATE enables upsert)
drop policy if exists "owner_images_insert" on storage.objects;
create policy "owner_images_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id in ('business-images', 'product-images')
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_owner_or_admin())
  );

drop policy if exists "owner_images_update" on storage.objects;
create policy "owner_images_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id in ('business-images', 'product-images')
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_owner_or_admin())
  )
  with check (
    bucket_id in ('business-images', 'product-images')
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_owner_or_admin())
  );

drop policy if exists "owner_images_delete" on storage.objects;
create policy "owner_images_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id in ('business-images', 'product-images')
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_owner_or_admin())
  );

-- Private receipts bucket: owner folder access only
drop policy if exists "owner_receipts_select" on storage.objects;
create policy "owner_receipts_select"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_owner_or_admin())
  );

drop policy if exists "owner_receipts_insert" on storage.objects;
create policy "owner_receipts_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_owner_or_admin())
  );

drop policy if exists "owner_receipts_update" on storage.objects;
create policy "owner_receipts_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_owner_or_admin())
  )
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_owner_or_admin())
  );

drop policy if exists "owner_receipts_delete" on storage.objects;
create policy "owner_receipts_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_owner_or_admin())
  );
