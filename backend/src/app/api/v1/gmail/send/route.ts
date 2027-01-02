import type { NextRequest } from "next/server";
import { requireWorkspace } from "@/lib/access";
import { errorMessage, json, options } from "@/lib/http";
import { getGmailAccessToken, gmailFetch } from "@/lib/google-gmail";
import { consumeDailyQuota } from "@/lib/quota";

export const runtime = "nodejs";
export function OPTIONS(request: NextRequest) { return options(request); }

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { workspace_id?: string; to?: string; subject?: string; text?: string; prospect_id?: string };
    const to = String(body.to || "").trim();
    const subject = String(body.subject || "").replace(/[\r\n]+/g, " ").trim();
    const text = String(body.text || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return json(request, { error: "Enter one valid recipient email address." }, 400);
    if (!subject || subject.length > 200 || !text.trim() || text.length > 20000) return json(request, { error: "A subject and message body are required (maximum 20,000 characters)." }, 400);
    const auth = await requireWorkspace(request, String(body.workspace_id || ""), ["owner", "admin", "agent"]);
    const { token, connection } = await getGmailAccessToken(auth.admin, auth.workspaceId);
    const limit = Math.max(1, Math.min(100, Number(process.env.PA_GMAIL_DAILY_SEND_LIMIT || "10")));
    const allowed = await consumeDailyQuota(auth.admin, auth.workspaceId, "gmail.send", limit);
    if (!allowed) return json(request, { error: "The workspace daily Gmail send limit has been reached." }, 429);
    const encodedSubject = "=?UTF-8?B?" + Buffer.from(subject, "utf8").toString("base64") + "?=";
    const mime = [
      "To: " + to, "Subject: " + encodedSubject, "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "",
      Buffer.from(text, "utf8").toString("base64"),
    ].join("\r\n");
    const raw = Buffer.from(mime, "utf8").toString("base64url");
    const response = await gmailFetch(token, "messages/send", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ raw }),
    });
    const result = await response.json() as { id?: string; threadId?: string; error?: { message?: string } };
    if (!response.ok) return json(request, { error: result.error?.message || "Gmail could not send the message." }, response.status);
    await auth.admin.from("pa_integration_events").insert({
      workspace_id: auth.workspaceId, user_id: auth.user.id, provider: "gmail", event_type: "email_sent",
      metadata: { prospect_id: body.prospect_id || null, recipient_domain: to.split("@")[1], provider_message_id: result.id || null },
    });
    return json(request, { ok: true, message_id: result.id, thread_id: result.threadId, from: connection.account_email });
  } catch (error) {
    return json(request, { error: errorMessage(error) }, 400);
  }
}
