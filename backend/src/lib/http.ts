import type { NextRequest } from "next/server";

function allowedOrigin(origin: string | null): string {
  const configured = (process.env.PA_ALLOWED_ORIGINS || "").split(",").map(x => x.trim()).filter(Boolean);
  if (!origin) return configured[0] || "*";
  if (configured.length === 0) return "*";
  return configured.includes(origin) ? origin : "null";
}

export function corsHeaders(request: NextRequest): Headers {
  const headers = new Headers();
  headers.set("Access-Control-Allow-Origin", allowedOrigin(request.headers.get("origin")));
  headers.set("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Authorization,Content-Type,apikey");
  headers.set("Access-Control-Max-Age", "86400");
  headers.set("Vary", "Origin");
  headers.set("Cache-Control", "no-store");
  return headers;
}

export function json(request: NextRequest, data: unknown, status = 200): Response {
  const headers = corsHeaders(request);
  headers.set("Content-Type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(data), { status, headers });
}

export function options(request: NextRequest): Response {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unexpected server error";
}
