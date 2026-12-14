#!/usr/bin/env node
/**
 * انتخاب خودکار مسیر تولید کلاینت Prisma:
 *   ۱) مسیر استاندارد: prisma generate (نیازمند دسترسی به binaries.prisma.sh)
 *   ۲) اگر شبکه بسته بود: نصب پکیج‌های لازم + تولید کلاینت با موتور WASM
 *      (docs/RUN-WITHOUT-PRISMA-ENGINE.md)
 *
 * این اسکریپت هرگز باعث شکست npm install نمی‌شود؛ در بدترین حالت با کد ۰
 * خارج می‌شود تا نصب ادامه پیدا کند.
 */
const { spawnSync } = require("node:child_process");

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, {
    stdio: opts.quiet ? "pipe" : "inherit",
    shell: process.platform === "win32",
    encoding: "utf8",
    ...opts,
  });
  return { ok: res.status === 0, out: `${res.stdout ?? ""}${res.stderr ?? ""}` };
}

// ۱) مسیر استاندارد
const gen = run("npx", ["--no-install", "prisma", "generate"], { quiet: true });
if (gen.ok) {
  console.log("✔ Prisma client generated (native engine)");
  process.exit(0);
}

console.log("• prisma generate failed (no access to binaries.prisma.sh?) — switching to offline mode…");

// ۲) مسیر جایگزین
if (!gen.out.includes("Cannot find module")) {
  console.log(gen.out.split("\n").slice(0, 4).join("\n"));
}

const install = run("npm", [
  "install",
  "--no-save",
  "--ignore-scripts",
  "--no-audit",
  "--no-fund",
  "@prisma/internals@5.22.0",
  "@prisma/adapter-libsql@5.22.0",
  "@libsql/client@0.8.1",
]);
if (!install.ok) {
  console.warn("⚠ offline packages could not be installed — run `npm run prisma:client:offline` later");
  process.exit(0);
}

const offline = run("node", ["scripts/generate-client-offline.js"]);
if (!offline.ok) {
  console.warn("⚠ offline client generation failed — see docs/RUN-WITHOUT-PRISMA-ENGINE.md");
}
process.exit(0);
