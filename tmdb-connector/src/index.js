// TMDB connector for Claude: a tiny MCP server (Streamable HTTP, JSON
// responses) running as a Cloudflare Worker. It lets the Media Journal page
// search TMDB, read show details and fetch posters, which a Claude page
// can't do directly.
//
// Address: https://<worker>.workers.dev/mcp/<CONNECTOR_TOKEN>

const TMDB = "https://api.themoviedb.org/3";
const IMG = "https://image.tmdb.org/t/p/";
const SERVER_INFO = { name: "tmdb-connector", version: "1.0.0" };

const TOOLS = [
  {
    name: "search",
    description: "Search TMDB for movies and TV shows by title. Returns up to 10 matches with TMDB id, title, year, overview, poster path and type (movie or tv).",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Title to search for" },
        type: { type: "string", enum: ["multi", "movie", "tv"], description: "multi (both, the default), movie or tv" },
      },
      required: ["query"],
    },
  },
  {
    name: "details",
    description: "Details for one TMDB movie or TV show: overview, genres, year, number of seasons, status, poster path.",
    inputSchema: {
      type: "object",
      properties: {
        tmdbId: { type: "integer" },
        type: { type: "string", enum: ["movie", "tv"] },
      },
      required: ["tmdbId", "type"],
    },
  },
  {
    name: "latest_season",
    description: "Latest season number and its air date for a TMDB TV show.",
    inputSchema: {
      type: "object",
      properties: { tmdbId: { type: "integer" } },
      required: ["tmdbId"],
    },
  },
  {
    name: "poster",
    description: "Fetch a TMDB poster image by its poster path (e.g. /abc123.jpg). Returns the image.",
    inputSchema: {
      type: "object",
      properties: {
        posterPath: { type: "string", description: "TMDB poster path, or a full image.tmdb.org URL" },
        size: { type: "string", enum: ["w185", "w342", "w500"], description: "Width, default w342" },
      },
      required: ["posterPath"],
    },
  },
].map((t) => ({ ...t, annotations: { readOnlyHint: true, openWorldHint: true } }));

class ToolError extends Error {}

async function tmdb(env, path, params = {}) {
  const key = env.TMDB_API_KEY || "";
  const url = new URL(TMDB + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const headers = { accept: "application/json" };
  // Long read-access tokens are JWTs; short keys go in the query string.
  if (key.startsWith("eyJ")) headers.authorization = `Bearer ${key}`;
  else url.searchParams.set("api_key", key);
  const res = await fetch(url, { headers });
  if (res.status === 404) throw new ToolError("Not found on TMDB");
  if (!res.ok) throw new ToolError(`TMDB answered ${res.status}`);
  return res.json();
}

const year = (d) => (d || "").slice(0, 4) || null;

async function runTool(env, name, args = {}) {
  switch (name) {
    case "search": {
      if (!args.query) throw new ToolError("query is required");
      const only = args.type === "tv" || args.type === "movie" ? args.type : null;
      const data = await tmdb(env, only ? `/search/${only}` : "/search/multi", { query: args.query, page: 1 });
      return (data.results || [])
        .map((r) => ({ ...r, media_type: only ?? r.media_type }))
        .filter((r) => r.media_type === "tv" || r.media_type === "movie")
        .slice(0, 10)
        .map((r) => ({
          tmdbId: r.id,
          title: r.title || r.name || "",
          overview: r.overview || "",
          posterPath: r.poster_path || null,
          releaseYear: year(r.release_date || r.first_air_date),
          type: r.media_type,
        }));
    }
    case "details": {
      const type = args.type === "tv" ? "tv" : "movie";
      const d = await tmdb(env, `/${type}/${Number(args.tmdbId)}`);
      return {
        tmdbId: d.id,
        title: d.title || d.name || "",
        overview: d.overview || "",
        posterPath: d.poster_path || null,
        genres: (d.genres || []).map((g) => g.name),
        releaseYear: year(d.release_date || d.first_air_date),
        numberOfSeasons: d.number_of_seasons ?? null,
        status: d.status ?? null,
      };
    }
    case "latest_season": {
      const d = await tmdb(env, `/tv/${Number(args.tmdbId)}`);
      const latest = (d.seasons || []).filter((s) => s.season_number > 0)
        .sort((a, b) => b.season_number - a.season_number)[0];
      return {
        tmdbId: d.id,
        showTitle: d.name,
        latestSeason: d.number_of_seasons || 1,
        totalSeasons: d.number_of_seasons ?? null,
        latestSeasonAirDate: latest?.air_date ?? null,
      };
    }
    default:
      throw new ToolError(`Unknown tool: ${name}`);
  }
}

async function poster(args) {
  let path = String(args.posterPath || "");
  const m = path.match(/image\.tmdb\.org\/t\/p\/[^/]+(\/.+)$/);
  if (m) path = m[1];
  if (!/^\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(path)) throw new ToolError("Not a TMDB poster path");
  const size = ["w185", "w342", "w500"].includes(args.size) ? args.size : "w342";
  const res = await fetch(IMG + size + path, { cf: { cacheEverything: true, cacheTtl: 86400 } });
  if (!res.ok) throw new ToolError(`Poster not available (${res.status})`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { type: "image", data: btoa(bin), mimeType: res.headers.get("content-type") || "image/jpeg" };
}

async function handleRpc(env, msg) {
  const { id, method, params = {} } = msg;
  const reply = (result) => ({ jsonrpc: "2.0", id, result });
  const fail = (code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });

  if (id === undefined || id === null) return null; // notification: no reply
  switch (method) {
    case "initialize":
      return reply({
        protocolVersion: params.protocolVersion || "2025-06-18",
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: "TMDB lookups for the Media Journal: search titles, read details, latest season, posters.",
      });
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: TOOLS });
    case "tools/call": {
      try {
        if (params.name === "poster") return reply({ content: [await poster(params.arguments || {})] });
        const data = await runTool(env, params.name, params.arguments || {});
        const structured = Array.isArray(data) ? { results: data } : data;
        return reply({ content: [{ type: "text", text: JSON.stringify(structured) }], structuredContent: structured });
      } catch (e) {
        const text = e instanceof ToolError ? e.message : "TMDB request failed";
        return reply({ content: [{ type: "text", text }], isError: true });
      }
    }
    default:
      return fail(-32601, `Method not found: ${method}`);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const token = env.CONNECTOR_TOKEN;
    if (!token || url.pathname !== `/mcp/${token}`) return new Response("Not found", { status: 404 });
    if (request.method === "GET" || request.method === "DELETE") {
      return new Response("Method not allowed", { status: 405, headers: { allow: "POST" } });
    }
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });

    let body;
    try { body = await request.json(); } catch {
      return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400 });
    }
    const batch = Array.isArray(body);
    const replies = (await Promise.all((batch ? body : [body]).map((m) => handleRpc(env, m)))).filter(Boolean);
    if (!replies.length) return new Response(null, { status: 202 });
    return Response.json(batch ? replies : replies[0]);
  },
};
