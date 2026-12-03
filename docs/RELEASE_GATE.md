# Manual-data V1 release checklist

Release scope: local-only Node 22/24 app, checked manual/JSON prices, unconditional supported promotions, fixed-package cart optimization, explicit cost estimates, receipt reconciliation, history, signed advertised-baseline comparisons, JSON backup/export. No automatic retailer ingestion, receipt OCR, nutrition targets, online accounts, or conversational AI.

## Required verification
- Both Node CI matrix jobs and Chromium browser job pass on the exact candidate commit.
- Test full cart, missing items, over-budget cases, receipt reconciliation, freshness and promotion math, export and empty-only restore. The optimizer is exact only over one offer per distinct product and at most 12 stores.
- Local setup: npm install; npm start; visit http://127.0.0.1:8787. Never expose directly to a network. Data files and exported backups are not encrypted; preserve original receipt evidence separately.
- Browser restore is bounded by the 1 MiB API body limit. Larger trusted backups can be used as a separate local ledger file with the server stopped.
- Release candidate is not a verified live-price service: manually verify price/eligibility, availability, taxes and trip costs before relying on a plan. Receipt baseline comparisons are counterfactual.
- No historical nutrition optimization or automatic receipt scanning is included. Real retailer data access and weekly user acceptance remain external gates.

## Offline cart arithmetic hardening — 2026-12-03
The optimizer skips complete candidate store sets with unrepresentable cent totals instead of aborting before considering a cheaper candidate. The response counts those skipped sets in `unrepresentableStoreSets`. If every complete candidate overflows, it raises an explicit range error; a missing single-store baseline may include overflow. Individual invalid monetary operands remain errors. The supported optimization scope is unchanged.

Local Node 22.16.0 execution of the new standalone monetary helper tests: 5 passed, including 1,000 deterministic BigInt oracle comparisons. Tested Git blob hashes: ef20e79da9b39b56f691fcabb643899d201286f3 (helper), 4ac30215eb1b8ab2acaac8510c47eb2836616a87 (tests). Two cart integration regressions were added but not run in the reconstructed subset. Full workspace tests, typecheck, Chromium, user acceptance and actual price-data integration remain unverified. Hosted CI not requested due to exhausted owner quota; existing release gates unchanged.

## Shared timestamp validation — 2026-12-03
Observations, comparison clocks, receipt dates, and historical query bounds now share an explicit ISO calendar parser. Impossible calendar dates, timezone-free values, malformed offsets, and precision beyond milliseconds are rejected rather than silently normalized. Explicit empty optional validity timestamps are rejected; omitted fields remain valid. This deliberately narrows compatibility with previously accepted loose date strings; repair old manual inputs rather than guessing their intended dates.

Local Node 22.16.0 execution: 22/22 isolated parser tests passed, including leap years, offset equivalence, invalid date/time ranges, precision and non-string inputs. Tested blobs: 80b339bf0389897a48423396b7ce2e47604ecce0 and 99054b49038a83e3eaed0693c695bebef2fb049e. Three workspace integration test cases were added but not executed in the isolated subset. Full workspace/typecheck, Chromium and real data acceptance remain outstanding. No hosted CI requested; existing release requirements retained.
