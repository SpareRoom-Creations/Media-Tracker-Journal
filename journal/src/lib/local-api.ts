// In-page replacement for the old Express + Postgres server.
//
// The app's /api/... requests are answered here. Entries are saved in the
// Claude artifact's `db` store (synced across devices) when the page runs in
// Claude, or in localStorage anywhere else. TMDB goes through the TMDB
// connector, and recommendations come from Claude.

import { tmdbSearch, tmdbDetails, tmdbLatestSeason, savePoster, askClaude, askClaudeJson, ConnectorError } from "./tmdb";

type Entry = Record<string, any> & { id: number };
let entries = new Map<number, Entry>();

// ── Persistence ───────────────────────────────────────────────────────────

let write: (e: Entry) => void = () => {};
let remove: (id: number) => void = () => {};
let onChange: () => void = () => {};
export function setChangeListener(fn: () => void) { onChange = fn; }

export type SyncStatus = "loading" | "cloud" | "local" | "offline";
let status: SyncStatus = "loading";
export const getSyncStatus = () => status;

const LOCAL_KEY = "media-journal.entries.v1";

function useLocal() {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    for (const e of raw ? JSON.parse(raw) : []) entries.set(e.id, e);
  } catch { /* storage blocked: memory only */ }
  let t: any;
  const save = () => {
    clearTimeout(t);
    t = setTimeout(() => {
      try { localStorage.setItem(LOCAL_KEY, JSON.stringify([...entries.values()])); } catch { /* ignore */ }
    }, 200);
  };
  write = save;
  remove = save;
  status = "local";
}

async function useCloud(db: any) {
  const col = db.collection("entries");
  const chains = new Map<number, Promise<void>>();
  const enqueue = (id: number, op: () => Promise<void>) => {
    const next = (chains.get(id) ?? Promise.resolve()).then(op).catch((e: any) => console.error("Save failed", id, e));
    chains.set(id, next);
  };
  write = (e) => { const body = JSON.parse(JSON.stringify(e)); enqueue(e.id, () => col.doc(String(e.id)).set(body)); };
  remove = (id) => enqueue(id, () => col.doc(String(id)).delete());

  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => { status = "offline"; resolve(); }, 10_000);
    col.onSnapshot(
      (snap: any) => {
        const m = new Map<number, Entry>();
        for (const d of snap.docs) { const b = d.data(); if (b && typeof b.id === "number") m.set(b.id, { ...b }); }
        entries = m;
        if (!snap.metadata.fromCache) { clearTimeout(timer); status = "cloud"; resolve(); }
        onChange();
      },
      (e: any) => { console.error("Sync stopped", e); status = "offline"; clearTimeout(timer); resolve(); },
    );
  });
}

let ready: Promise<void> | null = null;
function init() {
  return (ready ??= (async () => {
    const claude = (window as any).claude;
    const db = claude?.use ? await claude.use("db").catch(() => null) : null;
    if (db) await useCloud(db); else useLocal();
  })());
}

// ── Helpers ───────────────────────────────────────────────────────────────

let lastId = 0;
function newId() {
  let id = Date.now() * 1000 + Math.floor(Math.random() * 1000);
  if (id <= lastId) id = lastId + 1;
  return (lastId = id);
}

function put(e: Entry) { entries.set(e.id, e); write(e); return e; }

const FIELDS = ["type", "title", "genre", "seasonNumber", "episodeNumber", "timestamp", "rating", "thoughts",
  "tmdbId", "posterUrl", "streamingService", "status", "watchedDate"];
const pick = (body: any) => Object.fromEntries(FIELDS.filter((k) => body?.[k] !== undefined).map((k) => [k, body[k]]));

const isTmdbPoster = (u?: string | null) => !!u && /^https:\/\/image\.tmdb\.org\//.test(u);

// Copy a TMDB poster into the page's own storage in the background, so it
// loads without the connector next time.
function keepPoster(id: number) {
  const e = entries.get(id);
  if (!e || !isTmdbPoster(e.posterUrl)) return;
  const original = e.posterUrl;
  savePoster(original).then((saved) => {
    const now = entries.get(id);
    if (saved && now && now.posterUrl === original) { put({ ...now, posterUrl: saved }); onChange(); }
  });
}

