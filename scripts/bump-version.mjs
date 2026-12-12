import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const version = process.argv[2];

if (!version || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
  console.error("Usage: npm run bump -- <version>  (for example: npm run bump -- 0.1.2)");
  process.exit(1);
}

const npmCli = process.env.npm_execpath;
const npmArgs = ["version", version, "--no-git-tag-version", "--allow-same-version"];
if (npmCli) {
  execFileSync(process.execPath, [npmCli, ...npmArgs], {
    cwd: root,
    stdio: "inherit",
  });
} else {
  execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", npmArgs, {
    cwd: root,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
}

const files = [
  ["src-tauri/tauri.conf.json", /"version":\s*"[^"]+"/, `"version": "${version}"`],
  ["src-tauri/Cargo.toml", /^version = "[^"]+"/m, `version = "${version}"`],
  [
    "src-tauri/Cargo.lock",
    /(name = "clipcatch"\r?\nversion = ")[^"]+(")/,
    `$1${version}$2`,
  ],
  ["src/lib/mock.ts", /version: "[^"]+"/, `version: "${version}"`],
  [
    "src/dashboard/StatusBar.tsx",
    /(settings\?\.version \?\? ")[^"]+(")/,
    `$1${version}$2`,
  ],
  ["README.md", /ClipCatch_[0-9A-Za-z.-]+_x64-setup\.exe/, `ClipCatch_${version}_x64-setup.exe`],
];

let failed = false;
for (const [file, pattern, replacement] of files) {
  const path = join(root, file);
  const before = readFileSync(path, "utf8");
  if (!before.match(pattern)) {
    console.error(`Could not find the version in ${file}`);
    failed = true;
    continue;
  }
  const after = before.replace(pattern, replacement);
  if (before === after) {
    console.log(`Already at ${version}: ${file}`);
    continue;
  }
  writeFileSync(path, after);
  console.log(`Updated ${file}`);
}

if (failed) process.exit(1);
console.log(`\nBumped ClipCatch to ${version}.`);
console.log("Next: commit, push main, then push the matching v" + version + " tag.");
