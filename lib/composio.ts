// Thin wrapper over the Composio tool-execution REST API.
// Server-only: uses COMPOSIO_API_KEY.
const BASE = "https://backend.composio.dev/api/v3/tools/execute";

/** Composio wants project keys (ak_) in x-api-key, organization tokens (oak_) in x-org-api-key, Connect keys (ck_) in x-consumer-api-key. */
export const keyHeader = (key: string): Record<string, string> =>
  key.startsWith("ck_") ? { "x-consumer-api-key": key } : key.startsWith("oak_") ? { "x-org-api-key": key } : { "x-api-key": key };

/** Which Composio account and Gmail connection to use; the server's own (.env) when left out. */
export type ComposioCreds = { apiKey: string; accountId: string; userId: string };

export async function composioExecute(
  tool: string,
  args: Record<string, unknown>,
  creds?: ComposioCreds
) {
  const res = await fetch(`${BASE}/${tool}`, {
    method: "POST",
    headers: {
      ...keyHeader(creds?.apiKey ?? process.env.COMPOSIO_API_KEY!),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      connected_account_id: creds?.accountId ?? process.env.COMPOSIO_GMAIL_CONNECTED_ACCOUNT_ID,
      user_id: creds ? creds.userId : process.env.COMPOSIO_USER_ID,
      arguments: args,
    }),
  });

  const json = await res.json();
  if (!res.ok || json?.successful === false) {
    throw new Error(
      `Composio ${tool} failed: ${JSON.stringify(json?.error ?? json)}`
    );
  }
  // Some tools nest the payload under response_data; normalise it away.
  const data = json?.data ?? {};
  return data?.response_data ?? data;
}

/** Uploads a file to Composio's storage so a Gmail tool can attach it; returns the attachment argument. */
export async function composioUpload(tool: string, name: string, mimetype: string, data: Buffer, creds?: ComposioCreds) {
  const res = await fetch("https://backend.composio.dev/api/v3/files/upload/request", {
    method: "POST",
    headers: { ...keyHeader(creds?.apiKey ?? process.env.COMPOSIO_API_KEY!), "Content-Type": "application/json" },
    body: JSON.stringify({ toolkit_slug: "gmail", tool_slug: tool, filename: name, mimetype, md5: (process.getBuiltinModule("crypto") as typeof import("crypto")).createHash("md5").update(data).digest("hex") }),
  });
  const json = await res.json();
  if (!res.ok || !json?.key) throw new Error(`Attachment upload failed: ${JSON.stringify(json?.error ?? json)}`);
  const put = await fetch(json.new_presigned_url ?? json.newPresignedUrl, { method: "PUT", headers: { "Content-Type": mimetype }, body: new Uint8Array(data) });
  if (!put.ok) throw new Error(`Attachment upload failed (${put.status})`);
  return { name, mimetype, s3key: json.key as string };
}
