export type Vec2 = { x: number; y: number };

export type SpokeNode = {
  id: string;
  point: Vec2;
  width: number;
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
  spokeCount: number;
  faceDepth: number;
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
  spokeCount: 5,
  faceDepth: 0.72,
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
    spokeCount: Math.min(12, Math.max(3, Math.round(design.spokeCount))),
    faceDepth: Math.min(1.1, Math.max(0.35, design.faceDepth)),
    outerRadius: Math.min(1.2, Math.max(0.8, design.outerRadius)),
    innerRadius: Math.min(0.7, Math.max(0.3, design.innerRadius)),
    hubRadius: Math.min(0.32, Math.max(0.14, design.hubRadius)),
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
