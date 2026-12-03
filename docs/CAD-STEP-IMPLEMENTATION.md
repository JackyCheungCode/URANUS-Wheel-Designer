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


### Implemented: canonical millimetre mounting-interface prototype

- The CAD worker now accepts the current `WheelDesign` and creates a real OpenCascade B-rep mounting interface in millimetres.
- The mounting pad is created from a circular sketch and extrusion. The centre bore and each PCD bolt hole are cut with separate cylindrical B-rep tools; no preview mesh is converted.
- The pad radius is derived from the existing normalized `mountingPadRadius / outerRadius` ratio and nominal wheel diameter. The current schema does not define mounting-pad thickness in millimetres, so this prototype uses an explicit **12 mm provisional thickness**. This value is not a released engineering specification.
- The editor exposes **STEP · MOUNTING INTERFACE**. The file name and status identify this as an interface prototype, not a complete wheel.
- The worker rejects non-finite dimensions and a bolt-hole envelope that does not fit inside the pad before attempting the boolean cuts.

### Remaining CAD build sequence

1. Define controlled physical dimensions for all face, hub, spoke and barrel parameters; normalized preview values must not silently become manufacturing dimensions.
2. Build a standards-reviewed barrel cross-section and revolve it into a B-rep.
3. Convert spoke branch curves into closed CAD profiles, extrude/loft them, and fuse them to the hub and barrel with explicit boolean-failure handling.
4. Add specified seat/chamfer geometry, then validate solid topology, volume, bounding dimensions and hole measurements.
5. Run browser WASM tests and reopen STEP in an independent CAD application. CI build success alone is not runtime validation.


### Implemented: revolved barrel-section STEP prototype

- Added a separate `STEP · BARREL PROTOTYPE` action and worker request. The barrel is built from a closed radial/axial sketch using Replicad `Sketcher`, then revolved around the wheel axis into an OpenCascade B-rep.
- Physical mapping used by this prototype: nominal diameter × 25.4 defines the outside diameter; width in inches × 25.4 defines axial width; `barrelWallThicknessMm`, `outerLipDepthMm`, `innerLipDepthMm`, `dropCenterWidthMm`, and `dropCenterDepthMm` define the section.
- The worker rejects invalid or overlapping section dimensions. Before STEP export it requires exactly one solid and checks the bounding box against nominal diameter and width with a 0.05 mm tolerance.
- This is an internally consistent parametric prototype section, **not** a standards-certified J-profile, bead-seat profile, pressure/impact design, or complete wheel. The nominal diameter is being used as the prototype's outside-diameter reference; a manufacturing specification must separately define bead-seat diameter and full rim contour.

### CAD prototype status

The editor can currently export two separate STEP prototypes:
- Mounting interface: pad, centre bore, and PCD bolt holes created by B-rep extrusion and boolean cuts. Pad thickness remains provisional at 12 mm.
- Barrel: revolved single-solid B-rep with topology-count and bounding-box checks.

Neither file is a complete wheel. The next gate is to define the physical face/hub datum and spoke thickness in millimetres, then build branch profiles and fuse them into the barrel and mounting interface. A successful CI build does not yet prove browser WASM execution or independent CAD application import.


### Implemented: parametric spoke-branch B-rep prototype

- Added a CAD worker request that reads the active `WheelDesign` branch topology and Bézier node/handle data. Each branch is sampled as a cubic Bézier centreline, with node widths interpolated along the curve; the offset boundaries are assembled into a closed 2D profile.
- Each profile is converted to a Replicad sketch and extruded into its own OpenCascade solid. STEP export uses the Replicad assembly exporter with explicit `MM` model/export units and branch component names.
- The worker rejects missing node references, insufficient samples, non-finite or negligible-area profiles, detected outline self-intersections, failed solid creation, and thickness/bounding checks.
- The current design schema does not define an engineering face datum or physical spoke thickness. For this prototype only, radial coordinates are mapped against nominal wheel radius, while axial thickness and face datum use an explicitly provisional 100 mm per preview axial unit. The resulting default spoke thickness is therefore a prototype mapping, not an approved manufacturing dimension.
- Branches are exported as separate named assembly components. They are **not fused to one another, the mounting interface, or the barrel**; this avoids silently accepting coincident split-junction geometry as a valid boolean union.
- The editor exposes `STEP · SPOKE BRANCHES`. This export is a geometry-development prototype, not a complete wheel.

### Next CAD integration gate

1. Define a controlled physical datum and millimetre parameters for face position, spoke thickness, and hub geometry.
2. Resolve shared split-node topology into a single watertight spoke network rather than overlapping branch solids.
3. Create the hub as a physical B-rep and perform validated spoke-to-hub and spoke-to-barrel unions.
4. Resolve branch-to-barrel gaps/intersections and verify boolean result solid count and volume.
5. Add browser runtime tests, STEP round-trip checks, and independent CAD application verification.


### Full wheel STEP assembly prototype

- Added `STEP · FULL WHEEL ASSEMBLY` to the editor. The worker builds a named STEP assembly in millimetres from the active design.
- Assembly components: one stepped barrel B-rep, every current spoke branch patterned at `spokeCount` angular positions, one hub flange with the configured centre bore and bolt pattern, and one mounting pad with the configured centre bore and bolt pattern.
- The barrel cross-section was corrected. Its inner profile now follows the outer stepped profile at the configured wall thickness, including the recessed drop-centre region. The previous check incorrectly compared the drop-centre radius against the outer-lip inner radius and rejected the default 20-inch design.
- Barrel, hub, mounting pad and every spoke branch are checked as single-solid B-rep components before assembly export. STEP assembly components receive explicit names and MM units.
- **Assembly status:** the parts are exported as distinct STEP assembly components; they are not boolean-fused into one monolithic solid. The branch-to-hub and branch-to-barrel intersections are intended as prototype fit-up geometry and still require boolean-union validation, contact inspection and independent CAD round-trip testing.
- **Dimensional limitation:** radial coordinates are mapped against nominal wheel radius. The face axial datum and spoke thickness use a provisional 100 mm per normalized preview unit mapping. The mounting pad thickness remains a provisional 12 mm. These are prototype assumptions, not approved manufacturing dimensions.
- The assembly is not a certified J-profile, bead-seat design, structural analysis result, fatigue-validated wheel, or production drawing.

### Deployment packaging

- CI now builds the Vite application, compiles the Pages Functions directory into `dist/_worker.js` with Wrangler Pages Functions build, and uploads the resulting `dist/` directory as a `pages-production` GitHub Actions artifact.
- The standalone Pages project uses the already-created dedicated D1 binding `DB`. Deployment verification must include both the editor route and `/api/health` / inquiry endpoint; a static-only upload is not considered a completed deployment.


- The hub core radius is limited to the inner edge of the configured bolt-hole envelope so the central hub B-rep does not intrude into the mounting-hole pattern. The mounting pad carries the full PCD hole array.
- GitHub Actions now conditionally deploys the packaged output to the dedicated Pages project on pushes to `main` when the repository secret `CLOUDFLARE_API_TOKEN` is configured, then checks `/api/health`. The deployment step is intentionally skipped when that secret is absent; the Pages Git integration API is currently returning Cloudflare error `8000011`.
