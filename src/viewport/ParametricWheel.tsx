import { useMemo } from 'react';
import * as THREE from 'three';
import type { WheelDesign } from '../model/wheelSchema';
import {
  createInnerLipGeometry,
  createSpokeGeometries,
  createWheelRimGeometry,
} from '../model/spokeGeometry';

type Props = { design: WheelDesign };

export default function ParametricWheel({ design }: Props) {
  const spokeGeometries = useMemo(() => createSpokeGeometries(design), [design]);
  const rimGeometry = useMemo(() => createWheelRimGeometry(design), [design.outerRadius]);
  const lipGeometry = useMemo(() => createInnerLipGeometry(design), [design.innerRadius, design.outerRadius]);
  const metal = useMemo(() => new THREE.MeshStandardMaterial({
    color: design.finish, metalness: 0.9, roughness: 0.22,
  }), [design.finish]);
  const barrel = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#202326', metalness: 0.78, roughness: 0.32, side: THREE.DoubleSide,
  }), []);

  return (
    <group rotation={[Math.PI / 2, 0, 0]}>
      <mesh material={barrel} castShadow receiveShadow>
        <cylinderGeometry args={[design.outerRadius * 0.96, design.outerRadius * 0.96, design.barrelDepth, 128, 1, true]} />
      </mesh>
      <mesh geometry={rimGeometry} material={metal} castShadow />
      <mesh geometry={lipGeometry} material={metal} castShadow />
      {Array.from({ length: design.spokeCount }, (_, index) => (
        <group key={index} rotation={[0, 0, (index / design.spokeCount) * Math.PI * 2]}>
          {spokeGeometries.map((geometry, branchIndex) => (
            <mesh key={branchIndex} geometry={geometry} material={metal} castShadow receiveShadow />
          ))}
        </group>
      ))}
      <mesh material={metal} castShadow>
        <cylinderGeometry args={[design.hubRadius, design.hubRadius, design.faceDepth * 0.22, 64]} />
      </mesh>
      <mesh position={[0, 0, design.faceDepth * 0.13]} material={barrel}>
        <cylinderGeometry args={[design.hubRadius * 0.48, design.hubRadius * 0.48, design.faceDepth * 0.08, 48]} />
      </mesh>
      {Array.from({ length: 10 }, (_, index) => {
        const angle = (index / 10) * Math.PI * 2;
        return (
          <mesh key={index} position={[
            Math.cos(angle) * design.hubRadius * 0.72,
            Math.sin(angle) * design.hubRadius * 0.72,
            design.faceDepth * 0.14,
          ]} material={barrel}>
            <cylinderGeometry args={[design.hubRadius * 0.055, design.hubRadius * 0.055, design.faceDepth * 0.07, 16]} />
          </mesh>
        );
      })}
    </group>
  );
}