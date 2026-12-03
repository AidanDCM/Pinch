import {readFileSync,writeFileSync,mkdirSync,openSync,closeSync,renameSync,unlinkSync,fsyncSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {randomUUID} from "node:crypto";
import {emptyLedger,validateLedger} from "./index.ts";
import type {Ledger} from "./index.ts";
export function loadLedger(path:string):Ledger {
  let raw:string;
  try{raw=readFileSync(path,'utf8');}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return emptyLedger();throw e;}
  const ledger=JSON.parse(raw) as Ledger;validateLedger(ledger);return ledger;
}
// Local single-writer transaction. Crash may leave a lock; never remove a lock
// until the operator has verified no writer is active.
export function updateLedger(path:string,mutate:(l:Ledger)=>Ledger):Ledger {
  const target=resolve(path);
  mkdirSync(dirname(target),{recursive:true,mode:0o700});
  const lock=target+'.lock';
  const fd=openSync(lock,'wx',0o600);
  const temp=target+'.'+randomUUID()+'.tmp';
  try{
    const next=mutate(loadLedger(target));validateLedger(next);
    const out=openSync(temp,'wx',0o600);
    try{writeFileSync(out,JSON.stringify(next,null,2)+'\n','utf8');fsyncSync(out);}finally{closeSync(out);}
    renameSync(temp,target);
    return next;
  }finally{
    try{unlinkSync(temp);}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
    finally{closeSync(fd);unlinkSync(lock);}
  }
}
