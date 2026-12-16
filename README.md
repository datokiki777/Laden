# Laden

Material orders for installation vans. Vans send their list for a loading date; warehouse managers see, print and prepare them.

PWA: React + TypeScript + Vite, Supabase (Postgres, Auth, RLS, Realtime, Storage). UI in de, en, ka, ro, bg, sl.

## Develop

```bash
npm install
cp .env.example .env   # fill in Supabase URL + anon key
npm run dev
```

Without `.env` the app still runs, with a "server not connected" banner.

## Database

Migrations live in `supabase/migrations/`. Apply them with the Supabase CLI (`supabase db push`) or paste them into the SQL editor in order.

## Deploy

Every push to `main` builds and publishes to GitHub Pages (`.github/workflows/deploy.yml`).
Repository settings needed once:

- Settings > Pages > Source: **GitHub Actions**
- Settings > Secrets and variables > Actions > **Variables**: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- Custom domain **laden.dbuilder.eu**: Settings > Pages > Custom domain, plus DNS record `CNAME laden -> datokiki777.github.io`, then Enforce HTTPS. (With an Actions deploy GitHub ignores a CNAME file, so the domain lives in Settings only.)

The build uses relative paths and hash routing, so it works both on the subdomain and on `/Laden/`.

## Structure

```
src/
  components/      shared layout and UI
  features/        one folder per area: auth, van, leader, warehouse, admin
  i18n/            UI translations (catalog translations are in the database)
  lib/             supabase client, shared types
supabase/migrations/  schema, RLS, functions
```

## Catalog

`scripts/catalog_to_sql.py <Katalog.xlsx> > supabase/seed/catalog.sql` turns the reviewed Excel into an idempotent import
(ids come from the German names; items missing from the file become inactive). Run the SQL in the Supabase SQL editor.

## Admin function

Account management (create van logins with PIN, staff logins, reset passwords) runs in the Edge Function
`supabase/functions/admin-users`. Deploy it once: Supabase Dashboard > Edge Functions > Deploy a new function >
Via Editor, name `admin-users`, paste `index.ts`, Deploy. Or with the CLI: `supabase functions deploy admin-users`.

## Accounts from SQL (fallback)

Run in the Supabase SQL editor after creating the Auth user (Authentication > Users > Add user, Auto Confirm):

```sql
-- van: auth email = plate without spaces/dashes + @van.laden.app, password = 6-digit PIN
select admin_link_van('B-AB 1234', 'Gio');
-- staff: role admin | warehouse | leader; leaders get their group
select admin_set_staff('name@example.com', 'warehouse', 'Name');
select admin_set_staff('gio@example.com', 'leader', 'Gio', 'Gio');
```
