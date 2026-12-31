# Running locally

You need Node.js 24 and npm.

```bash
npm ci
```

```bash
npm run dev
```

Open http://127.0.0.1:5173. Use that address, not `localhost`, so that sign-in
returns to the right place.

By default the server uses the deployed AppView and PDS. Configure environment
variables (see `kleja-app.env.example`) to point at your own:

- `SITE_URL` — canonical public web origin (default `https://kleja.app`)
- `API_URL` — internal AppView URL used during SSR (default `https://api.kleja.app`, or `http://127.0.0.1:8787` locally)
- `PUBLIC_API_URL` — public AppView URL for browser XRPC and image URLs (default `https://api.kleja.app`)
- `HANDLE_RESOLVER` — PDS used to resolve handles for OAuth sign-in (default `https://outof.coffee`)

## Production build and tests

```bash
npm test
```

`npm test` generates lexicon bindings, builds the standalone Astro Node server
(`dist/server/entry.mjs`), and runs unit + end-to-end HTTP tests without Docker.
