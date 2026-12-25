import assert from "node:assert/strict";
import {webcrypto} from "node:crypto";
import {newEntryId} from "../lib/client-id.ts";
const descriptor=Object.getOwnPropertyDescriptor(globalThis,"crypto");
try{
 Object.defineProperty(globalThis,"crypto",{configurable:true,value:{getRandomValues:webcrypto.getRandomValues.bind(webcrypto)}});
 const ids=Array.from({length:1000},()=>newEntryId());
 assert.equal(new Set(ids).size,1000);
 for(const id of ids)assert.match(id,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
 Object.defineProperty(globalThis,"crypto",{configurable:true,value:webcrypto});
 assert.match(newEntryId(),/^[0-9a-f-]{36}$/);
 console.log("PASS: valid unique entry IDs with and without crypto.randomUUID.");
}finally{if(descriptor)Object.defineProperty(globalThis,"crypto",descriptor);}