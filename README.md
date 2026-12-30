# ResourceVault

A personal resource library with per-account data stored in Supabase. Sign in from another device to access the same resources.

## Local setup

Requirements: Node.js 20.9 or later and a Supabase project.

1. Install packages:

   ```bash
   npm install
   ```

2. Set up environment variables in `.env.local`:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your-key
   ```

   The project URL is the base `https://<project-ref>.supabase.co` URL. Do not include `/rest/v1/`. The publishable key is intended for browser use. Never put a Supabase service-role/secret key in a `NEXT_PUBLIC_` variable or commit it.

3. Apply [`supabase/migrations/202612300001_resource_vault_auth.sql`](./supabase/migrations/202612300001_resource_vault_auth.sql) in the Supabase SQL Editor.

4. In Supabase Authentication settings, enable email/password sign-in and set the Site URL and allowed redirect URLs for local development (`http://localhost:3000`) and the deployed app.

5. Start the app:

   ```bash
   npm run dev
   ```

   Visit [http://localhost:3000](http://localhost:3000), create an account, and confirm the email if email confirmation is enabled for the project.

## Database and privacy

The migration creates user profiles, account settings, collections, and resources with Row Level Security enabled. The policies scope reads and writes to `auth.uid()`, so signed-in users cannot access another user's records. The signup trigger creates each user's initial profile and settings row.

Resource data, tags, category names, collections, and theme preferences are stored in Supabase. Attachments are stored in the resource row as JSON data and are limited to 1 MB per file. JSON export/import is available as an additional backup.

The browser only keeps the Supabase Auth session. No service-role key or database password is needed by the app.

## Build and deploy

```bash
npm run lint
npm run build
npm start
```

Deploy to Vercel and add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the project environment variables. Add the deployed HTTPS origin to Supabase Auth's allowed redirect URLs.
