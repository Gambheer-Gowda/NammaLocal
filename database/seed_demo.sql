-- ============================================================================
-- Local Business Promotion & Market Analytics Portal
-- Repeatable Demo / Sample Data Seed Script (Safe & Idempotent)
-- Run in Supabase SQL Editor AFTER schema.sql and grants.sql.
--
-- Prerequisites:
--   1. At least one 'owner' user must exist in public.profiles (sign up via register.html).
--   2. Optionally, at least one 'customer' user for sample reviews.
--   This script NEVER inserts into auth.users and NEVER modifies real user data.
-- ============================================================================

do $$
declare
  v_owner_id uuid;
  v_customer_id uuid;
  v_ist_today date := (timezone('Asia/Kolkata', now()))::date;

  v_cat_grocery uuid;
  v_cat_stationery uuid;
  v_cat_restaurant uuid;
  v_cat_clothing uuid;
  v_cat_electronics uuid;
  v_cat_salon uuid;
  v_cat_medical uuid;

  v_biz_grocery uuid;
  v_biz_stationery uuid;
  v_biz_restaurant uuid;
  v_biz_clothing uuid;
  v_biz_electronics uuid;
  v_biz_salon uuid;
  v_biz_medical uuid;

  v_prod_rice uuid;
  v_prod_oil uuid;
  v_prod_milk uuid;
  v_prod_tea uuid;

  v_cust_1 uuid;
  v_cust_2 uuid;

  v_bill_id uuid;
  v_day smallint;
