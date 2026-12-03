import assert from "node:assert/strict";
import test from "node:test";
import {promotionBundle,priceForAtLeastPackages,toCanonical} from "@pinch/pricing-engine";
import {compareObservedItem,validateObservation} from "../src/index.ts";
import type {PriceObservation} from "../src/index.ts";
const now="2026-12-01T12:00:00Z";
const o:PriceObservation={id:"o",storeId:"a",retailerId:"a",productId:"rice",observedAt:now,confidence:1,source:{kind:"MANUAL"},price:{kind:"PACKAGE",packagePriceCents:100,package:{kind:"count",amount:1,unit:"count"}}};
test("unsafe cents, promotion sizes and unknown promotions fail closed",()=>{
 assert.throws(()=>promotionBundle(Number.MAX_SAFE_INTEGER,{type:"BUY_X_GET_Y",buyQuantity:2,freeQuantity:1,requiresFullGroup:true}));
 assert.throws(()=>promotionBundle(100,{type:"MULTIBUY",quantity:10001,totalPriceCents:100,requiresFullQuantity:true}));
 assert.throws(()=>promotionBundle(100,{type:"UNKNOWN"} as never));
 assert.throws(()=>priceForAtLeastPackages(Number.MAX_SAFE_INTEGER,2));
 assert.throws(()=>toCanonical({kind:"mass",amount:Number.MAX_VALUE,unit:"kg"}));
});
test("overpriced optional multibuy cannot inflate checkout",()=>{
 assert.equal(priceForAtLeastPackages(100,2,{type:"MULTIBUY",quantity:2,totalPriceCents:500,requiresFullQuantity:false}).checkoutPriceCents,200);
});
test("invalid observation metadata or fractional discrete package rejected",()=>{
 assert.throws(()=>validateObservation({...o,observedAt:"2026-12-01T12:00:00"}));
 assert.throws(()=>validateObservation({...o,source:{kind:"UNKNOWN"} as never}));
 assert.throws(()=>validateObservation({...o,price:{kind:"PACKAGE",packagePriceCents:100,package:{kind:"count",amount:1.5,unit:"count"}}}));
});
test("out-of-range purchase cannot break other eligible comparisons",()=>{
 const large={...o,id:"large",price:{kind:"PACKAGE",packagePriceCents:Number.MAX_SAFE_INTEGER,package:{kind:"count",amount:1,unit:"count"}}} as PriceObservation;
 const r=compareObservedItem([large,{...o,id:"valid",storeId:"b"}],{productId:"rice",desired:{kind:"count",amount:2,unit:"count"},now,maxAgeMs:86400000});
 assert.equal(r.lowestCashOutlay?.checkoutCents,200);
 assert.equal(r.excluded.length,1);
});
