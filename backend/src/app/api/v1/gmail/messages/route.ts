import type { NextRequest } from "next/server";
import { requireWorkspace } from "@/lib/access";
import { errorMessage, json, options } from "@/lib/http";
import { extractMessageText, getGmailAccessToken, gmailFetch, headerValue } from "@/lib/google-gmail";

export const runtime = "nodejs";
export function OPTIONS(request: NextRequest) { return options(request); }

export async function GET(request: NextRequest) {
  try {
    const workspaceId = request.nextUrl.searchParams.get("workspace_id") || "";
    const messageId = request.nextUrl.searchParams.get("message_id") || "";
    const auth = await requireWorkspace(request, workspaceId, ["owner", "admin", "agent"]);
    const { token } = await getGmailAccessToken(auth.admin, workspaceId);
    if (messageId) {
      if (!/^[a-zA-Z0-9_-]{1,200}$/.test(messageId)) return json(request, { error: "Invalid message id." }, 400);
      const response = await gmailFetch(token, "messages/" + encodeURIComponent(messageId) + "?format=full");
      const payload = await response.json() as Record<string, unknown>;
      if (!response.ok) return json(request, { error: "Gmail could not read this message." }, response.status);
      return json(request, {
        id: payload.id, threadId: payload.threadId, snippet: payload.snippet,
        subject: headerValue(payload, "Subject"), from: headerValue(payload, "From"),
        date: headerValue(payload, "Date"), bodyText: extractMessageText((payload.payload || {}) as Record<string, unknown>),
      });
    }
    const maxResults = Math.max(1, Math.min(15, Number(request.nextUrl.searchParams.get("limit") || "10")));
    const query = request.nextUrl.searchParams.get("q") || "in:inbox";
    if (query.length > 300) return json(request, { error: "Gmail search query is too long." }, 400);
    const listResponse = await gmailFetch(token, "messages?maxResults=" + maxResults + "&q=" + encodeURIComponent(query));
    const list = await listResponse.json() as { messages?: Array<{ id: string; threadId: string }>; resultSizeEstimate?: number; error?: { message?: string } };
    if (!listResponse.ok) return json(request, { error: list.error?.message || "Gmail message list failed." }, listResponse.status);
    const messages = await Promise.all((list.messages || []).map(async item => {
      const response = await gmailFetch(token, "messages/" + encodeURIComponent(item.id) + "?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date");
      if (!response.ok) return { id: item.id, threadId: item.threadId, snippet: "", subject: "(Message unavailable)", from: "", date: "" };
      const message = await response.json() as Record<string, unknown>;
      return { id: message.id, threadId: message.threadId, snippet: message.snippet, subject: headerValue(message, "Subject"), from: headerValue(message, "From"), date: headerValue(message, "Date") };
    }));
    return json(request, { messages, resultSizeEstimate: list.resultSizeEstimate || messages.length });
  } catch (error) {
    return json(request, { error: errorMessage(error) }, 400);
  }
}
