import opencascade from 'replicad-opencascadejs';
import wasmUrl from 'replicad-opencascadejs/wasm?url';
import { drawCircle, exportSTEP, makeBaseBox, setOC, Sketcher, type Shape3D } from 'replicad';
import type { WheelDesign } from '../model/wheelSchema';

type CadRequest =
  | { id: string; type: 'kernel-smoke-test' }
  | { id: string; type: 'wheel-interface-step'; design: WheelDesign }
  | { id: string; type: 'wheel-barrel-step'; design: WheelDesign }
  | { id: string; type: 'wheel-spoke-prototype-step'; design: WheelDesign }
  | { id: string; type: 'wheel-assembly-step'; design: WheelDesign };
type CadResponse =
  | { id: string; ok: true; fileName: string; mimeType: string; bytes: ArrayBuffer; description?: string }
  | { id: string; ok: false; error: string };

let kernelReady: Promise<void> | undefined;

async function initializeKernel(): Promise<void> {
  if (!kernelReady) {
    kernelReady = (async () => {
      const oc = await opencascade({ locateFile: () => wasmUrl });
      setOC(oc);
    })().catch((error: unknown) => {
      kernelReady = undefined;
      throw error;
    });
  }
  await kernelReady;
}


type AssemblyShape = { shape: Shape3D; name: string; color: string };

function buildBarrelSolid(design: WheelDesign): Shape3D {
  const outerRadiusMm = design.diameterInches * 25.4 / 2;
  const wallMm = design.barrelWallThicknessMm;
  const dropRadiusMm = outerRadiusMm - design.dropCenterDepthMm;
  const innerLipRadiusMm = outerRadiusMm - wallMm;
  const dropInnerRadiusMm = dropRadiusMm - wallMm;
  const halfWidthMm = design.widthInches * 25.4 / 2;
  const outerLipDepthMm = design.outerLipDepthMm;
  const innerLipDepthMm = design.innerLipDepthMm;
  const dropHalfWidthMm = design.dropCenterWidthMm / 2;
  if (![outerRadiusMm, wallMm, dropRadiusMm, innerLipRadiusMm, dropInnerRadiusMm, halfWidthMm,
    outerLipDepthMm, innerLipDepthMm, dropHalfWidthMm].every(Number.isFinite) ||
    wallMm <= 0 || dropRadiusMm <= wallMm || dropInnerRadiusMm <= 0 ||
    dropRadiusMm >= outerRadiusMm || outerLipDepthMm <= 0 || innerLipDepthMm <= 0 ||
    dropHalfWidthMm <= 0 || dropHalfWidthMm >= halfWidthMm - Math.max(outerLipDepthMm, innerLipDepthMm)) {
    throw new Error('Barrel section dimensions are invalid or overlap.');
  }
  const profile = new Sketcher('XZ')
    .movePointerTo([outerRadiusMm, -halfWidthMm])
    .lineTo([outerRadiusMm, -halfWidthMm + outerLipDepthMm])
    .lineTo([outerRadiusMm, -dropHalfWidthMm])
    .lineTo([dropRadiusMm, -dropHalfWidthMm])
    .lineTo([dropRadiusMm, dropHalfWidthMm])
    .lineTo([outerRadiusMm, dropHalfWidthMm])
    .lineTo([outerRadiusMm, halfWidthMm - innerLipDepthMm])
    .lineTo([outerRadiusMm, halfWidthMm])
    .lineTo([innerLipRadiusMm, halfWidthMm])
    .lineTo([innerLipRadiusMm, halfWidthMm - innerLipDepthMm])
    .lineTo([innerLipRadiusMm, dropHalfWidthMm])
    .lineTo([dropInnerRadiusMm, dropHalfWidthMm])
    .lineTo([dropInnerRadiusMm, -dropHalfWidthMm])
    .lineTo([innerLipRadiusMm, -dropHalfWidthMm])
    .lineTo([innerLipRadiusMm, -halfWidthMm + outerLipDepthMm])
    .lineTo([innerLipRadiusMm, -halfWidthMm])
    .close()
    .revolve([0, 0, 1], { origin: [0, 0, 0] });
  const bounds = profile.boundingBox;
  if (profile.solids.length !== 1 ||
      Math.abs(bounds.width - outerRadiusMm * 2) > 0.05 ||
      Math.abs(bounds.height - outerRadiusMm * 2) > 0.05 ||
      Math.abs(bounds.depth - halfWidthMm * 2) > 0.05) {
    throw new Error(`Barrel B-rep validation failed: solids=${profile.solids.length}, bounds=${bounds.width.toFixed(2)} × ${bounds.height.toFixed(2)} × ${bounds.depth.toFixed(2)} mm.`);
  }
  return profile;
}

