import * as THREE from 'three';
import type { SpokeNode, Vec2, WheelDesign } from './wheelSchema';

type SpokeSample = { point: Vec2; width: number };

function sampleBranch(nodes: SpokeNode[], samplesPerSegment = 12): SpokeSample[] {
  const clean = nodes.filter((node, index) =>
    index === 0 || Math.hypot(
      node.point.x - nodes[index - 1].point.x,
      node.point.y - nodes[index - 1].point.y,
    ) > 0.001,
  );
  if (clean.length < 2) return [];

  const result: SpokeSample[] = [];
  for (let segment = 0; segment < clean.length - 1; segment += 1) {
    const start = clean[segment];
    const end = clean[segment + 1];
    const previous = clean[Math.max(0, segment - 1)];
    const next = clean[Math.min(clean.length - 1, segment + 2)];
    const defaultStart = {
      x: (end.point.x - previous.point.x) / 6,
      y: (end.point.y - previous.point.y) / 6,
    };
    const defaultEnd = {
      x: (next.point.x - start.point.x) / 6,
      y: (next.point.y - start.point.y) / 6,
    };
    const out = start.handle ?? defaultStart;
    const incoming = end.handle ?? defaultEnd;
    const curve = new THREE.CubicBezierCurve3(
      new THREE.Vector3(start.point.x, start.point.y, 0),
      new THREE.Vector3(start.point.x + out.x, start.point.y + out.y, 0),
      new THREE.Vector3(end.point.x - incoming.x, end.point.y - incoming.y, 0),
      new THREE.Vector3(end.point.x, end.point.y, 0),
    );
    for (let step = segment === 0 ? 0 : 1; step <= samplesPerSegment; step += 1) {
      const t = step / samplesPerSegment;
      const point = curve.getPoint(t);
      result.push({
        point: { x: point.x, y: point.y },
        width: THREE.MathUtils.lerp(start.width, end.width, t),
      });
    }
  }
  return result;
}

function createSpokeShape(samples: SpokeSample[]): THREE.Shape {
  const left: Vec2[] = [];
  const right: Vec2[] = [];

  samples.forEach((sample, index) => {
    const previous = samples[Math.max(0, index - 1)].point;
    const next = samples[Math.min(samples.length - 1, index + 1)].point;
    const dx = next.x - previous.x;
    const dy = next.y - previous.y;
    const length = Math.hypot(dx, dy) || 1;
    const normalX = -dy / length;
    const normalY = dx / length;
    const halfWidth = Math.min(0.15, Math.max(0.0125, sample.width / 2));
    left.push({
      x: sample.point.x + normalX * halfWidth,
      y: sample.point.y + normalY * halfWidth,
    });
    right.push({
      x: sample.point.x - normalX * halfWidth,
      y: sample.point.y - normalY * halfWidth,
    });
  });

  const shape = new THREE.Shape();
  shape.moveTo(left[0].x, left[0].y);
  left.slice(1).forEach((point) => shape.lineTo(point.x, point.y));
  right.reverse().forEach((point) => shape.lineTo(point.x, point.y));
  shape.closePath();
  return shape;
}

export function createSpokeGeometries(design: WheelDesign, widthScale = 1, depth = design.spokeThickness): THREE.ExtrudeGeometry[] {
  return design.branches.flatMap((branch) => {
    const nodes = branch.nodeIds
      .map((id) => design.nodes.find((node) => node.id === id))
      .filter((node): node is SpokeNode => Boolean(node));
    const samples = sampleBranch(nodes).map((sample) => ({ ...sample, width: sample.width * widthScale }));
    if (samples.length < 2) return [];

    const geometry = new THREE.ExtrudeGeometry(createSpokeShape(samples), {
      depth,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize: Math.min(design.edgeRadius, depth * 0.2),
      bevelThickness: Math.min(design.edgeRadius, depth * 0.2),
      curveSegments: 10,
    });
    // Center the extruded section around the wheel-face datum so front and back
    // bevels remain balanced as spoke thickness changes.
    geometry.translate(0, 0, design.faceDepth * 0.1 - depth / 2);
    geometry.computeVertexNormals();
    return [geometry];
  });
}

