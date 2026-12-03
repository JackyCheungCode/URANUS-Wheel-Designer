import * as THREE from 'three';
import type { SpokeNode, Vec2, WheelDesign } from './wheelSchema';

function offsetPolyline(points: Vec2[], widths: number): THREE.Shape {
  const left: Vec2[] = [];
  const right: Vec2[] = [];
  const halfWidth = widths / 2;

  points.forEach((point, index) => {
    const previous = points[Math.max(0, index - 1)];
    const next = points[Math.min(points.length - 1, index + 1)];
    const dx = next.x - previous.x;
    const dy = next.y - previous.y;
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length;
    const ny = dx / length;
    left.push({ x: point.x + nx * halfWidth, y: point.y + ny * halfWidth });
    right.push({ x: point.x - nx * halfWidth, y: point.y - ny * halfWidth });
  });

  const shape = new THREE.Shape();
  shape.moveTo(left[0].x, left[0].y);
  left.slice(1).forEach((point) => shape.lineTo(point.x, point.y));
  right.reverse().forEach((point) => shape.lineTo(point.x, point.y));
  shape.closePath();
  return shape;
}

function getNode(nodes: SpokeNode[], id: string): SpokeNode | undefined {
  return nodes.find((node) => node.id === id);
}

export function createSpokeGeometries(design: WheelDesign): THREE.ExtrudeGeometry[] {
  return design.branches.flatMap((branch) => {
    const nodes = branch.nodeIds
      .map((id) => getNode(design.nodes, id))
      .filter((node): node is SpokeNode => Boolean(node));
    if (nodes.length < 2) return [];

    const points = nodes.map((node) => node.point);
    const averageWidth = nodes.reduce((sum, node) => sum + node.width, 0) / nodes.length;
    const shape = offsetPolyline(points, averageWidth);
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: design.faceDepth * 0.18,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.018,
      bevelThickness: 0.018,
      curveSegments: 8,
    });
    geometry.translate(0, 0, design.faceDepth * 0.08);
    geometry.computeVertexNormals();
    return [geometry];
  });
}

export function createWheelRimGeometry(design: WheelDesign): THREE.TorusGeometry {
  return new THREE.TorusGeometry(
    design.outerRadius * 0.91,
    design.outerRadius * 0.055,
    20,
    128,
  );
}

export function createInnerLipGeometry(design: WheelDesign): THREE.TorusGeometry {
  return new THREE.TorusGeometry(
    design.innerRadius,
    design.outerRadius * 0.035,
    16,
    96,
  );
}
