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
