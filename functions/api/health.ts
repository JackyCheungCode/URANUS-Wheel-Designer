interface D1Statement {
  first<T = Record<string, unknown>>(): Promise<T | null>;
}
interface D1Database {
  prepare(sql: string): D1Statement;
}
interface Env {
  DB: D1Database;
}

export const onRequestGet = async ({ env }: { env: Env }): Promise<Response> => {
  try {
    const result = await env.DB.prepare('SELECT 1 AS healthy').first<{ healthy: number }>();
    if (result?.healthy !== 1) throw new Error('D1 health query returned an unexpected result.');
    return new Response(JSON.stringify({ status: 'ok', service: 'uranus-wheel-designer-api', database: 'connected' }), {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  } catch {
    return new Response(JSON.stringify({ status: 'degraded', service: 'uranus-wheel-designer-api', database: 'unavailable' }), {
      status: 503,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
};
