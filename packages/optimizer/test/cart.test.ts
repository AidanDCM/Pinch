import assert from "node:assert/strict";
import test from "node:test";
import {optimizeCart} from "../src/index.ts";
import type {CartRequest} from "../src/index.ts";
import type {PriceObservation} from "@pinch/market-data";
const now="2026-12-01T12:00:00Z";
const measure={kind:"count",amount:1,unit:"count"} as const;
function obs(productId:string,storeId:string,cents:number):PriceObservation {
 return {id:productId+"-"+storeId,productId,storeId,retailerId:storeId,observedAt:now,confidence:1,source:{kind:"MANUAL"},price:{kind:"PACKAGE",packagePriceCents:cents,package:measure}};
}
const prices=[obs("rice","A",100),obs("beans","A",400),obs("rice","B",400),obs("beans","B",100)];
const req:CartRequest={lines:[{productId:"rice",desired:measure},{productId:"beans",desired:measure}],now,maxAgeMs:86400000,maxStores:2};
test("split cart finds true lowest total and single-store baseline",()=>{
 const r=optimizeCart(prices,req);
 assert.equal(r.status,"FEASIBLE");assert.equal(r.plan?.totalCents,200);assert.equal(r.singleStorePlan?.totalCents,500);assert.equal(r.savingsVsSingleStoreCents,300);
});
test("visit costs can make one store preferable",()=>{
 const r=optimizeCart(prices,{...req,visitCostCents:{A:400,B:400}});
 assert.equal(r.plan?.totalCents,900);assert.equal(r.plan?.storeIds.length,1);
});
test("budget and store limits are explicit",()=>{
 const r=optimizeCart(prices,{...req,maxStores:1,budgetCents:450});
 assert.equal(r.status,"OVER_BUDGET");assert.equal(r.budgetRemainingCents,-50);
 assert.equal(optimizeCart([prices[0]!,prices[3]!],{...req,maxStores:1}).status,"STORE_LIMIT_INFEASIBLE");
});
test("missing or weighted-only items do not produce a misleading total",()=>{
 const r=optimizeCart([prices[0]!],req);
 assert.equal(r.status,"MISSING_ITEMS");assert.equal(r.plan,null);assert.equal(r.missing[0]?.productId,"beans");
});
test("duplicate products and unsafe budgets rejected",()=>{
 assert.throws(()=>optimizeCart(prices,{...req,lines:[req.lines[0]!,req.lines[0]!]}));
 assert.throws(()=>optimizeCart(prices,{...req,budgetCents:-1}));
});
test("exact subset optimization matches exhaustive assignment oracle",()=>{
 let seed=12345;
 const next=()=>{seed=(seed*1664525+1013904223)>>>0;return seed;};
 for(let trial=0;trial<120;trial++){
  const storeIds=["A","B","C"],productIds=["p","q","r","s"];
  const observations=productIds.flatMap(p=>storeIds.map(s=>obs(p,s,1+next()%500)));
  const costs=Object.fromEntries(storeIds.map(s=>[s,next()%300]));
  const maxStores=1+next()%3;
  let expected=Infinity;
  function brute(i:number,used:Set<string>,sum:number){
   if(i===productIds.length){expected=Math.min(expected,sum+[...used].reduce((n,s)=>n+costs[s]!,0));return;}
   for(const o of observations.filter(x=>x.productId===productIds[i])){
    const set=new Set([...used,o.storeId]);if(set.size>maxStores)continue;
    if(o.price.kind==="PACKAGE")brute(i+1,set,sum+o.price.packagePriceCents);
   }
  }
  brute(0,new Set(),0);
  const r=optimizeCart(observations,{...req,lines:productIds.map(productId=>({productId,desired:measure})),maxStores,visitCostCents:costs});
  assert.equal(r.plan?.totalCents,expected);
 }
});

test("overflowing store set does not hide a valid cheaper cart",()=>{
 const r=optimizeCart(prices,{...req,maxStores:1,visitCostCents:{A:Number.MAX_SAFE_INTEGER,B:0}});
 assert.equal(r.status,"FEASIBLE");
 assert.equal(r.plan?.totalCents,500);
 assert.deepEqual(r.plan?.storeIds,["B"]);
 assert.equal(r.singleStorePlan?.totalCents,500);
 assert.equal(r.unrepresentableStoreSets,1);
});
test("all complete candidates overflowing is not store infeasibility",()=>{
 assert.throws(()=>optimizeCart(prices,{...req,maxStores:1,visitCostCents:{A:Number.MAX_SAFE_INTEGER,B:Number.MAX_SAFE_INTEGER}}),/All complete cart candidates exceed/);
});

test("rounded percentage price reaches the complete cart total",()=>{
 const discounted={...obs("rice","A",5),promotion:{type:"PERCENT_OFF",percent:90} as const};
 const r=optimizeCart([discounted,obs("beans","A",20)],{...req,budgetCents:20});
 assert.equal(r.status,"OVER_BUDGET");
 assert.equal(r.plan?.merchandiseCents,21);
 assert.equal(r.plan?.totalCents,21);
 assert.equal(r.budgetRemainingCents,-1);
 assert.equal(r.plan?.lines[0]?.checkoutCents,1);
});
