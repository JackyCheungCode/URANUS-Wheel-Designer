export type Vec2 = { x: number; y: number };

export type SpokeNode = {
  id: string;
  point: Vec2;
  width: number;
  handle?: Vec2;
  kind: 'hub' | 'split' | 'rim';
};

export type SpokeBranch = {
  id: string;
  nodeIds: string[];
};

export type WheelDesign = {
  id: string;
  name: string;
  diameterInches: number;
  widthInches: number;
  offsetMm: number;
  spokeCount: number;
  faceDepth: number;
  spokeThickness: number;
  edgeRadius: number;
  rearReliefDepth: number;
  rearRibWidth: number;
  pcdMm: number;
  centerBoreMm: number;
  boltHoleCount: number;
  boltHoleDiameterMm: number;
  boltSeatType: 'conical' | 'spherical';
  boltSeatDepth: number;
  centerBoreChamferMm: number;
  mountingPadRadius: number;
  mountingPadDepth: number;
  brakeDiscDiameterMm: number;
  brakeDiscThicknessMm: number;
  caliperRadialDepthMm: number;
  caliperAxialWidthMm: number;
  outerLipDepthMm: number;
  innerLipDepthMm: number;
  dropCenterWidthMm: number;
  dropCenterDepthMm: number;
  barrelWallThicknessMm: number;
  outerRadius: number;
  innerRadius: number;
  hubRadius: number;
  barrelDepth: number;
  finish: string;
  nodes: SpokeNode[];
  branches: SpokeBranch[];
};

export const splitFiveSpokeDefault: WheelDesign = {
  id: 'ur-s5',
  name: 'Split 5-Spoke',
  diameterInches: 20,
  widthInches: 9.5,
  offsetMm: 25,
  spokeCount: 5,
  faceDepth: 0.72,
  spokeThickness: 0.16,
  edgeRadius: 0.012,
  rearReliefDepth: 0.018,
  rearRibWidth: 0.18,
  pcdMm: 114.3,
  centerBoreMm: 66.6,
  boltHoleCount: 5,
  boltHoleDiameterMm: 14,
  boltSeatType: 'conical',
  boltSeatDepth: 0.018,
  centerBoreChamferMm: 1.2,
  mountingPadRadius: 0.36,
  mountingPadDepth: 0.055,
  brakeDiscDiameterMm: 330,
  brakeDiscThicknessMm: 28,
  caliperRadialDepthMm: 65,
  caliperAxialWidthMm: 42,
  outerLipDepthMm: 18,
  innerLipDepthMm: 16,
  dropCenterWidthMm: 72,
  dropCenterDepthMm: 22,
  barrelWallThicknessMm: 5,
  outerRadius: 1,
  innerRadius: 0.48,
  hubRadius: 0.22,
  barrelDepth: 0.16,
  finish: '#b9bdc2',
  nodes: [
    { id: 'hub', point: { x: 0, y: 0.27 }, width: 0.16, kind: 'hub' },
    { id: 'split', point: { x: 0, y: 0.62 }, width: 0.12, kind: 'split' },
    { id: 'left-rim', point: { x: -0.19, y: 0.91 }, width: 0.075, kind: 'rim' },
    { id: 'right-rim', point: { x: 0.19, y: 0.91 }, width: 0.075, kind: 'rim' },
  ],
  branches: [
    { id: 'left-branch', nodeIds: ['hub', 'split', 'left-rim'] },
    { id: 'right-branch', nodeIds: ['hub', 'split', 'right-rim'] },
  ],
};

