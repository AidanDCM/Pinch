import {createServer} from "node:http";
import type {IncomingMessage,ServerResponse} from "node:http";
import {randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import {addObservation,addReceipt,advertisedHistory,purchaseHistory,receiptSavings,validateLedger} from "@pinch/ledger";
import type {Receipt,Ledger} from "@pinch/ledger";
import {loadLedger,updateLedger} from "@pinch/ledger/storage";
import {optimizeCart} from "@pinch/optimizer";
import type {CartRequest} from "@pinch/optimizer";
import type {PriceObservation} from "@pinch/market-data";

const MAX_BODY=1024*1024;
async function body(req:IncomingMessage):Promise<unknown>{
  if(req.headers["content-type"]?.split(";")[0]!=="application/json")throw new TypeError("JSON required");
  const chunks:Buffer[]=[];let size=0;
  for await(const chunk of req){const b=Buffer.from(chunk);size+=b.length;if(size>MAX_BODY)throw new RangeError("Request too large");chunks.push(b);}
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
function json(res:ServerResponse,status:number,value:unknown){
  res.writeHead(status,{"Content-Type":"application/json; charset=utf-8"});res.end(JSON.stringify(value));
}
export function createPinchServer(ledgerPath:string){
  const token=randomUUID();
  const assets=new Map([
    ["/",{type:"text/html; charset=utf-8",data:readFileSync(new URL("../public/index.html",import.meta.url),"utf8").replace("__TOKEN__",token)}],
    ["/app.js",{type:"text/javascript; charset=utf-8",data:readFileSync(new URL("../public/app.js",import.meta.url))}],
    ["/style.css",{type:"text/css; charset=utf-8",data:readFileSync(new URL("../public/style.css",import.meta.url))}]
  ]);
  const server=createServer(async(req,res)=>{
    res.setHeader("Cache-Control","no-store");
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Referrer-Policy","no-referrer");
    res.setHeader("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    const address=server.address();
    const host=typeof address==="object"&&address?"127.0.0.1:"+address.port:"";
    if(req.headers.host!==host || (req.headers.origin&&req.headers.origin!=="http://"+host) || req.headers["sec-fetch-site"]==="cross-site"){json(res,403,{error:"Local access only"});return;}
    const path=req.url??"";
    const asset=assets.get(path);
    if(req.method==="GET"&&asset){res.writeHead(200,{"Content-Type":asset.type});res.end(asset.data);return;}
    if(!path.startsWith("/api/")||req.method!=="POST"){json(res,404,{error:"Not found"});return;}
    if(req.headers["x-pinch-token"]!==token){json(res,403,{error:"Invalid session token"});return;}
    try{
      const payload=await body(req) as Record<string,unknown>;
      if(!payload||typeof payload!=="object"||Array.isArray(payload))throw new TypeError("JSON object required");
      switch(path){
        case "/api/export":json(res,200,loadLedger(ledgerPath));break;
        case "/api/restore": {
          const next=payload.ledger as Ledger;validateLedger(next);
          const l=updateLedger(ledgerPath,old=>{if(old.observations.length||old.receipts.length)throw new TypeError("Restore requires an empty ledger");return next;});
          json(res,200,{observations:l.observations.length,receipts:l.receipts.length});break;
        }
        case "/api/state": {
          const l=loadLedger(ledgerPath);
          json(res,200,{observations:l.observations,receiptCount:l.receipts.length});break;
        }
        case "/api/import": {
          const observations=payload.observations as PriceObservation[];
          if(!Array.isArray(observations)||!observations.length||observations.length>500)throw new RangeError("Import 1–500 observations");
          const l=updateLedger(ledgerPath,old=>observations.reduce(addObservation,old));
          json(res,200,{count:l.observations.length});break;
        }
        case "/api/receipt": {
          const l=updateLedger(ledgerPath,old=>addReceipt(old,payload.receipt as Receipt));
          json(res,200,{count:l.receipts.length});break;
        }
        case "/api/cart": {
          // Server clock is authoritative for current offer eligibility.
          const request={...payload,now:new Date().toISOString()} as unknown as CartRequest;
          json(res,200,optimizeCart(loadLedger(ledgerPath).observations,request));break;
        }
        case "/api/history": {
          const l=loadLedger(ledgerPath);
          const {productId,from,to}=payload as {productId:string;from:string;to:string};
          json(res,200,{advertised:advertisedHistory(l,productId,from,to),purchased:purchaseHistory(l,productId,from,to)});break;
        }
        case "/api/savings":{
          const {receiptId,lineId,baselineObservationId,maxAgeMs}=payload as {receiptId:string;lineId:string;baselineObservationId:string;maxAgeMs:number};
          json(res,200,receiptSavings(loadLedger(ledgerPath),receiptId,lineId,baselineObservationId,maxAgeMs));break;
        }
        default:json(res,404,{error:"Not found"});
      }
    }catch(e){
      if(e instanceof TypeError||e instanceof RangeError||e instanceof SyntaxError)json(res,400,{error:e.message});
      else json(res,500,{error:"Local ledger operation failed; check file permissions or writer lock."});
    }
  });
  server.requestTimeout=15000;server.headersTimeout=10000;
  return server;
}