class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }

const json = (body: unknown, code = 200) =>
  new Response(code === 204 ? null : JSON.stringify(body), { status: code, headers: { "Content-Type": "application/json" } });

const byUpdated = (a: Entry, b: Entry) => String(b.updatedAt).localeCompare(String(a.updatedAt));

// ── Router ────────────────────────────────────────────────────────────────

export async function localFetch(method: string, url: string, body?: any): Promise<Response> {
  await init();
  const u = new URL(url, "http://local");
  const p = u.pathname.replace(/^.*?\/api\//, "/api/").replace(/\/+$/, "");
  const q = u.searchParams;
  method = method.toUpperCase();
  const idMatch = p.match(/^\/api\/entries\/(\d+)$/);

  try {
    if (p === "/api/entries" && method === "GET") {
      const search = q.get("search")?.toLowerCase();
      const rating = q.get("rating") ? Number(q.get("rating")) : undefined;
      const list = [...entries.values()].filter((e) =>
        (!search || String(e.title).toLowerCase().includes(search)) &&
        (!q.get("genre") || e.genre === q.get("genre")) &&
        (!q.get("type") || e.type === q.get("type")) &&
        (rating === undefined || e.rating >= rating) &&
        (!q.get("status") || e.status === q.get("status")));
      return json(list.sort(byUpdated));
    }

    if (p === "/api/entries/stats") {
      const all = [...entries.values()];
      const genres: Record<string, number> = {};
      for (const e of all) genres[e.genre] = (genres[e.genre] || 0) + 1;
      const avg = all.length ? all.reduce((s, e) => s + (e.rating || 0), 0) / all.length : 0;
      return json({
        totalEntries: all.length,
        tvShowCount: all.filter((e) => e.type === "tv_show").length,
        movieCount: all.filter((e) => e.type === "movie").length,
        podcastCount: all.filter((e) => e.type === "podcast").length,
        averageRating: Math.round(avg * 10) / 10,
        topGenres: Object.entries(genres).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([genre, count]) => ({ genre, count })),
        recentEntries: all.sort(byUpdated).slice(0, 5),
      });
    }

    if (p === "/api/entries" && method === "POST") {
      const data = pick(body);
      if (!data.title || !data.type || !data.genre) throw new HttpError(400, "Title, type and genre are required");
      const now = new Date().toISOString();
      const e = put({ status: "watched", rating: 0, ...data, id: newId(), createdAt: now, updatedAt: now });
      keepPoster(e.id);
      return json(e, 201);
    }

    if (idMatch) {
      const id = Number(idMatch[1]);
      const existing = entries.get(id);
      if (!existing) throw new HttpError(404, "Not found");
      if (method === "GET") return json(existing);
      if (method === "PUT") {
        const e = put({ ...existing, ...pick(body), id, updatedAt: new Date().toISOString() });
        keepPoster(id);
        return json(e);
      }
      if (method === "DELETE") { entries.delete(id); remove(id); return json(null, 204); }
    }

    // TMDB, through the connector
    if (p === "/api/tmdb/search") {
      const t = q.get("type");
      return json(await tmdbSearch(q.get("query") ?? "", t === "tv" || t === "movie" ? t : "multi"));
    }
    if (p === "/api/tmdb/details") return json(await tmdbDetails(Number(q.get("tmdbId")), q.get("type") === "tv" ? "tv" : "movie"));
    if (p === "/api/tmdb/latest-season") return json(await tmdbLatestSeason(Number(q.get("tmdbId"))));

    // Recommendations, from Claude
    if (p === "/api/ai/mood-match") return json(await moodMatch(body ?? {}));
    if (p === "/api/ai/wishlist-recommend") return json(await wishlistRecommend(body ?? {}));
    if (p === "/api/ai/polish-thoughts") return json(await polishThoughts(body ?? {}));

    return json({ error: `Not available in this version: ${method} ${p}` }, 404);
  } catch (e: any) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    if (e instanceof ConnectorError) return json({ error: e.message, code: e.code }, 503);
    return json({ error: String(e?.message ?? e) }, 500);
  }
}

