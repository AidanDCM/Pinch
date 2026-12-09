# Manual-data V1 scope

The initial standalone product uses user-supplied price observations, not invented retailer prices. It will deliver validated item comparison, exact basket optimization for supported fixed packages, budget and store limits, transparent weighted-price estimates, receipt/history import, and a local shopping interface. Automated retailer ingestion and conversational AI are later integrations; optional nutrition is outside this price-first release.

## Round 1
Physical-quantity comparison over market observations, freshness and confidence gating, conservative conditional-offer exclusion, historical receipt exclusion, weighted estimates separated from exact checkout, supersession/conflict handling, unit validation and incompatible catalog dimension rejection. Offers without channel metadata remain legacy/manual observations; their channel is not independently verified. Same-store same-size records are treated as alternate observations of one canonical offer until variant identifiers are modeled. Best unit value is limited to the minimum satisfying purchase of each offer, not a stock-up recommendation.

## Round 2
Exact bounded store-set enumeration for up to 12 stores and 100 distinct product lines. One satisfying fixed-package offer per line, explicit visit-cost estimates, single-store comparison, budget shortfall, and missing-item/constraint infeasibility states. No partial cart is presented as complete; no mixed-package combinations within one line, cross-product promotions, tax estimates or routing claims. Unspecified store costs default to zero and are disclosed. Six tests include 120 randomized cases against an exhaustive assignment oracle.

## Round 3
Structured receipt import with user confirmation, source reference, line/tax/fee reconciliation, duplicate-ID protection, distinct purchase and advertised histories, signed receipt-confirmed merchandise differences versus eligible contemporaneous alternative-store advertised baselines. No claim that the alternative transaction actually occurred. Local JSON ledger with exclusive write lock and atomic replacement. Original receipt is referenced, not automatically copied or OCR-verified; store evidence separately and avoid card/account data. A crash may leave a lock requiring operator review. No automated receipt extraction or multi-device synchronization.

## Round 4
Local-only browser UI and JSON API: manually entered fixed package prices, structured import, shopping list and cart results, receipt import and separate price histories. The server binds to loopback with host/origin and per-session token checks, bounded JSON bodies and restrictive content policy. No live prices or routes. Savings comparison API available; UI presentation of this endpoint and browser interaction testing remain follow-up work. Data file is local and not encrypted.

## Round 5
Promotion entry for unconditional fixed-package offers, optional expiry, explicit receipt-baseline comparison, observation and receipt IDs in history, JSON export and empty-ledger-only restore. Browser restore uses the same 1 MiB request limit; larger backups require offline recovery. Added Chromium user-flow test and Node 22/24 CI matrix. Local receipt source files are not bundled. Live collection and tax/inventory/route confirmation remain outside the release.

## Round 6
Pin CI to Ubuntu 24.04 to fix Playwright installation failure on Ubuntu 26.04; add safe integer and bounded promotion arithmetic, timezone/source validation and invalid-purchase isolation. Display underlying item comparisons and evidence timestamps. Final release gate requires a fresh browser pass.
