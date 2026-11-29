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
