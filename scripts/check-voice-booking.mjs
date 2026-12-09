import assert from "node:assert/strict";
import { createVoiceBooking } from "../lib/server/scheduling.ts";

process.env.SUPABASE_URL = "https://careline.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY = "synthetic";
let bookings = 0;
let busy = false;
globalThis.fetch = async (url) => {
  switch (url.pathname.split("/").pop()) {
    case "careline_doctors": return Response.json([{id:1,name:"Demo",specialty:"Cardiology"}]);
    case "careline_open_slots": return Response.json([{id:busy ? 2 : 1,doctor_id:1,starts_at:"2026-12-14T04:00:00Z"}]);
    case "careline_book":
      bookings++;
      return Response.json(busy ? {status:"unavailable"} : {status:"confirmed",reference:"demo-reference"});
    default: throw new Error("Unexpected scheduling operation");
  }
};
const tool = createVoiceBooking();
await tool("availability",{},1);
assert.equal((await tool("confirm",{slot:1},1)).status,"need_verbal_confirmation");
await tool("prepare",{slot:1},1);
assert.equal((await tool("confirm",{slot:1},1)).status,"need_verbal_confirmation");
assert.equal(bookings,0);
busy = true;
const conflict = await tool("confirm",{slot:1},2);
assert.equal(conflict.status,"unavailable");
assert.equal(conflict.alternatives[0].slots[0].id,2);
assert.equal((await tool("confirm",{slot:1},3)).status,"choose_offered_slot");
busy = false;
await tool("prepare",{slot:2},3);
const saved = await tool("confirm",{slot:2},4);
assert.equal(saved.reference,"demo-reference");
assert.deepEqual(await tool("confirm",{slot:2},5),saved);
assert.equal(bookings,2);
console.log("Passed confirmation, competing booking, fresh offer and retry.");
