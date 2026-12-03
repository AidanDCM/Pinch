import {createPinchServer} from "./server.ts";
import {resolve} from "node:path";
const port=Number(process.env.PINCH_PORT??8787);
if(!Number.isInteger(port)||port<1||port>65535)throw new RangeError("Invalid PINCH_PORT");
const server=createPinchServer(resolve(process.env.PINCH_LEDGER??"data/pinch.json"));
server.listen(port,"127.0.0.1",()=>console.log("Pinch: http://127.0.0.1:"+port));