function buildSpokeBranchSolid(
  design: WheelDesign,
  branchId: string,
  angle: number,
  radialScaleMm: number,
  thicknessMm: number,
  faceDatumZ: number,
): Shape3D {
  const branch = design.branches.find((item) => item.id === branchId);
  if (!branch) throw new Error(`Spoke branch ${branchId} is missing.`);
  const nodes = branch.nodeIds.map((nodeId) => design.nodes.find((node) => node.id === nodeId));
  if (nodes.some((node) => !node) || nodes.length < 2) throw new Error(`Branch ${branch.id} references missing nodes or is too short.`);
  const validNodes = nodes.filter((node): node is NonNullable<typeof node> => Boolean(node));
  const samples: Array<{ x: number; y: number; width: number }> = [];
  for (let segment = 0; segment < validNodes.length - 1; segment += 1) {
    const start = validNodes[segment], end = validNodes[segment + 1];
    const previous = validNodes[Math.max(0, segment - 1)];
    const next = validNodes[Math.min(validNodes.length - 1, segment + 2)];
    const out = start.handle ?? { x: (end.point.x - previous.point.x) / 6, y: (end.point.y - previous.point.y) / 6 };
    const incoming = end.handle ?? { x: (next.point.x - start.point.x) / 6, y: (next.point.y - start.point.y) / 6 };
    for (let step = segment === 0 ? 0 : 1; step <= 24; step += 1) {
      const t = step / 24, u = 1 - t;
      const x = u*u*u*start.point.x + 3*u*u*t*(start.point.x+out.x) + 3*u*t*t*(end.point.x-incoming.x) + t*t*t*end.point.x;
      const y = u*u*u*start.point.y + 3*u*u*t*(start.point.y+out.y) + 3*u*t*t*(end.point.y-incoming.y) + t*t*t*end.point.y;
      samples.push({ x: x * radialScaleMm, y: y * radialScaleMm, width: (start.width + (end.width-start.width)*t) * radialScaleMm });
    }
  }
  if (samples.length < 3) throw new Error(`Branch ${branch.id} produced too few curve samples.`);
  const left: Array<{ x: number; y: number }> = [];
  const right: Array<{ x: number; y: number }> = [];
  samples.forEach((sample, index) => {
    const previous = samples[Math.max(0, index - 1)], next = samples[Math.min(samples.length - 1, index + 1)];
    const dx = next.x - previous.x, dy = next.y - previous.y;
    const length = Math.hypot(dx, dy) || 1, half = Math.max(0.5, sample.width / 2);
    left.push({ x: sample.x - dy / length * half, y: sample.y + dx / length * half });
    right.push({ x: sample.x + dy / length * half, y: sample.y - dx / length * half });
  });
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const polygon = [...left, ...right.reverse()].map((point) => ({
    x: point.x * cos - point.y * sin,
    y: point.x * sin + point.y * cos,
  }));
  if (polygon.length < 6 || polygon.some((point) => !Number.isFinite(point.x) || !Number.isFinite(point.y))) {
    throw new Error(`Branch ${branch.id} produced an invalid outline.`);
  }
  const orient = (a: {x:number;y:number}, b: {x:number;y:number}, c: {x:number;y:number}) =>
    (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  const intersects = (a: {x:number;y:number}, b: {x:number;y:number}, c: {x:number;y:number}, d: {x:number;y:number}) => {
    const abC=orient(a,b,c), abD=orient(a,b,d), cdA=orient(c,d,a), cdB=orient(c,d,b);
    return ((abC>1e-8 && abD< -1e-8)||(abC< -1e-8 && abD>1e-8)) &&
      ((cdA>1e-8 && cdB< -1e-8)||(cdA< -1e-8 && cdB>1e-8));
  };
  let area = 0;
  polygon.forEach((point, index) => {
    const next = polygon[(index + 1) % polygon.length];
    area += point.x * next.y - next.x * point.y;
  });
  if (Math.abs(area) < 1) throw new Error(`Branch ${branch.id} outline has negligible area.`);
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    for (let j = i + 1; j < polygon.length; j += 1) {
      if (j === i + 1 || (i === 0 && j === polygon.length - 1)) continue;
      if (intersects(a, b, polygon[j], polygon[(j + 1) % polygon.length])) {
        throw new Error(`Branch ${branch.id} outline self-intersects; adjust node widths or curve handles.`);
      }
    }
  }
  let sketch = new Sketcher('XY', faceDatumZ - thicknessMm / 2).movePointerTo([polygon[0].x, polygon[0].y]);
  for (const point of polygon.slice(1)) sketch = sketch.lineTo([point.x, point.y]);
  const solid = sketch.close().extrude(thicknessMm).asShape3D();
  if (solid.solids.length !== 1 || Math.abs(solid.boundingBox.depth - thicknessMm) > 0.05) {
    throw new Error(`Branch ${branch.id} failed solid/thickness validation.`);
  }
  return solid;
}

