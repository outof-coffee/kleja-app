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

By default the dev server uses the deployed AppView and PDS. To use your own:

- AppView: change the proxy targets in `vite.config.ts`. A local
  [kleja-appview](https://github.com/outof-coffee/kleja-appview) listens on `http://127.0.0.1:8787`.
- PDS used to resolve handles: change `handleResolver` in `src/auth.ts`.
