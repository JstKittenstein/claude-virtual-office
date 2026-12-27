# Claude Virtual Office — furnished, brighter 3D scene patch

This patch replaces `apps/web/src/components/office-scene.tsx`.

## Changes
- Added a compact lounge sofa with cushions along the side wall.
- Added a small sideboard with colorful front panels and a decorative accent.
- Kept the center of the room open for Idle character movement.
- Shifted the floor to warm sand, walls to sage green, desks to honey wood, and adjusted lighting toward soft warm daylight.
- Kept smooth solid materials (no noisy tiled textures), soft contact shadows, and the one-character-per-employee behavior.

## Apply
Copy `apps/web/src/components/office-scene.tsx` from this ZIP into the same path in your repository.

No backend, database, extension, environment, or dependency files are changed.

## Verify
From `apps/web`, run `npm run typecheck`, `npm run lint`, and `npm run build`.