export function createWheelRimGeometry(design: WheelDesign): THREE.TorusGeometry {
  return new THREE.TorusGeometry(design.outerRadius * 0.91, design.outerRadius * 0.055, 20, 128);
}

export function createInnerLipGeometry(design: WheelDesign): THREE.TorusGeometry {
  return new THREE.TorusGeometry(design.innerRadius, design.outerRadius * 0.035, 16, 96);
}

export type GeometryIssue = {
  branchId: string;
  code: 'BOUNDARY_SELF_INTERSECTION' | 'TIGHT_CURVATURE' | 'WIDTH_DISCONTINUITY' | 'DUPLICATE_BRANCH' | 'MISSING_NODE_REFERENCE' | 'SHORT_BRANCH' | 'INVALID_HUB_CONNECTION' | 'INVALID_RIM_CONNECTION' | 'RIM_CONNECTION_GAP' | 'BARREL_INTERFERENCE' | 'ORPHAN_NODE' | 'BOLT_CIRCLE_OUTSIDE_PAD' | 'BORE_EXCEEDS_PAD' | 'EMPTY_PREVIEW_MESH' | 'NON_FINITE_MESH_VERTEX' | 'DEGENERATE_MESH_TRIANGLES' | 'INVALID_MESH_INDEX' | 'INVALID_MESH_INDEX_COUNT' | 'NON_FINITE_MESH_NORMAL';
  severity: 'warning' | 'error';
  message: string;
};

function cross(a: Vec2, b: Vec2, c: Vec2): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function segmentsIntersect(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const abC = cross(a, b, c);
  const abD = cross(a, b, d);
  const cdA = cross(c, d, a);
  const cdB = cross(c, d, b);
  return ((abC > 1e-7 && abD < -1e-7) || (abC < -1e-7 && abD > 1e-7)) &&
    ((cdA > 1e-7 && cdB < -1e-7) || (cdA < -1e-7 && cdB > 1e-7));
}

function offsetBoundaries(samples: SpokeSample[]) {
  const left: Vec2[] = [];
  const right: Vec2[] = [];
  samples.forEach((sample, index) => {
    const previous = samples[Math.max(0, index - 1)].point;
    const next = samples[Math.min(samples.length - 1, index + 1)].point;
    const dx = next.x - previous.x;
    const dy = next.y - previous.y;
    const length = Math.hypot(dx, dy) || 1;
    const half = Math.min(0.15, Math.max(0.0125, sample.width / 2));
    const nx = -dy / length;
    const ny = dx / length;
    left.push({ x: sample.point.x + nx * half, y: sample.point.y + ny * half });
    right.push({ x: sample.point.x - nx * half, y: sample.point.y - ny * half });
  });
  return { left, right, polygon: [...left, ...right.reverse()] };
}

