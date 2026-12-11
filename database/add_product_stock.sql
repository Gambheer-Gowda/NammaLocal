-- Add stock quantity and stock_updated_at columns to public.products
alter table public.products
  add column if not exists stock_quantity integer check (stock_quantity is null or stock_quantity >= 0),
  add column if not exists stock_updated_at timestamptz default now();

-- Backfill existing products so everyone sees stock counts immediately
update public.products
set
  stock_quantity = case when availability = 'available' then 10 else 0 end,
  stock_updated_at = coalesce(stock_updated_at, now())
where stock_quantity is null;
