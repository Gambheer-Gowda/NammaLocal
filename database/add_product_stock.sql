-- Add stock quantity and stock_updated_at columns to public.products
alter table public.products
  add column if not exists stock_quantity integer not null default 0 check (stock_quantity >= 0),
  add column if not exists stock_updated_at timestamptz default now();
