import * as THREE from 'three';
import type { SpokeNode, Vec2, WheelDesign } from './wheelSchema';

function offsetPolyline(nodes: SpokeNode[]): THREE.Shape {
  const left: Vec2[] = [];
  const right: Vec2[] = [];
  nodes.forEach((node, index) => {
    const previous = nodes[Math.max(0, index - 1)].point;
    const next = nodes[Math.min(nodes.length - 1, index + 1)].point;
    const dx = next.x - previous.x;
    const dy = next.y - previous.y;
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length;
    const ny = dx / length;
    const halfWidth = Math.min(0.15, Math.max(0.0125, node.width / 2));
    left.push({ x: node.point.x + nx * halfWidth, y: node.point.y + ny * halfWidth });
    right.push({ x: node.point.x - nx * halfWidth, y: node.point.y - ny * halfWidth });
  });

  const shape = new THREE.Shape();
  shape.moveTo(left[0].x, left[0].y);
  left.slice(1).forEach((point) => shape.lineTo(point.x, point.y));
  right.reverse().forEach((point) => shape.lineTo(point.x, point.y));
  shape.closePath();
  return shape;
}

export function createSpokeGeometries(design: WheelDesign): THREE.ExtrudeGeometry[] {
  return design.branches.flatMap((branch) => {
    const nodes = branch.nodeIds
      .map((id) => design.nodes.find((node) => node.id === id))
      .filter((node): node is SpokeNode => Boolean(node));
    const distinctNodes = nodes.filter((node, index) =>
      index === 0 || Math.hypot(
        node.point.x - nodes[index - 1].point.x,
        node.point.y - nodes[index - 1].point.y,
      ) > 0.001,
    );
    if (distinctNodes.length < 2) return [];

    const shape = offsetPolyline(distinctNodes);
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: design.faceDepth * 0.18,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.012,
      bevelThickness: 0.012,
      curveSegments: 10,
    });
    geometry.translate(0, 0, design.faceDepth * 0.08);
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