export function clampDesign(design: WheelDesign): WheelDesign {
  return {
    ...design,
    diameterInches: Math.min(24, Math.max(18, design.diameterInches)),
    widthInches: Math.min(12, Math.max(7, design.widthInches)),
    offsetMm: Math.min(60, Math.max(-30, design.offsetMm)),
    barrelDepth: (Math.min(12, Math.max(7, design.widthInches)) / Math.max(18, Math.min(24, design.diameterInches))) * 0.34,
    spokeCount: Math.min(12, Math.max(3, Math.round(design.spokeCount))),
    faceDepth: Math.min(1.1, Math.max(0.35, design.faceDepth)),
    spokeThickness: Math.min(0.28, Math.max(0.08, design.spokeThickness)),
    edgeRadius: Math.min(0.035, Math.max(0.002, Math.min(design.edgeRadius, design.spokeThickness * 0.24))),
    rearReliefDepth: Math.min(0.045, Math.max(0.006, design.rearReliefDepth)),
    rearRibWidth: Math.min(0.3, Math.max(0.08, design.rearRibWidth)),
    pcdMm: Math.min(150, Math.max(98, design.pcdMm)),
    centerBoreMm: Math.min(90, Math.max(50, design.centerBoreMm)),
    boltHoleCount: Math.min(8, Math.max(4, Math.round(design.boltHoleCount))),
    boltHoleDiameterMm: Math.min(18, Math.max(10, design.boltHoleDiameterMm)),
    boltSeatDepth: Math.min(0.035, Math.max(0.008, design.boltSeatDepth)),
    centerBoreChamferMm: Math.min(3, Math.max(0.3, design.centerBoreChamferMm)),
    mountingPadRadius: Math.min(0.46, Math.max(0.28, design.mountingPadRadius)),
    mountingPadDepth: Math.min(0.09, Math.max(0.025, design.mountingPadDepth)),
    brakeDiscDiameterMm: Math.min(420, Math.max(250, design.brakeDiscDiameterMm)),
    brakeDiscThicknessMm: Math.min(45, Math.max(18, design.brakeDiscThicknessMm)),
    caliperRadialDepthMm: Math.min(100, Math.max(40, design.caliperRadialDepthMm)),
    caliperAxialWidthMm: Math.min(65, Math.max(25, design.caliperAxialWidthMm)),
    outerLipDepthMm: Math.min(28, Math.max(10, design.outerLipDepthMm)),
    innerLipDepthMm: Math.min(28, Math.max(10, design.innerLipDepthMm)),
    dropCenterWidthMm: Math.min(110, Math.max(35, design.dropCenterWidthMm)),
    dropCenterDepthMm: Math.min(35, Math.max(10, design.dropCenterDepthMm)),
    barrelWallThicknessMm: Math.min(8, Math.max(3, design.barrelWallThicknessMm)),
    outerRadius: Math.min(1.2, Math.max(0.8, design.outerRadius)),
    innerRadius: Math.min(0.7, Math.max(0.3, design.innerRadius)),
    hubRadius: Math.min(0.32, Math.max(0.14, design.hubRadius)),
  };
}