export function analyzeSpokeGeometry(design: WheelDesign): GeometryIssue[] {
  const issues: GeometryIssue[] = [];
  for (const branch of design.branches) {
    const nodes = branch.nodeIds
      .map((id) => design.nodes.find((node) => node.id === id))
      .filter((node): node is SpokeNode => Boolean(node));
    const samples = sampleBranch(nodes, 24);
    if (samples.length < 3) continue;

    const { polygon } = offsetBoundaries(samples);
    let intersects = false;
    for (let i = 0; i < polygon.length && !intersects; i += 1) {
      const a = polygon[i];
      const b = polygon[(i + 1) % polygon.length];
      for (let j = i + 1; j < polygon.length; j += 1) {
        if (j === i || j === i + 1 || (i === 0 && j === polygon.length - 1)) continue;
        const c = polygon[j];
        const d = polygon[(j + 1) % polygon.length];
        if (segmentsIntersect(a, b, c, d)) { intersects = true; break; }
      }
    }
    if (intersects) issues.push({
      branchId: branch.id,
      code: 'BOUNDARY_SELF_INTERSECTION',
      severity: 'error',
      message: `${branch.id}: offset edges intersect; reduce width or soften the curve.`,
    });

    for (let i = 1; i < samples.length - 1; i += 1) {
      const a = samples[i - 1].point;
      const b = samples[i].point;
      const c = samples[i + 1].point;
      const ab = Math.hypot(b.x - a.x, b.y - a.y);
      const bc = Math.hypot(c.x - b.x, c.y - b.y);
      const ca = Math.hypot(a.x - c.x, a.y - c.y);
      const area2 = Math.abs(cross(a, b, c));
      if (area2 < 1e-8) continue;
      const radius = (ab * bc * ca) / (2 * area2);
      if (radius < samples[i].width * 0.58) {
        issues.push({
          branchId: branch.id,
          code: 'TIGHT_CURVATURE',
          severity: 'warning',
          message: `${branch.id}: tight local curvature may cause offset distortion near sample ${i}.`,
        });
        break;
      }
    }

    for (let i = 1; i < samples.length; i += 1) {
      const previous = samples[i - 1].width;
      const current = samples[i].width;
      if (Math.abs(current - previous) > 0.025) {
        issues.push({
          branchId: branch.id,
          code: 'WIDTH_DISCONTINUITY',
          severity: 'warning',
          message: `${branch.id}: rapid width transition detected; consider adding an intermediate node.`,
        });
        break;
      }
    }
  }
  return issues;
}

export type SpokeJunction = {
  id: string;
  geometry: THREE.SphereGeometry;
  position: [number, number, number];
};

export function createSpokeJunctions(design: WheelDesign): SpokeJunction[] {
  const unique = new Map(design.nodes.map((node) => [node.id, node]));
  return [...unique.values()]
    .filter((node) => node.kind === 'hub' || node.kind === 'rim')
    .map((node) => {
      const radius = node.kind === 'hub'
        ? Math.max(node.width * 0.78, design.hubRadius * 0.34)
        : Math.max(node.width * 0.82, design.outerRadius * 0.026);
      const geometry = new THREE.SphereGeometry(1, 32, 20);
      geometry.scale(radius, radius, Math.max(0.012, design.faceDepth * 0.095));
      return {
        id: node.id,
        geometry,
        position: [node.point.x, node.point.y, design.faceDepth * 0.105] as [number, number, number],
      };
    });
}

export function createHubFlangeGeometry(design: WheelDesign): THREE.CylinderGeometry {
  return new THREE.CylinderGeometry(
    design.hubRadius * 1.12,
    design.hubRadius * 1.12,
    design.faceDepth * 0.105,
    80,
  );
}

export function createRearRibGeometries(design: WheelDesign): THREE.ExtrudeGeometry[] {
  return createSpokeGeometries(design, design.rearRibWidth, 0.026).map((geometry) => {
    geometry.translate(0, 0, -design.spokeThickness / 2 - design.rearReliefDepth);
    return geometry;
  });
}

export function createRearHubGeometry(design: WheelDesign): THREE.CylinderGeometry {
  return new THREE.CylinderGeometry(
    design.hubRadius * 0.88,
    design.hubRadius * 0.88,
    0.035,
    64,
  );
}

export function createMountingPadGeometry(design: WheelDesign): THREE.ExtrudeGeometry {
  const wheelDiameterMm = design.diameterInches * 25.4;
  const radialScale = (design.outerRadius * 2) / wheelDiameterMm;
  const axialScale = 0.34 / wheelDiameterMm;
  const pcdRadius = design.pcdMm * radialScale / 2;
  const centerBoreRadius = design.centerBoreMm * radialScale / 2;
  const boltRadius = design.boltHoleDiameterMm * radialScale / 2;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, design.mountingPadRadius, 0, Math.PI * 2, false);

  const centerHole = new THREE.Path();
  centerHole.absarc(0, 0, centerBoreRadius, 0, Math.PI * 2, true);
  shape.holes.push(centerHole);

  for (let index = 0; index < design.boltHoleCount; index += 1) {
    const angle = (index / design.boltHoleCount) * Math.PI * 2;
    const hole = new THREE.Path();
    hole.absarc(Math.cos(angle) * pcdRadius, Math.sin(angle) * pcdRadius, boltRadius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: design.mountingPadDepth,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.003,
    bevelThickness: 0.003,
    curveSegments: 48,
  });
  geometry.translate(0, 0, -design.faceDepth * 0.1 - design.mountingPadDepth - design.rearReliefDepth * 0.25 + design.offsetMm * axialScale);
  geometry.computeVertexNormals();
  return geometry;
}

