import opencascade from 'replicad-opencascadejs';
import wasmUrl from 'replicad-opencascadejs/wasm?url';
import { drawCircle, makeBaseBox, setOC, Sketcher, type Shape3D } from 'replicad';
import type { WheelDesign } from '../model/wheelSchema';

type CadRequest =
  | { id: string; type: 'kernel-smoke-test' }
  | { id: string; type: 'wheel-interface-step'; design: WheelDesign }
  | { id: string; type: 'wheel-barrel-step'; design: WheelDesign };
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

const workerScope = self as unknown as {
  addEventListener: (type: 'message', listener: (event: MessageEvent<CadRequest>) => void) => void;
  postMessage: (message: CadResponse, transfer?: Transferable[]) => void;
};

workerScope.addEventListener('message', async (event: MessageEvent<CadRequest>) => {
  const request = event.data;
  if (!request || typeof request.id !== 'string') return;
  if (request.type !== 'kernel-smoke-test' && request.type !== 'wheel-interface-step' && request.type !== 'wheel-barrel-step') return;

  try {
    await initializeKernel();

    let solid;
    let fileName: string;
    let description: string | undefined;
    if (request.type === 'wheel-barrel-step') {
      const design = request.design;
      const outerRadiusMm = design.diameterInches * 25.4 / 2;
      const wallMm = design.barrelWallThicknessMm;
      const innerRadiusMm = outerRadiusMm - wallMm;
      const halfWidthMm = design.widthInches * 25.4 / 2;
      const lipDepthMm = design.outerLipDepthMm;
      const innerLipDepthMm = design.innerLipDepthMm;
      const dropDepthMm = design.dropCenterDepthMm;
      const dropHalfWidthMm = design.dropCenterWidthMm / 2;
      const dropRadiusMm = outerRadiusMm - dropDepthMm;
      if (![outerRadiusMm, innerRadiusMm, halfWidthMm, lipDepthMm, innerLipDepthMm, dropDepthMm, dropHalfWidthMm].every(Number.isFinite) ||
          innerRadiusMm <= 0 || dropRadiusMm <= innerRadiusMm ||
          lipDepthMm + innerLipDepthMm >= halfWidthMm * 2 ||
          dropHalfWidthMm >= halfWidthMm - Math.max(lipDepthMm, innerLipDepthMm)) {
        throw new Error('Barrel section dimensions are invalid or overlap.');
      }
      const sketcher = new Sketcher('XZ');
      const profile = sketcher
        .movePointerTo([innerRadiusMm, -halfWidthMm])
        .lineTo([outerRadiusMm, -halfWidthMm])
        .lineTo([outerRadiusMm, -halfWidthMm + lipDepthMm])
        .lineTo([dropRadiusMm, -halfWidthMm + lipDepthMm])
        .lineTo([dropRadiusMm, -dropHalfWidthMm])
        .lineTo([outerRadiusMm, -dropHalfWidthMm])
        .lineTo([outerRadiusMm, dropHalfWidthMm])
        .lineTo([dropRadiusMm, dropHalfWidthMm])
        .lineTo([dropRadiusMm, halfWidthMm - innerLipDepthMm])
        .lineTo([outerRadiusMm, halfWidthMm - innerLipDepthMm])
        .lineTo([outerRadiusMm, halfWidthMm])
        .lineTo([innerRadiusMm, halfWidthMm])
        .close();
      solid = profile.revolve([0, 0, 1], { origin: [0, 0, 0] });
      const barrelBounds = solid.boundingBox;
      const barrelSolidCount = solid.solids.length;
      if (barrelSolidCount !== 1 ||
          Math.abs(barrelBounds.width - outerRadiusMm * 2) > 0.05 ||
          Math.abs(barrelBounds.height - outerRadiusMm * 2) > 0.05 ||
          Math.abs(barrelBounds.depth - halfWidthMm * 2) > 0.05) {
        throw new Error(`Barrel B-rep validation failed: solids=${barrelSolidCount}, bounds=${barrelBounds.width.toFixed(2)} × ${barrelBounds.height.toFixed(2)} × ${barrelBounds.depth.toFixed(2)} mm.`);
      }
      fileName = `uranus-${design.id}-barrel-prototype.step`;
      description = `Validated single-solid barrel B-rep: nominal Ø${(outerRadiusMm * 2).toFixed(2)} mm × ${(halfWidthMm * 2).toFixed(2)} mm width; wall ${wallMm.toFixed(2)} mm. Bounds checked to ±0.05 mm. Prototype section only; not a standards-certified J-profile or complete wheel.`;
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
