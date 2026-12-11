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

-- Allow customers/visitors to atomically decrement stock on purchase
create or replace function public.decrement_product_stock(p_items jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  item jsonb;
  v_id uuid;
  v_qty integer;
  v_stock integer;
begin
  for item in select * from jsonb_array_elements(p_items)
  loop
    v_id := (item->>'product_id')::uuid;
    v_qty := greatest(0, (item->>'quantity')::integer);
    if v_qty <= 0 then
      continue;
    end if;

    select stock_quantity into v_stock
    from public.products
    where id = v_id and is_active = true
    for update;

    if not found then
      raise exception 'Product not found';
    end if;

    if v_stock is not null and v_stock < v_qty then
      raise exception 'Insufficient stock';
    end if;

    update public.products
    set
      stock_quantity = greatest(0, coalesce(stock_quantity, 10) - v_qty),
      stock_updated_at = now(),
      availability = case
        when greatest(0, coalesce(stock_quantity, 10) - v_qty) > 0 then 'available'
        else 'unavailable'
      end
    where id = v_id;
  end loop;
end;
$$;

grant execute on function public.decrement_product_stock(jsonb) to anon, authenticated;
