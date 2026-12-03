const token=document.querySelector('meta[name="pinch-token"]').content;
const $=id=>document.getElementById(id);
const units={g:"mass",kg:"mass",oz:"mass",lb:"mass",ml:"volume",l:"volume",fl_oz:"volume",cup:"volume",pint:"volume",quart:"volume",gallon:"volume",count:"count",dozen:"count"};
function unitSelect(el){for(const unit of Object.keys(units)){const o=document.createElement("option");o.value=unit;o.textContent=unit;el.append(o);}el.value="count";}
document.querySelectorAll(".units").forEach(unitSelect);
const money=c=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(c/100);
const cents=v=>{const s=String(v);if(!/^\d+(?:\.\d{1,2})?$/.test(s)&&!/^\.\d{1,2}$/.test(s))throw new Error("Enter a nonnegative dollar amount with at most two decimals.");const n=Math.round(Number(s)*100);if(!Number.isSafeInteger(n))throw new Error("Price too large.");return n;};
function measure(amount,unit){return {kind:units[unit],amount:Number(amount),unit};}
function node(tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);return e;}
async function api(path,payload){const r=await fetch("/api/"+path,{method:"POST",headers:{"Content-Type":"application/json","X-Pinch-Token":token},body:JSON.stringify(payload)});const value=await r.json();if(!r.ok)throw new Error(value.error);return value;}
function status(text){$("status").textContent=text;}
function bind(id,fn){$(id).addEventListener("submit",async e=>{e.preventDefault();const button=e.target.querySelector('button:not([type="button"])');button.disabled=true;try{await fn(new FormData(e.target));status("Updated successfully.");}catch(err){status(err.message);}finally{button.disabled=false;}});}
async function refresh(){const l=await api("state",{});$("counts").textContent=l.observations.length+" price observations · "+l.receiptCount+" receipts";}
function promoFields(){const t=$("price").elements.promo.value;const a=$("promoA"),b=$("promoB");a.hidden=t==="NONE";b.hidden=t!=="BUY_X_GET_Y"&&t!=="MULTIBUY";a.querySelector("span").textContent=({BUY_X_GET_Y:"Buy quantity",MULTIBUY:"Required quantity",PERCENT_OFF:"Percent off",AMOUNT_OFF:"Discount (USD)"})[t]||"Value";b.querySelector("span").textContent=t==="BUY_X_GET_Y"?"Free quantity":"Bundle total (USD)";a.querySelector("input").required=!a.hidden;b.querySelector("input").required=!b.hidden;}
$("price").elements.promo.addEventListener("change",promoFields);promoFields();
function promotion(f){const t=f.get("promo"),a=Number(f.get("promoA")),b=Number(f.get("promoB"));if(t==="BUY_X_GET_Y")return {type:t,buyQuantity:a,freeQuantity:b,requiresFullGroup:true};if(t==="MULTIBUY")return {type:t,quantity:a,totalPriceCents:cents(f.get("promoB")),requiresFullQuantity:true};if(t==="PERCENT_OFF")return {type:t,percent:a};if(t==="AMOUNT_OFF")return {type:t,amountOffCents:cents(f.get("promoA"))};return {type:"NONE"};}
bind("price",async f=>{await api("import",{observations:[{promotion:promotion(f),...(f.get("expires")?{validUntil:new Date(f.get("expires")).toISOString()}:{}),id:crypto.randomUUID(),productId:f.get("productId").trim(),storeId:f.get("storeId").trim(),retailerId:f.get("storeId").trim(),observedAt:new Date().toISOString(),confidence:1,channel:"IN_STORE",source:{kind:"MANUAL",note:f.get("note")},price:{kind:"PACKAGE",packagePriceCents:cents(f.get("price")),package:measure(f.get("amount"),f.get("unit"))}}]});await refresh();});
bind("import",async f=>{await api("import",{observations:JSON.parse(f.get("json"))});await refresh();});
bind("receipt",async f=>{await api("receipt",{receipt:JSON.parse(f.get("json"))});await refresh();});
function addLine(){const row=node("div");row.className="line";const product=node("input");product.placeholder="Product ID";product.required=true;product.setAttribute("aria-label","Product ID");const amount=node("input");amount.type="number";amount.min=".000001";amount.step="any";amount.value="1";amount.required=true;amount.setAttribute("aria-label","Requested amount");const unit=node("select");unit.setAttribute("aria-label","Unit");unitSelect(unit);const remove=node("button","Remove");remove.type="button";remove.className="secondary";remove.onclick=()=>row.remove();row.append(product,amount,unit,remove);$("lines").append(row);}
$("addLine").onclick=addLine;addLine();
function table(headers,rows){const t=node("table"),head=node("thead"),hr=node("tr");headers.forEach(v=>hr.append(node("th",v)));head.append(hr);t.append(head);const b=node("tbody");for(const row of rows){const tr=node("tr");row.forEach(v=>tr.append(node("td",v)));b.append(tr);}t.append(b);return t;}
bind("cart",async f=>{
 const result=$("result");result.replaceChildren();
 const lines=[...$("lines").children].map(row=>{const [p,a,u]=row.querySelectorAll("input,select");return {productId:p.value.trim(),desired:measure(a.value,u.value)};});
 const payload={lines,maxStores:Number(f.get("maxStores")),maxAgeMs:Number(f.get("days"))*86400000};
 if(f.get("budget")!=="")payload.budgetCents=cents(f.get("budget"));
 if(f.get("costs").trim())payload.visitCostCents=JSON.parse(f.get("costs"));
 const r=await api("cart",payload);
 result.append(node("h3",r.status.replaceAll("_"," ")));
 if(r.plan){result.append(node("p","Estimated trip total: "+money(r.plan.totalCents)+" · merchandise "+money(r.plan.merchandiseCents)+" · visit costs "+money(r.plan.visitCostCents)));
 result.append(table(["Product","Store","Packages","Merchandise"],r.plan.lines.map(x=>[x.observation.productId,x.observation.storeId,x.packages,money(x.checkoutCents)])));
 if(r.budgetRemainingCents!==null)result.append(node("p","Budget remaining: "+money(r.budgetRemainingCents)));
 if(r.savingsVsSingleStoreCents!==null)result.append(node("p","Difference vs best single-store trip: "+money(r.savingsVsSingleStoreCents)));
 result.append(node("h3","Item price comparisons"),table(["Product","Store","Quantity received","Checkout","Cost per canonical unit","Observed"],r.comparisons.flatMap(c=>c.options.map(o=>[c.productId,o.observation.storeId,o.canonicalAmount.toFixed(2)+" "+c.desired.unit,money(o.checkoutCents),(o.centsPerCanonicalUnit/100).toFixed(5)+" USD/"+c.desired.unit,o.observation.observedAt]))));
 }else for(const m of r.missing)result.append(node("p",m.productId+": "+m.reason));
 if(r.storesWithoutSuppliedVisitCost.length)result.append(node("p","Visit costs unknown (assumed zero): "+r.storesWithoutSuppliedVisitCost.join(", ")));
 for(const c of r.comparisons){for(const w of c.weightedEstimates)result.append(node("p",c.productId+" at "+w.observation.storeId+": weighted estimate "+money(w.estimatedCheckoutCents)+" (not included)"));if(c.excluded.length)result.append(node("p",c.productId+": "+c.excluded.length+" observations excluded; "+[...new Set(c.excluded.map(x=>x.reason))].join("; ")));}
 result.append(node("p",r.scope));
});
bind("history",async f=>{const r=await api("history",{productId:f.get("productId").trim(),from:f.get("from")+"T00:00:00Z",to:f.get("to")+"T23:59:59.999Z"});const out=$("historyResult");out.replaceChildren(node("h3","Advertised observations (UTC dates)"),table(["Observation ID","Time","Store","Price basis","Listed price"],r.advertised.map(o=>[o.id,o.observedAt,o.storeId,o.price.kind,o.price.kind==="PACKAGE"?money(o.price.packagePriceCents):money(o.price.pricePerUnitCents)+"/"+o.price.unit])),node("h3","Confirmed purchases"),table(["Receipt / line","Time","Store","Amount","Net paid"],r.purchased.map(o=>[o.receiptId+" / "+o.receiptLineId,o.purchasedAt,o.storeId,o.quantity.amount.toFixed(2)+" "+o.quantity.unit,money(o.netPaidCents)])));});
refresh().catch(e=>status(e.message));

bind("savings",async f=>{const r=await api("savings",{receiptId:f.get("receiptId").trim(),lineId:f.get("lineId").trim(),baselineObservationId:f.get("baselineObservationId").trim(),maxAgeMs:Number(f.get("days"))*86400000});$("savingsResult").replaceChildren(node("p","Actual merchandise: "+money(r.actualCents)+" · Advertised alternative: "+money(r.baselineCents)),node("p","Difference (positive means lower actual spend): "+money(r.differenceCents)),node("p",r.scope));});
$("export").onclick=async()=>{try{const r=await api("export",{});const url=URL.createObjectURL(new Blob([JSON.stringify(r,null,2)],{type:"application/json"}));const a=node("a");a.href=url;a.download="pinch-ledger-"+new Date().toISOString().slice(0,10)+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status("Backup exported.");}catch(e){status(e.message);}};
bind("restore",async f=>{const file=f.get("file");if(file.size>1024*1024)throw new Error("Backup exceeds browser restore limit; use documented local recovery.");await api("restore",{ledger:JSON.parse(await file.text())});await refresh();});
