import { NextResponse } from "next/server";
import { route, uuid, must, HttpError } from "@/lib/api";
import { composioExecute } from "@/lib/composio";
import { createAdminClient } from "@/lib/supabase/admin";
import { inboxFor } from "@/lib/inbox";
import type { FileRef } from "@/lib/ingest-text";

// GET /api/messages/:id/files/:n — opens a message's nth attachment.
// Email files come straight from Gmail when asked for (nothing copied); files saved from Freshdesk come from private storage.
// Either way the browser gets a short-lived link, and only someone who can see the ticket gets one.
export const GET = route<{ id: string; n: string }>(async (_req, ctx, { id, n }) => {
  uuid(id, "Message", { required: true });
  const m = must(await ctx.db.from("messages").select("id, gmail_message_id, attachments").eq("id", id).single(), "Message not found") as
    { gmail_message_id: string | null; attachments: FileRef[] | null };
  const file = (m.attachments ?? [])[Number(n)];
  if (!file) throw new HttpError(404, "Attachment not found");

  if (file.storage_path) {
    const { data, error } = await createAdminClient().storage.from("attachments").createSignedUrl(file.storage_path, 300);
    if (error || !data) throw new HttpError(502, "Could not open the file");
    return NextResponse.redirect(data.signedUrl);
  }
  if (!m.gmail_message_id) throw new HttpError(404, "This file was not kept");
  const inbox = await inboxFor(ctx.me.org_id);
  if (!inbox) throw new HttpError(400, "No email inbox is connected to your organization");
  let attachmentId = file.gmail_attachment_id;
  if (!attachmentId) {
    // Sent from Kestrel: Gmail gave the attachment its id when it went out, so look it up by name.
    const msg = await composioExecute("GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID", { message_id: m.gmail_message_id, format: "full" }, inbox);
    const { gmailAttachments } = await import("@/lib/ingest-text");
    attachmentId = gmailAttachments(msg).find((a) => a.name === file.name)?.gmail_attachment_id;
    if (!attachmentId) throw new HttpError(404, "Gmail no longer has this file");
  }
  const r = await composioExecute("GMAIL_GET_ATTACHMENT", { message_id: m.gmail_message_id, attachment_id: attachmentId, file_name: file.name }, inbox);
  const url = r?.file?.s3url as string | undefined;
  if (!url) throw new HttpError(502, "Gmail did not return the file");
  return NextResponse.redirect(url);
});