export function createBoltSeatGeometries(design: WheelDesign): THREE.LatheGeometry[] {
  const wheelDiameterMm = design.diameterInches * 25.4;
  const radialScale = (design.outerRadius * 2) / wheelDiameterMm;
  const axialScale = 0.34 / wheelDiameterMm;
  const pitchRadius = design.pcdMm * radialScale / 2;
  const holeRadius = design.boltHoleDiameterMm * radialScale / 2;
  const seatDepth = design.boltSeatDepth;
  const seatOuter = holeRadius + seatDepth * 1.65;
  const padBackZ = -design.faceDepth * 0.1 - design.mountingPadDepth - design.rearReliefDepth * 0.25;
  return Array.from({ length: design.boltHoleCount }, (_, index) => {
    const innerTop = design.boltSeatType === 'conical'
      ? holeRadius + seatDepth * 0.18
      : holeRadius + seatDepth * 0.38;
    const profile = design.boltSeatType === 'conical'
      ? [
          new THREE.Vector2(holeRadius, 0),
          new THREE.Vector2(seatOuter, 0),
          new THREE.Vector2(seatOuter * 0.94, seatDepth),
          new THREE.Vector2(innerTop, seatDepth),
        ]
      : [
          new THREE.Vector2(holeRadius, 0),
          new THREE.Vector2(seatOuter, 0),
          new THREE.Vector2(seatOuter * 0.92, seatDepth * 0.35),
          new THREE.Vector2(innerTop, seatDepth),
        ];
    const geometry = new THREE.LatheGeometry(profile, 40);
    geometry.rotateX(Math.PI / 2);
    const angle = (index / design.boltHoleCount) * Math.PI * 2;
    geometry.translate(Math.cos(angle) * pitchRadius, Math.sin(angle) * pitchRadius, padBackZ + 0.0005 + design.offsetMm * axialScale);
    geometry.computeVertexNormals();
    return geometry;
  });
}

export function createCenterBoreChamferGeometry(design: WheelDesign): THREE.TorusGeometry {
  const wheelDiameterMm = design.diameterInches * 25.4;
  const radialScale = (design.outerRadius * 2) / wheelDiameterMm;
  const axialScale = 0.34 / wheelDiameterMm;
  const boreRadius = design.centerBoreMm * radialScale / 2;
  const chamferRadius = design.centerBoreChamferMm * radialScale;
  const geometry = new THREE.TorusGeometry(boreRadius + chamferRadius * 0.28, Math.max(0.0015, chamferRadius * 0.18), 10, 64);
  geometry.translate(0, 0, -design.faceDepth * 0.1 - design.mountingPadDepth - design.rearReliefDepth * 0.25 + 0.001 + design.offsetMm * axialScale);
  return geometry;
}

export function getBrakeClearanceMm(design: WheelDesign): number {
  const scale = (design.outerRadius * 2) / (design.diameterInches * 25.4);
  const barrelInnerRadiusMm = (design.outerRadius * 0.96) / scale;
  return barrelInnerRadiusMm - (design.brakeDiscDiameterMm / 2 + design.caliperRadialDepthMm);
}

export function createBrakeDiscGeometry(design: WheelDesign): THREE.CylinderGeometry {
  const scale = (design.outerRadius * 2) / (design.diameterInches * 25.4);
  const geometry = new THREE.CylinderGeometry(
    design.brakeDiscDiameterMm * scale / 2,
    design.brakeDiscDiameterMm * scale / 2,
    design.brakeDiscThicknessMm * scale,
    96,
  );
  geometry.rotateX(Math.PI / 2);
  geometry.translate(0, 0, -design.faceDepth * 0.1 - design.mountingPadDepth - 0.055);
  return geometry;
}

