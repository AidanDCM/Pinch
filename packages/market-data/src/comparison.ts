import {toCanonical, priceForAtLeastPackages, promotionBundle} from "@pinch/pricing-engine";
import type {PackageMeasure} from "@pinch/pricing-engine";
import type {PriceObservation} from "./types.ts";
import {observationFreshness, weightedPriceCentsPerGram} from "./observations.ts";
import {parseTimestamp} from "./timestamp.ts";
import {requiredPackages,receivedQuantity,validateQuantity} from "./package-quantity.ts";

export interface ComparisonRequest {
  productId: string;
  desired: PackageMeasure;
  now: string;
  maxAgeMs: number;
  minConfidence?: number;
  storeIds?: readonly string[];
}
export interface PurchaseOption {
  observation: PriceObservation;
  checkoutCents: number;
  packages: number;
  canonicalAmount: number;
  centsPerCanonicalUnit: number;
  extraCanonicalAmount: number;
}
export interface WeightedOption {
  observation: PriceObservation;
  estimatedCheckoutCents: number;
  centsPerCanonicalUnit: number;
}
export interface ExcludedObservation {
  observationId:string;
  reason:string;
}
export function compareObservedItem(observations: readonly PriceObservation[], request: ComparisonRequest) {
  const need=toCanonical(request.desired);
  validateQuantity(need.kind,need.amount);
  parseTimestamp(request.now, 'now');
  if (!Number.isFinite(request.maxAgeMs) || request.maxAgeMs<0) throw new RangeError('Invalid freshness policy');
  const minConfidence=request.minConfidence ?? 0.8;
  if (!Number.isFinite(minConfidence) || minConfidence<0 || minConfidence>1) throw new RangeError('Invalid minimum confidence');
  const options:PurchaseOption[]=[];
  const weighted:WeightedOption[]=[];
  const excluded:ExcludedObservation[]=[];
  const reject=(o:PriceObservation,reason:string)=>excluded.push({observationId:o.id,reason});
  const groups=new Map<string,PriceObservation[]>();
  for (const o of observations) {
    if(o.productId!==request.productId || (request.storeIds && !request.storeIds.includes(o.storeId))) continue;
    try {
      const freshness=observationFreshness(o,request.now,request.maxAgeMs);
      if(freshness==='NOT_YET_VALID'){reject(o,freshness);continue;}
      if(o.source.kind==='RECEIPT'){reject(o,'Historical receipt is not a current offer');continue;}
      if(o.channel && o.channel!=='IN_STORE'){reject(o,'Not verified as in-store pricing');continue;}
      const price=o.price;
      const dimension=price.kind==='PACKAGE'?toCanonical(price.package).kind:'mass';
      if(dimension!==need.kind){reject(o,'Incompatible measurement dimension');continue;}
      const key=JSON.stringify([o.storeId,price.kind,price.kind==='PACKAGE'?toCanonical(price.package).amount:0]);
      const list=groups.get(key)??[];list.push(o);groups.set(key,list);
    } catch { reject(o,'Invalid price observation'); }
  }
  for(const list of groups.values()){
    list.sort((a,b)=>Date.parse(b.observedAt)-Date.parse(a.observedAt)||a.id.localeCompare(b.id));
    const o=list[0]!;
    for(const old of list.slice(1))reject(old,'Superseded or conflicting observation');
    const tied=list.filter(x=>Date.parse(x.observedAt)===Date.parse(o.observedAt));
    if(tied.some(x=>JSON.stringify([x.price,x.promotion,x.conditions,x.validFrom,x.validUntil])!==JSON.stringify([o.price,o.promotion,o.conditions,o.validFrom,o.validUntil]))){reject(o,'Conflicting current observations');continue;}
    const freshness=observationFreshness(o,request.now,request.maxAgeMs);
    if(freshness!=='FRESH'){reject(o,freshness);continue;}
    if(o.confidence<minConfidence){reject(o,'Insufficient confidence');continue;}
    if(o.conditions && Object.values(o.conditions).some(v=>v!==false && v!==undefined)){reject(o,'Conditional promotion requires explicit verification');continue;}
    if(o.price.kind==='WEIGHTED'){
      const rate=weightedPriceCentsPerGram(o);
      const estimate=Math.round(rate*need.amount);
      if(Number.isSafeInteger(estimate))weighted.push({observation:o,estimatedCheckoutCents:estimate,centsPerCanonicalUnit:rate});
      else reject(o,'Estimated price out of range');
      continue;
    }
    const size=toCanonical(o.price.package).amount;
    let count;
    try { count=requiredPackages(need.kind,need.amount,size); } catch { reject(o,'Invalid or out-of-range package quantity');continue; }
    const base=o.price.packagePriceCents;
    let priced;
    try { priced=priceForAtLeastPackages(base,count,o.promotion); } catch { reject(o,'Unsupported or out-of-range calculated purchase');continue; }
    const regular=base*count;
    const choice=priced.checkoutPriceCents<=regular?priced:{checkoutPriceCents:regular,packagesReceived:count};
    let amount;
    try { amount=receivedQuantity(need.kind,need.amount,size,choice.packagesReceived); } catch { reject(o,'Invalid calculated purchase quantity');continue; }
    const rate=choice.checkoutPriceCents/amount;
    if(!Number.isSafeInteger(choice.checkoutPriceCents)||!Number.isFinite(rate)){reject(o,'Invalid calculated purchase price');continue;}
    options.push({observation:o,checkoutCents:choice.checkoutPriceCents,packages:choice.packagesReceived,canonicalAmount:amount,centsPerCanonicalUnit:rate,extraCanonicalAmount:Math.max(0,amount-need.amount)});
  }
  options.sort((a,b)=>a.checkoutCents-b.checkoutCents||a.extraCanonicalAmount-b.extraCanonicalAmount||a.observation.id.localeCompare(b.observation.id));
  weighted.sort((a,b)=>a.centsPerCanonicalUnit-b.centsPerCanonicalUnit||a.observation.id.localeCompare(b.observation.id));
  const bestValue=[...options].sort((a,b)=>a.centsPerCanonicalUnit-b.centsPerCanonicalUnit||a.checkoutCents-b.checkoutCents||a.observation.id.localeCompare(b.observation.id))[0]??null;
  return {desired:need,options,lowestCashOutlay:options[0]??null,bestUnitValueAmongSatisfyingPurchases:bestValue,weightedEstimates:weighted,excluded};
}
