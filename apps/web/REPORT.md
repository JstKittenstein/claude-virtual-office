# REPORT

- Module: ChatGPT — frontend and 3D office.
- Branch: `feat/frontend-3d`
- Status: Implementation committed; runtime verification remains blocked by this session's network/runtime access.
- Scope: `apps/web/` only. No extension, Supabase function, migration, or shared-contract files changed.

## Implemented
- Supabase Auth email/password sign-in, persisted Supabase session, logout, protected dashboard route and admin gate using the existing employees RLS policy.
- Shared status/entity types imported from `packages/contracts/src/index.ts`; no duplicate status union.
- Live employee/status/activity reads, employee_status Realtime subscription, refresh/error/disconnected states. Live failures never substitute demo records.
- Explicit `/demo` route with isolated fixture data.
- Admin pairing-code generation via existing Edge Function, expiration display, copy action, employee selection.
- Device list using only permitted columns; admin revocation via existing Edge Function with confirmation and refresh.
- Responsive dashboard order for mobile, 3D camera reset, lower mobile DPR/shadow cost, lightweight typing arm motion.
- Updated installation and test documentation.

## Backend contract usage
- Pair code: `POST /functions/v1/create-pairing-code`, body `{employee_id}`, admin Supabase access token.
- Revoke: `POST /functions/v1/revoke-device`, body `{device_id}`, admin Supabase access token.
- Devices: `extension_devices` select only `id, employee_id, device_name, is_active, last_seen, created_at`.
- Realtime: `public.employee_status`.

## Admin authorization note
The backend exposes no dedicated admin-check RPC. The guard performs a minimal `employees` select; the existing RLS policy returns rows only to admins. This relies on the deployed seeded employee rows being present. If the owner removes every employee row, the guard will fail closed for all users until an admin-check RPC is added.

## Not implemented
- Employee CRUD, pairing workflow on extension (owned by Claude), backend or schema changes.
- Detailed activity timeline (the current panel reports recent transition count).
- Live integration test against the production project; no credentials/admin account were available to this worker.
