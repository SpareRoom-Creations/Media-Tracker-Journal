// TMDB through the "TMDB" connector the owner added in Claude's settings,
// plus Claude itself (the page's `sample` capability) for recommendations.

export const TMDB_SERVER = "TMDB";
const IMG = "https://image.tmdb.org/t/p/w500";

const claude = () => (window as any).claude;
let mcpP: Promise<any> | null = null;
let sampleP: Promise<any> | null = null;
let assetsP: Promise<any> | null = null;
const mcp = () => (mcpP ??= claude()?.use ? claude().use("mcp").catch(() => null) : Promise.resolve(null));
const sampler = () => (sampleP ??= claude()?.use ? claude().use("sample").catch(() => null) : Promise.resolve(null));
const assets = () => (assetsP ??= claude()?.use ? claude().use("assets").catch(() => null) : Promise.resolve(null));

export class ConnectorError extends Error {
  constructor(public code: string, message: string) { super(message); }
}

function explain(e: any): ConnectorError {
  const code = e?.code ?? "unavailable";
  const msg =
    code === "server_not_connected" ? "Add the TMDB connector in Claude's Settings → Connectors to search TMDB." :
    code === "needs_reauth" ? "Reconnect the TMDB connector in Claude's Settings → Connectors." :
    code === "not_in_manifest" || code === "approval_required" ? "Allow this page to use the TMDB connector to search TMDB." :
    code === "tool_error" ? String(e?.message ?? "TMDB couldn't answer that.") :
    "TMDB isn't reachable right now. Try again in a moment.";
  return new ConnectorError(code, msg);
}

async function call(tool: string, input: Record<string, unknown>, cacheMs = 0) {
  const m = await mcp();
  if (!m) throw new ConnectorError("unavailable", "TMDB search works when this page is open in Claude.");
  try {
    return await m.callTool(TMDB_SERVER, tool, input, cacheMs ? { cache: { staleTime: cacheMs, gcTime: cacheMs } } : undefined);
  } catch (e) {
    throw explain(e);
  }
}

const withPoster = (r: any) => ({ ...r, posterUrl: r.posterPath ? IMG + r.posterPath : null });

export async function tmdbSearch(query: string, type: "multi" | "movie" | "tv" = "multi") {
  const res = await call("search", { query, type }, 10 * 60_000);
  return ((res.payload as any)?.results ?? []).map(withPoster);
}

export async function tmdbDetails(tmdbId: number, type: "movie" | "tv") {
  const res = await call("details", { tmdbId, type }, 24 * 3600_000);
  return withPoster(res.payload);
}

export async function tmdbLatestSeason(tmdbId: number) {
  const res = await call("latest_season", { tmdbId }, 6 * 3600_000);
  return res.payload;
}

// ── Posters ──────────────────────────────────────────────────────────────

const blobCache = new Map<string, Promise<Blob | null>>();

export function posterBlob(url: string): Promise<Blob | null> {
  if (!blobCache.has(url)) {
    blobCache.set(url, (async () => {
      try {
        const res = await call("poster", { posterPath: url, size: "w342" }, 7 * 24 * 3600_000);
        const img = res.content?.find((c: any) => c.type === "image");
        if (!img) return null;
        const bytes = Uint8Array.from(atob(img.data), (ch) => ch.charCodeAt(0));
        return new Blob([bytes], { type: img.mimeType || "image/jpeg" });
      } catch {
        blobCache.delete(url);
        return null;
      }
    })());
  }
  return blobCache.get(url)!;
}

const urlCache = new Map<string, string>();
export async function posterObjectUrl(url: string): Promise<string | null> {
  if (urlCache.has(url)) return urlCache.get(url)!;
  const blob = await posterBlob(url);
  if (!blob) return null;
  const obj = URL.createObjectURL(blob);
  urlCache.set(url, obj);
  return obj;
}

/** Saves a TMDB poster into the page's own storage; returns its new URL. */
export async function savePoster(url: string): Promise<string | null> {
  const [a, blob] = await Promise.all([assets(), posterBlob(url)]);
  if (!a || !blob) return null;
  try {
    const up = await a.upload(blob);
    return up?.url ?? (up?.id ? `/_blob/${up.id}` : null);
  } catch {
    return null;
  }
}

// ── Claude recommendations ───────────────────────────────────────────────

export async function askClaudeJson(prompt: string): Promise<any> {
  return askClaude(prompt, true);
}

export async function askClaude(prompt: string, asJson = false): Promise<any> {
  const s = await sampler();
  if (!s) throw new Error("This works when the page is open in Claude.");
  try {
    if (asJson) return await s.json(prompt, { modelTier: "quick", cache: false });
    const r = await s(prompt, { modelTier: "quick", cache: false });
    return r.text;
  } catch (e: any) {
    if (e?.code === "not_granted") throw new Error("Allow this page to ask Claude.");
    if (e?.code === "rate_limited") throw new Error("Too many requests just now. Try again in a minute.");
    throw new Error("Claude couldn't answer just now. Try again.");
  }
}