export function validateWheelDesign(design: WheelDesign): string[] {
  const errors: string[] = [];
  const nodeIds = new Set<string>();
  if (!Number.isFinite(design.widthInches) || design.widthInches < 7 || design.widthInches > 12) errors.push('Wheel width is outside the supported preview range');
  if (!Number.isFinite(design.offsetMm) || design.offsetMm < -30 || design.offsetMm > 60) errors.push('Offset is outside the supported preview range');
  if (!Number.isFinite(design.spokeThickness) || design.spokeThickness < 0.08 || design.spokeThickness > 0.28) errors.push('Spoke thickness is outside the supported preview range');
  if (!Number.isFinite(design.edgeRadius) || design.edgeRadius < 0.002 || design.edgeRadius > 0.035) errors.push('Edge radius is outside the supported preview range');
  if (design.edgeRadius > design.spokeThickness * 0.25) errors.push('Edge radius must not exceed 25% of spoke thickness');
  if (!Number.isFinite(design.rearReliefDepth) || design.rearReliefDepth < 0.006 || design.rearReliefDepth > 0.045) errors.push('Rear relief depth is outside the preview range');
  if (!Number.isFinite(design.rearRibWidth) || design.rearRibWidth < 0.08 || design.rearRibWidth > 0.3) errors.push('Rear rib width is outside the preview range');
  if (!Number.isFinite(design.pcdMm) || design.pcdMm < 98 || design.pcdMm > 150) errors.push('PCD is outside the supported configuration range');
  if (!Number.isFinite(design.centerBoreMm) || design.centerBoreMm < 50 || design.centerBoreMm > 90) errors.push('Center bore is outside the supported configuration range');
  if (design.centerBoreMm >= design.pcdMm) errors.push('Center bore must be smaller than PCD');
  if (!Number.isInteger(design.boltHoleCount) || design.boltHoleCount < 4 || design.boltHoleCount > 8) errors.push('Bolt hole count must be between 4 and 8');
  if (!Number.isFinite(design.boltHoleDiameterMm) || design.boltHoleDiameterMm < 10 || design.boltHoleDiameterMm > 18) errors.push('Bolt hole diameter is outside the preview range');
  if (!['conical', 'spherical'].includes(design.boltSeatType)) errors.push('Unsupported bolt seat type');
  if (!Number.isFinite(design.boltSeatDepth) || design.boltSeatDepth < 0.008 || design.boltSeatDepth > 0.035) errors.push('Bolt seat depth is outside the preview range');
  if (!Number.isFinite(design.centerBoreChamferMm) || design.centerBoreChamferMm < 0.3 || design.centerBoreChamferMm > 3) errors.push('Center bore chamfer is outside the preview range');
  if (!Number.isFinite(design.mountingPadRadius) || design.mountingPadRadius < 0.28 || design.mountingPadRadius > 0.46) errors.push('Mounting pad radius is outside the preview range');
  if (!Number.isFinite(design.brakeDiscDiameterMm) || design.brakeDiscDiameterMm < 250 || design.brakeDiscDiameterMm > 420) errors.push('Brake disc diameter is outside the preview range');
  if (!Number.isFinite(design.brakeDiscThicknessMm) || design.brakeDiscThicknessMm < 18 || design.brakeDiscThicknessMm > 45) errors.push('Brake disc thickness is outside the preview range');
  if (!Number.isFinite(design.caliperRadialDepthMm) || design.caliperRadialDepthMm < 40 || design.caliperRadialDepthMm > 100) errors.push('Caliper radial depth is outside the preview range');
  if (!Number.isFinite(design.caliperAxialWidthMm) || design.caliperAxialWidthMm < 25 || design.caliperAxialWidthMm > 65) errors.push('Caliper axial width is outside the preview range');
  if (!Number.isFinite(design.outerLipDepthMm) || design.outerLipDepthMm < 10 || design.outerLipDepthMm > 28) errors.push('Outer lip depth is outside the preview range');
  if (!Number.isFinite(design.innerLipDepthMm) || design.innerLipDepthMm < 10 || design.innerLipDepthMm > 28) errors.push('Inner lip depth is outside the preview range');
  if (!Number.isFinite(design.dropCenterWidthMm) || design.dropCenterWidthMm < 35 || design.dropCenterWidthMm > 110) errors.push('Drop center width is outside the preview range');
  if (!Number.isFinite(design.dropCenterDepthMm) || design.dropCenterDepthMm < 10 || design.dropCenterDepthMm > 35) errors.push('Drop center depth is outside the preview range');
  if (!Number.isFinite(design.barrelWallThicknessMm) || design.barrelWallThicknessMm < 3 || design.barrelWallThicknessMm > 8) errors.push('Barrel wall thickness is outside the preview range');
  if (!Number.isFinite(design.mountingPadDepth) || design.mountingPadDepth < 0.025 || design.mountingPadDepth > 0.09) errors.push('Mounting pad depth is outside the preview range');

  for (const node of design.nodes) {
    if (nodeIds.has(node.id)) errors.push(`Duplicate node ID: ${node.id}`);
    nodeIds.add(node.id);
    if (!Number.isFinite(node.point.x) || !Number.isFinite(node.point.y)) {
      errors.push(`Node ${node.id} has non-finite coordinates`);
    }
    if (node.point.x < -0.35 || node.point.x > 0.35 || node.point.y < 0.15 || node.point.y > 1.05) {
      errors.push(`Node ${node.id} is outside the editable face boundary`);
    }
    if (!Number.isFinite(node.width) || node.width < 0.025 || node.width > 0.3) {
      errors.push(`Node ${node.id} has an invalid width`);
    }
    if (node.handle && (
      !Number.isFinite(node.handle.x) || !Number.isFinite(node.handle.y) ||
      Math.abs(node.handle.x) > 0.3 || Math.abs(node.handle.y) > 0.3
    )) errors.push(`Node ${node.id} has an invalid curve handle`);
  }

  for (const branch of design.branches) {
    if (branch.nodeIds.length < 2) errors.push(`Branch ${branch.id} needs at least two nodes`);
    for (const id of branch.nodeIds) {
      if (!nodeIds.has(id)) errors.push(`Branch ${branch.id} references missing node ${id}`);
    }
    const points = branch.nodeIds
      .map((id) => design.nodes.find((node) => node.id === id)?.point)
      .filter((point): point is Vec2 => Boolean(point));
    for (let index = 1; index < points.length; index += 1) {
      if (Math.hypot(points[index].x - points[index - 1].x, points[index].y - points[index - 1].y) < 0.01) {
        errors.push(`Branch ${branch.id} contains coincident adjacent nodes`);
        break;
      }
    }
  }

  if (design.innerRadius >= design.outerRadius) errors.push('Inner radius must be smaller than outer radius');
  return [...new Set(errors)];
}

