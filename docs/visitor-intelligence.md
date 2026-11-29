# Portfolio visitor intelligence

## Activate real visitor measurement (optional)

1. Create a GA4 web stream for https://ankit-parekh.org/ in https://analytics.google.com/. Disable Enhanced Measurement entirely (especially form interaction, site search, and history changes), Google Signals, advertising integrations, and user-provided data collection. Use the default short data retention or shorter where supported. Copy only the public measurement ID `G-...`.
2. Create a project in https://clarity.microsoft.com/. Set strict masking, require consent, disable advertising integration and verify masking in a consented test session before enabling production. The code never loads Clarity on the homepage, privacy page, blog index or categories. Copy the public project ID. Skip Clarity if these settings cannot be verified.
3. In repository Settings → Secrets and variables → Actions → Variables add `GA4_MEASUREMENT_ID` and optionally `CLARITY_PROJECT_ID`. These are public identifiers, not account credentials. A blank value disables that provider. Manually dispatch Deploy portfolio to GitHub Pages after changing variables. No provider loads until a visitor explicitly opts in; GPC/DNT, query strings and URL fragments initially exclude measurement. Test local preview and automated traffic remain untracked.
4. Test in a real browser with DevTools Network: reject, grant only GA, grant only Clarity on a project/article, revoke. Check GA Realtime/DebugView and Clarity's dashboard. Do not use personal data, contact forms, AI prompts or fake search clicks to create metrics. GA events are click intents, not confirmed downloads or contacts. A 30-second article timer is not proof of reading.

## Event dictionary
| Event | Meaning |
|---|---|
| page_view | Explicit page view for an opted-in visitor |
| resume_download | Click on portfolio PDF or DOCX |
| section_open | Click on projects or blog |
| article_open | Click on an article link |
| article_engaged | 30 seconds elapsed on an article |
| scroll_depth | First 75% scroll threshold |
| project_link | Click on GitHub or GitHub Pages |
| contact_intent | Email or LinkedIn link click |

The integration deliberately does not send form input, prompt text, email addresses, arbitrary link URLs, referrer paths or query parameters as custom event fields. Provider account settings must still be reviewed before enabling. Consent is not a legal-compliance certification.

## Reporting and synthetic checks
Use GA4 Reports/Explorations for visits and conversions (mark only appropriate events as key events), Search Console for actual Google impressions/clicks, and Clarity for masked UX insights. Synthetic reports are generated locally or in the repository's scheduled CI workflow and are explicitly labeled, never mixed with real analytics. Lighthouse scores are lab estimates, not field Core Web Vitals.

### Local read-only search and visitor report
Enable the Search Console API and Google Analytics Data API in a Google Cloud project, create a service account, grant it restricted access in Search Console and Viewer access in GA4. Keep its JSON key outside this repository. Run locally:

```sh
export GOOGLE_APPLICATION_CREDENTIALS=/absolute/private/path/key.json
export GSC_SITE_URL=sc-domain:ankit-parekh.org
export GA4_PROPERTY_ID=123456789 # numeric property ID, not G- measurement ID
node scripts/real-visitor-report.mjs "$HOME/portfolio-visitor-report.json"
```

The report uses read-only scopes, a delayed 29-day inclusive window, and records per-provider errors instead of inventing zero data. It creates a new private JSON file only. Do not commit reports or service account credentials. Clarity insights remain in Clarity's dashboard; no Clarity export API is configured.

### Synthetic dashboard
The daily and PR workflow **Portfolio visitor intelligence (synthetic)** tests 14 desktop/mobile journey steps using Playwright with external requests blocked. Lighthouse audits three loopback pages and publishes a GitHub Actions job summary and JSON artifacts. It does not visit Google or the live production domain. Lighthouse may load public fonts or images; no analytics are configured in its staging copy. Lab scores do not imply field performance. No score threshold is imposed until a baseline is established.

The synthetic workflow also runs a production-origin simulation using mocked provider scripts and a loopback server, to verify explicit consent and cross-page revocation without contacting real analytics providers. The live AI endpoint is removed from the staged test copy.
