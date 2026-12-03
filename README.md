# URANUS 3D Wheel Designer V1.0

Independent web application for parametric forged-wheel design. This repository is separate from the existing URANUS website.

## Confirmed product baseline

- First validation model: **Split 5-Spoke**
- Interaction: **Hybrid mode (C)** — preset selection, direct 3D node editing, and numeric parameters.
- Device priority: desktop first; tablet and mobile compatibility is part of the V1.0 scope.
- Frontend: React + TypeScript + Vite
- 3D: Three.js, React Three Fiber, Drei
- Current editor state: React state; Zustand remains available for a future shared editor store.

## Implemented

- React/TypeScript/Vite application scaffold.
- Responsive editor shell with Design, Geometry and Finish tabs.
- Parametric design schema with node and branch identifiers.
- Split 5-Spoke preset represented by a shared junction and two rim branches.
- Branch geometry generated from per-node width values and bevelled Three.js extrusion.
- Live controls for diameter, repeated spoke-sector count, face depth, node X/Y coordinates, node width and material color.
- Direct 3D translation gizmo for the selected node, synchronized with the design graph.
- Basic structural geometry validation for duplicate node IDs, missing branch references, coordinate bounds, node widths, adjacent coincident nodes and radius ordering.
- GitHub Actions workflow running dependency installation, TypeScript checks and Vite production build.

## Current limitations / next implementation

- Width values are applied at each branch node, but the branch outline is still a polygonal offset; smooth width interpolation and robust miter/junction handling remain future work.
- Current validation is structural only. It does not yet certify self-intersection, spoke-to-rim clearance, minimum section thickness, stress, fatigue or manufacturability.
- Changing spoke count repeats the current Split 5-Spoke branch topology; it does not generate independently authored 6/7/8-spoke designs.
- Wheel diameter is currently configuration metadata; preview geometry is normalized and does not yet represent a manufacturing-scale dimensional model.
- Add curve handles, node/branch creation and deletion, undo/redo, project persistence, CAD export and quote workflow.
- Complete browser and device interaction testing before deployment.

## Development

```bash
npm install
npm run dev
npm run build
```

## Model architecture

- `src/model/wheelSchema.ts`: editable design graph, constraints and structural validation.
- `src/model/spokeGeometry.ts`: branch-to-mesh geometry generation.
- `src/viewport/ParametricWheel.tsx`: Three.js scene assembly.
- `src/App.tsx`: editor controls and application layout.

The design graph is kept separate from render meshes so Monoblock, 2-Piece and 3-Piece constructions can share the editor foundation.
