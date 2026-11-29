# Phase 11 — performance qualification
Baseline: f8e7d5d0c823f3205093c182a57c94d1e48cafc0; master 4bc38ed1a5fa107eabfff34dfd424323c54aca27. Exact-head workflow 46259747022, downloaded artifact 15309093878.
All 10 representative routes pass original floors. Targets remain >=98 performance and lab LCP <=2500 ms. Field INP and real-user LCP remain unknown.
| Route | Score | LCP ms | TBT ms | Main thread ms | Bytes |
|---|---:|---:|---:|---:|---:|
| Home | 93 | 2703 | 0 | 1015 | 439982 |
| Projects | 91 | 2754 | 0 | 1101 | 270658 |
| Blog | 91 | 3003 | 0 | 334 | 322704 |
| Representative article | 94 | 2446 | 0 | 244 | 178010 |
| Representative category | 96 | 2291 | 0 | 193 | 168282 |
Report opportunity estimates (not achieved savings): projects font stylesheet 792 ms; blog article font 784 ms; category font 781 ms; blog index font 782 ms. Home render-blocking CSS and early theme JS dominate. Home has 220 KB HTML including inline SVG sprites and styles; do not remove icons or approved animations blindly. Source HTML and synthetic Python HTTP server do not establish real CDN compression or cache behavior.
First measured-bottleneck intervention: optional nonblocking project and staged blog font links with no-JS fallback, preserve generated blog source; move homepage answer-renderer import behind actual successful health response while retaining contact availability. Correct generated article link accessible names discovered in baseline manual-review audit. Browser checks and fixture tests added. Current-head after metrics not yet measured.
Next: evaluate actual new reports; isolate remaining CSS/theme critical path and pagefind costs, consider safely splitting early theme bootstrap from controls only with first-paint and six-theme evidence. Do not replace quality floors or fake production conditions. Strict target checker is separate from transitional floor; require targets at final acceptance, not silently mark Phase 11 complete.
