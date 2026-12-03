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

export function createSpokeGeometries(design: WheelDesign): THREE.ExtrudeGeometry[] {
  return design.branches.flatMap((branch) => {
    const nodes = branch.nodeIds
      .map((id) => design.nodes.find((node) => node.id === id))
      .filter((node): node is SpokeNode => Boolean(node));
    const samples = sampleBranch(nodes);
    if (samples.length < 2) return [];

    const geometry = new THREE.ExtrudeGeometry(createSpokeShape(samples), {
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
