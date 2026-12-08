# PRD: Local Business Promotion & Market Analytics Portal

Community Project, Department of CSE, RNS Institute of Technology

## 1. Overview

A web platform where customers discover local businesses, owners manage their shop (catalogue, billing, udhaar, expenses, analytics) and an admin approves listings. The first version covers one locality but should be able to grow.

**Problem:** Small shops have little online visibility and keep records manually or across disconnected apps. Customers struggle to find accurate, updated local information.

**Goals:** better visibility, easy discovery, simple shop management, basic billing and records, useful insights, role-based access.

## 2. Rules for development (AI agent: follow strictly)

- HTML5, CSS3 and vanilla JavaScript (ES modules) only. No React, Vue, Angular, JSX, npm or build tools.
- Supabase for Auth, PostgreSQL, Storage and Row Level Security (RLS).
- Libraries via CDN: supabase-js v2, Chart.js, Lucide, QRCode.js.
- Only the project URL and publishable key go in `js/config/supabase.js`. Never a secret key.
- Build one phase at a time. Do not add features that are not in this document.
- Mobile-first and responsive. Every list has loading, empty and error states.
- All interface text comes from `lang/en.json` and `lang/kn.json`.
- Render user-entered text with `textContent`, never raw `innerHTML`.

## 3. Roles

| Role | Can do |
|---|---|
| Visitor | Browse, search, view shops, contact on WhatsApp, send enquiry list |
| Customer | Everything above, plus manage profile and write reviews |
| Owner | Manage own business, catalogue, offers, bills, udhaar, expenses, analytics |
| Admin | Approve or reject businesses, manage users, categories and listings, hide reviews |

Signup allows only `customer` or `owner`. Admin is assigned manually in the Supabase SQL Editor.

## 4. Features

### 4.1 Public and customer
- **Landing page:** navbar, language toggle, search, locality filter, categories, featured and recent shops, today's offers, login/register, footer.
- **Auth:** register, login, logout, basic profile.
- **Discovery:** approved shops only. Card shows name, category, description, image, locality, contact, Open/Closed badge and rating.
- **Search and filter:** by shop name, category, product/service name and locality.
- **Shop profile:** details, images, hours, address, map directions link, catalogue with prices and availability, offers, reviews, WhatsApp button.
- **Open/Closed now:** calculated from today's hours in India time (Asia/Kolkata).
- **Enquiry list:** pick items and quantities, then open WhatsApp with the list pre-typed. No payment or order tracking.
- **Reviews:** logged-in customers, 1 to 5 stars and a comment, one review per shop, editable by its author.

### 4.2 Owner
- **Registration:** business name, category, description, owner name, phone, WhatsApp, address, locality, latitude/longitude, hours, image. Status starts as `pending`.
- **Rejected listings:** owner sees the reason, edits and resubmits.
- **Profile management:** edit own business details.
- **Catalogue:** add, edit, deactivate products and services with image, description, category, price, availability.
- **Offers:** title, details, start and end date. Expired offers are hidden.
- **Billing:** pick items, quantities, discount, auto totals, mark as `paid` or `udhaar`, save, print, send summary on WhatsApp (text only).
- **Sales history:** search, date filter, view, reprint, cancel a bill.
- **Udhaar ledger:** credit customers, credit given, part or full payments, pending balance, WhatsApp reminder.
- **Expenses:** title, category (rent, electricity, stock, transport, maintenance, other), amount, date, note, optional receipt. Add, edit, delete.
- **Day-end summary:** total sales, money received, udhaar given, udhaar collected, expenses, bill count.
- **Dashboard and analytics:** date range, sales and expense charts, expense split, top products, recent bills.
- **Shop QR:** QR to the public profile page, downloadable and printable (approved shops only).

### 4.3 Admin
- Counts of users and businesses (pending, approved, rejected).
- Review applications, approve or reject with a reason.
- Manage users, businesses and categories; hide abusive reviews.

## 5. Calculations

