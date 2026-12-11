-- Track when retail products and availability were last updated
alter table public.products
  add column if not exists updated_at timestamptz not null default now();

update public.products
set updated_at = created_at
where updated_at is null;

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
