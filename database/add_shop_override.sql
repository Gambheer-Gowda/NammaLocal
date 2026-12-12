-- Allow business owners to temporarily close/reopen their shop without changing scheduled hours
alter table public.businesses
  add column if not exists is_temporarily_closed boolean not null default false;
