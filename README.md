# Claude Virtual Office — natural idle activity patch

This patch replaces `apps/web/src/components/office-scene.tsx`.

## Idle behavior
Idle characters no longer all circle the center. Each employee receives a stable activity based on their employee ID and desk:
- Walkers follow a broad perimeter route around the room, pass by the lounge and sideboard, and pause at waypoints.
- One may nap on the sofa with a small sleep cue.
- One takes a coffee break by the sideboard.
- One waters a plant with a watering can.
- One checks a phone.
- One reads a book near the lounge.

The role assignment is deterministic, so characters do not randomly switch activities on every render. Working employees stay at their desks; Offline employees remain absent from the 3D scene. One character instance per employee is preserved.

## Apply
Copy `apps/web/src/components/office-scene.tsx` from this ZIP into the same path in your repository.

No backend, database, extension, environment, or dependency files are changed.

## Verify
From `apps/web`, run `npm run typecheck`, `npm run lint`, and `npm run build`, then inspect the scene on desktop and mobile.
