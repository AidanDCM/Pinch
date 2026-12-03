import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {once} from "node:events";
import {createPinchServer} from "../src/server.ts";
test("local UI and API import, optimize, persist, reject cross-origin and missing token",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"pinch-web-"));const server=createPinchServer(join(dir,"ledger.json"));
 try{
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const addr=server.address();assert.ok(addr&&typeof addr==="object");
  const base="http://127.0.0.1:"+addr.port;
  const page=await fetch(base);assert.equal(page.status,200);const markup=await page.text();
  const token=markup.match(/name="pinch-token" content="([^"]+)"/)?.[1];assert.ok(token);
  assert.equal((await fetch(base+"/app.js")).status,200);
  const send=(path:string,value:unknown,headers:Record<string,string>={})=>fetch(base+"/api/"+path,{method:"POST",headers:{"Content-Type":"application/json","X-Pinch-Token":token,...headers},body:JSON.stringify(value)});
  assert.equal((await send("state",{},{"X-Pinch-Token":""})).status,403);
  assert.equal((await send("state",{},{Origin:"https://other.test"})).status,403);
  const pkg={kind:"count",amount:1,unit:"count"};
  const o={id:"o1",storeId:"a",retailerId:"a",productId:"rice",observedAt:new Date().toISOString(),confidence:1,source:{kind:"MANUAL"},price:{kind:"PACKAGE",packagePriceCents:200,package:pkg}};
  assert.equal((await send("import",{observations:[o]})).status,200);
  assert.equal((await send("import",{observations:[o]})).status,400);
  const r=await send("cart",{lines:[{productId:"rice",desired:pkg}],maxStores:1,maxAgeMs:86400000,budgetCents:300});assert.equal(r.status,200);
  assert.equal((await r.json()).plan.totalCents,200);
  assert.equal((await (await send("state",{})).json()).observations.length,1);
  const backup=await (await send("export",{})).json();assert.equal(backup.observations.length,1);
  assert.equal((await send("restore",{ledger:backup})).status,400);
 }finally{server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));rmSync(dir,{recursive:true,force:true});}
});
