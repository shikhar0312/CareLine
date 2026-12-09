import http from "node:http";
import next from "next";
import WebSocket, { WebSocketServer } from "ws";
import { createVoiceBooking } from "./lib/server/scheduling.ts";

const dev = process.argv.includes("--dev");
const port = Number(process.env.PORT || 3000);
const app = next({dev, port});
await app.prepare();
const server = http.createServer(app.getRequestHandler());
const calls = new WebSocketServer({noServer:true, maxPayload:16384});
const upgradeNext = app.getUpgradeHandler();
server.on("upgrade", (req, socket, head) => {
  if (req.url !== "/api/voice") return upgradeNext(req, socket, head);
  let origin;
  try { origin = new URL(req.headers.origin); } catch { return socket.destroy(); }
  if (origin.host !== req.headers.host || !["http:", "https:"].includes(origin.protocol)) return socket.destroy();
  calls.handleUpgrade(req, socket, head, connect);
});

const slot = {type:"OBJECT", properties:{slot:{type:"INTEGER"}}, required:["slot"]};
const declarations = [
  {name:"availability", description:"Find live slots by specialty. Omit specialty for all doctors.",
    parameters:{type:"OBJECT",properties:{specialty:{type:"STRING"}}}},
  {name:"prepare", description:"Select an offered slot before asking the guest to confirm.", parameters:slot},
  {name:"confirm", description:"Save the prepared slot only after a new explicit spoken confirmation.", parameters:slot},
];
const instructions = [
  "You are CareLine, a fictional hospital booking receptionist. Offer a new appointment or existing-patient help.",
  "For existing appointments or reports, explain that feature is coming later. Do not provide clinical advice or request personal data.",
  "Use availability for all dates and times. Speak times in Asia/Kolkata. Offer a few options at a time.",
  "When the guest chooses, call prepare. Read back doctor, date, time and timezone and ask for explicit confirmation. Wait for their next reply.",
  "Only call confirm after an affirmative reply. If unavailable, offer fresh alternatives and ask again.",
  "Only announce success when confirm returns confirmed. Read the saved reference. Never invent a booking or a time.",
].join(" ");

function connect(browser) {
  if (!process.env.GEMINI_API_KEY || !process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return browser.close(1011, "Voice service needs configuration.");
  }
  const gemini = new WebSocket("wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent", {
    headers:{"x-goog-api-key":process.env.GEMINI_API_KEY}, handshakeTimeout:10000,
  });
  const booking = createVoiceBooking();
  let turn = 0, ready = false;
  const setupTimeout = setTimeout(() => browser.close(1011,"Voice connection timed out."),15000);
  browser.on("close", () => { clearTimeout(setupTimeout); gemini.terminate(); });
  browser.on("error", () => browser.terminate());
  gemini.on("error", () => browser.close(1011,"Voice service unavailable."));
  gemini.on("close", () => browser.close(1000,"Voice session ended."));
  gemini.on("open", () => gemini.send(JSON.stringify({setup:{
    model:"models/" + (process.env.GEMINI_LIVE_MODEL || "gemini-4-live"),
    generationConfig:{responseModalities:["AUDIO"]}, inputAudioTranscription:{},
    systemInstruction:{parts:[{text:instructions}]}, tools:[{functionDeclarations:declarations}],
  }})));
  browser.on("message",(data,binary) => {
    if (!binary || data.length % 2) return browser.close(1003);
    if (ready && gemini.readyState === WebSocket.OPEN) gemini.send(JSON.stringify({
      realtimeInput:{audio:{mimeType:"audio/pcm;rate=16000",data:data.toString("base64")}},
    }));
  });
  let chain = Promise.resolve();
  gemini.on("message", raw => {
    chain = chain.then(async () => {
      if (browser.readyState !== WebSocket.OPEN) return;
      const event = JSON.parse(raw.toString());
      if (event.setupComplete) {
        clearTimeout(setupTimeout);
        ready = true;
        browser.send(JSON.stringify({ready:true}));
        gemini.send(JSON.stringify({realtimeInput:{text:"A guest has joined. Greet them."}}));
      }
      const content = event.serverContent;
      if (content?.inputTranscription?.text?.trim()) turn++;
      if (content?.interrupted) browser.send(JSON.stringify({interrupted:true}));
      for (const part of content?.modelTurn?.parts || []) {
        if (part.inlineData?.mimeType?.startsWith("audio/pcm")) browser.send(Buffer.from(part.inlineData.data,"base64"));
      }
      if (event.toolCall) {
        const functionResponses = [];
        for (const call of event.toolCall.functionCalls) {
          let result;
          try { result = await booking(call.name, call.args || {}, turn); }
          catch { result = {status:"scheduling_unavailable"}; }
          if (result.status === "confirmed" && browser.readyState === WebSocket.OPEN) browser.send(JSON.stringify({reference:result.reference}));
          functionResponses.push({id:call.id,name:call.name,response:{result}});
        }
        if (gemini.readyState === WebSocket.OPEN) gemini.send(JSON.stringify({toolResponse:{functionResponses}}));
      }
    }).catch(() => browser.close(1011,"Voice session interrupted."));
  });
}
server.listen(port, process.env.HOSTNAME_BIND || "127.0.0.1");
