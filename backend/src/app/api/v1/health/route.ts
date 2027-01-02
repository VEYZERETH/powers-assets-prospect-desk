import type { NextRequest } from "next/server";
import { json, options } from "@/lib/http";

export const runtime = "nodejs";
export function OPTIONS(request: NextRequest) { return options(request); }
export function GET(request: NextRequest) {
  return json(request, { ok: true, service: "powers-assets-prospect-backend", version: "1.3.0", timestamp: new Date().toISOString() });
}
