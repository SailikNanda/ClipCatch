import fs from "node:fs";

const [, , url, outPath, widthArg, heightArg, preScript] = process.argv;
const width = Number(widthArg ?? 1280);
const height = Number(heightArg ?? 800);

const targets = await (
  await fetch("http://127.0.0.1:9333/json/list")
).json();
const target = targets.find((entry) => entry.type === "page");
if (!target) {
  console.error("no page target");
  process.exit(1);
}

let nextId = 1;
const pending = new Map();
const events = [];
const socket = new WebSocket(target.webSocketDebuggerUrl);

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

function waitFor(method, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      const index = events.findIndex((entry) => entry.method === method);
      if (index >= 0) {
        clearInterval(timer);
        const [entry] = events.splice(index, 1);
        resolve(entry.params);
      } else if (Date.now() - started > timeoutMs) {
        clearInterval(timer);
        reject(new Error(`timeout waiting for ${method}`));
      }
    }, 50);
  });
}

await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve);
  socket.addEventListener("error", reject);
});

socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(JSON.stringify(message.error)));
    else resolve(message.result);
  } else if (message.method) {
    events.push(message);
  }
});

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", {
  width,
  height,
  deviceScaleFactor: 1,
  mobile: false,
});
const loaded = waitFor("Page.loadEventFired");
await send("Page.navigate", { url });
await loaded;

await send("Runtime.evaluate", {
  expression: "document.fonts.ready",
  awaitPromise: true,
});
await new Promise((resolve) => setTimeout(resolve, 700));

if (preScript) {
  const result = await send("Runtime.evaluate", {
    expression: preScript,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  });
  console.log(
    JSON.stringify({
      pre: result.result?.value ?? result.result?.description ?? null,
    }),
  );
  await new Promise((resolve) => setTimeout(resolve, 600));
}

const shot = await send("Page.captureScreenshot", {
  format: "png",
  captureBeyondViewport: false,
  fromSurface: true,
});
fs.writeFileSync(outPath, Buffer.from(shot.data, "base64"));
console.log(
  JSON.stringify({
    url,
    outPath,
    width,
    height,
    bytes: fs.statSync(outPath).size,
  }),
);
socket.close();
process.exit(0);
