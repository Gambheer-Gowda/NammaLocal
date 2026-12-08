-- ============================================================================
-- Seed Predefined Indian Local Business Categories (Idempotent)
-- Run this in the Supabase SQL Editor
-- ============================================================================

insert into public.categories (name, description, is_active)
values
  ('Grocery & Kirana', 'Daily essentials, grains, pulses, snacks, and household items', true),
  ('Dairy & Milk Parlour', 'Milk, curd, paneer, ghee, and dairy products', true),
  ('Fruits & Vegetables', 'Fresh fruits, vegetables, and farm produce', true),
  ('Bakery & Sweets', 'Fresh bread, cakes, pastries, namkeen, and Indian sweets', true),
  ('Pharmacy & Medical', 'Medicines, health supplies, and wellness products', true),
  ('Hardware & Electrical', 'Tools, plumbing, electricals, paints, and building supplies', true),
  ('Electronics & Mobile Repair', 'Mobile accessories, recharging, and electronics repair', true),
  ('Salon & Beauty Parlour', 'Haircuts, grooming, and beauty services', true),
  ('Tailoring & Boutique', 'Stitching, alterations, and garment services', true),
  ('Restaurant & Cafe', 'Tiffin, meals, snacks, tea, coffee, and takeaway', true),
  ('Stationery & Books', 'School/office stationery, notebooks, and photocopying', true),
  ('Auto & Bike Repair', 'Two-wheeler and four-wheeler servicing and spare parts', true),
  ('Laundry & Dry Cleaning', 'Washing, ironing, and dry cleaning services', true),
  ('Other Local Services', 'Other neighbourhood shops and local services', true)
on conflict (name) do nothing;