export function updateNodeWidth(design: WheelDesign, nodeId: string, width: number): WheelDesign {
  return {
    ...design,
    nodes: design.nodes.map((node) =>
      node.id === nodeId ? { ...node, width: Math.min(0.3, Math.max(0.025, width)) } : node,
    ),
  };
}

export function updateNodePoint(
  design: WheelDesign,
  nodeId: string,
  point: Vec2,
): WheelDesign {
  return {
    ...design,
    nodes: design.nodes.map((node) =>
      node.id === nodeId
        ? {
            ...node,
            point: {
              x: Math.min(0.35, Math.max(-0.35, point.x)),
              y: Math.min(1.05, Math.max(0.15, point.y)),
            },
          }
        : node,
    ),
  };
}

function nextId(prefix: string, existing: string[]): string {
  let index = 1;
  while (existing.includes(`${prefix}-${index}`)) index += 1;
  return `${prefix}-${index}`;
}

export function addNodeToBranch(design: WheelDesign, branchId: string, anchorNodeId: string): WheelDesign {
  const branch = design.branches.find((item) => item.id === branchId);
  if (!branch) return design;
  const anchorIndex = branch.nodeIds.indexOf(anchorNodeId);
  if (anchorIndex < 0) return design;
  const nextIndex = anchorIndex < branch.nodeIds.length - 1 ? anchorIndex + 1 : anchorIndex - 1;
  if (nextIndex < 0) return design;
  const anchor = design.nodes.find((node) => node.id === branch.nodeIds[anchorIndex]);
  const neighbor = design.nodes.find((node) => node.id === branch.nodeIds[nextIndex]);
  if (!anchor || !neighbor) return design;
  const id = nextId('node', design.nodes.map((node) => node.id));
  const node: SpokeNode = {
    id,
    point: {
      x: (anchor.point.x + neighbor.point.x) / 2,
      y: (anchor.point.y + neighbor.point.y) / 2,
    },
    width: (anchor.width + neighbor.width) / 2,
    kind: 'split',
  };
  const insertAt = Math.max(anchorIndex, nextIndex);
  const nodeIds = [...branch.nodeIds];
  nodeIds.splice(insertAt, 0, id);
  return {
    ...design,
    nodes: [...design.nodes, node],
    branches: design.branches.map((item) => item.id === branchId ? { ...item, nodeIds } : item),
  };
}

export function deleteNodeFromDesign(design: WheelDesign, nodeId: string): WheelDesign {
  const node = design.nodes.find((item) => item.id === nodeId);
  if (!node || node.kind === 'hub') return design;
  const nodes = design.nodes.filter((item) => item.id !== nodeId);
  const branches = design.branches
    .map((branch) => ({ ...branch, nodeIds: branch.nodeIds.filter((id) => id !== nodeId) }))
    .filter((branch) => branch.nodeIds.length >= 2);
  return branches.length > 0 ? { ...design, nodes, branches } : design;
}

export function addBranchToDesign(design: WheelDesign, sourceBranchId: string): WheelDesign {
  const source = design.branches.find((branch) => branch.id === sourceBranchId);
  if (!source) return design;
  const id = nextId('branch', design.branches.map((branch) => branch.id));
  return { ...design, branches: [...design.branches, { id, nodeIds: [...source.nodeIds] }] };
}

export function deleteBranchFromDesign(design: WheelDesign, branchId: string): WheelDesign {
  if (design.branches.length <= 1) return design;
  return { ...design, branches: design.branches.filter((branch) => branch.id !== branchId) };
}

export function updateNodeHandle(design: WheelDesign, nodeId: string, handle: Vec2 | undefined): WheelDesign {
  return {
    ...design,
    nodes: design.nodes.map((node) => node.id === nodeId
      ? { ...node, handle: handle ? {
          x: Math.min(0.3, Math.max(-0.3, handle.x)),
          y: Math.min(0.3, Math.max(-0.3, handle.y)),
        } : undefined }
      : node),
  };
}