export function createCaliperEnvelopeGeometry(design: WheelDesign): THREE.BoxGeometry {
  const scale = (design.outerRadius * 2) / (design.diameterInches * 25.4);
  const discRadius = design.brakeDiscDiameterMm * scale / 2;
  const radialDepth = design.caliperRadialDepthMm * scale;
  const axialWidth = design.caliperAxialWidthMm * scale;
  const geometry = new THREE.BoxGeometry(radialDepth, radialDepth * 1.55, axialWidth);
  geometry.translate(discRadius + radialDepth * 0.42, 0, -design.faceDepth * 0.1 - design.mountingPadDepth - 0.055);
  return geometry;
}

/** Structural diagnostic helpers and preview-only revolved barrel section. Axial dimensions are scaled against nominal wheel width. */
export function createBarrelProfileGeometry(design: WheelDesign): THREE.LatheGeometry {
  const axialLength = (design.widthInches / design.diameterInches) * 0.34;
  const widthMm = design.widthInches * 25.4;
  const axial = (valueMm: number) => valueMm / widthMm * axialLength;
  const radial = (valueMm: number) => valueMm / (design.diameterInches * 25.4) * design.outerRadius * 2;
  const half = axialLength / 2;
  const outer = design.outerRadius * 0.96;
  const wall = radial(design.barrelWallThicknessMm);
  const flange = radial(8);
  const drop = radial(design.dropCenterDepthMm);
  const dropHalf = Math.min(half - axial(8), axial(design.dropCenterWidthMm) / 2);
  const outerLip = axial(design.outerLipDepthMm);
  const innerLip = axial(design.innerLipDepthMm);
  const profile = [
    new THREE.Vector2(outer - wall, -half),
    new THREE.Vector2(outer, -half),
    new THREE.Vector2(outer, -half + outerLip * 0.35),
    new THREE.Vector2(outer - flange, -half + outerLip),
    new THREE.Vector2(outer - flange, -dropHalf),
    new THREE.Vector2(outer - drop, -dropHalf),
    new THREE.Vector2(outer - drop, dropHalf),
    new THREE.Vector2(outer - flange, dropHalf),
    new THREE.Vector2(outer - flange, half - innerLip),
    new THREE.Vector2(outer, half - innerLip * 0.35),
    new THREE.Vector2(outer, half),
    new THREE.Vector2(outer - wall, half),
    new THREE.Vector2(outer - wall, -half),
  ];
  const geometry = new THREE.LatheGeometry(profile, 128);
  geometry.rotateX(Math.PI / 2);
  geometry.computeVertexNormals();
  return geometry;
}

