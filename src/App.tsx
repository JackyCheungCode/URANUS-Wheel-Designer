import { Canvas } from '@react-three/fiber';
import { Environment, OrbitControls, ContactShadows } from '@react-three/drei';
import { useMemo, useState } from 'react';
import * as THREE from 'three';

type WheelProps = { spokes: number; diameter: number; depth: number; finish: string };

function SplitSpokeWheel({ spokes, diameter, depth, finish }: WheelProps) {
  const material = useMemo(() => new THREE.MeshStandardMaterial({
    color: finish, metalness: 0.88, roughness: 0.24,
  }), [finish]);
  const dark = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#17191c', metalness: 0.72, roughness: 0.34,
  }), []);

  const radius = diameter / 2;
  const spokeMeshes = Array.from({ length: spokes }, (_, i) => {
    const angle = (i / spokes) * Math.PI * 2;
    return (
      <group key={i} rotation={[0, 0, angle]}>
        <mesh position={[0, radius * 0.49, depth * 0.12]} material={material} castShadow>
          <boxGeometry args={[radius * 0.17, radius * 0.56, depth * 0.12]} />
        </mesh>
        <mesh position={[-radius * 0.105, radius * 0.69, depth * 0.12]} rotation={[0, 0, -0.13]} material={material} castShadow>
          <boxGeometry args={[radius * 0.12, radius * 0.34, depth * 0.11]} />
        </mesh>
        <mesh position={[radius * 0.105, radius * 0.69, depth * 0.12]} rotation={[0, 0, 0.13]} material={material} castShadow>
          <boxGeometry args={[radius * 0.12, radius * 0.34, depth * 0.11]} />
        </mesh>
      </group>
    );
  });

  return (
    <group rotation={[Math.PI / 2, 0, 0]}>
      <mesh material={dark} castShadow receiveShadow>
        <cylinderGeometry args={[radius * 0.96, radius * 0.96, depth, 96, 1, true]} />
      </mesh>
      <mesh material={material} castShadow>
        <torusGeometry args={[radius * 0.91, radius * 0.055, 18, 96]} />
      </mesh>
      <mesh material={material} castShadow>
        <torusGeometry args={[radius * 0.48, radius * 0.045, 16, 80]} />
      </mesh>
      {spokeMeshes}
      <mesh material={material} castShadow>
        <cylinderGeometry args={[radius * 0.23, radius * 0.23, depth * 0.42, 64]} />
      </mesh>
      <mesh position={[0, 0, depth * 0.24]} material={dark}>
        <cylinderGeometry args={[radius * 0.105, radius * 0.105, depth * 0.08, 48]} />
      </mesh>
      {Array.from({ length: 10 }, (_, i) => (
        <mesh key={i} position={[Math.cos(i * Math.PI / 5) * radius * 0.17, Math.sin(i * Math.PI / 5) * radius * 0.17, depth * 0.25]} material={dark}>
          <cylinderGeometry args={[radius * 0.022, radius * 0.022, depth * 0.09, 16]} />
        </mesh>
      ))}
    </group>
  );
}

