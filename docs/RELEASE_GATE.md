# Manual-data V1 release checklist

Release scope: local-only Node 22/24 app, checked manual/JSON prices, unconditional supported promotions, fixed-package cart optimization, explicit cost estimates, receipt reconciliation, history, signed advertised-baseline comparisons, JSON backup/export. No automatic retailer ingestion, receipt OCR, nutrition targets, online accounts, or conversational AI.

## Required verification
- Both Node CI matrix jobs and Chromium browser job pass on the exact candidate commit.
- Test full cart, missing items, over-budget cases, receipt reconciliation, freshness and promotion math, export and empty-only restore. The optimizer is exact only over one offer per distinct product and at most 12 stores.
- Local setup: npm install; npm start; visit http://127.0.0.1:8787. Never expose directly to a network. Data files and exported backups are not encrypted; preserve original receipt evidence separately.
- Browser restore is bounded by the 1 MiB API body limit. Larger trusted backups can be used as a separate local ledger file with the server stopped.
- Release candidate is not a verified live-price service: manually verify price/eligibility, availability, taxes and trip costs before relying on a plan. Receipt baseline comparisons are counterfactual.
- No historical nutrition optimization or automatic receipt scanning is included. Real retailer data access and weekly user acceptance remain external gates.
