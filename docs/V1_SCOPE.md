# Manual-data V1 scope

The initial standalone product uses user-supplied price observations, not invented retailer prices. It will deliver validated item comparison, exact basket optimization for supported fixed packages, budget and store limits, transparent weighted-price estimates, receipt/history import, and a local shopping interface. Automated retailer ingestion and conversational AI are later integrations; optional nutrition is outside this price-first release.

## Round 1
Physical-quantity comparison over market observations, freshness and confidence gating, conservative conditional-offer exclusion, historical receipt exclusion, weighted estimates separated from exact checkout, supersession/conflict handling, unit validation and incompatible catalog dimension rejection. Offers without channel metadata remain legacy/manual observations; their channel is not independently verified. Same-store same-size records are treated as alternate observations of one canonical offer until variant identifiers are modeled. Best unit value is limited to the minimum satisfying purchase of each offer, not a stock-up recommendation.
