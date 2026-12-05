import fs from "node:fs";

const wantedLabel = process.argv[2];
const outPath = process.argv[3];
const targets = (await (await fetch("http://127.0.0.1:9222/json/list")).json()).filter(
  (target) => target.type === "page",
);

function call(target, method, params = {}) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    const timer = setTimeout(() => {
      socket.close();
      reject(new Error("CDP timeout"));
    }, 10000);
    socket.addEventListener("open", () => {
      socket.send(JSON.stringify({ id: 1, method, params }));
    });
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id !== 1) return;
      clearTimeout(timer);
      socket.close();
      resolve(message);
    });
    socket.addEventListener("error", () => {
      clearTimeout(timer);
      reject(new Error("CDP socket error"));
    });
  });
}

for (const target of targets) {
  const labelResponse = await call(target, "Runtime.evaluate", {
    expression: "window.__TAURI_INTERNALS__?.metadata?.currentWindow?.label ?? null",
    returnByValue: true,
  });
  const label = labelResponse.result?.result?.value ?? null;
  if (label !== wantedLabel) continue;
  const shot = await call(target, "Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false,
    fromSurface: true,
  });
  const data = shot.result?.data;
  if (!data) {
    console.log(JSON.stringify({ label, error: shot.error ?? "no data" }));
    process.exit(1);
  }
  fs.writeFileSync(outPath, Buffer.from(data, "base64"));
  console.log(JSON.stringify({ label, outPath, bytes: fs.statSync(outPath).size }));
  process.exit(0);
}
console.log(JSON.stringify({ error: `no target for ${wantedLabel}` }));
process.exit(1);
