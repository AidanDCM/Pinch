# Pinch

Pinch is a food purchasing optimizer. It answers a simple question:

> Given what I want to buy, where I am, my budget, and what I value, what is the smartest way to spend my money on food?

The first product is intentionally personal and local: a Miami grocery optimizer that can compare Sedano's, Fresco y Más, ALDI, Walmart, and Publix, normalize prices and promotions, build practical carts, and remember what was actually paid.

## Current milestone

**M1 — Price Truth**

The first engine must reliably distinguish:

- lowest cash outlay today
- best normalized unit value
- promotional value versus regular price
- package-size differences
- the extra cash required to obtain a better-value package or promotion

No AI model is allowed to invent or perform authoritative price math. AI may interpret intent and explain results; deterministic code calculates truth.

## Repository layout

- `packages/pricing-engine` — unit conversion, promotion math, and offer comparison
- `docs` — product contract and architecture decisions
- `.github/workflows` — automated regression checks

Future packages will cover the catalog, retailer ingestion, optimizer, nutrition, receipts, market intelligence, API, and UI.

## Core principle

**AI interprets intent. Deterministic systems calculate truth.**

## Development gates

1. M1 Price Truth
2. M2 Item Comparison
3. M3 Cart Optimization
4. M4 Budget Mode
5. M5 Conversational Shopping
6. M6 Shopping Mode
7. M7 Receipt Verification
8. M8 Price History and Verified Savings
9. M9 Nutrition / Fitness
10. M10 Personal Production Use

The product is not considered ready for broader productization until it is useful enough to replace the manual grocery-deal workflow in normal weekly shopping.

## Manual-data cart optimizer

`@pinch/optimizer` combines eligible fixed-package observations into a complete cart, subject to a maximum number of stores and an optional budget. Store visit costs are supplied by the caller. Weighted estimates stay separate. Exactness is limited to one offer per distinct product and at most 12 stores; unsupported or missing items are reported rather than silently omitted.

## Receipt and price ledger

`@pinch/ledger` stores structured user-confirmed purchases separately from advertised price observations. Receipt totals reconcile with net item lines, tax and other charges. Compare confirmed merchandise spend against a named, eligible contemporaneous advertised baseline for exactly the same product quantity; the signed difference is counterfactual, not independent proof of savings. `@pinch/ledger/storage` provides local JSON persistence, exclusive writer locking and atomic file replacement.

## Local shopping interface

Run `npm install` then `npm start` (Node 22+). Open http://127.0.0.1:8787. Add checked fixed-package prices or import structured observation JSON, build a shopping list, set budget/store limits and review the cart. Import structured receipts and review separate purchase and advertised histories. `PINCH_LEDGER` selects the local JSON file (default `data/pinch.json`); `PINCH_PORT` selects the port. Do not expose this local-only app on a network. Prices and visit costs are manually supplied.

## Backup and promotion entry

Enter unconditional BOGO, multi-buy, percentage or amount-off promotions with checked terms. Export the ledger from the browser; restore only into an empty ledger. For larger backups, stop Pinch, preserve the original file, and copy a trusted exported JSON ledger to a new path selected by PINCH_LEDGER; startup validates it on first access. Preserve original receipt files separately. Run `npx playwright install chromium` and `npm run test:browser` for browser validation.

## Release checklist

See [manual-data release gate](docs/RELEASE_GATE.md) for verification and limitations. The local Node application is the deployment target; no hosted service is activated.
