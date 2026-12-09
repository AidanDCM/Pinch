import assert from "node:assert/strict";
import test from "node:test";
import {mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {emptyLedger,addReceipt,addObservation,purchaseHistory,advertisedHistory,receiptSavings} from "../src/index.ts";
import {loadLedger,updateLedger} from "../src/storage.ts";
import type {Receipt} from "../src/index.ts";
import type {PriceObservation} from "@pinch/market-data";
const time="2026-12-01T12:00:00Z",from="2026-11-01T00:00:00Z",to="2026-12-02T00:00:00Z";
const quantity={kind:"mass",amount:2,unit:"lb"} as const;
const receipt:Receipt={id:"r1",storeId:"a",purchasedAt:time,evidenceRef:"local-receipt-1",review:"USER_CONFIRMED",lines:[{id:"l1",productId:"rice",quantity,netPaidCents:300}],taxCents:20,otherChargesCents:0,totalPaidCents:320};
const offer:PriceObservation={id:"o1",storeId:"b",retailerId:"b",productId:"rice",observedAt:time,confidence:1,source:{kind:"MANUAL"},price:{kind:"PACKAGE",packagePriceCents:400,package:quantity}};
test("receipt must reconcile and have unique line IDs",()=>{
 assert.throws(()=>addReceipt(emptyLedger(),{...receipt,totalPaidCents:321}),/reconcile/);
 assert.throws(()=>addReceipt(emptyLedger(),{...receipt,lines:[receipt.lines[0]!,receipt.lines[0]!]}),/Duplicate/);
});
test("actual spend and advertised history are separate",()=>{
 let l=addReceipt(emptyLedger(),receipt);l=addObservation(l,offer);
 assert.equal(purchaseHistory(l,"rice",from,to)[0]?.netPaidCents,300);
 assert.equal(advertisedHistory(l,"rice",from,to)[0]?.id,"o1");
 assert.equal(purchaseHistory(addReceipt(emptyLedger(),{...receipt,review:"UNREVIEWED"}),"rice",from,to).length,0);
});
test("counterfactual savings preserve baseline evidence and signed differences",()=>{
 let l=addObservation(addReceipt(emptyLedger(),receipt),offer);
 assert.equal(receiptSavings(l,"r1","l1","o1",86400000).differenceCents,100);
 const cheaper={...offer,id:"o2",price:{kind:"PACKAGE",packagePriceCents:200,package:quantity} as const};
 l=addObservation(addReceipt(emptyLedger(),receipt),cheaper);
 assert.equal(receiptSavings(l,"r1","l1","o2",86400000).differenceCents,-100);
});
test("future and oversized baselines are rejected",()=>{
 for(const o of [{...offer,observedAt:to},{...offer,price:{kind:"PACKAGE",packagePriceCents:400,package:{...quantity,amount:3}} as const}]){
  const l=addObservation(addReceipt(emptyLedger(),receipt),o);
  assert.throws(()=>receiptSavings(l,"r1","l1","o1",86400000));
 }
});
test("atomic local persistence survives reopening and rejects duplicates",()=>{
 const dir=mkdtempSync(join(tmpdir(),"pinch-"));
 try{
  const path=join(dir,"ledger.json");
  updateLedger(path,l=>addReceipt(l,receipt));
  assert.deepEqual(loadLedger(path).receipts,[receipt]);
  assert.throws(()=>updateLedger(path,l=>addReceipt(l,receipt)),/already exists/);
  assert.equal(loadLedger(path).receipts.length,1);
  writeFileSync(path+".lock","busy");
  assert.throws(()=>updateLedger(path,l=>l));
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("invalid receipt and history timestamps are rejected",()=>{
  assert.throws(()=>addReceipt(emptyLedger(),{...receipt,purchasedAt:"2026-02-29T12:00:00Z"}),/timezone-aware/);
  assert.throws(()=>purchaseHistory(emptyLedger(),"rice","2026-11-31T00:00:00Z",to),/timezone-aware/);
});

test("receipt rejects fractional discrete counts and nonfinite unit prices",()=>{
 const line=receipt.lines[0]!;
 for(const quantity of [{kind:"count",amount:1.5,unit:"count"},{kind:"mass",amount:Number.MIN_VALUE,unit:"g"}] as const){
  assert.throws(()=>addReceipt(emptyLedger(),{...receipt,lines:[{...line,quantity}]}),/safe integer count|not representable/);
 }
});
test("half a dozen is a valid whole-item receipt quantity",()=>{
 const l=addReceipt(emptyLedger(),{...receipt,lines:[{...receipt.lines[0]!,quantity:{kind:"count",amount:0.5,unit:"dozen"}}]});
 const entry=purchaseHistory(l,"rice",from,to)[0]!;
 assert.equal(entry.quantity.amount,6);
 assert.equal(entry.centsPerCanonicalUnit,50);
});
test("large count savings cannot compare unequal quantities",()=>{
 const r:Receipt={...receipt,lines:[{...receipt.lines[0]!,quantity:{kind:"count",amount:1e12+1,unit:"count"}}]};
 const o:PriceObservation={...offer,price:{kind:"PACKAGE",packagePriceCents:400,package:{kind:"count",amount:1e12,unit:"count"}}};
 const l=addObservation(addReceipt(emptyLedger(),r),o);
 assert.throws(()=>receiptSavings(l,"r1","l1","o1",86400000),/Baseline quantity must match/);
});

test("rounded percentage baseline reaches confirmed receipt comparison",()=>{
 const r:Receipt={...receipt,lines:[{...receipt.lines[0]!,netPaidCents:0}],taxCents:0,totalPaidCents:0};
 const discounted:PriceObservation={...offer,price:{kind:"PACKAGE",packagePriceCents:5,package:quantity},promotion:{type:"PERCENT_OFF",percent:90}};
 const l=addObservation(addReceipt(emptyLedger(),r),discounted);
 const comparison=receiptSavings(l,"r1","l1","o1",86400000);
 assert.equal(comparison.baselineCents,1);
 assert.equal(comparison.actualCents,0);
 assert.equal(comparison.differenceCents,1);
});
