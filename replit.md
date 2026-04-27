# Media Journal

A full-stack web app for tracking TV Shows, Movies, and Podcasts with AI features.

## Architecture

**Monorepo** (pnpm workspaces):
- `artifacts/media-journal` — React + Vite frontend (previewPath `/`)
- `artifacts/api-server` — Express 5 backend (routes under `/api/`)
- `lib/db` — Drizzle ORM + PostgreSQL schema
- `lib/api-spec` — OpenAPI spec + codegen script
- `lib/api-zod` — Generated Zod schemas for route validation
- `lib/api-client-react` — Generated React Query hooks for frontend
- `lib/integrations-openai-ai-server` — OpenAI client (server-side)
- `lib/integrations-gemini-ai` — Google Gemini AI client

## Features

1. **Gallery** — Grid of media entries with TMDB posters, type badges, star ratings
2. **Search & Filter** — By title, type, genre, rating
3. **Stats Bar** — Count totals for TV Shows, Movies, Podcasts
4. **Add Entry** — Form with type selector (movie/tv show/podcast), TMDB search, voice recording
5. **Voice Notes** — Record audio → transcribed via OpenAI Whisper (`gpt-4o-mini-transcribe`)
6. **TMDB Integration** — Search for titles, auto-fill poster + TMDB ID
7. **"What's this about?"** — TMDB details dialog on entry detail page
8. **Entry Detail** — View, edit, delete entries
9. **Discover → What to Watch Next** — Compares watched season vs TMDB latest
10. **Mood Matcher** — AI suggestions via Gemini `gemini-3-flash-preview`

## API Routes

| Method | Path | Description |
|--------|------|-------------|
| GET | /api/entries | List entries (search/filter params) |
| GET | /api/entries/stats | Summary stats |
| GET | /api/entries/:id | Get entry |
| POST | /api/entries | Create entry |
| PUT | /api/entries/:id | Update entry |
| DELETE | /api/entries/:id | Delete entry |
| GET | /api/tmdb/search | TMDB search (query, type) |
| GET | /api/tmdb/details | TMDB details (tmdbId, type) |
| GET | /api/tmdb/latest-season | Latest season info (tmdbId) |
| POST | /api/ai/transcribe | Transcribe audio (base64 JSON body) |
| POST | /api/ai/mood-match | Mood-based recommendations |

## DB Schema

Table: `media_entries`
- id, type (tv_show/movie/podcast), title, genre, seasonNumber, episodeNumber, timestamp
- rating (1-5), thoughts, tmdbId, posterUrl, createdAt, updatedAt

## Environment Variables

- `DATABASE_URL` — PostgreSQL connection string
- `TMDB_API_KEY` — The Movie Database API key
- `AI_INTEGRATIONS_OPENAI_BASE_URL` + `AI_INTEGRATIONS_OPENAI_API_KEY` — OpenAI via Replit integration
- `AI_INTEGRATIONS_GEMINI_BASE_URL` + `AI_INTEGRATIONS_GEMINI_API_KEY` — Gemini via Replit integration
- `SESSION_SECRET` — Express session secret (configured)

## Codegen

After editing `lib/api-spec/openapi.yaml`, regenerate types:
```
pnpm --filter @workspace/api-spec run codegen
```

After editing DB schema, push to DB:
```
pnpm --filter @workspace/db run push
npx tsc -p lib/db/tsconfig.json
```

## Design

- Dark cinematic theme (deep navy/charcoal + amber primary)
- Mobile-responsive grid layout
- Hover animations on poster cards
- Staggered fade-in-up animations