begin
  -- 1. Locate existing owner & customer profiles (do not create fake auth.users)
  select id into v_owner_id
  from public.profiles
  where role = 'owner'
  order by created_at asc
  limit 1;

  if v_owner_id is null then
    raise exception 'No owner profile found. Please register at least one Shop Owner account via register.html first.';
  end if;

  select id into v_customer_id
  from public.profiles
  where role = 'customer'
  order by created_at asc
  limit 1;

  -- 2. Ensure required categories exist (idempotent)
  insert into public.categories (name, description, is_active)
  values
    ('Grocery & Kirana', 'Daily essentials, grains, snacks, and household items', true),
    ('Stationery & Books', 'Notebooks, pens, office supplies, and school materials', true),
    ('Restaurant & Cafe', 'Meals, snacks, tea, coffee, and takeaway', true),
    ('Clothing & Apparel', 'Everyday wear, ethnic wear, and tailoring', true),
    ('Electronics & Mobile', 'Mobile accessories, repairs, and home electronics', true),
    ('Salon & Tailoring', 'Personal grooming, tailoring, and alteration services', true),
    ('Pharmacy & Medical', 'Medicines, health supplies, and wellness products', true)
  on conflict (name) do nothing;

  select id into v_cat_grocery from public.categories where name = 'Grocery & Kirana';
  select id into v_cat_stationery from public.categories where name = 'Stationery & Books';
  select id into v_cat_restaurant from public.categories where name = 'Restaurant & Cafe';
  select id into v_cat_clothing from public.categories where name = 'Clothing & Apparel';
  select id into v_cat_electronics from public.categories where name = 'Electronics & Mobile';
  select id into v_cat_salon from public.categories where name = 'Salon & Tailoring';
  select id into v_cat_medical from public.categories where name = 'Pharmacy & Medical';

  -- 3. Sample Businesses (isolated by unique [DEMO:BIZ:*] marker; never reuses real businesses)
  select id into v_biz_grocery from public.businesses where description like '[DEMO:BIZ:GROCERY]%' limit 1;
  if v_biz_grocery is null then
    insert into public.businesses (
      owner_id, category_id, name, description, owner_name, phone, whatsapp_number,
      address, locality, latitude, longitude, status
    ) values (
      v_owner_id, v_cat_grocery,
      'Annapurna Kirana & General Store',
      '[DEMO:BIZ:GROCERY] Neighbourhood grocery store for fresh staples, dairy, and household essentials.',
      'Ramesh Gowda', '9845011101', '9845011101',
      '14, 2nd Cross, BEML Layout, RR Nagar, Bengaluru', 'RR Nagar',
      12.927900, 77.520500, 'approved'
    ) returning id into v_biz_grocery;
  end if;

  select id into v_biz_stationery from public.businesses where description like '[DEMO:BIZ:STATIONERY]%' limit 1;
  if v_biz_stationery is null then
    insert into public.businesses (
      owner_id, category_id, name, description, owner_name, phone, whatsapp_number,
      address, locality, latitude, longitude, status
    ) values (
      v_owner_id, v_cat_stationery,
      'Vidya Stationery & Books',
      '[DEMO:BIZ:STATIONERY] Notebooks, engineering drawing supplies, pens, and printouts.',
      'Meera Kulkarni', '9845011102', '9845011102',
      '22, Ideal Homes Township, RR Nagar, Bengaluru', 'RR Nagar',
      12.924100, 77.519200, 'approved'
    ) returning id into v_biz_stationery;
  end if;

  select id into v_biz_restaurant from public.businesses where description like '[DEMO:BIZ:RESTAURANT]%' limit 1;
  if v_biz_restaurant is null then
    insert into public.businesses (
      owner_id, category_id, name, description, owner_name, phone, whatsapp_number,
      address, locality, latitude, longitude, status
    ) values (
      v_owner_id, v_cat_restaurant,
      'Udupi Darshini & Tiffin',
      '[DEMO:BIZ:RESTAURANT] South Indian breakfast, filter coffee, and quick meals.',
      'Suresh Bhat', '9845011103', '9845011103',
      '8, Mysore Road, Kengeri Satellite Town, Bengaluru', 'Kengeri',
      12.913500, 77.482800, 'approved'
    ) returning id into v_biz_restaurant;
  end if;

  select id into v_biz_clothing from public.businesses where description like '[DEMO:BIZ:CLOTHING]%' limit 1;
  if v_biz_clothing is null then
    insert into public.businesses (
      owner_id, category_id, name, description, owner_name, phone, whatsapp_number,
      address, locality, latitude, longitude, status
    ) values (
      v_owner_id, v_cat_clothing,
      'Kaveri Vastra Bhandar',
      '[DEMO:BIZ:CLOTHING] Cotton sarees, kurtas, and everyday family clothing.',
      'Lakshmi Narayanan', '9845011104', '9845011104',
      '45, 80 Feet Road, Banashankari 3rd Stage, Bengaluru', 'Banashankari',
      12.925500, 77.546800, 'approved'
    ) returning id into v_biz_clothing;
  end if;

  select id into v_biz_electronics from public.businesses where description like '[DEMO:BIZ:ELECTRONICS]%' limit 1;
  if v_biz_electronics is null then
    insert into public.businesses (
      owner_id, category_id, name, description, owner_name, phone, whatsapp_number,
      address, locality, latitude, longitude, status
    ) values (
      v_owner_id, v_cat_electronics,
      'Spark Mobile & Electronics',
      '[DEMO:BIZ:ELECTRONICS] Chargers, earphones, screen guards, and quick phone repairs.',
      'Arjun Rao', '9845011105', '9845011105',
      '101, 100 Feet Road, RR Nagar, Bengaluru', 'RR Nagar',
      12.928800, 77.523100, 'approved'
    ) returning id into v_biz_electronics;
  end if;

  select id into v_biz_salon from public.businesses where description like '[DEMO:BIZ:SALON]%' limit 1;
  if v_biz_salon is null then
    insert into public.businesses (
      owner_id, category_id, name, description, owner_name, phone, whatsapp_number,
      address, locality, status
    ) values (
      v_owner_id, v_cat_salon,
      'Nandi Hair & Grooming Studio',
      '[DEMO:BIZ:SALON] Haircuts, beard styling, and grooming services.',
      'Prakash Shetty', '9845011106', '9845011106',
      '19, Main Road, Kengeri, Bengaluru', 'Kengeri',
      'pending'
    ) returning id into v_biz_salon;
  end if;

  select id into v_biz_medical from public.businesses where description like '[DEMO:BIZ:MEDICAL]%' limit 1;
  if v_biz_medical is null then
    insert into public.businesses (
      owner_id, category_id, name, description, owner_name, phone, whatsapp_number,
      address, locality, status, rejection_reason
    ) values (
      v_owner_id, v_cat_medical,
      'Sanjeevini Medical & Pharmacy',
      '[DEMO:BIZ:MEDICAL] Prescription medicines, first-aid, and health essentials.',
      'Kavitha Desai', '9845011107', '9845011107',
      '7, 4th Block, Banashankari, Bengaluru', 'Banashankari',
      'rejected', 'Please upload a clearer shopfront photo.'
    ) returning id into v_biz_medical;
  end if;

  -- 4. Business Hours (Mon-Sat open, Sun closed for most; idempotent via unique (business_id, day))
  for v_day in 0..6 loop
    insert into public.business_hours (business_id, day, opens_at, closes_at, is_closed)
    values
      (v_biz_grocery, v_day, case when v_day = 0 then null else '08:00'::time end, case when v_day = 0 then null else '21:30'::time end, v_day = 0),
      (v_biz_stationery, v_day, case when v_day = 0 then null else '09:30'::time end, case when v_day = 0 then null else '20:30'::time end, v_day = 0),
      (v_biz_restaurant, v_day, '07:00'::time, '22:00'::time, false),
      (v_biz_clothing, v_day, case when v_day = 0 then null else '10:00'::time end, case when v_day = 0 then null else '21:00'::time end, v_day = 0),
      (v_biz_electronics, v_day, case when v_day = 0 then null else '10:00'::time end, case when v_day = 0 then null else '21:00'::time end, v_day = 0)
    on conflict (business_id, day) do nothing;
  end loop;

  -- 5. Sample Products (each product individually idempotent)
  select id into v_prod_rice from public.products where business_id = v_biz_grocery and name = 'Sona Masoori Rice (5 kg)' limit 1;
  if v_prod_rice is null then
    insert into public.products (business_id, name, description, category, price, availability, is_active)
    values (v_biz_grocery, 'Sona Masoori Rice (5 kg)', 'Aged premium kolam/sona masoori rice', 'Staples', 320.00, 'available', true)
    returning id into v_prod_rice;
  end if;

  select id into v_prod_oil from public.products where business_id = v_biz_grocery and name = 'Sunflower Cooking Oil (1 L)' limit 1;
  if v_prod_oil is null then
    insert into public.products (business_id, name, description, category, price, availability, is_active)
    values (v_biz_grocery, 'Sunflower Cooking Oil (1 L)', 'Refined sunflower oil pouch', 'Oils', 145.00, 'available', true)
    returning id into v_prod_oil;
  end if;

  select id into v_prod_milk from public.products where business_id = v_biz_grocery and name = 'Nandini Toned Milk (500 ml)' limit 1;
  if v_prod_milk is null then
    insert into public.products (business_id, name, description, category, price, availability, is_active)
    values (v_biz_grocery, 'Nandini Toned Milk (500 ml)', 'Fresh daily milk packet', 'Dairy', 24.00, 'available', true)
    returning id into v_prod_milk;
  end if;

  select id into v_prod_tea from public.products where business_id = v_biz_grocery and name = 'Filter Coffee & Tea Powder (250 g)' limit 1;
  if v_prod_tea is null then
    insert into public.products (business_id, name, description, category, price, availability, is_active)
    values (v_biz_grocery, 'Filter Coffee & Tea Powder (250 g)', 'Strong Karnataka blend', 'Beverages', 160.00, 'available', true)
    returning id into v_prod_tea;
  end if;

  if v_prod_rice is null or v_prod_oil is null or v_prod_milk is null or v_prod_tea is null then
    raise exception 'Required demo products for grocery business could not be resolved.';
  end if;

  if not exists (select 1 from public.products where business_id = v_biz_stationery and name = 'A4 Spiral Notebook (200 pages)') then
    insert into public.products (business_id, name, description, category, price, availability, is_active)
    values (v_biz_stationery, 'A4 Spiral Notebook (200 pages)', 'Ruled college notebook', 'Notebooks', 75.00, 'available', true);
  end if;
  if not exists (select 1 from public.products where business_id = v_biz_stationery and name = 'Blue Gel Pen Pack (5 pcs)') then
    insert into public.products (business_id, name, description, category, price, availability, is_active)
    values (v_biz_stationery, 'Blue Gel Pen Pack (5 pcs)', 'Smooth writing 0.5mm', 'Pens', 50.00, 'available', true);
  end if;

  if not exists (select 1 from public.products where business_id = v_biz_restaurant and name = 'Masala Dosa') then
    insert into public.products (business_id, name, description, category, price, availability, is_active)
    values (v_biz_restaurant, 'Masala Dosa', 'Crispy dosa with aloo palya and chutney', 'Breakfast', 70.00, 'available', true);
  end if;
  if not exists (select 1 from public.products where business_id = v_biz_restaurant and name = 'Filter Coffee') then
    insert into public.products (business_id, name, description, category, price, availability, is_active)
    values (v_biz_restaurant, 'Filter Coffee', 'Traditional brass davara filter coffee', 'Beverages', 25.00, 'available', true);
  end if;

  if not exists (select 1 from public.products where business_id = v_biz_clothing and name = 'Pure Cotton Kurta') then
    insert into public.products (business_id, name, description, category, price, availability, is_active)
    values (v_biz_clothing, 'Pure Cotton Kurta', 'Breathable daily wear kurta', 'Ethnic', 650.00, 'available', true);
  end if;

  if not exists (select 1 from public.products where business_id = v_biz_electronics and name = 'USB-C Fast Charger (25W)') then
    insert into public.products (business_id, name, description, category, price, availability, is_active)
    values (v_biz_electronics, 'USB-C Fast Charger (25W)', 'Compatible with Android & iPhone', 'Accessories', 599.00, 'available', true);
  end if;

  -- 6. Sample Offers (individually idempotent, Asia/Kolkata dates)
  if not exists (select 1 from public.offers where business_id = v_biz_grocery and title = 'Weekend Staple Saver') then
    insert into public.offers (business_id, title, description, starts_on, ends_on)
    values (v_biz_grocery, 'Weekend Staple Saver', 'Save ₹30 on 5 kg Sona Masoori Rice + 1 L Oil combo.', v_ist_today - 2, v_ist_today + 10);
  end if;

  if not exists (select 1 from public.offers where business_id = v_biz_stationery and title = 'Back to College 10% Off') then
    insert into public.offers (business_id, title, description, starts_on, ends_on)
    values (v_biz_stationery, 'Back to College 10% Off', '10% discount on spiral notebooks.', v_ist_today - 1, v_ist_today + 14);
  end if;

  -- 7. Udhaar Credit Customers (individually idempotent)
  select id into v_cust_1 from public.credit_customers where business_id = v_biz_grocery and name = 'Manjunath (Demo)' limit 1;
  if v_cust_1 is null then
    insert into public.credit_customers (business_id, name, phone)
    values (v_biz_grocery, 'Manjunath (Demo)', '9845099001')
    returning id into v_cust_1;
  end if;

  select id into v_cust_2 from public.credit_customers where business_id = v_biz_grocery and name = 'Deepa (Demo)' limit 1;
  if v_cust_2 is null then
    insert into public.credit_customers (business_id, name, phone)
    values (v_biz_grocery, 'Deepa (Demo)', '9845099002')
    returning id into v_cust_2;
  end if;

  -- 8. Sample Bills & Bill Items across multiple dates (Asia/Kolkata aligned, with child-record recovery)
  select id into v_bill_id from public.bills where business_id = v_biz_grocery and bill_number = 'DEMO-INV-001' limit 1;
  if v_bill_id is null then
    insert into public.bills (business_id, created_by, bill_number, subtotal, discount, total_amount, payment_type, status, created_at)
    values (v_biz_grocery, v_owner_id, 'DEMO-INV-001', 640.00, 0.00, 640.00, 'paid', 'completed', ((v_ist_today - 10)::timestamp + time '11:30') at time zone 'Asia/Kolkata')
    returning id into v_bill_id;
  end if;
  if not exists (select 1 from public.bill_items where bill_id = v_bill_id and item_name = 'Sona Masoori Rice (5 kg)') then
    insert into public.bill_items (bill_id, product_id, item_name, quantity, unit_price, line_total)
    values (v_bill_id, v_prod_rice, 'Sona Masoori Rice (5 kg)', 2, 320.00, 640.00);
  end if;

  select id into v_bill_id from public.bills where business_id = v_biz_grocery and bill_number = 'DEMO-INV-002' limit 1;
  if v_bill_id is null then
    insert into public.bills (business_id, created_by, bill_number, subtotal, discount, total_amount, payment_type, status, created_at)
    values (v_biz_grocery, v_owner_id, 'DEMO-INV-002', 465.00, 15.00, 450.00, 'udhaar', 'completed', ((v_ist_today - 6)::timestamp + time '16:15') at time zone 'Asia/Kolkata')
    returning id into v_bill_id;
  end if;
  if not exists (select 1 from public.bill_items where bill_id = v_bill_id and item_name = 'Sona Masoori Rice (5 kg)') then
    insert into public.bill_items (bill_id, product_id, item_name, quantity, unit_price, line_total)
    values (v_bill_id, v_prod_rice, 'Sona Masoori Rice (5 kg)', 1, 320.00, 320.00);
  end if;
  if not exists (select 1 from public.bill_items where bill_id = v_bill_id and item_name = 'Sunflower Cooking Oil (1 L)') then
    insert into public.bill_items (bill_id, product_id, item_name, quantity, unit_price, line_total)
    values (v_bill_id, v_prod_oil, 'Sunflower Cooking Oil (1 L)', 1, 145.00, 145.00);
  end if;
  if not exists (select 1 from public.credit_entries where credit_customer_id = v_cust_1 and bill_id = v_bill_id and type = 'credit') then
    insert into public.credit_entries (credit_customer_id, bill_id, type, amount, created_at)
    values (v_cust_1, v_bill_id, 'credit', 450.00, ((v_ist_today - 6)::timestamp + time '16:15') at time zone 'Asia/Kolkata');
  end if;
  if not exists (select 1 from public.credit_entries where credit_customer_id = v_cust_1 and bill_id is null and type = 'payment' and amount = 200.00) then
    insert into public.credit_entries (credit_customer_id, bill_id, type, amount, created_at)
    values (v_cust_1, null, 'payment', 200.00, ((v_ist_today - 3)::timestamp + time '10:00') at time zone 'Asia/Kolkata');
  end if;

  select id into v_bill_id from public.bills where business_id = v_biz_grocery and bill_number = 'DEMO-INV-003' limit 1;
  if v_bill_id is null then
    insert into public.bills (business_id, created_by, bill_number, subtotal, discount, total_amount, payment_type, status, created_at)
    values (v_biz_grocery, v_owner_id, 'DEMO-INV-003', 208.00, 0.00, 208.00, 'paid', 'completed', ((v_ist_today - 2)::timestamp + time '09:45') at time zone 'Asia/Kolkata')
    returning id into v_bill_id;
  end if;
  if not exists (select 1 from public.bill_items where bill_id = v_bill_id and item_name = 'Nandini Toned Milk (500 ml)') then
    insert into public.bill_items (bill_id, product_id, item_name, quantity, unit_price, line_total)
    values (v_bill_id, v_prod_milk, 'Nandini Toned Milk (500 ml)', 2, 24.00, 48.00);
  end if;
  if not exists (select 1 from public.bill_items where bill_id = v_bill_id and item_name = 'Filter Coffee & Tea Powder (250 g)') then
    insert into public.bill_items (bill_id, product_id, item_name, quantity, unit_price, line_total)
    values (v_bill_id, v_prod_tea, 'Filter Coffee & Tea Powder (250 g)', 1, 160.00, 160.00);
  end if;

  select id into v_bill_id from public.bills where business_id = v_biz_grocery and bill_number = 'DEMO-INV-004' limit 1;
  if v_bill_id is null then
    insert into public.bills (business_id, created_by, bill_number, subtotal, discount, total_amount, payment_type, status, created_at)
    values (v_biz_grocery, v_owner_id, 'DEMO-INV-004', 290.00, 0.00, 290.00, 'udhaar', 'completed', ((v_ist_today - 1)::timestamp + time '18:20') at time zone 'Asia/Kolkata')
    returning id into v_bill_id;
  end if;
  if not exists (select 1 from public.bill_items where bill_id = v_bill_id and item_name = 'Sunflower Cooking Oil (1 L)') then
    insert into public.bill_items (bill_id, product_id, item_name, quantity, unit_price, line_total)
    values (v_bill_id, v_prod_oil, 'Sunflower Cooking Oil (1 L)', 2, 145.00, 290.00);
  end if;
  if not exists (select 1 from public.credit_entries where credit_customer_id = v_cust_2 and bill_id = v_bill_id and type = 'credit') then
    insert into public.credit_entries (credit_customer_id, bill_id, type, amount, created_at)
    values (v_cust_2, v_bill_id, 'credit', 290.00, ((v_ist_today - 1)::timestamp + time '18:20') at time zone 'Asia/Kolkata');
  end if;

  select id into v_bill_id from public.bills where business_id = v_biz_grocery and bill_number = 'DEMO-INV-005' limit 1;
  if v_bill_id is null then
    insert into public.bills (business_id, created_by, bill_number, subtotal, discount, total_amount, payment_type, status, created_at)
    values (v_biz_grocery, v_owner_id, 'DEMO-INV-005', 320.00, 0.00, 320.00, 'paid', 'cancelled', ((v_ist_today - 1)::timestamp + time '19:00') at time zone 'Asia/Kolkata')
    returning id into v_bill_id;
  end if;
  if not exists (select 1 from public.bill_items where bill_id = v_bill_id and item_name = 'Sona Masoori Rice (5 kg)') then
    insert into public.bill_items (bill_id, product_id, item_name, quantity, unit_price, line_total)
    values (v_bill_id, v_prod_rice, 'Sona Masoori Rice (5 kg)', 1, 320.00, 320.00);
  end if;

  -- 9. Sample Expenses across categories & dates (individually idempotent, Asia/Kolkata dates)
  if not exists (select 1 from public.expenses where business_id = v_biz_grocery and title = 'Shop Rent' and description = '[DEMO] Monthly shop rent') then
    insert into public.expenses (business_id, title, category, amount, expense_date, description)
    values (v_biz_grocery, 'Shop Rent', 'rent', 4500.00, v_ist_today - 10, '[DEMO] Monthly shop rent');
  end if;
  if not exists (select 1 from public.expenses where business_id = v_biz_grocery and title = 'BESCOM Electricity Bill' and description = '[DEMO] Monthly power bill') then
    insert into public.expenses (business_id, title, category, amount, expense_date, description)
    values (v_biz_grocery, 'BESCOM Electricity Bill', 'electricity', 650.00, v_ist_today - 6, '[DEMO] Monthly power bill');
  end if;
  if not exists (select 1 from public.expenses where business_id = v_biz_grocery and title = 'Wholesale Rice Stock' and description = '[DEMO] Restock from APMC') then
    insert into public.expenses (business_id, title, category, amount, expense_date, description)
    values (v_biz_grocery, 'Wholesale Rice Stock', 'stock', 1800.00, v_ist_today - 4, '[DEMO] Restock from APMC');
  end if;
  if not exists (select 1 from public.expenses where business_id = v_biz_grocery and title = 'Auto Delivery' and description = '[DEMO] Local transport') then
    insert into public.expenses (business_id, title, category, amount, expense_date, description)
    values (v_biz_grocery, 'Auto Delivery', 'transport', 180.00, v_ist_today - 2, '[DEMO] Local transport');
  end if;

  -- 10. Sample Reviews (deterministic & idempotent; will not accumulate across different customer profiles)
  if v_customer_id is not null then
    if not exists (select 1 from public.reviews where business_id = v_biz_grocery and reviewer_name = 'Demo Customer') then
      insert into public.reviews (business_id, customer_id, reviewer_name, rating, comment, is_hidden)
      values (v_biz_grocery, v_customer_id, 'Demo Customer', 5, 'Fresh groceries and polite service!', false)
      on conflict (business_id, customer_id) do nothing;
    end if;
    if not exists (select 1 from public.reviews where business_id = v_biz_stationery and reviewer_name = 'Demo Customer') then
      insert into public.reviews (business_id, customer_id, reviewer_name, rating, comment, is_hidden)
      values (v_biz_stationery, v_customer_id, 'Demo Customer', 4, 'Good collection of notebooks and pens.', false)
      on conflict (business_id, customer_id) do nothing;
    end if;
  end if;
end $$;
