import * as THREE from 'three';
import type { SpokeNode, Vec2, WheelDesign } from './wheelSchema';

type SpokeSample = { point: Vec2; width: number };

function sampleBranch(nodes: SpokeNode[], samplesPerSegment = 8): SpokeSample[] {
  const clean = nodes.filter((node, index) =>
    index === 0 || Math.hypot(
      node.point.x - nodes[index - 1].point.x,
      node.point.y - nodes[index - 1].point.y,
    ) > 0.001,
  );
  if (clean.length < 2) return [];

  const curve = new THREE.CatmullRomCurve3(
    clean.map((node) => new THREE.Vector3(node.point.x, node.point.y, 0)),
    false,
    'centripetal',
  );
  const result: SpokeSample[] = [];
  const segmentCount = clean.length - 1;
  const totalSamples = segmentCount * samplesPerSegment;

  for (let index = 0; index <= totalSamples; index += 1) {
    const t = index / totalSamples;
    const point = curve.getPoint(t);
    const scaled = t * segmentCount;
    const segment = Math.min(segmentCount - 1, Math.floor(scaled));
    const localT = index === totalSamples ? 1 : scaled - segment;
    const width = THREE.MathUtils.lerp(clean[segment].width, clean[segment + 1].width, localT);
    result.push({ point: { x: point.x, y: point.y }, width });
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
