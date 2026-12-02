# Camilot

Open-source intelligence on South Asia and the Indian Ocean.

Everything on the site comes from the files in `data/`:
- `forecasts.json` — the Ledger
- `theaters.json` — the six theater files
- `briefs/*.json` — one file per weekly brief
- `corrections.json` — the corrections log
- `site.json` — site settings (set `sample` to false when real content is in)

Vercel runs `node build.mjs` on every push and publishes `dist/`.
