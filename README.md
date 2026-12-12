# ನಮ್ಮ Local (NammaLocal) — Local Business Promotion & Market Analytics Portal

**NammaLocal** is a bilingual (English & Kannada) web platform where customers discover and buy from local businesses, shop owners manage their catalogue, stock, billing, udhaar, expenses, and analytics, and administrators review and approve business listings.

> Community Project by **Wolves Of WinterCode** — Department of CSE, RNS Institute of Technology.

---

## Live Deployments

- **Frontend (Vercel):** https://nammalocal-lac.vercel.app
- **Backend API (Render):** https://nammalocal.onrender.com
- **Repository:** https://github.com/Gambheer-Gowda/NammaLocal

---

## Key Features

### 1. Public & Customer Portal
- **Shop Discovery (`index.html`, `explore.html`):** Browse approved local businesses with search and filters by shop name, category, product/service, and locality.
- **Category Sponsorship Priority:** Sponsored businesses appear at the top of their category results.
- **Live Open / Closed Status (`Asia/Kolkata`):** Automatically calculated from each shop's weekly schedule, while respecting the owner's instant **Temporarily Closed** override.
- **Shop Profile (`business.html`):** View store details, location/map directions, opening & closing hours, active offers, customer reviews, and product catalogue.
- **Product Search & Live Stock Visibility:** Search products inside any shop, see exact stock availability (`in_stock` / `stock_qty`), and view when stock was last updated.
- **WhatsApp Enquiry & UPI Checkout:** Build an item list, validate against available stock (blocks quantities exceeding stock), deduct stock upon purchase, and pay via **Pay with UPI** or send the list on WhatsApp.
- **Customer Reviews (`business.html`, `customer/profile.html`):** Authenticated customers can submit and edit 1–5 star reviews (one per shop).
- **Bilingual & Theme Support:** Instant switching between **English** and **ಕನ್ನಡ (Kannada)** (`lang/en.json`, `lang/kn.json`) plus **Light / Dark** themes across all pages.
- **ನಮ್ಮ AI Assistant:** Built-in AI help widget (`js/services/aiService.js`) powered by Gemini via the backend `/api/ai` endpoint to answer questions about portal features and workflows.
- **Contact Form (`contact.html`):** Sends messages directly via the backend `/api/contact` endpoint (SMTP / FormSubmit).

### 2. Business Owner Portal (`owner/`)
- **Shop Registration & Verification (`owner/business-profile.html`):** Submit business details, weekly hours, GPS coordinates, and mandatory verification uploads (**Geo-tag photo of store with owner** and **Retail shop license photo**). Rejected applications display the admin's reason and allow editing and resubmission.
- **Instant Temporary Close Override (`owner/dashboard.html`, `owner/business-profile.html`):** One-click **Close Shop Now** / **Reopen Shop (Follow Schedule)** button on the dashboard and checkbox in the profile form to temporarily close the shop at any time without losing the normal weekly schedule.
- **Products & Stock Management (`owner/products.html`):** Add, edit, and toggle products/services with pricing, descriptions, images, availability, and whole-number stock quantities.
- **Billing & Sales (`owner/bill.html`, `owner/billing.html`, `owner/sales.html`):** Create bills with item quantities, discounts, automatic totals, **Paid** or **Udhaar** status, printable receipts, WhatsApp bill summary, and searchable/filterable sales history.
- **Udhaar Ledger (`owner/udhaar.html`):** Track credit customers, credit entries, partial/full repayments, pending balances, and send WhatsApp reminders.
- **Expenses & Day-End Summary (`owner/expenses.html`, `owner/day-summary.html`):** Record categorized expenses (rent, electricity, stock, transport, maintenance, other) in a structured table and review daily totals.
- **Analytics Dashboard (`owner/analytics.html`):** Interactive Chart.js visualizations (sales, expenses, expense breakdown, top products, recent bills) with color-preserved printing support.
- **Offers & Shop QR (`owner/offers.html`, `owner/qr.html`):** Publish time-bound promotional offers and generate downloadable/printable QR codes for approved shops.
- **Category Sponsorship (`owner/sponsorship.html`):** Boost shop visibility at the top of its category (₹1,000/week or ₹3,000/month) via UPI / Razorpay checkout.
- **Account Settings (`owner/settings.html`):** Manage owner profile and preferences.

### 3. Admin Portal (`admin/`)
- **Admin Dashboard (`admin/dashboard.html`):** Overview counts of users and businesses (`pending`, `approved`, `rejected`).
- **Application Review (`admin/applications.html`):** Inspect submitted shop details along with geo-tag and license photos; approve or reject with a reason.
- **Directory & Moderation (`admin/businesses.html`, `admin/categories.html`, `admin/users.html`, `admin/reviews.html`):** Manage businesses, active categories, user roles, and hide abusive reviews.

---

## Tech Stack

- **Frontend:** HTML5, CSS3 (`css/variables.css`, `css/global.css`), Vanilla JavaScript ES Modules (zero build tools / no npm required)
- **Backend Proxy:** Python 3 (`server.py` using `ThreadingHTTPServer`)
- **Database, Auth & Storage:** Supabase (PostgreSQL + Row Level Security + Supabase Auth + Storage)
- **Libraries (CDN):** `supabase-js` v2, Chart.js, Lucide Icons, QRCode.js
- **AI & Payments:** Google Gemini API (server-side via `/api/ai`), Razorpay / UPI (`js/services/paymentService.js`)

