# CAD / STEP Export Implementation Plan

## Current export boundary

The current Three.js `STLExporter` output is a normalized preview mesh. It is not a manufacturing-scale model, a watertightness-certified solid, or a STEP file. Brake discs and caliper envelopes are vehicle-side fitment references and are excluded from the wheel-only STL export.

## Kernel decision

Use **Replicad backed by OpenCascade.js** as the first browser-side B-rep integration candidate. Replicad is designed to run in modern browsers, exposes OpenCascade-backed exact boundary representations, and supports STEP export. Its documentation recommends initializing the WASM kernel and performing model computation in a Web Worker so CAD operations do not block the editor UI.

References:
- https://replicad.pages.dev/
- https://replicad.pages.dev/docs/use-as-a-library/
- https://ocjs.org/docs/about

## Proposed architecture

1. Keep Three.js / React Three Fiber as the interactive viewport and fast preview renderer.
2. Add an isolated CAD worker that initializes the OpenCascade WASM runtime once and owns all B-rep objects.
3. Build a separate CAD model from the canonical `WheelDesign` parameters. Do not convert the existing preview mesh into a supposed exact solid.
4. Construct the barrel from a revolved section profile in millimetres; construct the mounting pad and hub as analytic solids; cut the center bore, PCD holes, and defined seat profiles with boolean operations.
5. Convert each spoke branch's sampled outline into a closed sketch, extrude or loft it to the defined section thickness, then fuse it into the hub/barrel body. Treat branch intersections and fillets as explicit CAD operations with failure reporting.
6. Validate solid count, volume, bounding dimensions, and boolean completion before STEP export.
7. Export STEP from the B-rep kernel. Keep STL export as a tessellated derivative of the same B-rep model when CAD generation is available.

## Required acceptance tests

- The nominal outside diameter and width match the selected design dimensions within an explicit tolerance.
- PCD and center-bore measurements match the input dimensions.
- Bolt-hole count, diameter, and angular spacing are correct.
- The exported part contains no brake disc or caliper envelope.
- The kernel reports valid solids and positive volume; no failed boolean is silently accepted.
- STEP can be reopened in an independent CAD application and its principal dimensions re-measured.
- Browser UI remains responsive while the worker computes; cancellation and worker failure are handled.

## Known engineering gate

A valid STEP container does not certify wheel strength, fatigue life, material suitability, machining feasibility, vehicle clearance, or road legality. Before any manufacturing release, the CAD model needs engineering review, material/process specifications, tolerance definition, FEA/fatigue validation, and physical fitment verification.

## Kernel integration progress

### Implemented: isolated calibration worker

The application now includes an initial Replicad / OpenCascade.js integration:

- Dependencies are pinned to `replicad@1.2.1` and `replicad-opencascadejs@1.2.1`.
- `src/cad/cad.worker.ts` initializes the WASM kernel inside a dedicated module worker and caches the initialization promise.
- `src/cad/cadClient.ts` provides a typed request/response bridge and transfers the STEP bytes back to the main thread.
- The editor exposes a clearly labelled **CAD KERNEL TEST** action. It exports a 10 × 10 × 10 mm calibration block to STEP. This is a kernel smoke test only; it is not a wheel export.
- The worker is isolated from the interactive Three.js preview, so kernel startup and solid generation do not run on the UI thread.

### Next implementation gate

Before adding wheel geometry, verify that the production Vite build resolves the package WASM asset and that a browser can initialize the worker and produce a STEP file. Then add a canonical millimetre-based CAD model builder and independent geometry checks. The calibration block must not be presented as evidence that wheel STEP generation is complete.

### Dependency and licensing note

Replicad and its OpenCascade.js package are distributed under LGPL-2.1-only according to their published package metadata. Review the applicable license obligations and distribution model before production release.
