import {compareObservedItem} from "@pinch/market-data";
import type {ComparisonRequest,PurchaseOption,PriceObservation} from "@pinch/market-data";
import type {PackageMeasure} from "@pinch/pricing-engine";
import {cartTotals} from "./money.ts";

export interface ShoppingLine {
  productId:string;
  desired:PackageMeasure;
}
export interface CartRequest {
  lines:readonly ShoppingLine[];
  now:string;
  maxAgeMs:number;
  minConfidence?:number;
  storeIds?:readonly string[];
  maxStores:number;
  budgetCents?:number;
  // User-supplied incremental trip cost per visited store, not inferred mileage.
  visitCostCents?:Readonly<Record<string,number>>;
}
export interface CartPlan {
  lines:PurchaseOption[];
  storeIds:string[];
  merchandiseCents:number;
  visitCostCents:number;
  totalCents:number;
}
function money(value:number,label:string) {
  if(!Number.isSafeInteger(value)||value<0)throw new RangeError(label+' must be nonnegative safe integer cents');
  return value;
}
function comparePlan(a:CartPlan,b:CartPlan) {
  return a.totalCents-b.totalCents||a.storeIds.length-b.storeIds.length||
    a.merchandiseCents-b.merchandiseCents||
    JSON.stringify(a.lines.map(x=>x.observation.id)).localeCompare(JSON.stringify(b.lines.map(x=>x.observation.id)));
}
function better(a:CartPlan,b:CartPlan|null){return b===null||comparePlan(a,b)<0;}
export function optimizeCart(observations:readonly PriceObservation[],request:CartRequest) {
  if(!Array.isArray(request.lines)||request.lines.length<1||request.lines.length>100)throw new RangeError('Use 1–100 unique shopping lines');
  const ids=request.lines.map(x=>x.productId);
  if(ids.some(x=>typeof x!=='string'||!x.trim())||new Set(ids).size!==ids.length)throw new TypeError('Product IDs must be nonempty and unique; combine duplicate quantities before optimizing');
  if(!Number.isInteger(request.maxStores)||request.maxStores<1||request.maxStores>12)throw new RangeError('maxStores must be 1–12');
  if(request.budgetCents!==undefined)money(request.budgetCents,'budget');
  for(const value of Object.values(request.visitCostCents??{}))money(value,'visit cost');
  const comparisons=request.lines.map(line=>{
    const q:ComparisonRequest={...line,now:request.now,maxAgeMs:request.maxAgeMs,minConfidence:request.minConfidence,storeIds:request.storeIds};
    return {productId:line.productId,...compareObservedItem(observations,q)};
  });
  const missing=comparisons.filter(x=>!x.options.length).map(x=>({productId:x.productId,reason:x.weightedEstimates.length?'Weighted estimates only; no fixed-price package':'No eligible fixed-package observation'}));
  const stores=[...new Set(comparisons.flatMap(x=>x.options.map(y=>y.observation.storeId)))].sort();
  if(stores.length>12)throw new RangeError('Select at most 12 eligible stores for exact optimization');
  const visitCost=(id:string)=>Object.hasOwn(request.visitCostCents??{},id)?request.visitCostCents![id]!:0;
  let best:CartPlan|null=null,oneStore:CartPlan|null=null;
  let examined=0;
  let unrepresentableStoreSets=0;
  if(!missing.length){
    // Enumerate permitted store sets. Within a set each unique product can
    // independently choose its cheapest satisfying fixed-package offer.
    // Any optimum's actually visited set occurs in this enumeration.
    for(let mask=1;mask<(1<<stores.length);mask++){
      const allowed=stores.filter((_,i)=>Boolean(mask&(1<<i)));
      if(allowed.length>request.maxStores)continue;
      examined++;
      const chosen:PurchaseOption[]=[];
      for(const item of comparisons){
        const pick=item.options.find(x=>allowed.includes(x.observation.storeId));
        if(!pick)break;
        chosen.push(pick);
      }
      if(chosen.length!==comparisons.length)continue;
      const used=[...new Set(chosen.map(x=>x.observation.storeId))].sort();
      const totals=cartTotals(chosen.map(x=>x.checkoutCents),used.map(visitCost));
      if(totals===null){unrepresentableStoreSets++;continue;}
      const plan={lines:chosen,storeIds:used,...totals};
      if(better(plan,best))best=plan;
      if(used.length===1&&better(plan,oneStore))oneStore=plan;
    }
  }
  if(best===null&&unrepresentableStoreSets>0)throw new RangeError('All complete cart candidates exceed the safe integer cents limit');
  const plan:CartPlan|null=best;
  const singleStorePlan:CartPlan|null=oneStore;
  const status=missing.length?'MISSING_ITEMS':!plan?'STORE_LIMIT_INFEASIBLE':request.budgetCents!==undefined&&plan.totalCents>request.budgetCents?'OVER_BUDGET':'FEASIBLE';
  return {
    status,plan,singleStorePlan,missing,comparisons,examinedStoreSets:examined,unrepresentableStoreSets,
    budgetCents:request.budgetCents??null,
    budgetRemainingCents:plan&&request.budgetCents!==undefined?request.budgetCents-plan.totalCents:null,
    savingsVsSingleStoreCents:plan&&singleStorePlan?singleStorePlan.totalCents-plan.totalCents:null,
    visitCostsSupplied:request.visitCostCents!==undefined,
    storesWithoutSuppliedVisitCost:stores.filter(id=>!Object.hasOwn(request.visitCostCents??{},id)),
    scope:'One fixed-package offer per unique product; no taxes, inventory guarantees, cross-product discounts or inferred travel costs. Weighted prices remain estimates.'
  };
}
