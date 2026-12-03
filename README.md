# URANUS 3D Wheel Designer V1.0

Independent web application for parametric forged-wheel design. This repository is separate from the existing URANUS website.

## V1.0 baseline

- First validation model: **Split 5-Spoke**
- Interaction: **Hybrid mode (C)** — preset selection, direct 3D node editing, and numeric parameters remain synchronized.
- Device priority: desktop first; tablet and mobile supported.
- Frontend: React + TypeScript + Vite
- 3D: Three.js, React Three Fiber, Drei
- State and validation: Zustand + Zod

## Hybrid editing contract

1. Start from a spoke preset.
2. Edit geometry nodes in the 3D viewport: add, delete, move nodes; adjust curve handles; edit branch topology/direction, connections and height.
3. Apply snapping, geometric constraints and mirroring.
4. Expose numeric parameters for precise editing.
5. Keep preset, node graph and numeric parameters bidirectionally synchronized and regenerate geometry immediately after edits.

## Current repository status

The initial Vite/React application scaffold and responsive 3D preview UI are in place. The current viewport is a visual prototype using a procedural split-spoke mesh. Direct node-graph editing, parametric geometry regeneration, persistence and quote submission remain implementation tasks.

## Development

```bash
npm install
npm run dev
npm run build
```

## Planned architecture

- `src/model`: parametric design schema and geometry generation
- `src/state`: editor state and synchronization
- `src/viewport`: interactive Three.js viewport and node editing
- `src/components`: editor controls and panels

The design model is kept separate from render meshes so future wheel constructions (Monoblock, 2-Piece and 3-Piece) can share the editor foundation.