| Value | Rule |
|---|---|
| Total sales | Sum of completed bills (paid and udhaar) |
| Money received | Paid bills + udhaar payments |
| Estimated profit | Total sales − recorded expenses |
| Average bill | Total sales ÷ number of completed bills (0 if none) |
| Udhaar balance | Credit entries − payment entries |

Cancelled bills are excluded everywhere, including their udhaar entry. Discount cannot exceed the subtotal. Store money as `numeric(10,2)`. These are operational estimates, not audited accounts.

## 6. Database

All tables have a `uuid` id and `created_at`.

| Table | Columns |
|---|---|
| profiles | id (= auth user id), full_name, email, phone, role |
| categories | name, description, is_active |
| businesses | owner_id, category_id, name, description, owner_name, phone, whatsapp_number, address, locality, latitude, longitude, image_url, status (pending/approved/rejected), rejection_reason |
| business_hours | business_id, day (0–6), opens_at, closes_at, is_closed |
| products | business_id, name, description, category, price, image_url, availability, is_active |
| offers | business_id, title, description, starts_on, ends_on |
| bills | business_id, created_by, bill_number, subtotal, discount, total_amount, payment_type (paid/udhaar), status (completed/cancelled) |
| bill_items | bill_id, product_id (nullable), item_name, quantity, unit_price, line_total |
| credit_customers | business_id, name, phone |
| credit_entries | credit_customer_id, bill_id (nullable), type (credit/payment), amount |
| expenses | business_id, title, category, amount, expense_date, description, receipt_url |
| reviews | business_id, customer_id, reviewer_name, rating, comment, is_hidden |

Constraints: unique (business_id, bill_number), unique (business_id, customer_id) on reviews, unique (business_id, day) on hours. `bill_items` keeps the name and price at the time of billing.

**Database functions**
- `create_bill(...)`: checks ownership, calculates totals on the server, generates the bill number and saves the bill, items and any udhaar entry in one transaction.
- `cancel_bill(bill_id)`: marks it cancelled.
- A trigger creates the profile at signup and accepts only customer or owner.

## 7. Security

- RLS on every table.
- Public can read approved businesses and their hours, active products, current offers and visible reviews.
- Owners access only their own records. Bills, udhaar and expenses are private to the owner.
- Users cannot change their own `role`. Owners cannot change `status`, `owner_id` or `rejection_reason`, except to resubmit through a controlled function.
- Only admins approve, reject or hide.
- Storage: `business-images` and `product-images` are public to read, with uploads limited to the owner's own folder. `receipts` is private.

## 8. Pages

- **Root:** index, login, register, explore, business, about, contact
- **customer/:** profile
- **owner/:** dashboard, business-profile, products, offers, billing, sales, bill, udhaar, expenses, day-summary, analytics, qr, settings
- **admin/:** dashboard, applications, businesses, users, categories, reviews

## 9. Folders

`customer/`, `owner/`, `admin/`, `css/`, `js/` (`config`, `auth`, `services`, `utils`), `lang/`, `assets/`, `database/` (`schema.sql`)

## 10. Design

Clean, modern, consistent. Colours and spacing in `css/variables.css`. Reusable navbar, sidebar, buttons, forms, cards, tables, modals, toasts and confirm dialogs. Readable for users with little technical knowledge.

## 11. Build phases

1. `database/schema.sql` with tables, RLS, functions
2. Shared styles, language toggle, auth and role routing
3. Business registration and admin approval
4. Discovery, search, shop profile, map and WhatsApp links
5. Products, billing, sales history, dashboard
6. Udhaar, expenses, day-end summary, analytics
7. Open/Closed, offers, enquiry list
8. QR, bill sharing, reviews
9. Testing and demo data

## 12. Done when

- Owner registers, admin approves, customer finds the shop, owner bills, dashboard updates.
- One owner cannot read or change another owner's data.
- Bill totals and udhaar balances are correct, including after cancellation.
- Pages work on mobile and in both languages.

## 13. Out of scope

Online checkout, payment gateway, WhatsApp Business API, GST invoicing, inventory sync, AI recommendations, installable app (PWA).
