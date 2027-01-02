import type { NextRequest } from "next/server";
import { requireWorkspace } from "@/lib/access";
import { errorMessage, json, options } from "@/lib/http";
import { consumeDailyQuota } from "@/lib/quota";

export const runtime = "nodejs";
export function OPTIONS(request: NextRequest) { return options(request); }

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { workspace_id?: string; query?: string; location?: string; limit?: number };
    const query = String(body.query || "").trim();
    const location = String(body.location || "").trim();
    if (!query || query.length > 180 || location.length > 180) return json(request, { error: "Enter a business category or search phrase and a valid location." }, 400);
    const auth = await requireWorkspace(request, String(body.workspace_id || ""), ["owner", "admin", "agent"]);
    const apiKey = process.env.GOOGLE_MAPS_API_KEY;
    const dailyLimit = Math.max(0, Number(process.env.PA_PLACES_DAILY_LIMIT || "0"));
    if (!apiKey || dailyLimit < 1) return json(request, { error: "Google Places discovery is prepared but disabled. Add a server-side API key and a positive daily quota to activate it." }, 503);
    const allowed = await consumeDailyQuota(auth.admin, auth.workspaceId, "places.search", dailyLimit);
    if (!allowed) return json(request, { error: "The workspace daily Places search limit has been reached." }, 429);
    const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json", "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location,places.primaryTypeDisplayName,places.googleMapsUri",
      },
      body: JSON.stringify({ textQuery: [query, location].filter(Boolean).join(" in "), pageSize: Math.max(1, Math.min(20, Number(body.limit || "10"))) }),
      cache: "no-store",
    });
    const data = await response.json() as { places?: Array<Record<string, unknown>>; error?: { message?: string } };
    if (!response.ok) return json(request, { error: data.error?.message || "Google Places search failed." }, response.status);
    const places = (data.places || []).map(place => ({
      placeId: place.id,
      name: (place.displayName as { text?: string } | undefined)?.text || "Unnamed place",
      address: place.formattedAddress || "",
      category: (place.primaryTypeDisplayName as { text?: string } | undefined)?.text || "",
      googleMapsUrl: place.googleMapsUri || "",
      location: place.location || null,
    }));
    return json(request, { places, count: places.length, query, location });
  } catch (error) {
    return json(request, { error: errorMessage(error) }, 400);
  }
}
