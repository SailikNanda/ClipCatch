import fs from "node:fs";
import os from "node:os";

const expression = fs.readFileSync(process.argv[2], "utf8");
const temp = process.env.TEMP || process.env.TMP || os.tmpdir();
const prelude = `window.__QA_TEMP__ = ${JSON.stringify(temp)};\nwindow.__QA_TAB__ = ${JSON.stringify(process.env.TAB ?? "")};\n`;
const wantedLabel = process.argv[3] ?? null;
const targets = (await (await fetch(`http://127.0.0.1:${process.env.CDP_PORT ?? 9222}/json/list`)).json()).filter(
  (target) => target.type === "page",
);

function evaluate(target, source) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    const timer = setTimeout(() => {
      socket.close();
      reject(new Error("CDP timeout"));
    }, 8000);
    socket.addEventListener("open", () => {
      socket.send(
        JSON.stringify({
          id: 1,
          method: "Runtime.evaluate",
          params: {
            expression: source,
            returnByValue: true,
            awaitPromise: true,
            userGesture: true,
          },
        }),
      );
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
  try {
    const labelResponse = await evaluate(
      target,
      "window.__TAURI_INTERNALS__?.metadata?.currentWindow?.label ?? null",
    );
    const label = labelResponse.result?.result?.value ?? null;
    if (wantedLabel && label !== wantedLabel) continue;
    const response = await evaluate(target, prelude + expression);
    const value = response.result?.result?.value ?? response.result?.result?.description ?? response;
    console.log(JSON.stringify({ target: target.id, label, value }, null, 2));
  } catch (error) {
    console.log(JSON.stringify({ target: target.id, error: String(error) }, null, 2));
  }
}
