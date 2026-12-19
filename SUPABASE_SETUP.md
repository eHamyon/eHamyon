# eHamyon Supabase setup

## 1. Configure the project

1. Create a Supabase project.
2. In **Project Settings → API**, copy the project URL and the publishable key (or legacy anon key).
3. In the repository folder, copy the included `.env.example` file to `.env.local`, then fill in:

   ```dotenv
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=your-public-publishable-key
   ```

   Restart Vite after changing the environment file. `.env.local` is ignored by git. Never put a `service_role` key in a `VITE_` variable or browser code.

## 2. Create the database

Run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL Editor. It creates the profile and finance tables, per-user RLS policies, atomic wallet/debt/transaction RPCs, zero-balance starter wallets and categories, and enables Realtime for finance tables.

New users receive three empty wallets; no sample amounts or sample transactions are inserted. Every record is scoped to `auth.uid()`. Wallet balance changes and corresponding ledger rows are performed together by database functions.

## 3. Email registration, username login

Registration requests an email address, username, and password. Login requests only username and password. Supabase Auth remains the identity provider; the `login-by-username` Edge Function looks up the registered email on the server, signs in with Supabase Auth, and returns only the session tokens. The email mapping and service-role key are never sent to the browser. Account profiles are protected by RLS, and login attempts are rate-limited in the database.

In **Authentication → Providers → Email**, enable email/password sign-in. Email confirmation may remain enabled; when enabled, users must confirm the registration email before they can log in. Configure a production SMTP provider before public launch. Users can change their password while signed in from Settings; a password-recovery flow is not included yet.

Set Supabase's minimum password length to at least 8 characters and configure Auth rate limits/CAPTCHA appropriate to your deployment. Username login allows up to 10 attempts per rate-limit key in a 10-minute window; Supabase Auth's own signup and email-confirmation limits are separate. The Edge Function uses the server-provided `SUPABASE_SERVICE_ROLE_KEY`; never copy it into a `VITE_` variable or browser code.

Deploy the username login function from the repository root:

```powershell
supabase login
supabase link --project-ref your-project-id
supabase functions deploy login-by-username
```

The function uses the Supabase URL, anon key, and service-role key provided to Edge Functions by Supabase. It does not need the service-role key in `.env.local`.

## 4. Run and verify

```powershell
npm install
npm run dev
npm test
npm run build
```

Supabase Auth persists the session using its supported browser storage, restores sessions on return, and refreshes tokens. The finance store reads and writes PostgreSQL; Realtime refreshes records changed by another signed-in device. The old IndexedDB database is left untouched, but is not automatically uploaded: it may contain seeded sample balances, so review/export its contents before any deliberate migration.

Live registration, username login, RLS, and synchronization require a real project URL/key, the SQL migration above, and the deployed `login-by-username` Edge Function. Until `.env.local` is configured, the app displays a setup screen rather than falling back to local/demo financial data.