const workerScope = self as unknown as {
  addEventListener: (type: 'message', listener: (event: MessageEvent<CadRequest>) => void) => void;
  postMessage: (message: CadResponse, transfer?: Transferable[]) => void;
};

workerScope.addEventListener('message', async (event: MessageEvent<CadRequest>) => {
  const request = event.data;
  if (!request || typeof request.id !== 'string') return;
  if (request.type !== 'kernel-smoke-test' && request.type !== 'wheel-interface-step' && request.type !== 'wheel-barrel-step' && request.type !== 'wheel-spoke-prototype-step' && request.type !== 'wheel-assembly-step') return;

  try {
    await initializeKernel();



    if (request.type === 'wheel-assembly-step') {
      const design = request.design;
      const outerRadiusMm = design.diameterInches * 25.4 / 2;
      const radialScaleMm = outerRadiusMm / design.outerRadius;
      const thicknessMm = design.spokeThickness * 100;
      const faceDatumZ = design.faceDepth * 10;
      if (![outerRadiusMm, radialScaleMm, thicknessMm, faceDatumZ].every(Number.isFinite) ||
          outerRadiusMm <= 0 || radialScaleMm <= 0 || thicknessMm <= 0 || thicknessMm > 40) {
        throw new Error('Wheel assembly dimensional mapping is invalid.');
      }
      const parts: AssemblyShape[] = [];
      const barrel = buildBarrelSolid(design);
      parts.push({ shape: barrel, name: 'Barrel - stepped prototype section', color: '#25282b' });

      for (let spokeIndex = 0; spokeIndex < design.spokeCount; spokeIndex += 1) {
        const angle = (spokeIndex / design.spokeCount) * Math.PI * 2;
        for (const branch of design.branches) {
          const spoke = buildSpokeBranchSolid(design, branch.id, angle, radialScaleMm, thicknessMm, faceDatumZ);
          parts.push({ shape: spoke, name: `Spoke ${spokeIndex + 1} - ${branch.id}`, color: design.finish });
        }
      }

      const hubRadiusMm = design.hubRadius * radialScaleMm;
      const hubThicknessMm = design.faceDepth * 0.22 * 100;
      const boreRadiusMm = design.centerBoreMm / 2;
      const boltCircleRadiusMm = design.pcdMm / 2;
      const boltHoleRadiusMm = design.boltHoleDiameterMm / 2;
      const padRadiusMm = (design.mountingPadRadius / design.outerRadius) * outerRadiusMm;
      const padThicknessMm = 12;
      if (hubRadiusMm <= boreRadiusMm || padRadiusMm <= boltCircleRadiusMm + boltHoleRadiusMm) {
        throw new Error('Hub or mounting pad dimensions cannot contain the configured bore and bolt pattern.');
      }

      let hub: Shape3D = drawCircle(hubRadiusMm)
        .sketchOnPlane('XY', -hubThicknessMm / 2)
        .extrude(hubThicknessMm)
        .asShape3D();
      const cutterStartZ = -Math.max(30, hubThicknessMm + padThicknessMm);
      const cutterLength = Math.max(60, hubThicknessMm + padThicknessMm + 30);
      const boreCutter = drawCircle(boreRadiusMm).sketchOnPlane('XY', cutterStartZ).extrude(cutterLength).asShape3D();
      hub = hub.cut(boreCutter);
      for (let index = 0; index < design.boltHoleCount; index += 1) {
        const angle = (index / design.boltHoleCount) * Math.PI * 2;
        const x = Math.cos(angle) * boltCircleRadiusMm, y = Math.sin(angle) * boltCircleRadiusMm;
        const cutter = drawCircle(boltHoleRadiusMm).sketchOnPlane('XY', cutterStartZ)
          .extrude(cutterLength).asShape3D().translate([x, y, 0]);
        hub = hub.cut(cutter);
      }
      if (hub.solids.length !== 1) throw new Error('Hub flange B-rep validation failed.');
      parts.push({ shape: hub, name: 'Hub flange - bore and bolt pattern', color: design.finish });

      let pad: Shape3D = drawCircle(padRadiusMm)
        .sketchOnPlane('XY', -14)
        .extrude(padThicknessMm)
        .asShape3D();
      const padCutterStart = -16, padCutterLength = padThicknessMm + 4;
      pad = pad.cut(drawCircle(boreRadiusMm).sketchOnPlane('XY', padCutterStart).extrude(padCutterLength).asShape3D());
      for (let index = 0; index < design.boltHoleCount; index += 1) {
        const angle = (index / design.boltHoleCount) * Math.PI * 2;
        const x = Math.cos(angle) * boltCircleRadiusMm, y = Math.sin(angle) * boltCircleRadiusMm;
        const cutter = drawCircle(boltHoleRadiusMm).sketchOnPlane('XY', padCutterStart)
          .extrude(padCutterLength).asShape3D().translate([x, y, 0]);
        pad = pad.cut(cutter);
      }
      if (pad.solids.length !== 1) throw new Error('Mounting pad B-rep validation failed.');
      parts.push({ shape: pad, name: 'Mounting pad - provisional 12 mm with PCD', color: '#8c9298' });

      const stepBlob = exportSTEP(parts, { unit: 'MM', modelUnit: 'MM' });
      const bytes = await stepBlob.arrayBuffer();
      const spokeComponentCount = design.spokeCount * design.branches.length;
      const response: CadResponse = {
        id: request.id, ok: true,
        fileName: `uranus-${design.id}-full-wheel-assembly-prototype.step`,
        mimeType: 'application/step', bytes,
        description: `STEP assembly exported in millimetres: 1 validated barrel, ${spokeComponentCount} parametric spoke-branch components across ${design.spokeCount} rotational positions, 1 hub flange and 1 mounting pad; nominal diameter ${(outerRadiusMm * 2).toFixed(2)} mm, width ${(design.widthInches * 25.4).toFixed(2)} mm. Components are separately named B-rep solids in an assembly, not boolean-fused into a monolithic wheel. Spoke thickness uses a provisional 100 mm per preview unit mapping (${thicknessMm.toFixed(2)} mm); prototype only, not manufacturing approval.`
      };
      workerScope.postMessage(response, [bytes]);
      return;
    }

    let solid;
    let fileName: string;
    let description: string | undefined;
    if (request.type === 'wheel-barrel-step') {
      solid = buildBarrelSolid(request.design);
      const outerRadiusMm = request.design.diameterInches * 25.4 / 2;
      const halfWidthMm = request.design.widthInches * 25.4 / 2;
      fileName = `uranus-${request.design.id}-barrel-prototype.step`;
      description = `Validated single-solid stepped barrel B-rep: nominal Ø${(outerRadiusMm * 2).toFixed(2)} mm × ${(halfWidthMm * 2).toFixed(2)} mm width, variable wall ${request.design.barrelWallThicknessMm.toFixed(2)} mm. Prototype section only; not a standards-certified J-profile or complete wheel.`;
    } else if (request.type === 'kernel-smoke-test') {
      // Deliberately exports a calibration primitive only. This is not wheel geometry.
      solid = makeBaseBox(10, 10, 10);
      fileName = 'uranus-cad-kernel-calibration-10mm.step';
    } else {
      const design = request.design;
      const diameterMm = design.diameterInches * 25.4;
      const padRadiusMm = (design.mountingPadRadius / design.outerRadius) * diameterMm / 2;
      const boreRadiusMm = design.centerBoreMm / 2;
      const boltCircleRadiusMm = design.pcdMm / 2;
      const boltHoleRadiusMm = design.boltHoleDiameterMm / 2;
      const padThicknessMm = 12;
      if (![diameterMm, padRadiusMm, boreRadiusMm, boltCircleRadiusMm, boltHoleRadiusMm].every(Number.isFinite) ||
          padRadiusMm <= boltCircleRadiusMm + boltHoleRadiusMm || boreRadiusMm >= padRadiusMm) {
        throw new Error('Mounting-interface dimensions are invalid or the bolt pattern does not fit inside the pad.');
      }
      const padBaseZ = -padThicknessMm / 2;
      let interfaceSolid: Shape3D = drawCircle(padRadiusMm).sketchOnPlane('XY', padBaseZ).extrude(padThicknessMm).asShape3D();
      const cutterStartZ = padBaseZ - 1;
      const cutterLength = padThicknessMm + 2;
      const centerBoreCutter = drawCircle(boreRadiusMm).sketchOnPlane('XY', cutterStartZ).extrude(cutterLength).asShape3D();
      interfaceSolid = interfaceSolid.cut(centerBoreCutter);
      for (let index = 0; index < design.boltHoleCount; index += 1) {
        const angle = (index / design.boltHoleCount) * Math.PI * 2;
        const x = Math.cos(angle) * boltCircleRadiusMm;
        const y = Math.sin(angle) * boltCircleRadiusMm;
        const boltCutter = drawCircle(boltHoleRadiusMm)
          .sketchOnPlane('XY', cutterStartZ)
          .extrude(cutterLength)
          .asShape3D()
          .translate([x, y, 0]);
        interfaceSolid = interfaceSolid.cut(boltCutter);
      }
      solid = interfaceSolid;
      fileName = `uranus-${design.id}-mounting-interface-${design.boltHoleCount}x.step`;
      description = `Millimetre-based mounting interface only: Ø${(padRadiusMm * 2).toFixed(2)} mm pad, Ø${design.centerBoreMm.toFixed(2)} mm centre bore, ${design.boltHoleCount} × Ø${design.boltHoleDiameterMm.toFixed(2)} mm on ${design.pcdMm.toFixed(2)} mm PCD, ${padThicknessMm} mm provisional pad thickness. Not a complete wheel.`;
    }
    const stepBlob = solid.blobSTEP();
    const bytes = await stepBlob.arrayBuffer();
    const response: CadResponse = {
      id: request.id,
      ok: true,
      fileName,
      mimeType: 'application/step',
      bytes,
      ...(description ? { description } : {}),
    };
    workerScope.postMessage(response, [bytes]);
  } catch (error) {
    const response: CadResponse = {
      id: request.id,
      ok: false,
      error: error instanceof Error ? error.message : 'OpenCascade CAD kernel initialization or STEP export failed.',
    };
    workerScope.postMessage(response);
  }
});