export function analyzeStructuralIntegration(design: WheelDesign): GeometryIssue[] {
  const issues: GeometryIssue[] = [];
  const referenced = new Set<string>();
  const branchSignatures = new Set<string>();

  for (const branch of design.branches) {
    const ids = branch.nodeIds;
    ids.forEach((id) => referenced.add(id));
    const signature = [...ids].sort().join('|');
    if (branchSignatures.has(signature)) {
      issues.push({ branchId: branch.id, code: 'DUPLICATE_BRANCH', severity: 'warning', message: `${branch.id}: duplicate branch topology detected.` });
    }
    branchSignatures.add(signature);

    const nodes = ids.map((id) => design.nodes.find((node) => node.id === id));
    if (nodes.some((node) => !node)) {
      issues.push({ branchId: branch.id, code: 'MISSING_NODE_REFERENCE', severity: 'error', message: `${branch.id}: references a node that no longer exists.` });
      continue;
    }
    const validNodes = nodes.filter((node): node is SpokeNode => Boolean(node));
    if (validNodes.length < 2) {
      issues.push({ branchId: branch.id, code: 'SHORT_BRANCH', severity: 'error', message: `${branch.id}: at least two nodes are required to form a spoke branch.` });
      continue;
    }
    if (validNodes[0].kind !== 'hub') {
      issues.push({ branchId: branch.id, code: 'INVALID_HUB_CONNECTION', severity: 'warning', message: `${branch.id}: branch does not begin at a hub junction.` });
    }
    if (validNodes[validNodes.length - 1].kind !== 'rim') {
      issues.push({ branchId: branch.id, code: 'INVALID_RIM_CONNECTION', severity: 'warning', message: `${branch.id}: branch does not terminate at a rim junction.` });
    }
    const end = validNodes[validNodes.length - 1];
    const endRadius = Math.hypot(end.point.x, end.point.y) + end.width / 2;
    const barrelInnerRadius = design.outerRadius * 0.96 -
      (design.barrelWallThicknessMm / (design.diameterInches * 25.4)) * design.outerRadius * 2;
    if (endRadius < barrelInnerRadius - 0.055) {
      issues.push({ branchId: branch.id, code: 'RIM_CONNECTION_GAP', severity: 'warning', message: `${branch.id}: spoke endpoint may not reach the barrel inner wall.` });
    }
    if (endRadius > barrelInnerRadius + 0.09) {
      issues.push({ branchId: branch.id, code: 'BARREL_INTERFERENCE', severity: 'error', message: `${branch.id}: spoke endpoint extends beyond the barrel inner-wall envelope.` });
    }
  }

  for (const node of design.nodes) {
    if (!referenced.has(node.id)) {
      issues.push({ branchId: 'TOPOLOGY', code: 'ORPHAN_NODE', severity: 'warning', message: `${node.id}: node is not referenced by any branch.` });
    }
  }

  const scale = (design.outerRadius * 2) / (design.diameterInches * 25.4);
  const pcdRadius = design.pcdMm * scale / 2;
  const boltRadius = design.boltHoleDiameterMm * scale / 2;
  if (pcdRadius + boltRadius > design.mountingPadRadius) {
    issues.push({ branchId: 'MOUNTING', code: 'BOLT_CIRCLE_OUTSIDE_PAD', severity: 'error', message: 'Bolt-hole envelope exceeds the mounting pad boundary.' });
  }
  const boreRadius = design.centerBoreMm * scale / 2;
  if (boreRadius >= design.mountingPadRadius) {
    issues.push({ branchId: 'MOUNTING', code: 'BORE_EXCEEDS_PAD', severity: 'error', message: 'Center bore reaches or exceeds the mounting pad boundary.' });
  }
  return issues;
}

/**
 * Audits generated preview meshes for basic numerical integrity.
 * This is not a watertight/manifold, CAD-kernel, strength, or manufacturing validation.
 */
