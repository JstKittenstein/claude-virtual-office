# Claude Virtual Office — smooth 3D scene patch

This patch replaces `apps/web/src/components/office-scene.tsx`.

## Visual cleanup
- Removed tiled procedural color/noise textures that caused the floor and walls to look striped and visually noisy on mobile.
- Uses clean, solid-color matte materials for the floor, walls, desks, and furniture.
- Keeps soft contact shadows, directional/hemisphere lighting, and detailed 3D models.
- Keeps the one-character-per-employee fix: Working employees stay at desks, Idle employees wander, Offline employees are not rendered in the scene.

## Apply
Copy `apps/web/src/components/office-scene.tsx` from this ZIP into the same path in your repository.

No backend, database, extension, environment, or dependency files are changed.

## Verify
From `apps/web`, run `npm run typecheck`, `npm run lint`, and `npm run build`.
