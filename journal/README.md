# Media Journal: standalone version

The journal as a single page published as a private Claude artifact. There is
no server: the Express API, Postgres, OpenAI and Gemini are all replaced.

| Was | Now |
|---|---|
| Postgres (`media_entries`) | The artifact's `db` store, owner-only, synced across devices (`src/lib/local-api.ts`) |
| TMDB via the API server | The `TMDB` Claude connector in `../tmdb-connector` (`src/lib/tmdb.ts`) |
| TMDB poster URLs | Posters copied into the artifact's own asset storage on save (`src/components/poster.tsx`) |
| OpenAI Whisper voice notes | The page's built-in dictation (`src/components/voice-note.tsx`) |
| Gemini mood match, wishlist pick, polish thoughts | Claude, through the page's `sample` capability |

`src/lib/local-api.ts` answers the same `/api/...` requests the generated
client in `src/api-client` sends, so the pages themselves barely changed.
Routes use `#entry-12`, `#entry-new` and `#discover`, because the Claude viewer
only passes a plain `#name` through.

This folder is its own npm project (the pnpm workspace's nested folders are
too deep for Windows paths). The pages in `src/` were copied from
`artifacts/media-journal/src` and edited; update both if the Replit version
changes.

## Build

```
npm install
npm run build
```

This writes `dist/media-journal.html`, ready to publish with these
capabilities: `db` with the rule `{ path: "", read: "owner", write: "owner" }`,
`mcp` with server `TMDB` and tools `search`, `details`, `latest_season`,
`poster`, plus `sample`, `dictation` and `assets`.
