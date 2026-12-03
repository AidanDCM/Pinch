import {test,expect} from "@playwright/test";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawn} from "node:child_process";
import {once} from "node:events";
test("enter a BOGO, optimize cart and export backup",async({page})=>{
 const dir=mkdtempSync(join(tmpdir(),"pinch-browser-"));
 const child=spawn(process.execPath,["--experimental-strip-types","packages/web/src/main.ts"],{env:{...process.env,PINCH_PORT:"18787",PINCH_LEDGER:join(dir,"ledger.json")},stdio:["ignore","pipe","pipe"]});
 try{
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error("server did not start")),10000);child.stdout.on("data",d=>{if(String(d).includes("Pinch:")){clearTimeout(timer);resolve();}});child.once("exit",()=>{clearTimeout(timer);reject(new Error("server exited"));});});
  await page.goto("http://127.0.0.1:18787");
  const form=page.locator("#price");
  await form.getByLabel("Product ID").fill("rice");
  await form.getByLabel("Store ID").fill("aldi");
  await form.getByLabel("Regular package price (USD)").fill("2.00");
  await form.getByLabel("Package amount").fill("1");
  await form.getByLabel("Source reference").fill("Fixture shelf label");
  await form.getByLabel("Promotion").selectOption("BUY_X_GET_Y");
  await form.getByLabel("Buy quantity").fill("1");
  await form.getByLabel("Free quantity").fill("1");
  await form.getByRole("checkbox").check();
  await form.getByRole("button",{name:"Add observation"}).click();
  await expect(page.locator("#counts")).toContainText("1 price observations");
  const cart=page.locator("#cart");
  await cart.getByLabel("Product ID").fill("rice");
  await cart.getByLabel("Requested amount").fill("2");
  await cart.getByLabel("Budget (USD, optional)").fill("3.00");
  await cart.getByRole("button",{name:"Find best basket"}).click();
  await expect(page.locator("#result")).toContainText("FEASIBLE");
  await expect(page.locator("#result")).toContainText("Estimated trip total: $2.00");
  const downloading=page.waitForEvent("download");
  await page.getByRole("button",{name:"Export ledger"}).click();
  const download=await downloading;
  expect(download.suggestedFilename()).toMatch(/^pinch-ledger-/);
 }finally{if(child.exitCode===null){child.kill();await once(child,"exit");}rmSync(dir,{recursive:true,force:true});}
});
