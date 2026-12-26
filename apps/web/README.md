# Claude Virtual Office — Web

Frontend ownership is limited to this folder.

## Run
```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Node.js 20.9+ and pnpm 9+ are recommended. Without Supabase env values the UI uses a clearly labelled demo preview. Configure `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` for live read mode.

The client reads `employees`, `employee_status`, and `activity_logs`, and subscribes to `employee_status`. Configure RLS and Realtime publication for intended dashboard access. Never add a Service Role key to this browser app.

Pairing, revocation, and no-tab presence endpoints are intentionally not guessed because their contracts are pending backend/shared-contract delivery. The domain types are a temporary UI projection of the documented baseline; replace with shared imports once `packages/contracts/` is available.