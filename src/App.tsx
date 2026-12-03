import { Canvas } from '@react-three/fiber';
import { ContactShadows, Environment, OrbitControls } from '@react-three/drei';
import { useMemo, useState, type FormEvent } from 'react';
import ParametricWheel from './viewport/ParametricWheel';
import { analyzeSpokeGeometry, analyzeStructuralIntegration, analyzeGeneratedPreviewMeshes, getBrakeClearanceMm } from './model/spokeGeometry';
import { createPreviewStlBlob } from './model/wheelExport';
import { runCadKernelSmokeTest, runWheelInterfaceStep, runWheelBarrelStep, runSpokeBranchPrototypeStep, runWheelAssemblyStep } from './cad/cadClient';
import {
  addBranchToDesign,
  addNodeToBranch,
  clampDesign,
  deleteBranchFromDesign,
  deleteNodeFromDesign,
  splitFiveSpokeDefault,
  updateNodeHandle,
  updateNodePoint,
  updateNodeWidth,
  validateWheelDesign,
  type WheelDesign,
} from './model/wheelSchema';

const finishes = ['#b9bdc2', '#777d83', '#17191c', '#d5c5a0', '#8b2929'];

export default function App() {
  const [design, setDesign] = useState<WheelDesign>(splitFiveSpokeDefault);
  const [activeTab, setActiveTab] = useState('Design');
  const [view, setView] = useState('3D');
  const [sectionMode, setSectionMode] = useState(false);
  const [showBarrel, setShowBarrel] = useState(true);
  const [showFace, setShowFace] = useState(true);
  const [showRear, setShowRear] = useState(true);
  const [showBrake, setShowBrake] = useState(true);
  const [showDimensions, setShowDimensions] = useState(true);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [inquiryStatus, setInquiryStatus] = useState('');
  const [inquiryBusy, setInquiryBusy] = useState(false);
  const [cadTestBusy, setCadTestBusy] = useState(false);
  const [cadTestStatus, setCadTestStatus] = useState('');
  const [cadInterfaceBusy, setCadInterfaceBusy] = useState(false);
  const [cadInterfaceStatus, setCadInterfaceStatus] = useState('');
  const [cadBarrelBusy, setCadBarrelBusy] = useState(false);
  const [cadBarrelStatus, setCadBarrelStatus] = useState('');
  const [cadSpokesBusy, setCadSpokesBusy] = useState(false);
  const [cadSpokesStatus, setCadSpokesStatus] = useState('');
  const [cadAssemblyBusy, setCadAssemblyBusy] = useState(false);
  const [cadAssemblyStatus, setCadAssemblyStatus] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerCountry, setCustomerCountry] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');
  const [website, setWebsite] = useState('');
  const [selectedNodeId, setSelectedNodeId] = useState('split');
  const [selectedBranchId, setSelectedBranchId] = useState('left-branch');

  const selectedNode = useMemo(
    () => design.nodes.find((node) => node.id === selectedNodeId) ?? design.nodes[0],
    [design.nodes, selectedNodeId],
  );
  const geometryErrors = useMemo(() => validateWheelDesign(design), [design]);
  const geometryIssues = useMemo(() => [...analyzeSpokeGeometry(design), ...analyzeStructuralIntegration(design), ...analyzeGeneratedPreviewMeshes(design)], [design]);

  const update = (patch: Partial<WheelDesign>) =>
    setDesign((current) => clampDesign({ ...current, ...patch }));

  const addSelectedNode = () => {
    const next = addNodeToBranch(design, selectedBranchId, selectedNodeId);
    if (next !== design) {
      const added = next.nodes.find((node) => !design.nodes.some((existing) => existing.id === node.id));
      setDesign(next);
      if (added) setSelectedNodeId(added.id);
    }
  };

  const removeSelectedNode = () => {
    if (!selectedNode || selectedNode.kind === 'hub') return;
    const next = deleteNodeFromDesign(design, selectedNode.id);
    if (next !== design) {
      setDesign(next);
      setSelectedNodeId(next.nodes.find((node) => node.kind === 'split')?.id ?? next.nodes[0]?.id ?? '');
      if (!next.branches.some((branch) => branch.id === selectedBranchId)) {
        setSelectedBranchId(next.branches[0]?.id ?? '');
      }
    }
  };

  const addBranch = () => {
    const next = addBranchToDesign(design, selectedBranchId);
    const added = next.branches.find((branch) => !design.branches.some((item) => item.id === branch.id));
    setDesign(next);
    if (added) setSelectedBranchId(added.id);
  };

  const removeBranch = () => {
    if (design.branches.length <= 1) return;
    const next = deleteBranchFromDesign(design, selectedBranchId);
    setDesign(next);
    setSelectedBranchId(next.branches[0]?.id ?? '');
  };

  const updateSelectedNodeWidth = (value: number) => {
    if (!selectedNode) return;
    setDesign((current) => updateNodeWidth(current, selectedNode.id, value));
  };

  const updateSelectedNode = (axis: 'x' | 'y', value: number) => {
    if (!selectedNode) return;
    setDesign((current) => {
      const currentNode = current.nodes.find((node) => node.id === selectedNode.id);
      if (!currentNode) return current;
      return updateNodePoint(current, currentNode.id, {
        ...currentNode.point,
        [axis]: value,
      });
    });
  };

  const exportDesignJson = () => {
    const report = {
      schema: 'uranus-wheel-design',
      schemaVersion: '1.0.0',
      exportedAt: new Date().toISOString(),
      units: { dimensional: 'mm', wheelWidth: 'inch (J)', wheelDiameter: 'inch', offset: 'mm', normalizedGeometry: 'unitless preview coordinates' },
      design,
      engineeringSummary: {
        nominalDiameterMm: Number((design.diameterInches * 25.4).toFixed(2)),
        nominalWidthMm: Number((design.widthInches * 25.4).toFixed(2)),
        estimatedBackspacingMm: Number((design.widthInches * 25.4 / 2 + design.offsetMm).toFixed(2)),
        pcdMm: design.pcdMm,
        centerBoreMm: design.centerBoreMm,
        boltPattern: `${design.boltHoleCount} × ${design.pcdMm.toFixed(1)} mm`,
        boltHoleDiameterMm: design.boltHoleDiameterMm,
        boltSeatType: design.boltSeatType,
        boltSeatDepthPreview: design.boltSeatDepth,
        outerLipDepthMm: design.outerLipDepthMm,
        innerLipDepthMm: design.innerLipDepthMm,
        dropCenterWidthMm: design.dropCenterWidthMm,
        dropCenterDepthMm: design.dropCenterDepthMm,
        barrelWallThicknessMm: design.barrelWallThicknessMm,
        brakeDiscDiameterMm: design.brakeDiscDiameterMm,
        estimatedBrakeRadialClearanceMm: Number(getBrakeClearanceMm(design).toFixed(2)),
      },
      validation: {
        parameterErrors: geometryErrors,
        geometryIssues,
        status: geometryErrors.length === 0 && geometryIssues.every((issue) => issue.severity !== 'error') ? 'preview-check-pass' : 'review-required',
      },
      limitations: [
        'Preview geometry is normalized and is not a manufacturing-scale CAD solid.',
        'Backspacing is an estimate based on nominal width and offset; actual overall width and flange geometry are not included.',
        'Brake clearance is a simplified envelope estimate, not a vehicle fitment certification.',
        'No structural strength, fatigue, machining, tolerance, or road-safety certification is provided.',
      ],
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `uranus-${design.id}-design-v1.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const exportInquiryPackage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inquiryBusy) return;
    setInquiryBusy(true);
    setInquiryStatus('');
    const inquiry = {
      schema: 'uranus-wheel-inquiry',
      schemaVersion: '1.0.0',
      website,
      customer: { name: customerName.trim(), company: companyName.trim(), email: customerEmail.trim(), country: customerCountry.trim(), notes: customerNotes.trim() },
      wheelDesign: design,
      engineeringSummary: { diameterInches: design.diameterInches, widthInches: design.widthInches, offsetMm: design.offsetMm, pcdMm: design.pcdMm, centerBoreMm: design.centerBoreMm, boltHoleCount: design.boltHoleCount, boltHoleDiameterMm: design.boltHoleDiameterMm, finish: design.finish },
      previewDiagnostics: { parameterErrors: geometryErrors, geometryIssues },
    };
    try {
      const response = await fetch('/api/inquiries', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(inquiry) });
      const result = await response.json() as { success?: boolean; inquiryId?: string; error?: string };
      if (!response.ok || !result.success) throw new Error(result.error || 'Inquiry could not be submitted.');
      setInquiryStatus('Inquiry received. Reference: ' + result.inquiryId);
      setCustomerNotes('');
    } catch (error) {
      setInquiryStatus(error instanceof Error ? error.message : 'Network error. Please try again.');
    } finally { setInquiryBusy(false); }
  };

  const runCadCalibration = async () => {
    if (cadTestBusy) return;
    setCadTestBusy(true);
    setCadTestStatus('Initializing OpenCascade WASM kernel…');
    try {
      const result = await runCadKernelSmokeTest();
      const url = URL.createObjectURL(result.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = result.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setCadTestStatus('Kernel ready · 10 mm calibration STEP exported (not wheel geometry).');
    } catch (error) {
      setCadTestStatus(error instanceof Error ? error.message : 'CAD kernel test failed.');
    } finally {
      setCadTestBusy(false);
    }
  };


  const exportWheelInterfaceStep = async () => {
    if (cadInterfaceBusy) return;
    setCadInterfaceBusy(true);
    setCadInterfaceStatus('Building millimetre-based mounting interface…');
    try {
      const result = await runWheelInterfaceStep(design);
      const url = URL.createObjectURL(result.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = result.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setCadInterfaceStatus(result.description);
    } catch (error) {
      setCadInterfaceStatus(error instanceof Error ? error.message : 'Mounting-interface STEP export failed.');
    } finally {
      setCadInterfaceBusy(false);
    }
  };


  const exportWheelBarrelStep = async () => {
    if (cadBarrelBusy) return;
    setCadBarrelBusy(true);
    setCadBarrelStatus('Building revolved barrel B-rep in millimetres…');
    try {
      const result = await runWheelBarrelStep(design);
      const url = URL.createObjectURL(result.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = result.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setCadBarrelStatus(result.description);
    } catch (error) {
      setCadBarrelStatus(error instanceof Error ? error.message : 'Barrel STEP export failed.');
    } finally {
      setCadBarrelBusy(false);
    }
  };


  const exportSpokeBranchPrototypeStep = async () => {
    if (cadSpokesBusy) return;
    setCadSpokesBusy(true);
    setCadSpokesStatus('Building spoke branch B-rep prototypes…');
    try {
      const result = await runSpokeBranchPrototypeStep(design);
      const url = URL.createObjectURL(result.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = result.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setCadSpokesStatus(result.description);
    } catch (error) {
      setCadSpokesStatus(error instanceof Error ? error.message : 'Spoke branch STEP export failed.');
    } finally {
      setCadSpokesBusy(false);
    }
  };


  const exportFullWheelAssemblyStep = async () => {
    if (cadAssemblyBusy) return;
    setCadAssemblyBusy(true);
    setCadAssemblyStatus('Building complete wheel component assembly in millimetres…');
    try {
      const result = await runWheelAssemblyStep(design);
      const url = URL.createObjectURL(result.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = result.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setCadAssemblyStatus(result.description);
    } catch (error) {
      setCadAssemblyStatus(error instanceof Error ? error.message : 'Full wheel assembly STEP export failed.');
    } finally {
      setCadAssemblyBusy(false);
    }
  };

  const exportPreviewStl = () => {
    const blob = createPreviewStlBlob(design);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `uranus-${design.id}-preview-normalized.stl`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const exportEngineeringReport = () => {
    const rows = [
      ['Nominal diameter', `${design.diameterInches} in / ${(design.diameterInches * 25.4).toFixed(1)} mm`],
      ['Nominal width', `${design.widthInches.toFixed(1)}J / ${(design.widthInches * 25.4).toFixed(1)} mm`],
      ['Offset', `ET ${design.offsetMm > 0 ? '+' : ''}${design.offsetMm} mm`],
      ['Estimated backspacing', `${(design.widthInches * 25.4 / 2 + design.offsetMm).toFixed(1)} mm (nominal estimate)`],
      ['Spoke configuration', `${design.spokeCount} sectors / ${design.name}`],
      ['PCD', `${design.pcdMm.toFixed(1)} mm`],
      ['Center bore', `${design.centerBoreMm.toFixed(1)} mm`],
      ['Bolt pattern', `${design.boltHoleCount} × ${design.pcdMm.toFixed(1)} mm`],
      ['Bolt hole diameter', `${design.boltHoleDiameterMm.toFixed(1)} mm`],
      ['Bolt seat', `${design.boltSeatType} / preview depth ${design.boltSeatDepth.toFixed(3)}`],
      ['Barrel lips', `Outer ${design.outerLipDepthMm} mm / Inner ${design.innerLipDepthMm} mm`],
      ['Drop center', `${design.dropCenterWidthMm} × ${design.dropCenterDepthMm} mm`],
      ['Barrel wall', `${design.barrelWallThicknessMm} mm (preview input)`],
      ['Brake disc', `${design.brakeDiscDiameterMm} × ${design.brakeDiscThicknessMm} mm`],
      ['Estimated radial brake clearance', `${getBrakeClearanceMm(design).toFixed(1)} mm (simplified)`],
    ];
    const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[char] ?? char);
    const table = rows.map(([label, value]) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`).join('');
    const issues = [...geometryErrors, ...geometryIssues.map((issue) => `${issue.severity.toUpperCase()}: ${issue.message}`)];
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>URANUS Engineering Report</title><style>
      body{font:14px/1.55 Arial,sans-serif;color:#202426;max-width:900px;margin:40px auto;padding:0 28px}
      header{display:flex;justify-content:space-between;border-bottom:2px solid #202426;padding-bottom:18px}
      h1{font-size:24px;margin:0}small,.muted{color:#737a7d}table{width:100%;border-collapse:collapse;margin:24px 0}
      th,td{text-align:left;padding:10px 12px;border-bottom:1px solid #dfe3e1}th{width:38%;font-weight:500;color:#687073}
      .notice{background:#f1f2ef;padding:16px;margin-top:22px;font-size:12px}
      .issues{white-space:pre-wrap;font-size:12px}.actions{margin:24px 0}
      @media print{body{margin:12mm auto;padding:0}.actions{display:none}}
    </style></head><body><header><div><h1>URANUS / Engineering Parameter Report</h1><div class="muted">${escapeHtml(design.name)} · ${escapeHtml(design.id)}</div></div><div class="muted">Generated ${new Date().toLocaleString()}</div></header>
      <table><tbody>${table}</tbody></table>
      <h2>Preview diagnostics</h2><div class="issues">${issues.length ? issues.map(escapeHtml).join('<br>') : 'No parameter errors or geometry issues reported by the current preview checks.'}</div>
      <div class="notice"><b>Engineering limitation:</b> This report summarizes configurable inputs and preview-level calculations. It is not a controlled manufacturing drawing, CAD certification, vehicle fitment approval, structural analysis, fatigue assessment, or road-safety certification. Confirm all dimensions, tolerances, materials and interfaces with qualified engineering before manufacture.</div>
      <div class="actions"><button onclick="window.print()">Print / Save as PDF</button></div></body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `uranus-${design.id}-engineering-report.html`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const cameraPosition: [number, number, number] = view === 'FRONT'
    ? [0, 4.4, 0]
    : view === 'REAR' ? [0, -4.4, 0]
    : view === 'SIDE' ? [4.4, 0, 0] : [3.2, 2.2, 4.5];

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark">U</span><span>URANUS</span><i>WHEEL DESIGNER</i></div>
        <div className="topbar-center">CONFIGURATION STUDIO <span>V1.0 / ENGINE BUILD</span></div>
        <button className="top-action" onClick={() => { setDesign(splitFiveSpokeDefault); setSelectedNodeId('split'); setSelectedBranchId('left-branch'); }}>RESET DESIGN <span>↺</span></button>
      </header>

      <section className="workspace">
        <aside className="left-panel">
          <div className="panel-kicker">01 / CONFIGURATION</div>
          <h1>Build your<br/><em>wheel.</em></h1>
          <p className="intro">Configure the geometry, proportions and finish of your forged wheel.</p>
          <div className="tabs">{['Design', 'Geometry', 'Finish'].map((tab) => <button key={tab} className={activeTab === tab ? 'selected' : ''} onClick={() => setActiveTab(tab)}>{tab}</button>)}</div>

          {activeTab === 'Design' && <>
            <div className="control-block">
              <div className="control-heading"><span>DESIGN PRESET</span><small>01 SELECTED</small></div>
              <button className="preset-card selected"><span className="preset-wheel">✳</span><span><b>Split 5-Spoke</b><small>Directional / Performance</small></span><span className="check">✓</span></button>
            </div>
            <div className="control-block">
              <div className="control-heading"><span>WHEEL DIAMETER</span><b>{design.diameterInches}"</b></div>
              <input type="range" min="18" max="24" step="1" value={design.diameterInches} onChange={(event) => update({ diameterInches: Number(event.target.value) })}/>
              <div className="range-labels"><span>18"</span><span>24"</span></div>
            </div>
            <div className="control-block">
              <div className="control-heading"><span>WHEEL WIDTH</span><b>{design.widthInches.toFixed(1)}J</b></div>
              <input type="range" min="7" max="12" step="0.5" value={design.widthInches} onChange={(event) => update({ widthInches: Number(event.target.value) })}/>
              <div className="range-labels"><span>7.0J</span><span>12.0J</span></div>
              <div className="control-heading geometry-subheading"><span>OFFSET / ET</span><b>{design.offsetMm > 0 ? '+' : ''}{design.offsetMm.toFixed(0)} mm</b></div>
              <input type="range" min="-30" max="60" step="1" value={design.offsetMm} onChange={(event) => update({ offsetMm: Number(event.target.value) })}/>
              <div className="range-labels"><span>ET -30</span><span>ET +60</span></div>
              <div className="fitment-readout"><span>BACKSPACING ESTIMATE</span><b>{(design.widthInches * 25.4 / 2 + design.offsetMm).toFixed(1)} mm</b></div>
              <p className="helper">Nominal-width estimate only. Actual backspacing depends on measured overall wheel width and flange geometry. ET shifts the mounting interface in the preview.</p>
            </div>
            <div className="control-block">
              <div className="control-heading"><span>SPOKE COUNT</span><b>{design.spokeCount}</b></div>
              <div className="choice-row">{[5, 6, 7, 8].map((count) => <button key={count} className={design.spokeCount === count ? 'active' : ''} onClick={() => update({ spokeCount: count })}>{count}</button>)}</div>
              <p className="helper">V1.0 geometry supports 3–12 repeated spoke sectors. Split branch topology is retained.</p>
            </div>
          </>}

          {activeTab === 'Geometry' && <>
            <div className="control-block">
              <div className="control-heading"><span>FACE DEPTH</span><b>{design.faceDepth.toFixed(2)}</b></div>
              <input type="range" min="0.35" max="1.1" step="0.01" value={design.faceDepth} onChange={(event) => update({ faceDepth: Number(event.target.value) })}/>
              <div className="range-labels"><span>FLAT</span><span>DEEP</span></div>
            </div>
            <div className="control-block">
              <div className="control-heading"><span>SPOKE SECTION THICKNESS</span><b>{design.spokeThickness.toFixed(3)}</b></div>
              <input type="range" min="0.08" max="0.28" step="0.002" value={design.spokeThickness} onChange={(event) => update({ spokeThickness: Number(event.target.value) })}/>
              <div className="range-labels"><span>LIGHT</span><span>HEAVY</span></div>
              <div className="control-heading geometry-subheading"><span>EDGE FILLET RADIUS</span><b>{design.edgeRadius.toFixed(3)}</b></div>
              <input type="range" min="0.002" max={Math.min(0.035, design.spokeThickness * 0.24)} step="0.001" value={Math.min(design.edgeRadius, design.spokeThickness * 0.24)} onChange={(event) => update({ edgeRadius: Number(event.target.value) })}/>
              <div className="range-labels"><span>SHARP</span><span>SOFT</span></div>
              <p className="helper">Section thickness and edge fillet update both front and back bevels. Preview dimensions are normalized, not manufacturing specifications.</p>
            </div>
            <div className="control-block">
              <div className="control-heading"><span>BRAKE PACKAGE</span><small>CALIPER ENVELOPE PREVIEW</small></div>
              <div className="control-heading"><span>BRAKE DISC DIAMETER</span><b>{design.brakeDiscDiameterMm} mm</b></div>
              <input type="range" min="250" max="420" step="5" value={design.brakeDiscDiameterMm} onChange={(event) => update({ brakeDiscDiameterMm: Number(event.target.value) })}/>
              <div className="control-heading geometry-subheading"><span>DISC THICKNESS</span><b>{design.brakeDiscThicknessMm} mm</b></div>
              <input type="range" min="18" max="45" step="1" value={design.brakeDiscThicknessMm} onChange={(event) => update({ brakeDiscThicknessMm: Number(event.target.value) })}/>
              <div className="control-heading geometry-subheading"><span>CALIPER RADIAL DEPTH</span><b>{design.caliperRadialDepthMm} mm</b></div>
              <input type="range" min="40" max="100" step="1" value={design.caliperRadialDepthMm} onChange={(event) => update({ caliperRadialDepthMm: Number(event.target.value) })}/>
              <div className="control-heading geometry-subheading"><span>CALIPER AXIAL WIDTH</span><b>{design.caliperAxialWidthMm} mm</b></div>
              <input type="range" min="25" max="65" step="1" value={design.caliperAxialWidthMm} onChange={(event) => update({ caliperAxialWidthMm: Number(event.target.value) })}/>
              <div className="brake-clearance-readout"><span>EST. RADIAL CLEARANCE</span><b>{getBrakeClearanceMm(design).toFixed(1)} mm</b><small>{getBrakeClearanceMm(design) < 0 ? 'POTENTIAL ENVELOPE INTERFERENCE' : getBrakeClearanceMm(design) < 3 ? 'LOW CLEARANCE — REVIEW' : 'PREVIEW CLEARANCE'}</small></div>
              <p className="helper">Simplified bounding-box envelope. Does not model caliper shape, mounting bracket, spoke-side clearance, rotor hat offset or dynamic tolerances. Not a brake fitment certification.</p>
            </div>
            <div className="control-block">
              <div className="control-heading"><span>BARREL CROSS-SECTION</span><small>REVOLVED PROFILE / PREVIEW</small></div>
              <div className="control-heading"><span>OUTER LIP DEPTH</span><b>{design.outerLipDepthMm} mm</b></div>
              <input type="range" min="10" max="28" step="1" value={design.outerLipDepthMm} onChange={(event) => update({ outerLipDepthMm: Number(event.target.value) })}/>
              <div className="control-heading geometry-subheading"><span>INNER LIP DEPTH</span><b>{design.innerLipDepthMm} mm</b></div>
              <input type="range" min="10" max="28" step="1" value={design.innerLipDepthMm} onChange={(event) => update({ innerLipDepthMm: Number(event.target.value) })}/>
              <div className="control-heading geometry-subheading"><span>DROP CENTER WIDTH</span><b>{design.dropCenterWidthMm} mm</b></div>
              <input type="range" min="35" max="110" step="1" value={design.dropCenterWidthMm} onChange={(event) => update({ dropCenterWidthMm: Number(event.target.value) })}/>
              <div className="control-heading geometry-subheading"><span>DROP CENTER DEPTH</span><b>{design.dropCenterDepthMm} mm</b></div>
              <input type="range" min="10" max="35" step="1" value={design.dropCenterDepthMm} onChange={(event) => update({ dropCenterDepthMm: Number(event.target.value) })}/>
              <div className="control-heading geometry-subheading"><span>BARREL WALL THICKNESS</span><b>{design.barrelWallThicknessMm} mm</b></div>
              <input type="range" min="3" max="8" step="0.5" value={design.barrelWallThicknessMm} onChange={(event) => update({ barrelWallThicknessMm: Number(event.target.value) })}/>
              <p className="helper">A revolved cross-section now defines the inner wall, bead-seat shoulders, lips and drop center. The profile is a visualization proxy, not a standards-compliant J-profile or manufacturing drawing.</p>
            </div>
            <div className="control-block">
              <div className="control-heading"><span>REAR FACE ARCHITECTURE</span><small>BACK-SIDE DETAIL</small></div>
              <div className="control-heading"><span>RELIEF OFFSET</span><b>{design.rearReliefDepth.toFixed(3)}</b></div>
              <input type="range" min="0.006" max="0.045" step="0.001" value={design.rearReliefDepth} onChange={(event) => update({ rearReliefDepth: Number(event.target.value) })}/>
              <div className="range-labels"><span>SUBTLE</span><span>DEEP</span></div>
              <div className="control-heading geometry-subheading"><span>REAR RIB WIDTH</span><b>{design.rearRibWidth.toFixed(2)}</b></div>
              <input type="range" min="0.08" max="0.3" step="0.01" value={design.rearRibWidth} onChange={(event) => update({ rearRibWidth: Number(event.target.value) })}/>
              <div className="range-labels"><span>NARROW</span><span>WIDE</span></div>
              <p className="helper">Rear relief rails and hub backing are visual features. They are not subtractive pockets or validated structural ribs.</p>
            </div>
            <div className="control-block">
              <div className="control-heading"><span>MOUNTING INTERFACE</span><small>FITMENT PARAMETERS</small></div>
              <div className="control-heading"><span>PCD / BOLT CIRCLE</span><b>{design.pcdMm.toFixed(1)} mm</b></div>
              <input type="range" min="98" max="150" step="0.5" value={design.pcdMm} onChange={(event) => update({ pcdMm: Number(event.target.value) })}/>
              <div className="control-heading geometry-subheading"><span>CENTER BORE</span><b>{design.centerBoreMm.toFixed(1)} mm</b></div>
              <input type="range" min="50" max="90" step="0.1" value={design.centerBoreMm} onChange={(event) => update({ centerBoreMm: Number(event.target.value) })}/>
              <div className="control-heading geometry-subheading"><span>BOLT HOLE COUNT</span><b>{design.boltHoleCount}</b></div>
              <div className="choice-row">{[4, 5, 6, 8].map((count) => <button key={count} className={design.boltHoleCount === count ? 'active' : ''} onClick={() => update({ boltHoleCount: count })}>{count}</button>)}</div>
              <div className="control-heading geometry-subheading"><span>BOLT HOLE DIAMETER</span><b>{design.boltHoleDiameterMm.toFixed(1)} mm</b></div>
              <input type="range" min="10" max="18" step="0.5" value={design.boltHoleDiameterMm} onChange={(event) => update({ boltHoleDiameterMm: Number(event.target.value) })}/>
              <div className="control-heading geometry-subheading"><span>BOLT SEAT TYPE</span><small>HARDWARE INTERFACE</small></div>
              <div className="choice-row seat-choice">
                <button className={design.boltSeatType === 'conical' ? 'active' : ''} onClick={() => update({ boltSeatType: 'conical' })}>CONICAL</button>
                <button className={design.boltSeatType === 'spherical' ? 'active' : ''} onClick={() => update({ boltSeatType: 'spherical' })}>SPHERICAL</button>
              </div>
              <div className="control-heading geometry-subheading"><span>SEAT DEPTH</span><b>{design.boltSeatDepth.toFixed(3)}</b></div>
              <input type="range" min="0.008" max="0.035" step="0.001" value={design.boltSeatDepth} onChange={(event) => update({ boltSeatDepth: Number(event.target.value) })}/>
              <div className="control-heading geometry-subheading"><span>CENTER BORE CHAMFER</span><b>{design.centerBoreChamferMm.toFixed(1)} mm</b></div>
              <input type="range" min="0.3" max="3" step="0.1" value={design.centerBoreChamferMm} onChange={(event) => update({ centerBoreChamferMm: Number(event.target.value) })}/>
              <div className="control-heading geometry-subheading"><span>MOUNTING PAD RADIUS</span><b>{design.mountingPadRadius.toFixed(2)}</b></div>
              <input type="range" min="0.28" max="0.46" step="0.005" value={design.mountingPadRadius} onChange={(event) => update({ mountingPadRadius: Number(event.target.value) })}/>
              <div className="control-heading geometry-subheading"><span>PAD DEPTH</span><b>{design.mountingPadDepth.toFixed(3)}</b></div>
              <input type="range" min="0.025" max="0.09" step="0.001" value={design.mountingPadDepth} onChange={(event) => update({ mountingPadDepth: Number(event.target.value) })}/>
              <p className="helper">PCD and bore values are dimensional inputs mapped to a normalized preview. Seat profiles are preview approximations. Confirm fastener seat standard, shank clearance and vehicle-specific fitment before production.</p>
            </div>
            <div className="control-block">
              <div className="control-heading"><span>EDIT NODE</span><small>LIVE GEOMETRY</small></div>
              <select className="node-select" value={selectedNode?.id ?? ''} onChange={(event) => setSelectedNodeId(event.target.value)}>
                {design.nodes.map((node) => <option key={node.id} value={node.id}>{node.id.toUpperCase()}</option>)}
              </select>
              {selectedNode && <>
                <div className="node-axis"><span>X POSITION</span><b>{selectedNode.point.x.toFixed(3)}</b></div>
                <input type="range" min="-0.35" max="0.35" step="0.005" value={selectedNode.point.x} onChange={(event) => updateSelectedNode('x', Number(event.target.value))}/>
                <div className="node-axis"><span>Y POSITION</span><b>{selectedNode.point.y.toFixed(3)}</b></div>
                <input type="range" min="0.15" max="1.05" step="0.005" value={selectedNode.point.y} onChange={(event) => updateSelectedNode('y', Number(event.target.value))}/>
                <div className="node-axis"><span>LOCAL WIDTH</span><b>{selectedNode.width.toFixed(3)}</b></div>
                <input type="range" min="0.025" max="0.3" step="0.005" value={selectedNode.width} onChange={(event) => updateSelectedNodeWidth(Number(event.target.value))}/>
                <div className="node-axis"><span>CURVE HANDLE X</span><b>{(selectedNode.handle?.x ?? 0).toFixed(3)}</b></div>
                <input type="range" min="-0.3" max="0.3" step="0.005" value={selectedNode.handle?.x ?? 0} onChange={(event) => setDesign((current) => updateNodeHandle(current, selectedNode.id, { x: Number(event.target.value), y: current.nodes.find((node) => node.id === selectedNode.id)?.handle?.y ?? 0 }))}/>
                <div className="node-axis"><span>CURVE HANDLE Y</span><b>{(selectedNode.handle?.y ?? 0).toFixed(3)}</b></div>
                <input type="range" min="-0.3" max="0.3" step="0.005" value={selectedNode.handle?.y ?? 0} onChange={(event) => setDesign((current) => updateNodeHandle(current, selectedNode.id, { x: current.nodes.find((node) => node.id === selectedNode.id)?.handle?.x ?? 0, y: Number(event.target.value) }))}/>
                <button className="handle-reset" onClick={() => setDesign((current) => updateNodeHandle(current, selectedNode.id, undefined))}>RESET AUTO TANGENT</button>
                <p className="helper">Node coordinates are normalized to the wheel face. Geometry regenerates as values change.</p>
              </>}
            </div>
            <div className="control-block">
              <div className="control-heading"><span>TOPOLOGY EDITOR</span><small>NODE / BRANCH</small></div>
              <div className="topology-field">
                <label htmlFor="branch-select">ACTIVE BRANCH</label>
                <select id="branch-select" className="node-select" value={selectedBranchId} onChange={(event) => setSelectedBranchId(event.target.value)}>
                  {design.branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.id.toUpperCase()}</option>)}
                </select>
              </div>
              <div className="topology-actions">
                <button onClick={addSelectedNode}>+ ADD NODE</button>
                <button onClick={removeSelectedNode} disabled={!selectedNode || selectedNode.kind === 'hub'}>− DELETE NODE</button>
              </div>
              <div className="topology-actions branch-actions">
                <button onClick={addBranch}>+ DUPLICATE BRANCH</button>
                <button onClick={removeBranch} disabled={design.branches.length <= 1}>− DELETE BRANCH</button>
              </div>
              <p className="helper">New nodes are inserted at the midpoint of the selected node and its adjacent branch node. Deleting a node removes its references from every connected branch.</p>
            </div>
            <div className="control-block">
              <div className="control-heading"><span>GEOMETRY GRAPH</span><small>{design.nodes.length} NODES / {design.branches.length} BRANCHES</small></div>
              <div className="mode-note">Shared split-node topology. Each branch references node IDs, so moving a junction updates both connected arms.</div>
              <div className="mode-note" role="status">
                {geometryErrors.length === 0 && geometryIssues.every((issue) => issue.severity !== 'error')
                  ? `STRUCTURE CHECK · PASS / ${geometryIssues.length} GEOMETRY WARNING(S)`
                  : `GEOMETRY CHECK · ${geometryErrors.length + geometryIssues.filter((issue) => issue.severity === 'error').length} ERROR(S)`}
              </div>
              {geometryErrors.map((error) => <div className="geometry-issue error" key={error}>{error}</div>)}
              {geometryIssues.map((issue, index) => <div className={`geometry-issue ${issue.severity}`} key={`${issue.branchId}-${issue.code}-${index}`}>{issue.message}</div>)}
              <p className="helper">Structural integration diagnostics cover topology references, spoke-to-barrel reach and mounting-pad envelopes. Preview checks do not certify structural strength, fatigue life, machining feasibility or road safety.</p>
            </div>
          </>}

          {activeTab === 'Finish' && <div className="control-block">
            <div className="control-heading"><span>SURFACE FINISH</span><small>PREVIEW MATERIAL</small></div>
            <div className="swatches">{finishes.map((color) => <button key={color} style={{ background: color }} className={design.finish === color ? 'chosen' : ''} onClick={() => update({ finish: color })} aria-label={color}/>)}</div>
            <p className="helper">Material preview only. Production coating and machining finish library will be connected in a later stage.</p>
          </div>}

          <div className="panel-foot"><span>MODEL</span><b>UR-S5 / MONOBLOCK</b><span>ENGINE</span><b>PARAMETRIC / NODE GRAPH</b></div>
        </aside>

        <section className="viewport">
          <div className="viewport-top"><div><span className="live-dot"/> LIVE PARAMETRIC PREVIEW</div><div className="view-switch">{['3D', 'FRONT', 'REAR', 'SIDE'].map((mode) => <button key={mode} className={view === mode ? 'active' : ''} onClick={() => setView(mode)}>{mode}</button>)}</div></div>
          <Canvas key={view} camera={{ position: cameraPosition, fov: 36 }} shadows gl={{ localClippingEnabled: true }}>
            <color attach="background" args={['#e9eaeb']}/>
            <ambientLight intensity={1.2}/>
            <directionalLight position={[4, 6, 5]} intensity={2.1} castShadow/>
            <directionalLight position={[-4, 2, -3]} intensity={1.1}/>
            <ParametricWheel
              design={design}
              selectedNodeId={selectedNodeId}
              onNodeMove={(point) => setDesign((current) => updateNodePoint(current, selectedNodeId, point))}
              sectionMode={sectionMode}
              showBarrel={showBarrel}
              showFace={showFace}
              showRear={showRear}
              showBrake={showBrake}
            />
            <Environment preset="studio"/>
            <ContactShadows position={[0, -1.2, 0]} opacity={0.22} scale={5} blur={2.5}/>
            <OrbitControls enablePan={false} minDistance={2.5} maxDistance={8}/>
          </Canvas>
          <div className="inspection-tools">
            <button className={sectionMode ? 'active' : ''} onClick={() => setSectionMode((value) => !value)}>SECTION CUT</button>
            <button className={showDimensions ? 'active' : ''} onClick={() => setShowDimensions((value) => !value)}>DIMENSIONS</button>
            <button onClick={exportDesignJson}>EXPORT JSON</button>
            <button onClick={exportEngineeringReport}>REPORT</button>\n            <button onClick={exportPreviewStl}>STL · WHEEL ONLY</button>
            <button onClick={runCadCalibration} disabled={cadTestBusy}>{cadTestBusy ? 'CAD KERNEL LOADING…' : 'CAD KERNEL TEST'}</button>
            <button onClick={exportWheelInterfaceStep} disabled={cadInterfaceBusy}>{cadInterfaceBusy ? 'BUILDING INTERFACE…' : 'STEP · MOUNTING INTERFACE'}</button>
            <button onClick={exportWheelBarrelStep} disabled={cadBarrelBusy}>{cadBarrelBusy ? 'BUILDING BARREL…' : 'STEP · BARREL PROTOTYPE'}</button>
            <button onClick={exportSpokeBranchPrototypeStep} disabled={cadSpokesBusy}>{cadSpokesBusy ? 'BUILDING SPOKES…' : 'STEP · SPOKE BRANCHES'}</button>
            <button onClick={exportFullWheelAssemblyStep} disabled={cadAssemblyBusy}>{cadAssemblyBusy ? 'BUILDING WHEEL…' : 'STEP · FULL WHEEL ASSEMBLY'}</button>
            <label><input type="checkbox" checked={showBarrel} onChange={(event) => setShowBarrel(event.target.checked)}/> BARREL</label>
            <label><input type="checkbox" checked={showFace} onChange={(event) => setShowFace(event.target.checked)}/> FACE</label>
            <label><input type="checkbox" checked={showRear} onChange={(event) => setShowRear(event.target.checked)}/> REAR</label>
            <label><input type="checkbox" checked={showBrake} onChange={(event) => setShowBrake(event.target.checked)}/> BRAKES</label>
          </div>
          {cadTestStatus && <div className="cad-kernel-status" role="status">{cadTestStatus}</div>}
          {cadInterfaceStatus && <div className="cad-kernel-status" role="status">{cadInterfaceStatus}</div>}
          {cadBarrelStatus && <div className="cad-kernel-status" role="status">{cadBarrelStatus}</div>}
          {cadSpokesStatus && <div className="cad-kernel-status" role="status">{cadSpokesStatus}</div>}
          {cadAssemblyStatus && <div className="cad-kernel-status" role="status">{cadAssemblyStatus}</div>}
          <div className="viewport-bottom"><span>DRAG TO ROTATE</span><span>SCROLL TO ZOOM</span><span>MODEL / SPLIT-5 · SECTION INSPECTION</span></div>
          {showDimensions && <aside className="dimension-panel" aria-label="Engineering dimensions">
            <div className="dimension-panel-heading"><span>ENGINEERING INSPECTION</span><b>{view} VIEW</b></div>
            <svg className="dimension-sketch" viewBox="0 0 240 142" role="img" aria-label={view === 'SIDE' ? 'Schematic wheel barrel side section' : 'Schematic wheel face bolt circle and center bore'}>
              {view === 'SIDE' ? <>
                <path d="M48 35 L62 35 L62 52 L76 52 L76 89 L62 89 L62 107 L48 107 M192 35 L178 35 L178 52 L164 52 L164 89 L178 89 L178 107 L192 107" fill="none" stroke="#596164" strokeWidth="2"/>
                <path d="M48 35 L192 35 M48 107 L192 107" stroke="#a0a7a7" strokeDasharray="3 3"/>
                <path d="M48 20 L192 20 M48 16 L48 24 M192 16 L192 24" stroke="#9a6c4d" strokeWidth="1"/>
                <path d="M48 20 L48 31 M192 20 L192 31" stroke="#9a6c4d" strokeWidth="1"/>
                <text x="120" y="13" textAnchor="middle">NOMINAL WIDTH {(design.widthInches * 25.4).toFixed(0)} mm</text>
                <path d="M48 120 L192 120 M48 116 L48 124 M192 116 L192 124" stroke="#9a6c4d"/>
                <text x="120" y="135" textAnchor="middle">BARREL SECTION · SCHEMATIC</text>
                <path d="M120 28 L120 112" stroke="#a0a7a7" strokeDasharray="2 3"/>
              </> : <>
                <circle cx="120" cy="70" r="53" fill="none" stroke="#596164" strokeWidth="2"/>
                <circle cx="120" cy="70" r={53 * design.pcdMm / (design.diameterInches * 25.4)} fill="none" stroke="#9a6c4d" strokeWidth="1.4" strokeDasharray="4 3"/>
                <circle cx="120" cy="70" r={53 * design.centerBoreMm / (design.diameterInches * 25.4)} fill="none" stroke="#687174" strokeWidth="1.6"/>
                {Array.from({length:design.boltHoleCount},(_,i)=>{const a=(i/design.boltHoleCount)*Math.PI*2-Math.PI/2;const r=53*design.pcdMm/(design.diameterInches*25.4);return <circle key={i} cx={120+Math.cos(a)*r} cy={70+Math.sin(a)*r} r="2.8" fill="#9a6c4d"/>;})}
                <path d="M67 70 L173 70 M120 17 L120 123" stroke="#a0a7a7" strokeDasharray="2 4"/>
                <text x="120" y="139" textAnchor="middle">PCD / BORE · SCHEMATIC</text>
              </>}
            </svg>
            {view === 'FRONT' || view === '3D' ? <>
              <div className="dimension-row"><span>Ø NOMINAL DIAMETER</span><b>{(design.diameterInches * 25.4).toFixed(1)} mm</b></div>
              <div className="dimension-row"><span>PCD / BOLT CIRCLE</span><b>{design.pcdMm.toFixed(1)} mm</b></div>
              <div className="dimension-row"><span>CENTER BORE</span><b>{design.centerBoreMm.toFixed(1)} mm</b></div>
              <div className="dimension-row"><span>BOLT PATTERN</span><b>{design.boltHoleCount} × {design.pcdMm.toFixed(1)}</b></div>
            </> : view === 'SIDE' ? <>
              <div className="dimension-row"><span>NOMINAL WIDTH</span><b>{(design.widthInches * 25.4).toFixed(1)} mm</b></div>
              <div className="dimension-row"><span>OFFSET / ET</span><b>{design.offsetMm > 0 ? '+' : ''}{design.offsetMm} mm</b></div>
              <div className="dimension-row"><span>EST. BACKSPACING</span><b>{(design.widthInches * 25.4 / 2 + design.offsetMm).toFixed(1)} mm</b></div>
              <div className="dimension-row"><span>OUTER / INNER LIP</span><b>{design.outerLipDepthMm} / {design.innerLipDepthMm} mm</b></div>
            </> : <>
              <div className="dimension-row"><span>PCD / BOLT CIRCLE</span><b>{design.pcdMm.toFixed(1)} mm</b></div>
              <div className="dimension-row"><span>CENTER BORE</span><b>{design.centerBoreMm.toFixed(1)} mm</b></div>
              <div className="dimension-row"><span>BOLT HOLES</span><b>{design.boltHoleCount} × Ø{design.boltHoleDiameterMm.toFixed(1)}</b></div>
              <div className="dimension-row"><span>MOUNTING PAD DEPTH</span><b>{design.mountingPadDepth.toFixed(3)} preview</b></div>
            </>}
            <div className="dimension-disclaimer">Nominal inputs and preview estimates only. Verify against controlled engineering drawings before manufacture.</div>
          </aside>}
          <div className="view-caption"><b>01</b><span>FORGED ALUMINIUM<br/><small>PARAMETRIC MONOBLOCK</small></span></div>
        </section>
      </section>
      <footer className="bottom-bar"><div><span className="status-dot"/> DESIGN SESSION <b>LOCAL PREVIEW</b></div><div className="spec-summary"><span>{design.diameterInches}" × {design.widthInches.toFixed(1)}J</span><span>ET {design.offsetMm > 0 ? '+' : ''}{design.offsetMm}</span><span>{design.spokeCount} SPOKES</span><span>MONOBLOCK</span></div><button onClick={() => setQuoteOpen(true)}>CONTINUE <span>→</span></button></footer>
      {quoteOpen && <div className="quote-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setQuoteOpen(false); }}>
        <section className="quote-dialog" role="dialog" aria-modal="true" aria-labelledby="quote-title">
          <div className="quote-dialog-head"><div><span>04 / CUSTOMER CONFIGURATION</span><h2 id="quote-title">Prepare your inquiry.</h2></div><button type="button" onClick={() => setQuoteOpen(false)} aria-label="Close inquiry form">×</button></div>
          <p className="quote-intro">Submit your current wheel specification to the URANUS inquiry system. A reference number will appear after the server confirms storage.</p>
          <form onSubmit={exportInquiryPackage}>
            <label className="quote-honeypot" aria-hidden="true">WEBSITE<input tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} /></label>
            <label>CONTACT NAME<input required value={customerName} onChange={(event) => setCustomerName(event.target.value)} autoComplete="name" /></label>
            <label>COMPANY<input value={companyName} onChange={(event) => setCompanyName(event.target.value)} autoComplete="organization" /></label>
            <label>BUSINESS EMAIL<input required type="email" value={customerEmail} onChange={(event) => setCustomerEmail(event.target.value)} autoComplete="email" /></label>
            <label>COUNTRY / REGION<input required value={customerCountry} onChange={(event) => setCustomerCountry(event.target.value)} autoComplete="country-name" /></label>
            <label>PROJECT NOTES<textarea rows={3} value={customerNotes} onChange={(event) => setCustomerNotes(event.target.value)} placeholder="Vehicle, quantity, target delivery, or other requirements"/></label>
            <div className="quote-spec"><b>{design.name}</b><span>{design.diameterInches}" × {design.widthInches.toFixed(1)}J · ET {design.offsetMm > 0 ? '+' : ''}{design.offsetMm} · PCD {design.pcdMm} · {design.boltHoleCount} holes</span></div>
            {inquiryStatus && <p className={inquiryStatus.startsWith("Inquiry received.") ? "quote-success" : "quote-error"} role="status">{inquiryStatus}</p>}
            <p className="quote-disclaimer">Your inquiry and design configuration are stored for URANUS sales follow-up. Do not include sensitive personal information in project notes.</p>
            <div className="quote-actions"><button type="button" onClick={() => setQuoteOpen(false)}>CANCEL</button><button type="submit" disabled={inquiryBusy}>{inquiryBusy ? "SUBMITTING…" : "SUBMIT INQUIRY"} <span>→</span></button></div>
          </form>
        </section>
      </div>}
    </main>
  );
}