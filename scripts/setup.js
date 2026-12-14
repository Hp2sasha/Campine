#!/usr/bin/env node
/**
 * راه‌اندازی اولیهٔ پروژه (پس از npm install):
 *   ۱) ساخت .env از .env.example اگر نبود
 *   ۲) اجرای migration جدول‌های کد تخفیف و نظرسنجی
 *   ۳) ریختن دادهٔ نمونه (کد تخفیف + سفر انجام‌شده)
 *
 *   npm run setup
 */
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = process.cwd();
const envPath = path.join(root, ".env");
const envExample = path.join(root, ".env.example");

function line(msg) {
  console.log(msg);
}

// ۱) فایل .env
if (!fs.existsSync(path.join(root, "package.json"))) {
  console.error(
    "✖ این پوشه پروژهٔ کمپینه نیست (package.json پیدا نشد).\n" +
      "  اول به پوشهٔ پروژه بروید:  cd مسیر\\Campine",
  );
  process.exit(1);
}

if (fs.existsSync(envPath)) {
  line("• .env از قبل وجود دارد — دست نخورد");
} else if (fs.existsSync(envExample)) {
  fs.copyFileSync(envExample, envPath);
  line("✔ .env ساخته شد (از .env.example)");
} else {
  console.error("✖ .env.example پیدا نشد؛ مخزن کامل نیست.");
  process.exit(1);
}

// ۲ و ۳) migration و seed دمو
function run(script) {
  line(`\n▸ ${script}`);
  const res = spawnSync(process.execPath, [script], {
    stdio: "inherit",
    cwd: root,
  });
  return res.status === 0;
}

const migrated = run("scripts/migrate-coupons-reviews.js");
const seeded = run("scripts/seed-demo-coupons.js");

line("");
if (migrated && seeded) {
  line("✅ آماده است. اجرا کنید:");
  line("");
  line("   npm run dev");
  line("");
  line("   سپس در مرورگر:  http://localhost:3000");
} else {
  line("⚠ بخشی از آماده‌سازی کامل نشد (جزئیات بالا).");
  line("  اگر دیتابیس تازه است، این را اجرا کنید و دوباره تلاش کنید:");
  line("     npm run db:reset");
}
