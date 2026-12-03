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

## Promotion checkout arithmetic — 2026-12-03
Use exact integer arithmetic for competing regular and promoted checkout totals, including group/remainder purchases. A regular total outside the safe-cent range no longer rejects a representable discounted total. The chosen checkout must still fit in safe integer cents. Proportional bundle discounts round half up once using an integer ratio; existing per-package percentage rounding and standalone bundle validation remain unchanged. Supported promotion types and tie-breaking are preserved.

Local Node 22.16.0 isolated execution: four new regression tests passed, including 1,000 deterministic full-group comparisons against an exhaustive integer oracle. Verified source and test blobs: 13404fbcfadda7a94b8730615b6e2f422021a38b and b7e27162a640d1229026e6f2151b056d31812090. Baseline source blob matched e4ec1d7d71608cc0909a98671406f9ffc2cf5c51. Full workspace, typecheck, browser and receipt reconciliation validation remain outstanding. No hosted CI requested; release requirements unchanged.

## Receipt quantity and historical baseline integrity — 2026-12-03
Receipt imports reject nonintegral or unsafe canonical item counts and nonfinite unit rates; fractional mass and volume remain supported. Fractional dozens are accepted only when they convert to whole counts. Historical receipt savings require exactly equal canonical item counts, with a relative conversion tolerance reserved for mass and volume. Invalid existing receipts must be corrected from their original evidence before loading. The cart/package-count tolerance in the market-data comparator itself remains a separate follow-up issue.

Local Node 22.16.0 execution: 7/7 isolated receipt-quantity tests passed. Verified tested Git blobs: a9026980cbb84300f5d6f726d4adcda52fd84ebf and f20b5c7a464c63d0d4d61ba688911226d491534f. Three ledger integration tests added but not executed in the isolated subset. Full workspace, browser, and actual retailer data validation remain outstanding. Hosted CI not requested; release requirements unchanged.

## Cart quantity precision — 2026-12-03
Discrete demand and received quantities must be positive safe integer counts. Required package counts use exact integer ceiling division; mass/volume comparison tolerates only four machine epsilons of relative rounding. Invalid quantities and nonfinite fixed-package unit prices are excluded. The 10,000-package request cap remains. Local Node 22.16.0 execution: 5/5 isolated quantity-helper tests passed, including 1,000 exact integer oracle cases. Tested blobs: 145516ce2f983cb146b2609b3f556808ee6c6eea and b039d6d37dafc9a42aa2a16a508acbf9d75c1653. Three comparator integration tests added but not executed in the isolated subset. Full workspace/typecheck, Chromium and real data acceptance remain outstanding. Hosted CI not requested; existing release gates unchanged. Prior receipt baseline regression still needs integrated execution. Recommend acceptance testing before further feature expansion.