---

## Project Structure

```text
├── index.html                  # Landing page
├── explore.html                # Shop discovery & search
├── business.html               # Public shop profile, catalogue, stock & reviews
├── login.html                  # Sign in (EN/KN + dark split-screen UI)
├── register.html               # Customer / Owner sign up
├── reset-password.html         # Password recovery
├── about.html                  # About NammaLocal & Wolves Of WinterCode
├── contact.html                # Contact page (/api/contact)
├── server.py                   # Python backend (/api/ai, /api/contact, /api/config + static server)
├── css/
│   ├── variables.css           # Theme tokens (Light / Dark)
│   └── global.css              # Responsive styles & print rules
├── lang/
│   ├── en.json                 # English translations
│   └── kn.json                 # Kannada translations
├── js/
│   ├── auth/auth.js            # Auth guards, login, register, logout
│   ├── config/
│   │   ├── api.js              # Backend API URL resolver (local vs Render)
│   │   └── supabase.js         # Supabase project URL & publishable anon key
│   ├── owner/owner.js          # Owner portal helpers
│   ├── services/
│   │   ├── adminService.js     # Admin RPCs & moderation
│   │   ├── aiService.js        # ನಮ್ಮ AI chat client
│   │   ├── businessService.js  # Business CRUD, sponsorship & shop close override
│   │   ├── customerActions.js  # Customer reviews & purchases
│   │   ├── discoverService.js  # Public shop discovery & Open/Closed logic
│   │   ├── paymentService.js   # UPI / Razorpay payment integration
│   │   └── storageService.js   # Supabase Storage validation & uploads
│   └── utils/
│       ├── i18n.js             # Bilingual translation engine
│       └── ui.js               # Navbar, alerts, theme toggle & AI widget
├── customer/
│   └── profile.html            # Customer profile & review history
├── owner/
│   ├── dashboard.html          # Owner overview & temporary close toggle
│   ├── business-profile.html   # Register/edit shop, verification photos & hours
│   ├── products.html           # Product & stock management
│   ├── bill.html / billing.html# Point-of-sale billing & receipts
│   ├── sales.html              # Sales history
│   ├── udhaar.html             # Credit ledger
│   ├── expenses.html           # Expense table
│   ├── day-summary.html        # Daily financial summary
│   ├── analytics.html          # Charts & printable reports
│   ├── offers.html             # Promotional offers
│   ├── qr.html                 # Printable shop QR code
│   ├── sponsorship.html        # Category sponsorship plans
│   └── settings.html           # Owner settings
├── admin/
│   ├── dashboard.html          # Admin overview
│   ├── applications.html       # Pending business approvals
│   ├── businesses.html         # All businesses
│   ├── categories.html         # Category management
│   ├── reviews.html            # Review moderation
│   └── users.html              # User management
└── database/
    ├── schema.sql              # Core PostgreSQL schema & RLS policies
    ├── grants.sql              # Role grants
    ├── seed_categories.sql     # Default business categories
    ├── phase3_admin_rpc_and_seed.sql
    ├── add_verification_photos.sql
    ├── add_sponsorship.sql
    ├── add_product_stock.sql
    ├── add_products_updated_at.sql
    ├── add_shop_override.sql   # is_temporarily_closed column
    ├── seed_demo.sql
    └── cleanup_demo.sql
```

---

## Local Setup

### 1. Prerequisites
- Python 3.9+
- A Supabase project

### 2. Database Setup (Supabase SQL Editor)
Run the SQL scripts in `database/` in order:
1. `database/schema.sql`
2. `database/grants.sql`
3. `database/seed_categories.sql`
4. `database/phase3_admin_rpc_and_seed.sql`
5. Feature migrations:
   - `database/add_verification_photos.sql`
   - `database/add_sponsorship.sql`
   - `database/add_product_stock.sql`
   - `database/add_products_updated_at.sql`
   - `database/add_shop_override.sql`

Update `js/config/supabase.js` with your Supabase project URL and publishable anon key.

### 3. Environment Variables
Create a `.env` file in the project root (ignored by Git):

```env
GEMINI_API_KEY=your_gemini_api_key
RAZORPAY_KEY_ID=your_razorpay_key_id
SMTP_USER=your_gmail_address
SMTP_PASS=your_gmail_app_password
PORT=8000
```

### 4. Run Locally

```bash
python server.py
```

Open `http://localhost:8000` in your browser.

---

## Deployment Architecture

- **Frontend (Vercel):** Deployed directly as a static site from `main`. `js/config/api.js` automatically routes API calls to `https://nammalocal.onrender.com` when not running on `localhost`.
- **Backend (Render):** Runs `python server.py` as a Web Service with `GEMINI_API_KEY`, `RAZORPAY_KEY_ID`, `SMTP_USER`, and `SMTP_PASS` configured in Render Environment Variables.

---

## Security & Development Notes

- Only Supabase publishable keys and Razorpay public Key IDs are exposed to the client; `GEMINI_API_KEY` and `SMTP_PASS` remain strictly server-side.
- All user-entered content is rendered safely with `textContent` (never raw `innerHTML`) and protected by Supabase Row Level Security (RLS).
