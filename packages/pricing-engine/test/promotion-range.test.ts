import assert from 'node:assert/strict';
import test from 'node:test';
import {priceForAtLeastPackages as price} from '../src/promotions.ts';
const max = Number.MAX_SAFE_INTEGER;

test('safe discounted checkout survives overflowing regular total', () => {
  assert.deepEqual(price(max, 2, {type:'AMOUNT_OFF',amountOffCents:max-1}), {checkoutPriceCents:2,packagesReceived:2});
  assert.deepEqual(price(max, 2, {type:'PERCENT_OFF',percent:100}), {checkoutPriceCents:0,packagesReceived:2});
  assert.deepEqual(price(max, 2, {type:'BUY_X_GET_Y',buyQuantity:1,freeQuantity:1,requiresFullGroup:true}), {checkoutPriceCents:max,packagesReceived:2});
});
test('only the winning checkout must fit in safe cents', () => {
  assert.throws(()=>price(max,2), /safe integer/);
  assert.throws(()=>price(max,2,{type:'AMOUNT_OFF',amountOffCents:1}), /safe integer/);
  assert.equal(price(max,2,{type:'MULTIBUY',quantity:2,totalPriceCents:99,requiresFullQuantity:true}).checkoutPriceCents,99);
});
test('proportional rounding is exact at integer limits', () => {
  assert.equal(price(max,1,{type:'MULTIBUY',quantity:2,totalPriceCents:max,requiresFullQuantity:false}).checkoutPriceCents,4503599627370496);
  assert.equal(price(max,3,{type:'MULTIBUY',quantity:3,totalPriceCents:max,requiresFullQuantity:false}).checkoutPriceCents,max);
  assert.equal(price(100,2,{type:'MULTIBUY',quantity:2,totalPriceCents:500,requiresFullQuantity:false}).checkoutPriceCents,200);
});
test('full group purchases agree with exhaustive exact arithmetic', () => {
  let seed=123456;
  const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
  for(let trial=0;trial<1000;trial++) {
    const base=next()%1000, desired=1+next()%20, size=1+next()%8, bundle=next()%3000;
    let expected=BigInt(base)*BigInt(desired), received=desired;
    for(let groups=1;groups<=desired;groups++) {
      const remainder=Math.max(0,desired-groups*size);
      const total=BigInt(groups)*BigInt(bundle)+BigInt(remainder)*BigInt(base);
      const count=groups*size+remainder;
      if(groups>Math.ceil(desired/size)) break;
      if(total<expected||(total===expected&&count>received)){expected=total;received=count;}
    }
    assert.deepEqual(price(base,desired,{type:'MULTIBUY',quantity:size,totalPriceCents:bundle,requiresFullQuantity:true}),{checkoutPriceCents:Number(expected),packagesReceived:received});
  }
});
