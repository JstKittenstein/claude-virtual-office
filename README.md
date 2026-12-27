# Claude Virtual Office — 3D scene patch

This patch replaces `apps/web/src/components/office-scene.tsx`.

## Fix included
- Prevents duplicate employee meshes: `Working` employees render at their desk, `Idle` employees render only as roaming characters, and `Offline` employees are not rendered in the 3D scene.
- Uses employee IDs as stable React keys for the roaming actors.

## Visual upgrade included
- Procedural multi-frequency surface noise generated locally with Three.js `DataTexture`.
- Generated normal maps and roughness maps for floor and wall surfaces.
- Stronger contact-shadow ambient-occlusion effect and hemisphere lighting.
- More detailed character geometry (face, hair, arms, legs, shoes), rounded desk edges, keyboard, monitor, and fuller plants.
- Idle characters walk around the common area; working characters animate their arms at their desks.

## Apply
Copy the included file to:
`apps/web/src/components/office-scene.tsx`

No backend, database, extension, environment, or dependency files are changed. The patch uses the existing `three`, `@react-three/fiber`, and `@react-three/drei` dependencies.

## Verify locally
From `apps/web` run:

```bash
npm run typecheck
npm run lint
npm run build
```

Then open the dashboard on a phone and confirm the visible character count matches the number of employees whose status is `working` plus `idle` (offline employees are intentionally not shown in the 3D scene).
