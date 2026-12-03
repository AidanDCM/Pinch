import {toCanonical} from "@pinch/pricing-engine";
import type {PackageMeasure} from "@pinch/pricing-engine";
import {validateObservation,compareObservedItem} from "@pinch/market-data";
import type {PriceObservation} from "@pinch/market-data";

export interface ReceiptLine {
  id:string;
  productId:string;
  quantity:PackageMeasure; // total physical quantity purchased
  netPaidCents:number; // after item discounts, before separately stated tax
}
export interface Receipt {
  id:string;
  storeId:string;
  purchasedAt:string;
  evidenceRef:string; // local reference to original, no card numbers
  review:'UNREVIEWED'|'USER_CONFIRMED';
  lines:ReceiptLine[];
  taxCents:number;
  otherChargesCents:number;
  totalPaidCents:number;
}
export interface Ledger {
  schemaVersion:1;
  observations:PriceObservation[];
  receipts:Receipt[];
}
const money=(n:number)=>{if(!Number.isSafeInteger(n)||n<0)throw new RangeError('Money must be nonnegative safe integer cents');return n;};
const id=(s:string)=>{if(typeof s!=='string'||!s.trim()||s.length>200)throw new TypeError('Invalid identifier');return s;};
export function timestamp(s:string) {
  if(typeof s!=='string'||!/(Z|[+-]\d{2}:\d{2})$/i.test(s)||!Number.isFinite(Date.parse(s)))throw new TypeError('Timezone-aware timestamp required');
  return Date.parse(s);
}
export function validateReceipt(r:Receipt) {
  id(r.id);id(r.storeId);timestamp(r.purchasedAt);
  if(typeof r.evidenceRef!=='string'||!r.evidenceRef.trim()||r.evidenceRef.length>1000)throw new TypeError('Original receipt reference required');
  if(!['UNREVIEWED','USER_CONFIRMED'].includes(r.review))throw new TypeError('Invalid review status');
  if(!Array.isArray(r.lines)||!r.lines.length||r.lines.length>1000)throw new RangeError('Invalid receipt lines');
  const ids=new Set<string>();let sum=0;
  for(const line of r.lines){
    id(line.id);id(line.productId);
    if(ids.has(line.id))throw new TypeError('Duplicate receipt line');
    ids.add(line.id);
    const q=toCanonical(line.quantity);
    if(!Number.isFinite(q.amount)||q.amount<=0)throw new RangeError('Invalid quantity');
    sum=money(sum+money(line.netPaidCents));
  }
  if(money(sum+money(r.taxCents)+money(r.otherChargesCents))!==money(r.totalPaidCents))throw new RangeError('Receipt does not reconcile');
}
export function emptyLedger():Ledger {return {schemaVersion:1,observations:[],receipts:[]};}
export function validateLedger(l:Ledger){
  if(!l||l.schemaVersion!==1||!Array.isArray(l.observations)||!Array.isArray(l.receipts))throw new TypeError('Unsupported ledger schema');
  const obs=new Set<string>(),receipts=new Set<string>();
  for(const o of l.observations){validateObservation(o);timestamp(o.observedAt);if(obs.has(o.id))throw new TypeError('Duplicate observation ID');obs.add(o.id);}
  for(const r of l.receipts){validateReceipt(r);if(receipts.has(r.id))throw new TypeError('Duplicate receipt ID');receipts.add(r.id);}
}
export function addObservation(l:Ledger,o:PriceObservation):Ledger {
  validateLedger(l);validateObservation(o);timestamp(o.observedAt);
  if(l.observations.some(x=>x.id===o.id))throw new TypeError('Observation ID already exists');
  return {...l,observations:[...l.observations,structuredClone(o)]};
}
export function addReceipt(l:Ledger,r:Receipt):Ledger {
  validateLedger(l);validateReceipt(r);
  if(l.receipts.some(x=>x.id===r.id))throw new TypeError('Receipt ID already exists');
  return {...l,receipts:[...l.receipts,structuredClone(r)]};
}
export function purchaseHistory(l:Ledger,productId:string,from:string,to:string) {
  validateLedger(l);const start=timestamp(from),end=timestamp(to);
  if(start>end)throw new RangeError('Invalid date range');
  return l.receipts.filter(r=>r.review==='USER_CONFIRMED'&&timestamp(r.purchasedAt)>=start&&timestamp(r.purchasedAt)<=end).flatMap(r=>r.lines.filter(x=>x.productId===productId).map(x=>{
    const q=toCanonical(x.quantity);
    return {receiptId:r.id,receiptLineId:x.id,storeId:r.storeId,purchasedAt:r.purchasedAt,quantity:q,netPaidCents:x.netPaidCents,centsPerCanonicalUnit:x.netPaidCents/q.amount,evidenceRef:r.evidenceRef};
  })).sort((a,b)=>timestamp(a.purchasedAt)-timestamp(b.purchasedAt)||a.receiptLineId.localeCompare(b.receiptLineId));
}
export function advertisedHistory(l:Ledger,productId:string,from:string,to:string) {
  validateLedger(l);const start=timestamp(from),end=timestamp(to);
  if(start>end)throw new RangeError('Invalid date range');
  return l.observations.filter(o=>o.source.kind!=='RECEIPT'&&o.productId===productId&&timestamp(o.observedAt)>=start&&timestamp(o.observedAt)<=end).sort((a,b)=>timestamp(a.observedAt)-timestamp(b.observedAt)||a.id.localeCompare(b.id));
}
export function receiptSavings(l:Ledger,receiptId:string,lineId:string,baselineObservationId:string,maxAgeMs:number) {
  validateLedger(l);
  const receipt=l.receipts.find(x=>x.id===receiptId);
  const line=receipt?.lines.find(x=>x.id===lineId);
  const baseline=l.observations.find(x=>x.id===baselineObservationId);
  if(!receipt||!line||!baseline)throw new TypeError('Receipt, line and baseline must exist');
  if(receipt.review!=='USER_CONFIRMED')throw new TypeError('Receipt must be user confirmed');
  if(baseline.productId!==line.productId)throw new TypeError('Baseline product differs');
  if(baseline.storeId===receipt.storeId)throw new TypeError('Baseline must identify an alternative store');
  const comparison=compareObservedItem(l.observations,{productId:line.productId,desired:line.quantity,now:receipt.purchasedAt,maxAgeMs,storeIds:[baseline.storeId]});
  const option=comparison.options.find(x=>x.observation.id===baseline.id);
  if(!option)throw new TypeError('Baseline was not an eligible fixed-price offer at purchase time');
  const needed=toCanonical(line.quantity).amount;
  if(Math.abs(option.canonicalAmount-needed)>needed*1e-9)throw new TypeError('Baseline quantity must match actual receipt quantity');
  return {classification:'RECEIPT_CONFIRMED_SPEND_VS_ADVERTISED_BASELINE' as const,receiptId,lineId,baselineObservationId,baselineSource:baseline.source,baselineObservedAt:baseline.observedAt,baselineCents:option.checkoutCents,actualCents:line.netPaidCents,differenceCents:option.checkoutCents-line.netPaidCents,scope:'Merchandise before separate tax and travel; counterfactual advertised price, not independently verified savings.'};
}
