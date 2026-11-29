# Performance before/after
Historical baseline 220b237: home 93/100/100/100, projects 91/100/100/100, blog 92/100/100/100; LCP 2.7/2.7/2.9 s, CLS 0. Not exact-current-head or field data.

Measured at 38158f0ddb229d576735b3efb9433b36db4b3434, https://github.com/AnkitParekh007/resume/actions/runs/46258609995 (overall failure unrelated to Lighthouse; floor step passed):

| Route | Performance | Accessibility | Best practices | SEO | LCP lab | CLS |
|---|---:|---:|---:|---:|---:|---:|
| Home | 93 | 100 | 100 | 100 | 2.7s | 0 |
| Projects | 87 | 100 | 100 | 100 | 3.2s | 0 |
| Blog | 87 | 100 | 100 | 100 | 3.3s | 0 |
| Recruiter | 100 | 100 | 100 | 100 | 1.2s | 0 |
| Case studies | 100 | 100 | 100 | 100 | 1.2s | 0 |
| Lab | 100 | 100 | 100 | 100 | 1.2s | 0.028 |
| Recognition | 100 | 100 | 100 | 100 | 1.2s | 0 |
| Privacy | 88 | 100 | 100 | 66 | 3.1s | 0 |
| Blog representative article | 90 | 100 | 100 | 100 | 2.9s | 0 |
| Blog representative category | 92 | 100 | 100 | 100 | 2.7s | 0 |

Privacy intentionally noindex; SEO indexability target not applied to it, canonical/noindex policy enforced. Existing floors unchanged (performance 75, accessibility/best practices/SEO 90, lab LCP 4s, CLS .1). Final performance 98 target not met for six routes; LCP <=2.5s target not met for six routes. No real-user INP or field Web Vitals measured. Loopback snapshots can vary; projects/blog observed lower than historical baseline. Investigate without weakening thresholds. Current-head evidence pending.
