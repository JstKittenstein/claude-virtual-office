# INSTALLATION

## Requirements
- Node.js 20.9+
- npm 10+ or pnpm 9+ (run commands from `apps/web`; no repository-wide workspace manifest is assumed)

## Environment
Create `.env.local` from `.env.example`:
```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://cyxfigtaqhezhbmvmxuy.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
```
Use the Supabase publishable key (legacy anon key is also accepted). Never add a service role/secret key.

## Install and run
```bash
cd apps/web
npm install
npm run dev
```
Open http://localhost:3000. Visit `/login` and sign in with the provisioned admin email/password. Public sign-up is intentionally not offered. Visit `/demo` for sample data without a backend connection.

## Production
```bash
npm run typecheck
npm run lint
npm run build
npm start
```
Deploy with `apps/web` as the Vercel project root and configure the same two public environment variables.

## Admin provisioning
Use the existing backend installation procedure to create a Supabase Auth user and add its UUID to `public.app_admins`. The frontend does not provision admin users or change database policies.

## Live data and pairing
The dashboard reads `employees`, `employee_status`, `activity_logs`, and permitted `extension_devices` columns. It subscribes to Realtime changes on `employee_status`. Pairing and revocation call the existing `create-pairing-code` and `revoke-device` Edge Functions with the signed-in user's access token.
