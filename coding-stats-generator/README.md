# Coding Stats Card Generator

Standalone Cloudflare Worker, isolated from the portfolio's production Worker. Generates SVG cards and theme-aware README embeds for LeetCode, HackerRank and GeeksforGeeks.

## Run
Requires Node.js 22+ and a Cloudflare account for deployment.

```bash
cd coding-stats-generator
node --test worker.test.mjs
npx wrangler dev --config wrangler.json
npx wrangler deploy --config wrangler.json
```

Open the local URL shown by Wrangler or the deployed workers.dev URL. No API keys required for these public endpoints. Before exposing to significant public traffic, configure Cloudflare rate limiting (optional RATE_LIMIT binding supported) and monitor upstream quotas. This project does not modify the main portfolio deployment or DNS.

## API

- `GET /` or `/builder`: responsive card builder, preview and copyable HTML picture markup.
- `GET /api/card?platform=leetcode&username=ankit77parekh&type=solved&theme=paper`: SVG.
- `GET /api/stats?platform=geeksforgeeks&username=ankit77parekh`: normalized JSON, freshness metadata.

Allowed platforms: leetcode, hackerrank, geeksforgeeks. Themes: paper, dark. Types: solved, trophies. HackerRank displays public badges and per-badge solved information when available; it deliberately does not sum overlapping tracks into a global total. The trophies style on other platforms displays a summary, not invented trophies.

Provider adapters use LeetCode GraphQL, HackerRank public badge JSON, and GeeksforGeeks public profile JSON. These are unofficial endpoints, not guaranteed contracts. GFG uses its profile JSON endpoint rather than brittle HTML scraping; the schema normalizer recognizes explicit fields and fails closed when no known fields exist. Live provider schemas and access must be verified from the deployed Worker; tests use synthetic fixtures, not real profile data. No authentication bypass or third-party proxy.

Cloudflare Cache API retains successful snapshots for up to seven days, refreshes after one hour, and labels stale snapshots. Failed fetches back off for five minutes; no fabricated zeros. Cold failures return an explicit unavailable SVG or HTTP 503 JSON. Cache is edge-local and may evict early. Fixed upstream hosts, validated inputs, XML escaping, bounded fetch timeout, no executable SVG, and optional rate limiting are included.

## Evidence for endpoint choices
- https://tashif.codes/docs/leetcode-stats-api/5.2-graphql-and-decoders
- https://tashif.codes/docs/hackerrank-stats-api/5.1-public-rest
- https://tashif.codes/docs/gfg-stats-api/5.1-upstream-json

No upstream code copied. Provider terms and access policies apply.
