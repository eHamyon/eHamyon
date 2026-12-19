# eHamyon

A personal finance web app built with React, TypeScript, Vite, and Supabase.

## Run locally

**Requirements:** Node.js 22.12+ (Node.js 22 LTS recommended) and npm.

1. Download or clone this repository.
2. Open this repository's folder in VS Code (the folder containing `package.json`).
3. Open the VS Code terminal and run:

   ```bash
   npm install
   npm run dev
   ```

4. Open the local URL printed in the terminal, usually `http://localhost:5173`.

## Supabase setup

Real registration, login, and cloud sync require a Supabase project.

1. Copy `.env.example` to `.env.local`.
2. Add your Supabase project URL and publishable (or legacy anon) key.
3. Run `supabase/schema.sql` in the Supabase SQL Editor.
4. Follow [SUPABASE_SETUP.md](./SUPABASE_SETUP.md) to configure authentication and deploy the `login-by-username` Edge Function.

Never put a Supabase `service_role` key in frontend code or any `VITE_` environment variable. Keep `.env.local` private; it is ignored by Git.

## Verify

```bash
npm test
npm run build
```
