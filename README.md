# URANUS 3D Wheel Designer V1.0

Independent web application for parametric forged-wheel design. This repository is separate from the existing URANUS website.

## Confirmed product baseline

- First validation model: **Split 5-Spoke**
- Interaction: **Hybrid mode (C)** — preset selection, direct 3D node editing, and numeric parameters are intended to remain synchronized.
- Device priority: desktop first; tablet and mobile supported.
- Frontend: React + TypeScript + Vite
- 3D: Three.js, React Three Fiber, Drei
- State: React state in the current prototype; Zustand is reserved for the shared editor store.

## Implemented

- Vite/React/TypeScript application scaffold.
- Responsive editor shell with Design, Geometry and Finish tabs.
- Parametric wheel design schema with node and branch identifiers.
- Split 5-Spoke preset represented by a shared junction and two rim branches.
- Geometry generation from branch polylines using bevelled Three.js extrusion meshes.
- Live controls for diameter, repeated spoke-sector count, face depth, node X/Y coordinates and material color.
- Direct 3D translation gizmo for the selected spoke node, synchronized with the design graph.
- Front and side camera presets, orbit rotation and zoom.

## Current limitations / next implementation

- The selected node can be translated directly in the 3D viewport with a constrained transform gizmo or adjusted precisely with numeric sliders.
- Branch width is currently averaged along each branch; per-node variable-width interpolation is a follow-up.
- Add validation for self-intersection, spoke-to-rim clearance, minimum section thickness and manufacturability.
- Add undo/redo, project persistence, export and quote workflow.
- Verify the production build and responsive behavior in browser/device testing before deployment.

## Development

```bash
npm install
npm run dev
npm run build
```

## Model architecture

- `src/model/wheelSchema.ts`: editable design graph and parameter constraints.
- `src/model/spokeGeometry.ts`: branch-to-mesh geometry generation.
- `src/viewport/ParametricWheel.tsx`: Three.js scene assembly.
- `src/App.tsx`: current editor controls and application layout.

The design graph is kept separate from render meshes so Monoblock, 2-Piece and 3-Piece constructions can share the editor foundation.