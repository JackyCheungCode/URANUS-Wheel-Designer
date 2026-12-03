import { TransformControls } from '@react-three/drei';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { WheelDesign, Vec2 } from '../model/wheelSchema';
import {
  createBoltSeatGeometries,
  createBrakeDiscGeometry,
  createBarrelProfileGeometry,
  createCaliperEnvelopeGeometry,
  createCenterBoreChamferGeometry,
  createHubFlangeGeometry,
  createInnerLipGeometry,
  createMountingPadGeometry,
  createRearHubGeometry,
  createRearRibGeometries,
  createSpokeGeometries,
  createSpokeJunctions,
  createWheelRimGeometry,
} from '../model/spokeGeometry';

type Props = {
  design: WheelDesign;
  selectedNodeId: string;
  onNodeMove: (point: Vec2) => void;
  sectionMode: boolean;
  showBarrel: boolean;
  showFace: boolean;
  showRear: boolean;
  showBrake: boolean;
};

export default function ParametricWheel({ design, selectedNodeId, onNodeMove, sectionMode, showBarrel, showFace, showRear, showBrake }: Props) {
  const spokeGeometries = useMemo(() => createSpokeGeometries(design), [design]);
  const rearRibs = useMemo(() => createRearRibGeometries(design), [design]);
  const rearHub = useMemo(() => createRearHubGeometry(design), [design.hubRadius]);
  const mountingPad = useMemo(() => createMountingPadGeometry(design), [design.pcdMm, design.centerBoreMm, design.boltHoleCount, design.boltHoleDiameterMm, design.mountingPadRadius, design.mountingPadDepth, design.diameterInches, design.outerRadius, design.faceDepth, design.rearReliefDepth, design.offsetMm]);
  const boltSeats = useMemo(() => createBoltSeatGeometries(design), [design.pcdMm, design.boltHoleCount, design.boltHoleDiameterMm, design.boltSeatType, design.boltSeatDepth, design.diameterInches, design.outerRadius, design.mountingPadDepth, design.faceDepth, design.rearReliefDepth, design.offsetMm]);
  const boreChamfer = useMemo(() => createCenterBoreChamferGeometry(design), [design.centerBoreMm, design.centerBoreChamferMm, design.diameterInches, design.outerRadius, design.mountingPadDepth, design.faceDepth, design.rearReliefDepth, design.offsetMm]);
  const brakeDisc = useMemo(() => createBrakeDiscGeometry(design), [design.brakeDiscDiameterMm, design.brakeDiscThicknessMm, design.diameterInches, design.outerRadius, design.faceDepth, design.mountingPadDepth]);
  const caliperEnvelope = useMemo(() => createCaliperEnvelopeGeometry(design), [design.brakeDiscDiameterMm, design.caliperRadialDepthMm, design.caliperAxialWidthMm, design.diameterInches, design.outerRadius, design.faceDepth, design.mountingPadDepth]);
  const barrelProfile = useMemo(() => createBarrelProfileGeometry(design), [design.widthInches, design.diameterInches, design.outerRadius, design.outerLipDepthMm, design.innerLipDepthMm, design.dropCenterWidthMm, design.dropCenterDepthMm, design.barrelWallThicknessMm]);
  const rimGeometry = useMemo(() => createWheelRimGeometry(design), [design.outerRadius]);
  const lipGeometry = useMemo(() => createInnerLipGeometry(design), [design.innerRadius, design.outerRadius]);
  const junctions = useMemo(() => createSpokeJunctions(design), [design]);
  const hubFlange = useMemo(() => createHubFlangeGeometry(design), [design.hubRadius, design.faceDepth]);
  const clippingPlanes = useMemo(() => sectionMode ? [new THREE.Plane(new THREE.Vector3(1, 0, 0), 0)] : [], [sectionMode]);
  const metal = useMemo(() => new THREE.MeshStandardMaterial({
    color: design.finish, metalness: 0.9, roughness: 0.22, clippingPlanes, clipShadows: true,
  }), [design.finish, clippingPlanes]);
  const barrel = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#202326', metalness: 0.78, roughness: 0.32, side: THREE.DoubleSide, clippingPlanes, clipShadows: true,
  }), [clippingPlanes]);
  const brakeMaterial = useMemo(() => new THREE.MeshStandardMaterial({ color: '#858b90', metalness: 0.88, roughness: 0.3, clippingPlanes, clipShadows: true }), [clippingPlanes]);
  const caliperMaterial = useMemo(() => new THREE.MeshStandardMaterial({ color: '#9b3c31', metalness: 0.35, roughness: 0.42, clippingPlanes, clipShadows: true }), [clippingPlanes]);
  const nodeRef = useRef<THREE.Mesh>(null);
  const selectedNode = design.nodes.find((node) => node.id === selectedNodeId);

  const resources = useMemo(() => ({
    geometries: [...spokeGeometries, ...rearRibs, barrelProfile, rimGeometry, lipGeometry, hubFlange, rearHub, ...junctions.map((item) => item.geometry), mountingPad, ...boltSeats, boreChamfer, brakeDisc, caliperEnvelope],
    materials: [metal, barrel, brakeMaterial, caliperMaterial],
  }), [spokeGeometries, rearRibs, barrelProfile, rimGeometry, lipGeometry, hubFlange, rearHub, mountingPad, boltSeats, boreChamfer, brakeDisc, caliperEnvelope, junctions, metal, barrel, brakeMaterial, caliperMaterial]);
  const resourcesRef = useRef(resources);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    resourcesRef.current = resources;
    return () => {
      mountedRef.current = false;
      queueMicrotask(() => {
        // React StrictMode performs a simulated cleanup/remount. Dispose only
        // after a real replacement or unmount, not during that probe cycle.
        if (resourcesRef.current !== resources || !mountedRef.current) {
          resources.geometries.forEach((geometry) => geometry.dispose());
          resources.materials.forEach((material) => material.dispose());
        }
      });
    };
  }, [resources]);

  const syncNodePosition = () => {
    const position = nodeRef.current?.position;
    if (position) onNodeMove({ x: position.x, y: position.y });
  };

  return (
    <group rotation={[Math.PI / 2, 0, 0]}>
      <group visible={showBarrel}>
        <mesh geometry={barrelProfile} material={barrel} castShadow receiveShadow />
        <mesh geometry={rimGeometry} material={metal} castShadow />
        <mesh geometry={lipGeometry} material={metal} castShadow />
      </group>
      <group visible={showFace}>
        <mesh geometry={hubFlange} material={metal} castShadow receiveShadow />
        {Array.from({ length: design.spokeCount }, (_, index) => (
          <group key={index} rotation={[0, 0, (index / design.spokeCount) * Math.PI * 2]}>
            {spokeGeometries.map((geometry, branchIndex) => (
              <mesh key={branchIndex} geometry={geometry} material={metal} castShadow receiveShadow />
            ))}
            {junctions.map((junction) => (
              <mesh key={junction.id} geometry={junction.geometry} position={junction.position} material={metal} castShadow receiveShadow />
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
          return <mesh key={index} position={[Math.cos(angle) * design.hubRadius * 0.72, Math.sin(angle) * design.hubRadius * 0.72, design.faceDepth * 0.14]} material={barrel}>
            <cylinderGeometry args={[design.hubRadius * 0.055, design.hubRadius * 0.055, design.faceDepth * 0.07, 16]} />
          </mesh>;
        })}
      </group>
      <group visible={showRear}>
        {Array.from({ length: design.spokeCount }, (_, index) => (
          <group key={index} rotation={[0, 0, (index / design.spokeCount) * Math.PI * 2]}>
            {rearRibs.map((geometry, ribIndex) => <mesh key={ribIndex} geometry={geometry} material={barrel} castShadow receiveShadow />)}
          </group>
        ))}
        <mesh geometry={rearHub} position={[0, 0, -design.faceDepth * 0.1 - 0.025]} material={barrel} castShadow receiveShadow />
        <mesh geometry={mountingPad} material={metal} castShadow receiveShadow />
        {boltSeats.map((geometry, index) => <mesh key={index} geometry={geometry} material={barrel} castShadow receiveShadow />)}
        <mesh geometry={boreChamfer} material={barrel} castShadow receiveShadow />
      </group>
      <group visible={showBrake}>
        <mesh geometry={brakeDisc} material={brakeMaterial} castShadow receiveShadow />
        <mesh geometry={caliperEnvelope} material={caliperMaterial} castShadow receiveShadow />
      </group>
      {selectedNode && (
        <TransformControls mode="translate" space="local" showZ={false} onObjectChange={syncNodePosition}>
          <mesh
            ref={nodeRef}
            position={[selectedNode.point.x, selectedNode.point.y, design.faceDepth * 0.2]}
            renderOrder={10}
          >
            <sphereGeometry args={[0.045, 20, 20]} />
            <meshBasicMaterial color="#d18b45" depthTest={false} />
          </mesh>
        </TransformControls>
      )}
    </group>
  );
}