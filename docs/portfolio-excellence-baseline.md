# Portfolio Excellence — baseline and release contract
Date: 2026-11-29. Baseline master: 7e93ec87692691d098a218e7221ba11a755b0680.
Status: initial competitive research and source inspection; NOT full phase acceptance.

## Evidence and limitations
- Existing static HTML site, three palettes/two themes, shared header, neural circuit, projects, blog, résumé downloads, Ask My Agent API, and opt-in visitor intelligence. Sources: index.html, css/site-header.css, js/site-theme.js, agent-api/package.json, docs/visitor-intelligence.md and deployment workflows at baseline.
- Existing CI includes SEO, staging checks, responsive header, synthetic visitor journeys, privacy mocks and local Lighthouse. Current measured scores, field Core Web Vitals, manual accessibility, independent recruiter assessment and national ranking are not established by this review.
- Earlier generic discovery results reported 0/6; treat that as historical, not a new measured baseline. Upstream directory PR #4520 is a submission, not a merged listing.
- Source research (retrieved 2026-11-29; text/search results only, not full visual or performance audits):
  - https://abhayrohit.com/ and https://abhayrohit.com/about — India; project storytelling, independent recognition reported by owner.
  - https://2022.abhishekjha.me/ — visual narrative and creative presentation; geographic classification needs independent confirmation.
  - https://sollywelch.com/ — production AI delivery and commercial context.
  - https://www.philip.pm/ — principal FDE case studies and portfolio assistant.
  - https://portfolio.marccastro.solutions/ — case-file structure, architecture and outcomes.
  - https://carsonrodrigues.com/ — customer discovery through handover.
  - https://abinashkarki.github.io/Abinash-Blog/portfolio/index.html — technical notes and delivery lessons.
  - https://colorlib.com/wp/developer-portfolios/ and https://www.hostinger.com/tutorials/?p=56839 — additional candidate sampling frames, not a verified ranking.
- Complete a stratified sample of 25 India-based and 25 international portfolios; establish geographic eligibility from public self-described location or credible sources, not name inference. Include creative, senior engineering and applied AI portfolios. Record date, URL, observed evidence, device, status and limitations per dimension. Missing evidence is unscored, not zero. Separate self-reported awards/metrics from independent verification.

## Evaluation rubric (0–10 per dimension; weighted to 100)
Visual 15; recruiter experience 15; engineering credibility 15; technical excellence 15; interactive innovation 10; content authority 10; discoverability 5; assistant reliability 5; external recognition 5; trust/maintenance 5.
Use the same criteria for every site; disclose inapplicable features and missing data; report coverage, not a fabricated national rank. Assess task completion, design consistency, navigation, source-backed claims, accessible controls, reduced motion, keyboard use, measured local performance, and privacy. Independent human review required for award-readiness claims.

## Phase acceptance and dependencies
| Phase | Required deliverables | Acceptance |
|---|---|---|
| 0 | 50-site evidence registry, baseline quality measurements, prioritized gaps | 25+25 verified sample, comparable protocol and evidence links |
| 1 | 60-second recruiter overview, role evidence, résumé access, local-only JD fit | no invented scores, keyboard/mobile, no upload or retention, links work |
| 2 | Shared design refinement and motion | preserve six theme states, mobile, reduced motion, existing timeline and content |
| 3 | Sanitized production case studies, ADRs, architecture explorer | cite owner-approved claims, clearly label illustrative diagrams, no confidential assets |
| 4 | Deterministic agent/RAG/MCP/guardrail/eval/trace demos | synthetic data; no network/provider calls; approvals fail closed |
| 5 | Evidence-grounded assistant, evaluation and navigation | unknown claims refused, safe links, scoped citations, prompt injection/privacy tests; voice optional |
| 6 | Performance, accessibility, visual and security gates | measure actual baseline and enforce budgets; manual WCAG review separated from automated checks |
| 7 | Public release evidence, genuine showcase/recognition and content | no invented awards/testimonials, no paid submission without approval, respect private project visibility |
| 8 | Discoverability and visitor intelligence | consent preserved; synthetic versus real separate; no artificial traffic |
| 9 | Integrated release acceptance | all 50 enhancements accounted for, no unresolved blocking defects, independent review limitations recorded |

## Release isolation
All feature PRs target feat/portfolio-excellence, never master. Each phase branch starts from the current integration base or is updated via non-force merge/rebase before validation. Review exact-head checks, changed files, mergeability and protections; require successful relevant checks and no unresolved blockers. Do not weaken tests. No workflow dispatch on feature refs for deployment. Production deployment is master-only; preserve the existing live site, generated blog ownership, résumé facts and opt-in analytics. No paid providers, awards, or public release of private repos. Use backup/pre-portfolio-excellence-20261129 as immutable rollback reference. Before the final release, reconcile current master (including blogOps and unrelated changes), validate full staged artifact and exact final candidate; then merge the final PR and verify deployment. Prefer a reviewed revert PR rather than force-resetting master. 