export default function App() {
  const [diameter, setDiameter] = useState(20);
  const [depth, setDepth] = useState(0.72);
  const [spokes, setSpokes] = useState(5);
  const [finish, setFinish] = useState('#b9bdc2');
  const [activeTab, setActiveTab] = useState('Design');
  const [view, setView] = useState('3D');

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark">U</span><span>URANUS</span><i>WHEEL DESIGNER</i></div>
        <div className="topbar-center">CONFIGURATION STUDIO <span>V1.0 / PREVIEW</span></div>
        <button className="top-action" onClick={() => window.location.reload()}>RESET DESIGN <span>↺</span></button>
      </header>

      <section className="workspace">
        <aside className="left-panel">
          <div className="panel-kicker">01 / CONFIGURATION</div>
          <h1>Build your<br/><em>wheel.</em></h1>
          <p className="intro">Configure the geometry, proportions and finish of your forged wheel.</p>
          <div className="tabs">{['Design', 'Geometry', 'Finish'].map(tab => <button key={tab} className={activeTab === tab ? 'selected' : ''} onClick={() => setActiveTab(tab)}>{tab}</button>)}</div>

          {activeTab === 'Design' && <>
            <div className="control-block">
              <div className="control-heading"><span>DESIGN PRESET</span><small>01 SELECTED</small></div>
              <button className="preset-card selected"><span className="preset-wheel">✳</span><span><b>Split 5-Spoke</b><small>Directional / Performance</small></span><span className="check">✓</span></button>
            </div>
            <div className="control-block">
              <div className="control-heading"><span>WHEEL DIAMETER</span><b>{diameter}"</b></div>
              <input type="range" min="18" max="24" step="1" value={diameter} onChange={e => setDiameter(Number(e.target.value))}/>
              <div className="range-labels"><span>18"</span><span>24"</span></div>
            </div>
            <div className="control-block">
              <div className="control-heading"><span>SPOKE COUNT</span><b>{spokes}</b></div>
              <div className="choice-row">{[5, 6, 7, 8].map(n => <button key={n} className={spokes === n ? 'active' : ''} onClick={() => setSpokes(n)}>{n}</button>)}</div>
            </div>
          </>}

          {activeTab === 'Geometry' && <>
            <div className="control-block"><div className="control-heading"><span>FACE DEPTH</span><b>{depth.toFixed(2)}</b></div><input type="range" min="0.4" max="1.1" step="0.01" value={depth} onChange={e => setDepth(Number(e.target.value))}/><div className="range-labels"><span>FLAT</span><span>DEEP</span></div></div>
            <div className="control-block"><div className="control-heading"><span>EDITING MODE</span><small>HYBRID / C</small></div><div className="mode-note">Preset → 3D node editing → numeric parameters. All geometry inputs are designed to stay synchronized.</div></div>
            <div className="control-block"><div className="control-heading"><span>NODE EDITOR</span><small>FOUNDATION</small></div><div className="mode-note">Direct node manipulation, curve handles, branch topology, snapping, constraints and mirroring are scheduled for the next implementation stage.</div></div>
          </>}
          {activeTab === 'Finish' && <div className="control-block"><div className="control-heading"><span>SURFACE FINISH</span><small>SELECT COLOR</small></div><div className="swatches">{['#b9bdc2','#777d83','#17191c','#d5c5a0','#8b2929'].map(c => <button key={c} style={{background:c}} className={finish===c?'chosen':''} onClick={() => setFinish(c)} aria-label={c}/>)}</div><p className="helper">Preview material only. Production finish library will be connected in a later stage.</p></div>}

          <div className="panel-foot"><span>MODEL</span><b>UR-S5 / MONOBLOCK</b><span>ENGINE</span><b>PARAMETRIC PREVIEW</b></div>
        </aside>

        <section className="viewport">
          <div className="viewport-top"><div><span className="live-dot"/> LIVE 3D PREVIEW</div><div className="view-switch">{['3D','FRONT','SIDE'].map(v => <button key={v} className={view===v?'active':''} onClick={() => setView(v)}>{v}</button>)}</div></div>
          <Canvas camera={{position:[3.2,2.2,4.5],fov:36}} shadows>
            <color attach="background" args={['#e9eaeb']}/>
            <ambientLight intensity={1.2}/>
            <directionalLight position={[4,6,5]} intensity={2.1} castShadow/>
            <directionalLight position={[-4,2,-3]} intensity={1.1}/>
            <SplitSpokeWheel diameter={diameter / 20} depth={depth} spokes={spokes} finish={finish}/>
            <Environment preset="studio"/>
            <ContactShadows position={[0,-1.2,0]} opacity={0.22} scale={5} blur={2.5}/>
            <OrbitControls enablePan={false} minDistance={2.5} maxDistance={8} autoRotate={false}/>
          </Canvas>
          <div className="viewport-bottom"><span>DRAG TO ROTATE</span><span>SCROLL TO ZOOM</span><span>MODEL / SPLIT-5</span></div>
          <div className="view-caption"><b>01</b><span>FORGED ALUMINIUM<br/><small>MONOBLOCK CONSTRUCTION</small></span></div>
        </section>
      </section>
      <footer className="bottom-bar"><div><span className="status-dot"/> DESIGN SESSION <b>UNSAVED</b></div><div className="spec-summary"><span>{diameter}" DIAMETER</span><span>{spokes} SPOKES</span><span>MONOBLOCK</span></div><button onClick={() => alert('Quote workflow will be connected in the next stage.')}>CONTINUE <span>→</span></button></footer>
    </main>
  );
}