import type {
  BundleEconomics,
  MoneyCents,
  Promotion,
  QuantityPrice,
} from "./types.ts";

function assertMoney(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative integer number of cents`);
  }
}

function assertPositiveInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value <= 0 || value > 10000) {
    throw new RangeError(`${label} must be an integer from 1 to 10000`);
  }
}

export function promotionBundle(
  basePriceCents: MoneyCents,
  promotion: Promotion = { type: "NONE" },
): BundleEconomics {
  assertMoney(basePriceCents, "basePriceCents");

  switch (promotion.type) {
    case "NONE":
      return {
        checkoutPriceCents: basePriceCents,
        packagesReceived: 1,
        effectivePricePerPackageCents: basePriceCents,
      };

    case "BUY_X_GET_Y": {
      assertPositiveInteger(promotion.buyQuantity, "buyQuantity");
      assertPositiveInteger(promotion.freeQuantity, "freeQuantity");

      if (typeof promotion.requiresFullGroup !== 'boolean') throw new TypeError('BOGO group requirement must be explicit');
      const packagesReceived =
        promotion.buyQuantity + promotion.freeQuantity;
      const checkoutPriceCents =
        basePriceCents * promotion.buyQuantity;
      assertMoney(checkoutPriceCents,'bundle price');

      return {
        checkoutPriceCents,
        packagesReceived,
        effectivePricePerPackageCents:
          checkoutPriceCents / packagesReceived,
      };
    }

    case "MULTIBUY":
      assertPositiveInteger(promotion.quantity, "quantity");
      if (typeof promotion.requiresFullQuantity !== "boolean") throw new TypeError("Multi-buy group requirement must be explicit");
      assertMoney(promotion.totalPriceCents, "totalPriceCents");

      return {
        checkoutPriceCents: promotion.totalPriceCents,
        packagesReceived: promotion.quantity,
        effectivePricePerPackageCents:
          promotion.totalPriceCents / promotion.quantity,
      };

    case "PERCENT_OFF": {
      if (
        !Number.isFinite(promotion.percent) ||
        promotion.percent < 0 ||
        promotion.percent > 100
      ) {
        throw new RangeError("percent must be between 0 and 100");
      }

      // Interpret the supplied Number's shortest decimal representation exactly.
      // Round the remaining per-package price half up, without binary float ties.
      const [mantissa, exponent = '0'] = promotion.percent.toString().split('e');
      const [whole, fraction = ''] = mantissa!.split('.');
      const places = fraction.length - Number(exponent);
      const scale = 10n ** BigInt(Math.max(0, places));
      const discount = BigInt(whole! + fraction) * 10n ** BigInt(Math.max(0, -places));
      const denominator = 100n * scale;
      const numerator = BigInt(basePriceCents) * (denominator - discount);
      const checkoutPriceCents = Number((2n * numerator + denominator) / (2n * denominator));

      return {
        checkoutPriceCents,
        packagesReceived: 1,
        effectivePricePerPackageCents: checkoutPriceCents,
      };
    }

    case "AMOUNT_OFF": {
      assertMoney(promotion.amountOffCents, "amountOffCents");
      const checkoutPriceCents = Math.max(
        0,
        basePriceCents - promotion.amountOffCents,
      );

      return {
        checkoutPriceCents,
        packagesReceived: 1,
        effectivePricePerPackageCents: checkoutPriceCents,
      };
    }
    default: throw new TypeError('Unsupported promotion type');
  }
}

export function priceForAtLeastPackages(
  basePriceCents: MoneyCents,
  desiredPackages: number,
  promotion: Promotion = { type: "NONE" },
): QuantityPrice {
  assertMoney(basePriceCents, "basePriceCents");
  assertPositiveInteger(desiredPackages, "desiredPackages");
  const regular = BigInt(basePriceCents) * BigInt(desiredPackages);
  const finish = (total: bigint, packagesReceived: number): QuantityPrice => {
    if (total > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('checkout exceeds safe integer cents');
    return {checkoutPriceCents: Number(total), packagesReceived};
  };
  const bundle = promotionBundle(basePriceCents, promotion);
  if (promotion.type === "NONE" || promotion.type === "PERCENT_OFF" || promotion.type === "AMOUNT_OFF") {
    return finish(BigInt(bundle.checkoutPriceCents) * BigInt(desiredPackages), desiredPackages);
  }
  const fullGroup = promotion.type === "BUY_X_GET_Y" ? promotion.requiresFullGroup : promotion.requiresFullQuantity;
  if (!fullGroup) {
    // Proportional promotions round half up once at checkout, using integer arithmetic.
    const numerator = BigInt(bundle.checkoutPriceCents) * BigInt(desiredPackages);
    const denominator = BigInt(bundle.packagesReceived);
    const rounded = (2n * numerator + denominator) / (2n * denominator);
    return finish(rounded < regular ? rounded : regular, desiredPackages);
  }
  let best = regular;
  let received = desiredPackages;
  const maxGroups = Math.ceil(desiredPackages / bundle.packagesReceived);
  for (let groups = 1; groups <= maxGroups; groups++) {
    const promoPackages = groups * bundle.packagesReceived;
    const remainder = Math.max(0, desiredPackages - promoPackages);
    const total = BigInt(groups) * BigInt(bundle.checkoutPriceCents) + BigInt(remainder) * BigInt(basePriceCents);
    const packagesReceived = promoPackages + remainder;
    if (total < best || (total === best && packagesReceived > received)) {
      best = total;
      received = packagesReceived;
    }
  }
  return finish(best, received);
}
