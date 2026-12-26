export function corsHeaders(): HeadersInit {
  return {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "content-type, authorization",
    "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
    "cache-control": "no-store",
  };
}

export function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: corsHeaders(),
  });
}

export function fail(message: string, status = 400): Response {
  return json({ error: message }, status);
}

export function empty(status = 204): Response {
  return new Response(null, { status, headers: corsHeaders() });
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export function options(): Response {
  return empty(204);
}
