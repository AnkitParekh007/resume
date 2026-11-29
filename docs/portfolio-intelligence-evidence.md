# Portfolio intelligence evidence contract

Keep real visitor reports, credentials and manually collected search snapshots outside the public repository. The existing read-only local Search Console/GA4 report is separate from synthetic browser CI.

For discoverability, run the same non-branded query IDs and providers each day, record UTC observation time, exact query, provider, status (found, not-found, unavailable), evidence or explicit access limitation, and canonical result URL only when found. A not-found observation means only that the inspected result set did not contain the portfolio; it is not proof of deindexing. Record what was inspected in the evidence. Never fabricate rankings or search result visibility.

Use JSON envelope schema 1 with observedAt (ISO UTC) and observations (id, query, provider, status, evidence, optional resultUrl). Run:
```sh
node scripts/compare-discoverability.mjs /private/yesterday.json /private/today.json /private/comparison.json
```

The comparator does not search or collect traffic. It flags changes only when identical queries/providers have comparable observations; inaccessible or omitted queries remain unknown. Synthetic fixtures are not live evidence. No visitor-level data is required, and no private reports are published. Real provider access, indexed status and actual search coverage must be independently verified before release acceptance.