// ── Recommendations (were Gemini on the server) ───────────────────────────

async function moodMatch({ mood, genre, type }: { mood?: string; genre?: string; type?: string }) {
  const kind = type === "tv_show" ? "TV show" : type === "movie" ? "movie" : "TV show or movie";
  const watched = [...entries.values()].filter((e) => e.status !== "wishlist").map((e) => e.title).slice(0, 80);
  const result = await askClaudeJson(`You are a media recommendation expert. The user is feeling "${mood}" and wants to watch something in the "${genre}" genre (${kind}).

Suggest 3 specific real ${kind}s that match this mood. Avoid titles they have already logged: ${JSON.stringify(watched)}.

Respond ONLY with JSON in this exact shape:
{"suggestions":[{"title":"exact title","type":"tv_show or movie","description":"1-2 sentences","matchReason":"why it fits the mood"}],"reasoning":"brief overall explanation"}`);

  const suggestions = await Promise.all((result?.suggestions ?? []).slice(0, 3).map(async (s: any) => {
    try {
      const [first] = await tmdbSearch(s.title, s.type === "tv_show" ? "tv" : "movie");
      return { ...s, tmdbId: first?.tmdbId ?? null, posterUrl: first?.posterUrl ?? null };
    } catch {
      return { ...s, tmdbId: null, posterUrl: null };
    }
  }));
  return { suggestions, reasoning: result?.reasoning ?? "" };
}

async function wishlistRecommend({ mood, wishlistItems }: { mood?: string; wishlistItems?: any[] }) {
  const items = wishlistItems ?? [];
  if (!items.length) throw new HttpError(400, "Wishlist is empty");
  const list = items.map((it, i) =>
    `${i + 1}. "${it.title}" (${it.type === "tv_show" ? "TV Show" : it.type === "movie" ? "Movie" : "Podcast"}, ${it.genre})`).join("\n");
  const moodStr = mood === "any" ? "open to anything" : `feeling ${mood}`;
  const r = await askClaudeJson(`You help someone decide what to watch next from their own wishlist. They are ${moodStr} right now.

Their wishlist:
${list}

Recommend ONE item to watch next and a runner-up. Respond ONLY with JSON:
{"recommendedTitle":"exact title from the list","reason":"2-3 sentences","runnerUp":"exact title from the list or null","runnerUpReason":"brief reason or null"}`);
  return {
    recommendedTitle: r?.recommendedTitle || items[0].title,
    reason: r?.reason || "",
    runnerUp: r?.runnerUp || null,
    runnerUpReason: r?.runnerUpReason || null,
  };
}

async function polishThoughts({ thoughts, title, mediaType }: { thoughts?: string; title?: string; mediaType?: string }) {
  if (!thoughts?.trim()) throw new HttpError(400, "Write some thoughts first");
  const label = mediaType === "tv_show" ? "TV show" : mediaType === "movie" ? "movie" : mediaType === "podcast" ? "podcast" : "media";
  const about = title ? ` about the ${label} "${title}"` : "";
  const text = String(await askClaude(`You are helping someone write a polished review or journal entry${about}.

Here are their raw notes:
"${thoughts}"

Rewrite this into a well-written, engaging 2-4 sentence review that:
- Keeps the person's original opinions and feelings intact
- Sounds natural and personal (first person, conversational but polished)
- Captures the key points they made
- Does NOT add opinions or facts they didn't mention

Reply with ONLY the polished text. No quotes, no labels, no preamble.`)).trim();
  if (!text) throw new HttpError(500, "Claude returned nothing. Try again.");
  return { polishedText: text };
}

// ── Backup ────────────────────────────────────────────────────────────────

export async function exportEntries() {
  await init();
  return { app: "Media Journal", version: 1, exportedAt: new Date().toISOString(), entries: [...entries.values()] };
}
