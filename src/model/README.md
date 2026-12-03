# Parametric wheel model

The model layer is deliberately independent of React and viewport components.

- `wheelSchema.ts` defines the editable design graph: nodes, branches and wheel dimensions.
- `spokeGeometry.ts` converts branch polylines into bevelled Three.js extrusion geometry.
- Node coordinates are normalized against the wheel face radius. A branch references node IDs, so shared junctions remain connected when a node is moved.
- `clampDesign` constrains user-entered dimensions before geometry generation.
- `updateNodePoint` is the model-level mutation primitive used by the forthcoming viewport node editor.

The current Split 5-Spoke preset uses one hub node, one shared split node and two rim endpoints. The renderer generates two independent but connected spoke branches per spoke sector.
