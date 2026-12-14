#!/usr/bin/env node
/**
 * اجرای migration.sql روی SQLite بدون نیاز به schema-engine (prisma migrate).
 * idempotent است: اجرای دوباره خطای «ستون تکراری» را نادیده می‌گیرد.
 *
 *   node scripts/migrate-coupons-reviews.js
 */
const fs = require("node:fs");
const path = require("node:path");
const { createClient } = require("@libsql/client");

const root = process.cwd();
const sqlPath = path.join(
  root,
  "prisma/migrations/20260101_coupons_and_reviews/migration.sql",
);

const raw = process.env.DATABASE_URL ?? "file:./dev.db";
const file = raw.replace(/^file:/, "");
const url = `file:${path.isAbsolute(file) ? file : path.join(root, "prisma", file.replace(/^\.\//, ""))}`;

(async () => {
  if (!fs.existsSync(sqlPath)) throw new Error(`migration not found: ${sqlPath}`);
  const sql = fs.readFileSync(sqlPath, "utf8");
  // حذف کامنت‌های خطی تا تقسیم دستورها ساده بماند
  const statements = sql
    .split("\n")
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);

  const client = createClient({ url });
  let ok = 0;
  let skipped = 0;
  for (const stmt of statements) {
    try {
      await client.execute(stmt);
      ok++;
    } catch (e) {
      const msg = String(e.message || e);
      if (/duplicate column|already exists/i.test(msg)) {
        skipped++;
      } else {
        console.error("✖", msg, "\n  in:", stmt.slice(0, 120));
        process.exitCode = 1;
      }
    }
  }
  client.close();
  console.log(`✔ migration applied — ${ok} ok, ${skipped} already applied — ${url}`);
})();
