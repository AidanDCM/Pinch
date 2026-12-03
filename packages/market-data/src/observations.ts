import { convertAmount, toCanonical, promotionBundle } from "@pinch/pricing-engine";
import type {
  ObservationFreshness,
  PriceObservation,
} from "./types.ts";

function parseTimestamp(value: string, label: string): number {
  if(typeof value !== 'string' || !/(Z|[+-]\d{2}:\d{2})$/i.test(value)) throw new TypeError(label+' requires timezone');
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) {
    throw new TypeError(`${label} must be a valid ISO-compatible timestamp`);
  }
  return parsed;
}

export function validateObservation(
  observation: PriceObservation,
): void {
  if (!observation.id.trim()) {
    throw new TypeError("observation.id is required");
  }
  if (!observation.retailerId.trim()) {
    throw new TypeError("retailerId is required");
  }
  if (!observation.storeId.trim()) {
    throw new TypeError("storeId is required");
  }
  if (!observation.productId.trim()) {
    throw new TypeError("productId is required");
  }

  if(!observation.source || !['RETAILER_API','RETAILER_WEB','WEEKLY_AD','RECEIPT','SHELF_REPORT','MANUAL'].includes(observation.source.kind)) throw new TypeError('Invalid observation source');
  if(observation.channel !== undefined && !['IN_STORE','DELIVERY','PICKUP','UNKNOWN'].includes(observation.channel)) throw new TypeError('Invalid pricing channel');
  if(observation.conditions !== undefined && (!observation.conditions || typeof observation.conditions!=='object'||Array.isArray(observation.conditions))) throw new TypeError('Invalid promotion conditions');
  const observedAt = parseTimestamp(
    observation.observedAt,
    "observedAt",
  );

  if (
    !Number.isFinite(observation.confidence) ||
    observation.confidence < 0 ||
    observation.confidence > 1
  ) {
    throw new RangeError("confidence must be between 0 and 1");
  }

  if (
    observation.price.kind === "PACKAGE" &&
    (!Number.isSafeInteger(observation.price.packagePriceCents) ||
      observation.price.packagePriceCents < 0)
  ) {
    throw new RangeError(
      "packagePriceCents must be a non-negative integer",
    );
  }

  if (
    observation.price.kind === "WEIGHTED" &&
    (!Number.isSafeInteger(observation.price.pricePerUnitCents) ||
      observation.price.pricePerUnitCents < 0)
  ) {
    throw new RangeError(
      "pricePerUnitCents must be a non-negative integer",
    );
  }

  if (observation.price.kind === 'PACKAGE') {
    toCanonical(observation.price.package);
    promotionBundle(observation.price.packagePriceCents, observation.promotion);
    if(observation.price.package.kind==='count'&&!Number.isSafeInteger(toCanonical(observation.price.package).amount)) throw new RangeError('Discrete package count must be an integer');
  } else if (observation.price.kind === 'WEIGHTED') {
    convertAmount(1, observation.price.unit, 'g');
    if (observation.promotion && observation.promotion.type !== 'NONE') throw new TypeError('Weighted promotions require explicit pricing rules');
  } else throw new TypeError('Unknown price basis');
  if (observation.validFrom) {
    const validFrom = parseTimestamp(
      observation.validFrom,
      "validFrom",
    );
    if (validFrom < observedAt - 365 * 24 * 60 * 60 * 1000) {
      throw new RangeError(
        "validFrom is implausibly earlier than observedAt",
      );
    }
  }

  if (observation.validUntil) {
    const validUntil = parseTimestamp(
      observation.validUntil,
      "validUntil",
    );
    if (
      observation.validFrom &&
      validUntil <
        parseTimestamp(observation.validFrom, "validFrom")
    ) {
      throw new RangeError(
        "validUntil cannot be earlier than validFrom",
      );
    }
  }
}

export function observationFreshness(
  observation: PriceObservation,
  now: string,
  maxAgeMs: number,
): ObservationFreshness {
  validateObservation(observation);

  if (!Number.isFinite(maxAgeMs) || maxAgeMs < 0) {
    throw new RangeError("maxAgeMs must be non-negative");
  }

  const nowMs = parseTimestamp(now, "now");
  const observedMs = parseTimestamp(
    observation.observedAt,
    "observedAt",
  );

  if (observedMs > nowMs) return 'NOT_YET_VALID';

  if (
    observation.validFrom &&
    nowMs < parseTimestamp(observation.validFrom, "validFrom")
  ) {
    return "NOT_YET_VALID";
  }

  if (
    observation.validUntil &&
    nowMs > parseTimestamp(observation.validUntil, "validUntil")
  ) {
    return "EXPIRED";
  }

  return nowMs - observedMs <= maxAgeMs ? "FRESH" : "STALE";
}

export function weightedPriceCentsPerGram(
  observation: PriceObservation,
): number {
  if (observation.price.kind !== "WEIGHTED") {
    throw new TypeError(
      "weightedPriceCentsPerGram requires a WEIGHTED observation",
    );
  }

  const gramsPerAdvertisedUnit = convertAmount(
    1,
    observation.price.unit,
    "g",
  );

  return (
    observation.price.pricePerUnitCents /
    gramsPerAdvertisedUnit
  );
}
