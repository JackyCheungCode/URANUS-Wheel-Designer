interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  run(): Promise<unknown>;
}

interface D1Database {
  prepare(sql: string): D1Statement;
}

interface Env {
  DB: D1Database;
}

interface InquiryPayload {
  schema?: string;
  schemaVersion?: string;
  website?: string;
  customer?: {
    name?: string;
    company?: string;
    email?: string;
    country?: string;
    notes?: string;
  };
  wheelDesign?: {
    id?: string;
    name?: string;
    [key: string]: unknown;
  };
  engineeringSummary?: Record<string, unknown>;
  previewDiagnostics?: Record<string, unknown>;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const text = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

const isFiniteInRange = (value: unknown, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;

const validateWheelPayload = (wheel: Record<string, unknown>): string | null => {
  const ranges: Array<[string, number, number]> = [
    ['diameterInches', 18, 24], ['widthInches', 7, 12], ['offsetMm', -30, 60],
    ['spokeCount', 3, 12], ['faceDepth', 0.35, 1.1], ['spokeThickness', 0.08, 0.28],
    ['edgeRadius', 0.002, 0.035], ['rearReliefDepth', 0.006, 0.045], ['rearRibWidth', 0.08, 0.3],
    ['pcdMm', 98, 150], ['centerBoreMm', 50, 90], ['boltHoleCount', 4, 8],
    ['boltHoleDiameterMm', 10, 18], ['boltSeatDepth', 0.008, 0.035],
    ['centerBoreChamferMm', 0.3, 3], ['mountingPadRadius', 0.28, 0.46],
    ['mountingPadDepth', 0.025, 0.09], ['brakeDiscDiameterMm', 250, 420],
    ['brakeDiscThicknessMm', 18, 45], ['caliperRadialDepthMm', 40, 100],
    ['caliperAxialWidthMm', 25, 65], ['outerLipDepthMm', 10, 28],
    ['innerLipDepthMm', 10, 28], ['dropCenterWidthMm', 35, 110],
    ['dropCenterDepthMm', 10, 35], ['barrelWallThicknessMm', 3, 8],
    ['outerRadius', 0.8, 1.2], ['innerRadius', 0.3, 0.7], ['hubRadius', 0.14, 0.32],
    ['barrelDepth', 0.08, 0.3],
  ];
  for (const [key, min, max] of ranges) {
    if (!isFiniteInRange(wheel[key], min, max)) return `Invalid wheel parameter: ${key}.`;
  }
  if (wheel.centerBoreMm >= wheel.pcdMm) return 'Center bore must be smaller than PCD.';
  if (!Number.isInteger(wheel.spokeCount) || !Number.isInteger(wheel.boltHoleCount)) {
    return 'Spoke count and bolt-hole count must be whole numbers.';
  }
  if (wheel.edgeRadius > wheel.spokeThickness * 0.25) {
    return 'Edge radius must not exceed 25% of spoke thickness.';
  }
  if (wheel.innerRadius >= wheel.outerRadius) {
    return 'Inner radius must be smaller than outer radius.';
  }
  const previewRadialScale = (wheel.outerRadius as number) * 2 / ((wheel.diameterInches as number) * 25.4);
  const boltCircleEnvelope = ((wheel.pcdMm as number) + (wheel.boltHoleDiameterMm as number)) * previewRadialScale / 2;
  const centerBoreRadius = (wheel.centerBoreMm as number) * previewRadialScale / 2;
  if (boltCircleEnvelope > (wheel.mountingPadRadius as number)) {
    return 'Bolt-hole pattern extends beyond the mounting pad.';
  }
  if (centerBoreRadius >= (wheel.mountingPadRadius as number)) {
    return 'Center bore must fit inside the mounting pad.';
  }
  if (![4, 5, 6, 8].includes(wheel.boltHoleCount as number)) return 'Unsupported bolt-hole count.';
  if (wheel.boltSeatType !== 'conical' && wheel.boltSeatType !== 'spherical') return 'Unsupported bolt-seat type.';
  if (typeof wheel.id !== 'string' || !wheel.id.trim() || wheel.id.length > 100) return 'Invalid wheel design identifier.';
  if (typeof wheel.name !== 'string' || !wheel.name.trim() || wheel.name.length > 160) return 'Invalid wheel design name.';
  if (typeof wheel.finish !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(wheel.finish)) return 'Invalid wheel finish color.';
  if (!Array.isArray(wheel.nodes) || wheel.nodes.length < 2 || wheel.nodes.length > 200) {
    return 'Wheel topology must contain between 2 and 200 nodes.';
  }
  if (!Array.isArray(wheel.branches) || wheel.branches.length < 1 || wheel.branches.length > 100) {
    return 'Wheel topology must contain between 1 and 100 branches.';
  }
  const nodeIds = new Set<string>();
  for (const node of wheel.nodes) {
    if (!node || typeof node !== 'object') return 'Invalid wheel node.';
    const item = node as Record<string, unknown>;
    if (typeof item.id !== 'string' || !item.id.trim() || nodeIds.has(item.id)) return 'Wheel node identifiers must be unique.';
    nodeIds.add(item.id);
    if (!item.point || typeof item.point !== 'object') return 'Wheel node coordinates are missing.';
    const point = item.point as Record<string, unknown>;
    if (!isFiniteInRange(point.x, -0.35, 0.35) || !isFiniteInRange(point.y, 0.15, 1.05)) return 'Wheel node coordinates are outside the editable face boundary.';
    if (!isFiniteInRange(item.width, 0.025, 0.3)) return 'Wheel node width is outside the supported preview range.';
    if (!['hub', 'split', 'rim'].includes(String(item.kind))) return 'Wheel node has an unsupported kind.';
    if (item.handle !== undefined) {
      if (!item.handle || typeof item.handle !== 'object') return 'Wheel node handle is invalid.';
      const handle = item.handle as Record<string, unknown>;
      if (!isFiniteInRange(handle.x, -0.3, 0.3) || !isFiniteInRange(handle.y, -0.3, 0.3)) return 'Wheel node handle is outside the supported preview range.';
    }
  }
  const branchIds = new Set<string>();
  for (const branch of wheel.branches) {
    if (!branch || typeof branch !== 'object') return 'Invalid wheel branch.';
    const item = branch as Record<string, unknown>;
    if (typeof item.id !== 'string' || !item.id.trim() || branchIds.has(item.id)) return 'Wheel branch identifiers must be unique.';
    branchIds.add(item.id);
    if (!Array.isArray(item.nodeIds) || item.nodeIds.length < 2 || item.nodeIds.length > 100) return 'Each wheel branch must reference at least two nodes.';
    if (item.nodeIds.some((id) => typeof id !== 'string' || !nodeIds.has(id))) return 'A wheel branch references an unknown node.';
    if (new Set(item.nodeIds).size !== item.nodeIds.length) return 'A wheel branch cannot reference the same node more than once.';
    const branchNodes = item.nodeIds.map((id) => wheel.nodes.find((node) => (node as Record<string, unknown>).id === id) as Record<string, unknown>);
    for (let index = 1; index < branchNodes.length; index += 1) {
      const previous = branchNodes[index - 1].point as Record<string, number>;
      const current = branchNodes[index].point as Record<string, number>;
      if (Math.hypot(current.x - previous.x, current.y - previous.y) < 0.01) {
        return 'A wheel branch contains coincident adjacent nodes.';
      }
    }
  }
  return null;
};

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }): Promise<Response> => {
  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return json({ error: 'Unable to read inquiry payload.' }, 400);
  }
  if (new TextEncoder().encode(rawBody).byteLength > 160_000) return json({ error: 'Inquiry payload is too large.' }, 413);

  let payload: InquiryPayload;
  try {
    payload = JSON.parse(rawBody) as InquiryPayload;
  } catch {
    return json({ error: 'Invalid JSON payload.' }, 400);
  }

  if (payload.schema !== 'uranus-wheel-inquiry' || !payload.wheelDesign || typeof payload.wheelDesign !== 'object') {
    return json({ error: 'Unsupported inquiry payload.' }, 400);
  }

  if (text(payload.website, 200)) return json({ success: true, inquiryId: 'accepted' }, 201);

  const wheelValidationError = validateWheelPayload(payload.wheelDesign as Record<string, unknown>);
  if (wheelValidationError) return json({ error: wheelValidationError }, 422);

  const customer = payload.customer ?? {};
  const name = text(customer.name, 120);
  const company = text(customer.company, 160);
  const email = text(customer.email, 254).toLowerCase();
  const country = text(customer.country, 100);
  const notes = text(customer.notes, 3000);
  if (!name || !country || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: 'Please provide a valid name, business email, and country.' }, 422);
  }

  const designJson = JSON.stringify({
    schema: payload.schema,
    schemaVersion: payload.schemaVersion ?? '1.0.0',
    wheelDesign: payload.wheelDesign,
    engineeringSummary: payload.engineeringSummary ?? {},
    previewDiagnostics: payload.previewDiagnostics ?? {},
  });
  if (designJson.length > 140_000) return json({ error: 'Design configuration is too large.' }, 413);

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  try {
    await env.DB.prepare(
      `INSERT INTO wheel_inquiries
       (id, created_at, customer_name, company_name, email, country, notes, design_id, design_name, design_json, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new')`,
    ).bind(
      id,
      createdAt,
      name,
      company,
      email,
      country,
      notes,
      text(payload.wheelDesign.id, 100) || 'unknown',
      text(payload.wheelDesign.name, 160) || 'Wheel design',
      designJson,
    ).run();
  } catch {
    return json({ error: 'Inquiry storage is temporarily unavailable. Please try again.' }, 503);
  }

  return json({ success: true, inquiryId: id, createdAt }, 201);
};
