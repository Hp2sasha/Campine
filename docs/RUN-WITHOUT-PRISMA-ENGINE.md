# اجرای پروژه بدون موتور بومی Prisma

اگر `binaries.prisma.sh` در دسترس نباشد (مثلاً در محیط‌های sandbox، CI محدود یا شبکهٔ داخلی)،
`npm install` روی مرحلهٔ `prisma generate` شکست می‌خورد و هیچ صفحه‌ای بالا نمی‌آید، چون
`@prisma/client` بدون فایل تولیدشده نمی‌تواند ساخته شود.

راه‌حل: کلاینت را **بدون موتور بومی** تولید می‌کنیم و موتور پرس‌وجو را با **نسخهٔ WebAssembly**
که داخل بستهٔ `@prisma/client` هست + **driver adapter** موجود در `@prisma/adapter-libsql`
جایگزین می‌کنیم. هیچ فایلی خارج از npm لازم نیست.

## ۱) نصب وابستگی‌ها (بدون اجرای اسکریپت postinstall)

```bash
npm install --ignore-scripts
npm install --no-save @prisma/internals@5.22.0 @prisma/adapter-libsql@5.22.0 @libsql/client
```

## ۲) فعال کردن preview feature

در `prisma/schema.prisma`:

```prisma
generator client {
  provider        = "prisma-client-js"
  previewFeatures = ["driverAdapters"]
}
```

## ۳) تولید کلاینت بدون دانلود موتور

فایل `scripts/generate-client-offline.js` را بسازید (همان کاری که `prisma generate` می‌کند،
ولی `skipDownload` و `noEngine`):

```js
const path = require("node:path");
const fs = require("node:fs");
const internals = require("@prisma/internals");
const { GeneratorProcess } = require("@prisma/generator-helper");

const root = process.cwd();
const schemaPath = path.join(root, "prisma/schema.prisma");
const clientVersion = require("@prisma/client/package.json").version;
const enginesVersion = require("@prisma/engines-version/package.json").version;

(async () => {
  const dmmf = await internals.getDMMF({ datamodelPath: schemaPath });
  const datamodel = fs.readFileSync(schemaPath, "utf8");
  const config = await internals.getConfig({ datamodel, ignoreEnvVarErrors: true });
  const gen = config.generators.find((g) => g.name === "client");
  gen.output = { value: path.join(root, "node_modules/.prisma/client"), fromEnvVar: null };

  const gp = new GeneratorProcess(
    path.join(root, "node_modules/@prisma/client/generator-build/index.js"),
    { isNode: true },
  );
  await gp.init();
  await gp.generate({
    generator: gen,
    otherGenerators: [],
    schemaPath,
    dmmf,
    datasources: config.datasources,
    datamodel,
    version: enginesVersion,
    dataProxy: false,
    clientVersion,
    // مسیر خالی کافی است؛ فایل موتور کپی نمی‌شود
    binaryPaths: { libqueryEngine: { "debian-openssl-3.0.x": path.join(root, "node_modules/.prisma/client/libquery_engine.so.node") } },
    generatorNames: [],
    uniqueNames: [],
    noEngine: false,
    postinstall: false,
    typedSql: [],
  });
  await gp.stop();
})();
```

```bash
node scripts/generate-client-offline.js
```

بعد از این، `node_modules/.prisma/client/` شامل `index.js`، `index.d.ts`،
`query_engine_bg.wasm` و `query_engine_bg.js` است.

## ۴) وصل کردن موتور WASM به runtime

کلاینتی که با `driverAdapters` تولید می‌شود، `config.engineWasm = undefined` دارد و در
Node از runtime کتابخانه استفاده می‌کند. باید بلوک زیر را در انتهای
`node_modules/.prisma/client/index.js` (بعد از `defineDmmfProperty(...)`) اضافه کنید و
خط `config.engineWasm = undefined` را حذف کنید — وگرنه خطای
«The loaded wasm module was unexpectedly `undefined`» می‌گیرید.

