# INSTALLATION

Requirements: Node.js 20.9+, pnpm 9+.

```bash
cd apps/web
pnpm install
cp .env.example .env.local
pnpm dev
```

Open http://localhost:3000. Without Supabase variables, an explicitly labelled demo preview is shown.

For live reads, set in `.env.local`:
```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_OR_PUBLISHABLE_KEY
```

The app reads `employees`, `employee_status`, `activity_logs` and subscribes to `employee_status`. Configure RLS and Realtime publication for the intended dashboard access. Deploy with `apps/web` as Vercel root. Never provide a Service Role key to this browser application.