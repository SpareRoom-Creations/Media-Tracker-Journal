import { Router } from "express";
import { TmdbSearchQueryParams, GetTmdbDetailsQueryParams, GetLatestSeasonQueryParams } from "@workspace/api-zod";

const router = Router();
const TMDB_BASE = "https://api.themoviedb.org/3";
const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p/w500";

function getKey() {
  const key = process.env.TMDB_API_KEY;
  if (!key) throw new Error("TMDB_API_KEY not set");
  return key;
}

router.get("/tmdb/search", async (req, res) => {
  try {
    const parsed = TmdbSearchQueryParams.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid params" });
      return;
    }
    const { query } = parsed.data;
    const url = `${TMDB_BASE}/search/multi?api_key=${getKey()}&query=${encodeURIComponent(query)}&page=1`;
    const resp = await fetch(url);
    const data = (await resp.json()) as {
      results?: Array<{
        id: number;
        media_type: string;
        title?: string;
        name?: string;
        overview: string;
        poster_path?: string;
        release_date?: string;
        first_air_date?: string;
        popularity?: number;
      }>;
    };
    const results = (data.results || [])
      .filter((r) => r.media_type === "tv" || r.media_type === "movie")
      .slice(0, 10)
      .map((r) => ({
        tmdbId: r.id,
        title: r.title || r.name || "",
        overview: r.overview || "",
        posterUrl: r.poster_path ? `${TMDB_IMAGE_BASE}${r.poster_path}` : null,
        releaseYear: (r.release_date || r.first_air_date || "").slice(0, 4) || null,
        type: r.media_type,
      }));
    res.json(results);
  } catch (err) {
    req.log.error({ err }, "TMDB search error");
    res.status(500).json({ error: "TMDB request failed" });
  }
});

router.get("/tmdb/details", async (req, res) => {
  try {
    const parsed = GetTmdbDetailsQueryParams.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid params" });
      return;
    }
    const { tmdbId, type } = parsed.data;
    const mediaType = type === "tv" ? "tv" : "movie";
    const url = `${TMDB_BASE}/${mediaType}/${tmdbId}?api_key=${getKey()}`;
    const resp = await fetch(url);
    if (!resp.ok) {
      res.status(404).json({ error: "Not found on TMDB" });
      return;
    }
    const d = (await resp.json()) as {
      id: number;
      title?: string;
      name?: string;
      overview: string;
      poster_path?: string;
      genres?: Array<{ name: string }>;
      release_date?: string;
      first_air_date?: string;
      number_of_seasons?: number;
      status?: string;
    };
    res.json({
      tmdbId: d.id,
      title: d.title || d.name || "",
      overview: d.overview || "",
      posterUrl: d.poster_path ? `${TMDB_IMAGE_BASE}${d.poster_path}` : null,
      genres: (d.genres || []).map((g) => g.name),
      releaseYear: (d.release_date || d.first_air_date || "").slice(0, 4) || null,
      numberOfSeasons: d.number_of_seasons ?? null,
      status: d.status ?? null,
    });
  } catch (err) {
    req.log.error({ err }, "TMDB details error");
    res.status(500).json({ error: "TMDB request failed" });
  }
});

router.get("/tmdb/latest-season", async (req, res) => {
  try {
    const parsed = GetLatestSeasonQueryParams.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid params" });
      return;
    }
    const { tmdbId } = parsed.data;
    const url = `${TMDB_BASE}/tv/${tmdbId}?api_key=${getKey()}`;
    const resp = await fetch(url);
    if (!resp.ok) {
      res.status(404).json({ error: "Not found on TMDB" });
      return;
    }
    const d = (await resp.json()) as {
      id: number;
      name: string;
      number_of_seasons: number;
      seasons?: Array<{ season_number: number; air_date?: string }>;
    };
    const latestSeason = d.number_of_seasons || 1;
    const seasons = d.seasons || [];
    const latestSeasonData = seasons
      .filter((s) => s.season_number > 0)
      .sort((a, b) => b.season_number - a.season_number)[0];

    res.json({
      tmdbId: d.id,
      showTitle: d.name,
      latestSeason,
      totalSeasons: d.number_of_seasons,
      latestSeasonAirDate: latestSeasonData?.air_date ?? null,
    });
  } catch (err) {
    req.log.error({ err }, "TMDB latest season error");
    res.status(500).json({ error: "TMDB request failed" });
  }
});

export default router;
