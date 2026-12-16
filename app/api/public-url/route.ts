import { route } from "@/lib/api";

// GET /api/public-url — the app's public https address from the local ngrok agent, if it is running.
export const GET = route(async () => {
  try {
    const r = await fetch("http://127.0.0.1:4040/api/tunnels", { signal: AbortSignal.timeout(2000) });
    const { tunnels } = (await r.json()) as { tunnels: { public_url: string; config: { addr: string } }[] };
    const t = tunnels.find((x) => x.public_url.startsWith("https://") && x.config.addr.includes("3005"));
    return { url: t?.public_url ?? null };
  } catch {
    return { url: null };
  }
});
