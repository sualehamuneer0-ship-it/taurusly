# Taurusly

Storefront (React build + custom pages) with a **Supabase** backend.

```
public/                 static site (served as-is)
  index.html            the storefront (images/videos live in assets/)
  config.js             Supabase URL + anon key (public values)
  supabase-integration.js   checkout, newsletter and rail "add to cart" glue
supabase/
  migrations/           schema, RLS policies, storage bucket
  seed.sql              product catalog
  functions/create-order    server-side validated + re-priced orders
  functions/chat            Taurus assistant (uses the catalog; optional Claude)
.github/workflows/      Pages deploy + Supabase deploy
```

## What the backend does
| Feature | How |
|---|---|
| Catalog | `products` table (public read). Seeded from the original site. |
| Checkout | Bag → **Checkout** form → `create-order` function. Prices are re-read from the DB, so they can't be tampered with. One order per currency (USD / PKR). Cash on delivery. |
| Newsletter | Footer form inserts into `newsletter_subscribers` (anon insert only, admins read). |
| Chat bot | The widget calls `chat` (set automatically from `config.js`); answers from the live catalog, uses Claude if `ANTHROPIC_API_KEY` is set. Questions are logged in `chat_logs`. |
| Admin | Add your user id to `public.admins` to read orders / subscribers and edit products from the dashboard or API. |

## Setup
1. Create a project at [supabase.com](https://supabase.com), then:
   ```bash
   npm i -g supabase            # or: brew install supabase/tap/supabase
   supabase login
   supabase link --project-ref <ref>
   supabase db push             # schema + RLS + storage
   psql "<connection string>" -f supabase/seed.sql   # or paste seed.sql into the SQL editor
   supabase functions deploy create-order
   supabase functions deploy chat
   supabase secrets set --env-file .env   # optional (ANTHROPIC_API_KEY, WHATSAPP_URL)
   ```
2. Put your **Project URL** and **anon key** in `public/config.js` (safe to publish; RLS protects the data).
3. Make yourself admin (SQL editor, after signing up a user in Auth):
   `insert into public.admins (user_id) values ('<your-auth-user-uuid>');`
4. Run locally (needs http, not `file://`): `cd public && python3 -m http.server 8080`.

## Admin panels
Sign in with a Supabase Auth user that is listed in `public.admins`
(Dashboard → Authentication → Users → add user, then run `insert into public.admins (user_id) values ('<that user id>');`).
* `/admin`: spreadsheet-style editor for products (edit, add, delete), orders, subscribers and chat logs, with CSV export.
* `/admin-orders`: order inbox showing each order's items and customer details, with a status dropdown.

## Deploy
* **Vercel:** import the repo at vercel.com/new. `vercel.json` already sets the output folder (`public`), so no framework or build settings are needed. Optionally add env vars `SUPABASE_URL` and `SUPABASE_ANON_KEY` to override `config.js` at build time.
* **Site:** repo Settings → Pages → Source: *GitHub Actions*. Optionally add repo variables `SUPABASE_URL` and `SUPABASE_ANON_KEY` so the workflow fills `config.js` for you.
* **Backend from CI (optional):** add secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` and variable `SUPABASE_PROJECT_REF`.

## Adding products without touching the design
Sign in at `/admin` and click **Add product**. Pick the section (main hoodie/zip, hoodie page, footwear, beauty, fragrance, accessory),
fill in the name and price, and upload the photos (front, back and side for hoodies and shoes). The photos go to the `product-images`
Storage bucket and the row is saved in `products`. The `publish` Edge Function then asks Vercel to rebuild, and
`scripts/build-site.mjs` writes `public/index.html` from `src/index.template.html`, re-using each section's existing markup, so new
products look exactly like the current ones.

One-time setup for the rebuild: in Vercel go to Project Settings -> Git -> Deploy Hooks, create a hook for `main`, and store its URL
as the Supabase Edge Function secret `VERCEL_DEPLOY_HOOK`. Until then products are saved but the live site only changes on the next deploy.
`public/index.html` in the repo is the fallback copy; edit `src/index.template.html` (not `public/index.html`) for layout changes.

## Known limits
* Footwear, Beauty, Fragrance and Accessories are one-size items (their pages have no size picker). Their "Add" buttons add the item to the main bag at the price stored in `products`; shoes would need a size picker to be sold by size.
* The product grid and 3D viewer are still rendered from the compiled bundle; the `products` table is the source of truth for **ordering, prices and chat**. Changing a price in the DB changes what customers are charged, but not the number printed on the page until the bundle is updated.
* Edge functions allow any origin (`_shared/cors.ts`); restrict to your domain once you have one.
* Orders are cash on delivery; there is no online payment or order-confirmation email yet.
* The bag is not persisted: it clears on reload (as before).
