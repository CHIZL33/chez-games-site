# Chez Games Site

The website for Chez Games, an independent Roblox studio.

It is a static site: `index.html` holds the home page and styles, with standalone pages in subdirectories. There is no build step, login system or database.

## Edit

Open `index.html` and change the home page text. The sections are, in order: hero, Niche or Die, roadmap, studio, contact.

## Preview

Open `index.html` in a browser.

## Deploy

Any static host works (Netlify, GitHub Pages). Publish the repo root.

## Hidden chess page

`chess/index.html` is ChessLab, a self-contained chess app (play, puzzles, analysis, watch). It is served at `/chess` and is deliberately not linked from the main page; it also asks search engines not to index it. Anyone with the address can still open it.

## Demolition permits dashboard

`bots/index.html` is a public-records dashboard served at `/bots/` and linked from the home page. It reads `bots/data/permits.json`, which is updated by `scripts/fetch_demos.py` and the Monday GitHub Actions workflow in `.github/workflows/update-demos.yml`. The phone-friendly manual trigger calls the Cloudflare Worker in `workers/request-scraper.mjs`; visitors do not need GitHub accounts, and Turnstile plus the repository-wide 30-day cooldown protect it. One-time setup requires a Cloudflare account: deploy the Worker with `npx wrangler deploy`, then configure `SCRAPER_GITHUB_TOKEN` (fine-grained token with Actions read/write and Contents read), `TURNSTILE_SITE_KEY`, and `TURNSTILE_SECRET_KEY` as Worker secrets. Allow `chizl33.github.io` in the Turnstile widget and set the deployed Worker URL in `bots/scraper-config.js`. The scraper reads PDF activity reports for Hesperia and Barstow, plus PDF or CSV reports for Victorville. Adelanto, Apple Valley, and San Bernardino County EZOP (including the unincorporated Oak Hills, Phelan, and Lucerne Valley areas) are registered with official portal links; add a public-feed adapter in `SOURCES` when those agencies provide a suitable public report feed. Install scraper dependencies with `python -m pip install -r scripts/requirements.txt`. Set the repository secret `NTFY_TOPIC` to enable new-permit push notifications. Permit records do not imply vacancy or public access. Dashboard safety labels flag hazard terms mentioned in records; no label establishes that a location is safe to enter.
