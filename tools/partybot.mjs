// Test helper for the live party relay: acts as a second phone in a party, by its code.
// Prints what it hears (decrypted), sends a test spot every 30 s, then a leave. Run by the "Test the party relay" workflow.
// Usage: node tools/partybot.mjs <CODE> <relay base, e.g. the marker worker address> [seconds]
const [code, BASE, secs] = [process.argv[2], process.argv[3], +(process.argv[4] || 90)];
const enc = new TextEncoder();
const h = await crypto.subtle.digest("SHA-256", enc.encode("ns-crown-party:" + code));
const topic = "nscl_" + Array.from(new Uint8Array(h)).slice(0, 12).map(x => x.toString(16).padStart(2, "0")).join("");
const base = await crypto.subtle.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveKey", "deriveBits"]);
const key = await crypto.subtle.deriveKey({name:"PBKDF2", salt:enc.encode("ns-crown-land-map"), iterations:100000, hash:"SHA-256"}, base, {name:"AES-GCM", length:256}, false, ["encrypt","decrypt"]);
const sk = Buffer.from(await crypto.subtle.deriveBits({name:"PBKDF2", salt:enc.encode("ns-hunting-store-key"), iterations:100000, hash:"SHA-256"}, base, 256)).toString("base64url");
const b64 = b => Buffer.from(b).toString("base64");
const seal = async o => { const iv = crypto.getRandomValues(new Uint8Array(12)); return b64(iv) + "." + b64(await crypto.subtle.encrypt({name:"AES-GCM", iv}, key, enc.encode(JSON.stringify(o)))); };
const open = async s => { const [iv, ct] = s.split("."); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM", iv:Buffer.from(iv, "base64")}, key, Buffer.from(ct, "base64")))); };
console.log("topic", topic);
const ws = new WebSocket(BASE.replace(/^http/, "ws") + "/live/" + topic + "?since=" + (Date.now() - 600000), ["nscl.v1", "k." + sk]);
ws.onopen = () => console.log("listening");
ws.onerror = e => console.log("ws error", e.message || "");
ws.onclose = e => console.log("ws closed", e.code);
ws.onmessage = async ev => { if(ev.data === "pong") return; const f = JSON.parse(ev.data); if(f.ready) return console.log("ready");
  try{ const m = await open(f.m); console.log("heard", JSON.stringify(m).slice(0, 160)); }catch(e){ console.log("could not open a message"); } };
await new Promise(r => setTimeout(r, 3000));
const id = "botdad01";
const spot = () => seal({id, n:"Dad (test)", av:2, sp:15, lat:44.3786, lng:-64.5205, dir:90, t:Date.now(), acc:8});
let r = await fetch(BASE + "/live/" + topic, {method:"POST", headers:{"X-Party-Key":sk, "Content-Type":"text/plain"}, body: await spot()});
console.log("sent spot:", r.status, await r.text());
const iv = setInterval(async () => { const r = await fetch(BASE + "/live/" + topic, {method:"POST", headers:{"X-Party-Key":sk, "Content-Type":"text/plain"}, body: await spot()}); console.log("sent spot:", r.status); }, 30000);
await new Promise(r => setTimeout(r, secs * 1000));
clearInterval(iv);
r = await fetch(BASE + "/live/" + topic, {method:"POST", headers:{"X-Party-Key":sk, "Content-Type":"text/plain"}, body: await seal({id, leave:true, t:Date.now()})});
console.log("sent leave:", r.status); ws.close(); process.exit(0);
