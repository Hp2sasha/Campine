import { PrismaClient } from "@prisma/client";
import path from "node:path";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/**
 * این پروژه در محیط‌هایی اجرا می‌شود که ممکن است به binaries.prisma.sh دسترسی
 * نداشته باشند؛ در آن حالت کلاینت با موتور WASM + آداپتور libSQL ساخته می‌شود
 * (docs/RUN-WITHOUT-PRISMA-ENGINE.md). اگر آداپتور نصب نباشد، مسیر عادی موتور
 * بومی استفاده می‌شود.
 */

// ستون‌های DateTime در dev.db به صورت epoch-ms ذخیره شده‌اند؛ آداپتور libSQL
// رشتهٔ ISO می‌فرستد و مقایسه‌ها بی‌صدا خالی می‌شوند. اینجا به عدد تبدیل می‌کنیم.
const ISO_DATETIME =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

function coerce(value: unknown) {
  if (value instanceof Date) return value.getTime();
  if (typeof value === "string" && ISO_DATETIME.test(value)) {
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? value : ms;
  }
  return value;
}

type Stmt = { sql: string; args?: unknown };

function normalize(stmt: Stmt): Stmt {
  if (!stmt || stmt.args == null) return stmt;
  const args = Array.isArray(stmt.args)
    ? stmt.args.map(coerce)
    : Object.fromEntries(
        Object.entries(stmt.args as Record<string, unknown>).map(([k, v]) => [k, coerce(v)]),
      );
  return { ...stmt, args };
}

function resolveDbUrl() {
  const raw = process.env.DATABASE_URL ?? "file:./dev.db";
  const file = raw.replace(/^file:/, "");
  const resolved = path.isAbsolute(file)
    ? file
    : path.join(process.cwd(), "prisma", file.replace(/^\.\//, ""));
  return `file:${resolved}`;
}

/**
 * حالت offline فقط وقتی فعال می‌شود که کلاینت با اسکریپت آفلاین ساخته شده باشد
 * (فایل نشانه کنار کلاینت تولیدشده). در نصب عادی، همان کلاینت استاندارد Prisma
 * با موتور بومی خودش استفاده می‌شود.
 */
function isOfflineWasmClient() {
  // در محیط باندل‌شدهٔ Next (webpack) مسیرهای require.resolve قابلاعتماد نیستند،
  // پس با مسیرهای مطلقِ رایج چک می‌کنیم.
  const fs = require("node:fs") as typeof import("node:fs");
  const nodePath = require("node:path") as typeof import("node:path");
  const candidates = [
    nodePath.join(process.cwd(), "node_modules/.prisma/client"),
    nodePath.resolve("./node_modules/.prisma/client"),
    nodePath.resolve(__dirname, "../node_modules/.prisma/client"),
    nodePath.resolve(__dirname, "../../node_modules/.prisma/client"),
  ];
  return candidates.some((dir) => {
    try {
      return (
        fs.existsSync(nodePath.join(dir, ".offline-wasm")) ||
        fs.existsSync(nodePath.join(dir, "query_engine_bg.wasm"))
      );
    } catch {
      return false;
    }
  });
}

function createPrisma(): PrismaClient {
  if (!isOfflineWasmClient()) {
    return new PrismaClient();
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { PrismaLibSQL } = require("@prisma/adapter-libsql");
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { createClient } = require("@libsql/client");

    // پارامترهای تاریخ به epoch-ms تبدیل می‌شوند (dev.db همین شکل ذخیره شده)
    const base = createClient({ url: resolveDbUrl() });
    const client = {
      transaction: (mode: unknown) => base.transaction(mode as never),
      execute: (stmt: Stmt) => base.execute(normalize(stmt) as never),
      batch: (stmts: Stmt[], mode?: unknown) =>
        base.batch(stmts.map(normalize) as never, mode as never),
      executeMultiple: (sql: string) => base.executeMultiple(sql),
      close: () => base.close(),
      get closed() {
        return base.closed;
      },
    };

    const adapter = new PrismaLibSQL(client as never);
    // آداپتور متدهای درایور را با this درست صدا می‌زند؛ اینجا مطمئن می‌شویم
    // هر متدی که به base نیاز دارد به base وصل بماند.
    const patch = adapter as unknown as {
      client?: unknown;
      [k: string]: unknown;
    };
    if (patch.client) patch.client = client;

    return new PrismaClient({ adapter } as never);
  } catch (e) {
    console.error("[db] offline adapter failed, falling back to native client:", (e as Error).message);
    return new PrismaClient();
  }
}

export const db = globalForPrisma.prisma ?? createPrisma();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
