import opencascade from 'replicad-opencascadejs';
import wasmUrl from 'replicad-opencascadejs/wasm?url';
import { drawCircle, exportSTEP, makeBaseBox, setOC, Sketcher, type Shape3D } from 'replicad';
import type { WheelDesign } from '../model/wheelSchema';

type CadRequest =
  | { id: string; type: 'kernel-smoke-test' }
  | { id: string; type: 'wheel-interface-step'; design: WheelDesign }
  | { id: string; type: 'wheel-barrel-step'; design: WheelDesign }
  | { id: string; type: 'wheel-spoke-prototype-step'; design: WheelDesign };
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
  if (request.type !== 'kernel-smoke-test' && request.type !== 'wheel-interface-step' && request.type !== 'wheel-barrel-step' && request.type !== 'wheel-spoke-prototype-step') return;

  try {
    await initializeKernel();


    if (request.type === 'wheel-spoke-prototype-step') {
      const design = request.design;
      const radialScaleMm = (design.diameterInches * 25.4 / 2) / design.outerRadius;
      // Axial conversion is explicit and provisional until a physical face datum is specified.
      const axialScaleMm = 100;
      const thicknessMm = design.spokeThickness * axialScaleMm;
      const faceDatumZ = design.faceDepth * 0.1 * axialScaleMm;
      if (!Number.isFinite(radialScaleMm) || radialScaleMm <= 0 ||
          !Number.isFinite(thicknessMm) || thicknessMm <= 0 || thicknessMm > 40 ||
          !Number.isFinite(faceDatumZ)) throw new Error('Spoke physical mapping produced invalid dimensions.');

      const shapes: Array<{ shape: Shape3D; name: string; color: string }> = [];
      const orient = (a: {x:number;y:number}, b: {x:number;y:number}, c: {x:number;y:number}) =>
        (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
      const intersects = (a: {x:number;y:number}, b: {x:number;y:number}, c: {x:number;y:number}, d: {x:number;y:number}) => {
        const abC=orient(a,b,c), abD=orient(a,b,d), cdA=orient(c,d,a), cdB=orient(c,d,b);
        return ((abC>1e-8 && abD< -1e-8)||(abC< -1e-8 && abD>1e-8)) &&
          ((cdA>1e-8 && cdB< -1e-8)||(cdA< -1e-8 && cdB>1e-8));
      };

      for (const branch of design.branches) {
        const nodes = branch.nodeIds.map((nodeId) => design.nodes.find((node) => node.id === nodeId));
        if (nodes.some((node) => !node) || nodes.length < 2) throw new Error(`Branch ${branch.id} references missing nodes or is too short.`);
        const validNodes = nodes.filter((node): node is NonNullable<typeof node> => Boolean(node));
        const samples: Array<{x:number;y:number;width:number}> = [];
        for (let segment=0; segment<validNodes.length-1; segment+=1) {
          const start=validNodes[segment], end=validNodes[segment+1];
          const previous=validNodes[Math.max(0,segment-1)], next=validNodes[Math.min(validNodes.length-1,segment+2)];
          const out=start.handle ?? {x:(end.point.x-previous.point.x)/6,y:(end.point.y-previous.point.y)/6};
          const incoming=end.handle ?? {x:(next.point.x-start.point.x)/6,y:(next.point.y-start.point.y)/6};
          for(let step=segment===0?0:1;step<=20;step+=1) {
            const t=step/20,u=1-t;
            const x=u*u*u*start.point.x+3*u*u*t*(start.point.x+out.x)+3*u*t*t*(end.point.x-incoming.x)+t*t*t*end.point.x;
            const y=u*u*u*start.point.y+3*u*u*t*(start.point.y+out.y)+3*u*t*t*(end.point.y-incoming.y)+t*t*t*end.point.y;
            samples.push({x:x*radialScaleMm,y:y*radialScaleMm,width:(start.width+(end.width-start.width)*t)*radialScaleMm});
          }
        }
        if(samples.length<3) throw new Error(`Branch ${branch.id} produced too few curve samples.`);
        const left: Array<{x:number;y:number}> = [], right: Array<{x:number;y:number}> = [];
        samples.forEach((sample,index)=>{
          const previous=samples[Math.max(0,index-1)],next=samples[Math.min(samples.length-1,index+1)];
          const dx=next.x-previous.x,dy=next.y-previous.y,length=Math.hypot(dx,dy)||1,half=Math.max(0.5,sample.width/2);
          left.push({x:sample.x-dy/length*half,y:sample.y+dx/length*half});
          right.push({x:sample.x+dy/length*half,y:sample.y-dx/length*half});
        });
        const polygon=[...left,...right.reverse()];
        if(polygon.length<6 || polygon.some(point=>!Number.isFinite(point.x)||!Number.isFinite(point.y))) throw new Error(`Branch ${branch.id} has an invalid outline.`);
        let area=0;
        polygon.forEach((point,index)=>{const next=polygon[(index+1)%polygon.length];area+=point.x*next.y-next.x*point.y;});
        if(Math.abs(area)<1) throw new Error(`Branch ${branch.id} outline has negligible area.`);
        for(let i=0;i<polygon.length;i+=1) {
          const a=polygon[i],b=polygon[(i+1)%polygon.length];
          for(let j=i+1;j<polygon.length;j+=1) {
            if(j===i || j===i+1 || (i===0 && j===polygon.length-1)) continue;
            if(intersects(a,b,polygon[j],polygon[(j+1)%polygon.length])) throw new Error(`Branch ${branch.id} outline self-intersects; adjust node widths or curve handles.`);
          }
        }
        const sketcher=new Sketcher('XY',faceDatumZ-thicknessMm/2);
        let drawing=sketcher.movePointerTo([polygon[0].x,polygon[0].y]);
        for(const point of polygon.slice(1)) drawing=drawing.lineTo([point.x,point.y]);
        const branchSolid=drawing.close().extrude(thicknessMm).asShape3D();
        const bounds=branchSolid.boundingBox;
        if(branchSolid.solids.length!==1 || Math.abs(bounds.depth-thicknessMm)>0.05) throw new Error(`Branch ${branch.id} failed solid/thickness validation.`);
        shapes.push({shape:branchSolid,name:`Spoke branch ${branch.id}`,color:design.finish});
      }
      if(shapes.length===0) throw new Error('No spoke branches were available for CAD export.');
      const stepBlob=exportSTEP(shapes,{unit:'MM',modelUnit:'MM'});
      const bytes=await stepBlob.arrayBuffer();
      workerScope.postMessage({
        id:request.id,ok:true,fileName:`uranus-${design.id}-spoke-branch-prototypes.step`,
        mimeType:'application/step',bytes,
        description:`Exported ${shapes.length} separate spoke-branch B-rep solid(s) in millimetres. Radial coordinates use nominal wheel radius; axial thickness uses a provisional 100 mm per preview unit mapping (${thicknessMm.toFixed(2)} mm). Branches are separate assembly components, not fused to hub or barrel; not a complete wheel or manufacturing validation.`
      } satisfies CadResponse,[bytes]);
      return;
    }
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
