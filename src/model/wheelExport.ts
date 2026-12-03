import * as THREE from 'three';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import type { WheelDesign } from './wheelSchema';
import {
  createBoltSeatGeometries,
  createBarrelProfileGeometry,
  createCenterBoreChamferGeometry,
  createHubFlangeGeometry,
  createInnerLipGeometry,
  createMountingPadGeometry,
  createRearHubGeometry,
  createRearRibGeometries,
  createSpokeGeometries,
  createSpokeJunctions,
  createWheelRimGeometry,
} from './spokeGeometry';

/** Rebuilds the wheel-only preview assembly. Brake disc and caliper envelopes are vehicle-side references, not wheel components. */
export function buildWheelExportGroup(design: WheelDesign): THREE.Group {
  const root = new THREE.Group();
  root.rotation.x = Math.PI / 2;
  const metal = new THREE.MeshStandardMaterial({ color: design.finish });
  const dark = new THREE.MeshStandardMaterial({ color: '#202326' });
  const add = (geometry: THREE.BufferGeometry, material = metal, parent: THREE.Object3D = root, position?: THREE.Vector3) => {
    const mesh = new THREE.Mesh(geometry, material);
    if (position) mesh.position.copy(position);
    parent.add(mesh);
    return mesh;
  };

  add(createBarrelProfileGeometry(design), dark);
  add(createWheelRimGeometry(design));
  add(createInnerLipGeometry(design));
  add(createHubFlangeGeometry(design));

  const spokes = createSpokeGeometries(design);
  const junctions = createSpokeJunctions(design);
  for (let index = 0; index < design.spokeCount; index += 1) {
    const sector = new THREE.Group();
    sector.rotation.z = (index / design.spokeCount) * Math.PI * 2;
    root.add(sector);
    spokes.forEach((geometry) => add(geometry, metal, sector));
    junctions.forEach((junction) => add(junction.geometry, metal, sector, new THREE.Vector3(...junction.position)));
  }

  add(new THREE.CylinderGeometry(design.hubRadius, design.hubRadius, design.faceDepth * 0.22, 64), metal);
  const centerCap = new THREE.Mesh(new THREE.CylinderGeometry(design.hubRadius * 0.48, design.hubRadius * 0.48, design.faceDepth * 0.08, 48), dark);
  centerCap.position.z = design.faceDepth * 0.13;
  root.add(centerCap);
  for (let index = 0; index < 10; index += 1) {
    const angle = (index / 10) * Math.PI * 2;
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(design.hubRadius * 0.055, design.hubRadius * 0.055, design.faceDepth * 0.07, 16), dark);
    bolt.position.set(Math.cos(angle) * design.hubRadius * 0.72, Math.sin(angle) * design.hubRadius * 0.72, design.faceDepth * 0.14);
    root.add(bolt);
  }

  const rearRibs = createRearRibGeometries(design);
  const rearHub = createRearHubGeometry(design);
  for (let index = 0; index < design.spokeCount; index += 1) {
    const sector = new THREE.Group();
    sector.rotation.z = (index / design.spokeCount) * Math.PI * 2;
    root.add(sector);
    rearRibs.forEach((geometry) => add(geometry, dark, sector));
  }
  add(rearHub, dark, root, new THREE.Vector3(0, 0, -design.faceDepth * 0.1 - 0.025));
  add(createMountingPadGeometry(design));
  createBoltSeatGeometries(design).forEach((geometry) => add(geometry, dark));
  add(createCenterBoreChamferGeometry(design), dark);
  return root;
}

/** Binary STL export of the wheel-only normalized preview. This is not manufacturing-scale CAD. */
export function createPreviewStlBlob(design: WheelDesign): Blob {
  const root = buildWheelExportGroup(design);
  const exporter = new STLExporter();
  const output = exporter.parse(root, { binary: true });
  const blob = typeof output === 'string'
    ? new Blob([output], { type: 'model/stl' })
    : new Blob([output.buffer.slice(output.byteOffset, output.byteOffset + output.byteLength) as ArrayBuffer], { type: 'model/stl' });
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    geometries.add(object.geometry);
    if (Array.isArray(object.material)) object.material.forEach((material) => materials.add(material));
    else materials.add(object.material);
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
  return blob;
}