export function analyzeGeneratedPreviewMeshes(design: WheelDesign): GeometryIssue[] {
  const issues: GeometryIssue[] = [];
  const meshes: Array<{ id: string; geometry: THREE.BufferGeometry }> = [
    ...createSpokeGeometries(design).map((geometry, index) => ({ id: `SPOKE_${index + 1}`, geometry })),
    ...createRearRibGeometries(design).map((geometry, index) => ({ id: `REAR_RIB_${index + 1}`, geometry })),
    ...createSpokeJunctions(design).map((item) => ({ id: `JUNCTION_${item.id}`, geometry: item.geometry })),
    ...createBoltSeatGeometries(design).map((geometry, index) => ({ id: `BOLT_SEAT_${index + 1}`, geometry })),
    { id: 'BARREL', geometry: createBarrelProfileGeometry(design) },
    { id: 'OUTER_RIM', geometry: createWheelRimGeometry(design) },
    { id: 'INNER_LIP', geometry: createInnerLipGeometry(design) },
    { id: 'HUB_FLANGE', geometry: createHubFlangeGeometry(design) },
    { id: 'REAR_HUB', geometry: createRearHubGeometry(design) },
    { id: 'MOUNTING_PAD', geometry: createMountingPadGeometry(design) },
    { id: 'CENTER_BORE_CHAMFER', geometry: createCenterBoreChamferGeometry(design) },
    { id: 'BRAKE_DISC', geometry: createBrakeDiscGeometry(design) },
    { id: 'CALIPER_ENVELOPE', geometry: createCaliperEnvelopeGeometry(design) },
  ];

  for (const { id, geometry } of meshes) {
    try {
      const position = geometry.getAttribute('position');
      if (!position || position.count < 3) {
        issues.push({ branchId: id, code: 'EMPTY_PREVIEW_MESH', severity: 'error', message: `${id}: generated preview mesh has insufficient vertex data.` });
        continue;
      }

      let nonFiniteVertices = false;
      for (let vertex = 0; vertex < position.count; vertex += 1) {
        if (!Number.isFinite(position.getX(vertex)) || !Number.isFinite(position.getY(vertex)) || !Number.isFinite(position.getZ(vertex))) {
          nonFiniteVertices = true;
          break;
        }
      }
      if (nonFiniteVertices) {
        issues.push({ branchId: id, code: 'NON_FINITE_MESH_VERTEX', severity: 'error', message: `${id}: generated preview mesh contains non-finite vertex coordinates.` });
      }

      const normal = geometry.getAttribute('normal');
      if (normal) {
        let invalidNormal = false;
        for (let vertex = 0; vertex < normal.count; vertex += 1) {
          if (!Number.isFinite(normal.getX(vertex)) || !Number.isFinite(normal.getY(vertex)) || !Number.isFinite(normal.getZ(vertex))) {
            invalidNormal = true;
            break;
          }
        }
        if (invalidNormal) {
          issues.push({ branchId: id, code: 'NON_FINITE_MESH_NORMAL', severity: 'error', message: `${id}: generated preview mesh contains non-finite vertex normals.` });
        }
      }

      const index = geometry.getIndex();
      const elementCount = index ? index.count : position.count;
      if (elementCount % 3 !== 0) {
        issues.push({ branchId: id, code: 'INVALID_MESH_INDEX_COUNT', severity: 'error', message: `${id}: mesh element count is not divisible into complete triangles.` });
      }

      let invalidIndices = 0;
      if (index) {
        for (let item = 0; item < index.count; item += 1) {
          const vertexIndex = index.getX(item);
          if (!Number.isInteger(vertexIndex) || vertexIndex < 0 || vertexIndex >= position.count) invalidIndices += 1;
        }
      }

      let degenerate = 0;
      const triangleCount = Math.floor(elementCount / 3);
      const a = new THREE.Vector3();
      const ab = new THREE.Vector3();
      const ac = new THREE.Vector3();
      const crossProduct = new THREE.Vector3();
      for (let triangle = 0; triangle < triangleCount; triangle += 1) {
        const ia = index ? index.getX(triangle * 3) : triangle * 3;
        const ib = index ? index.getX(triangle * 3 + 1) : triangle * 3 + 1;
        const ic = index ? index.getX(triangle * 3 + 2) : triangle * 3 + 2;
        if (ia >= position.count || ib >= position.count || ic >= position.count || ia < 0 || ib < 0 || ic < 0) continue;
        a.fromBufferAttribute(position, ia);
        ab.fromBufferAttribute(position, ib).sub(a);
        ac.fromBufferAttribute(position, ic).sub(a);
        const areaSquared = crossProduct.crossVectors(ab, ac).lengthSq();
        if (!Number.isFinite(areaSquared) || areaSquared < 1e-18) degenerate += 1;
      }

      if (invalidIndices > 0) {
        issues.push({ branchId: id, code: 'INVALID_MESH_INDEX', severity: 'error', message: `${id}: ${invalidIndices} index value(s) reference missing vertices.` });
      }
      if (degenerate > 0) {
        issues.push({ branchId: id, code: 'DEGENERATE_MESH_TRIANGLES', severity: 'warning', message: `${id}: ${degenerate} degenerate or numerically invalid triangle(s) detected in the preview mesh.` });
      }
    } finally {
      geometry.dispose();
    }
  }
  return issues;
}