```js
config.engineWasm = {
  getRuntime: () => require("./query_engine_bg.js"),
  getQueryEngineWasmModule: async () => {
    const fsMod = require("node:fs");
    const pathMod = require("node:path");
    const bytes = fsMod.readFileSync(pathMod.join(__dirname, "query_engine_bg.wasm"));
    return new WebAssembly.Module(bytes);
  },
};
```

> این پچ روی فایل تولیدشده است؛ با هر بار `prisma generate` پاک می‌شود.

## ۵) ساخت کلاینت با آداپتور در `src/lib/db.ts`

```ts
import { PrismaClient } from "@prisma/client";
import { PrismaLibSQL } from "@prisma/adapter-libsql";
import { createClient } from "@libsql/client";

const client = createClient({ url: "file:" + absolutePathToDb });
export const db = new PrismaClient({ adapter: new PrismaLibSQL(client) } as never);
```

## ۶) نکتهٔ مهم دربارهٔ `prisma/dev.db`

دیتابیس نمونه با موتور بومی ساخته شده و ستون‌های `DateTime` را به صورت **عدد
میلی‌ثانیه** (epoch ms) ذخیره کرده‌اند. آداپتور libSQL پارامتر تاریخ را به رشتهٔ
ISO تبدیل می‌کند و مقایسه‌هایی مثل `endDate >= now` **بی‌صدا** نتیجهٔ خالی می‌دهند
(صفحات ۲۰۰ برمی‌گردانند ولی لیست سفرها خالی است).

راه‌حل: پارامترهای ISO را قبل از رسیدن به درایور به عدد تبدیل کنید:

```ts
const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const coerce = (v: unknown) =>
  typeof v === "string" && ISO_DATETIME.test(v) ? Date.parse(v) : v;

// در wrapper کلاینتِ libsql:
execute: (stmt) => base.execute({ ...stmt, args: stmt.args.map(coerce) })
```

## ۷) اجرا

```bash
npx next dev -H 0.0.0.0 -p 3001
```

## محدودیت‌ها

- `prisma migrate` / `prisma db push` / `prisma validate` همچنان به باینری نیاز دارند و
  در این حالت کار نمی‌کنند؛ برای تغییر schema باید از یک محیط با دسترسی به
  `binaries.prisma.sh` استفاده کنید یا SQLite را دستی تغییر دهید.
- PATCH روی فایل تولیدشده (`node_modules/.prisma/client/index.js`) با هر `npm install`
  یا `prisma generate` از بین می‌رود؛ بهتر است به شکل یک اسکریپت post-generate نگه داشته شود.
- اگر محیط به `binaries.prisma.sh` دسترسی داشته باشد، روش معمول
  (`npm install && npx prisma generate`) ساده‌تر و پایدارتر است؛ این سند فقط مسیر جایگزین است.

## ۸) آداپتور libSQL و تراکنش‌ها (نکتهٔ مهم)

کلاینت درایور libSQL را **با spread نکنید**:

```ts
// ❌ متدهای داخلی (transaction) this را از دست می‌دهند
const client = { ...base, execute: (s) => base.execute(s) };
// → TypeError: this.client.transaction is not a function
```

یک آبجکت با متدهای صریح بدهید که هر متد به `base` بسته باشد
(نمونهٔ کامل در `src/lib/db.ts`). همچنین بعد از تغییر `db.ts`، سرور dev را
ری‌استارت کنید؛ کلاینت در `globalThis` کش می‌شود و hot-reload آن را عوض نمی‌کند.

## ۹) مهاجرت اسکیما بدون `prisma migrate`

برای افزودن جدول/ستون در همین وضعیت، SQL را دستی بنویسید و با یک اسکریپت
روی SQLite اجرا کنید:

```bash
node scripts/migrate-coupons-reviews.js   # npm run db:migrate:coupons
```

نمونهٔ آماده: `prisma/migrations/20260101_coupons_and_reviews/migration.sql`
(طرح ویژه، کد تخفیف، نظرسنجی سفر). اسکریپت idempotent است.
