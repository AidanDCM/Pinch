import assert from 'node:assert/strict';
import test from 'node:test';
import {compareObservedItem} from '../src/comparison.ts';
import type {PriceObservation} from '../src/types.ts';

const now='2026-12-01T12:00:00Z';
const request={productId:'rice',desired:{kind:'mass',amount:2,unit:'lb'} as const,now,maxAgeMs:86400000};
function offer(id:string,amount:number,cents:number,overrides:Partial<PriceObservation>={}):PriceObservation {
  return {id,storeId:id,retailerId:id,productId:'rice',observedAt:now,confidence:1,source:{kind:'MANUAL'},price:{kind:'PACKAGE',packagePriceCents:cents,package:{kind:'mass',amount,unit:'lb'}},...overrides};
}
test('equal physical demand rather than equal package counts',()=>{
 const result=compareObservedItem([offer('a',1,200),offer('b',2,350)],request);
 assert.equal(result.lowestCashOutlay?.observation.id,'b');
 assert.equal(result.options.find(o=>o.observation.id==='a')?.checkoutCents,400);
});
test('BOGO compares actual checkout quantity',()=>{
 const result=compareObservedItem([offer('a',1,200,{promotion:{type:'BUY_X_GET_Y',buyQuantity:1,freeQuantity:1,requiresFullGroup:true}})],request);
 assert.equal(result.lowestCashOutlay?.checkoutCents,200);
 assert.equal(result.lowestCashOutlay?.packages,2);
});
test('future, stale, member-only and receipt observations do not win',()=>{
 const result=compareObservedItem([offer('future',2,1,{observedAt:'2026-12-02T00:00:00Z'}),offer('stale',2,1,{observedAt:'2026-11-20T00:00:00Z'}),offer('member',2,1,{conditions:{membership:true}}),offer('receipt',2,1,{source:{kind:'RECEIPT'}}),offer('valid',2,300)],request);
 assert.equal(result.lowestCashOutlay?.observation.id,'valid');
 assert.equal(result.excluded.length,4);
});
test('weighted estimate never masquerades as guaranteed checkout',()=>{
 const result=compareObservedItem([offer('weighted',2,1,{price:{kind:'WEIGHTED',pricePerUnitCents:125,unit:'lb'}})],request);
 assert.equal(result.lowestCashOutlay,null);
 assert.equal(result.weightedEstimates[0]?.estimatedCheckoutCents,250);
});
test('latest observation supersedes historical price and conflicting data fails closed',()=>{
 const a=offer('old',2,100,{storeId:'store',observedAt:'2026-12-01T10:00:00Z'});
 const b=offer('new',2,300,{storeId:'store'});
 assert.equal(compareObservedItem([a,b],request).lowestCashOutlay?.checkoutCents,300);
 const c=offer('conflict',2,200,{storeId:'store'});
 assert.equal(compareObservedItem([b,c],request).lowestCashOutlay,null);
});

test('invalid comparison timestamp fails even with no observations',()=>{
  for(const now of ['2026-02-29T12:00:00Z','2026-12-01T12:00:00']) {
    assert.throws(()=>compareObservedItem([],{...request,now}),/timezone-aware/);
  }
});

test('large discrete requests purchase enough whole items',()=>{
  const o=offer('count',1,100,{price:{kind:'PACKAGE',packagePriceCents:100,package:{kind:'count',amount:1e12,unit:'count'}}});
  const r=compareObservedItem([o],{...request,desired:{kind:'count',amount:1e12+1,unit:'count'}});
  assert.equal(r.lowestCashOutlay?.packages,2);
  assert.equal(r.lowestCashOutlay?.canonicalAmount,2e12);
  assert.equal(r.lowestCashOutlay?.checkoutCents,200);
});
test('fractional discrete demand fails before inspecting offers',()=>{
  assert.throws(()=>compareObservedItem([],{...request,desired:{kind:'count',amount:1.5,unit:'count'}}),/safe integer count/);
});
test('unrepresentable package unit prices are excluded',()=>{
  const o=offer('tiny',1,100,{price:{kind:'PACKAGE',packagePriceCents:100,package:{kind:'mass',amount:Number.MIN_VALUE,unit:'g'}}});
  const r=compareObservedItem([o],{...request,desired:{kind:'mass',amount:Number.MIN_VALUE,unit:'g'}});
  assert.equal(r.lowestCashOutlay,null);
  assert.equal(r.excluded.length,1);
});
