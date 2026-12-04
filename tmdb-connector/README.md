# TMDB connector

A small Claude connector (an MCP server) that runs as a Cloudflare Worker. It
lets the Media Journal page search TMDB, read show details and fetch posters,
which a Claude page can't do directly.

Tools: `search` (movies and TV together by default), `details`,
`latest_season`, `poster` (returns the image itself).

## Deploy

```
npm install
npx wrangler login
npx wrangler deploy
npx wrangler secret put TMDB_API_KEY      # TMDB API key or read access token
npx wrangler secret put CONNECTOR_TOKEN   # any long random string
```

The connector address is `https://<worker>.workers.dev/mcp/<CONNECTOR_TOKEN>`.
Add it in Claude under Settings → Connectors as a custom connector named
exactly `TMDB`. Keep the address private: anyone with it can run searches on
your TMDB key.
