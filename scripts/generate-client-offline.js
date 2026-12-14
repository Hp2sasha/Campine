#!/usr/bin/env node
/**
 * تولید کلاینت Prisma بدون دانلود موتور بومی (وقتی binaries.prisma.sh در دسترس نیست).
 * جزئیات: docs/RUN-WITHOUT-PRISMA-ENGINE.md
 */
const path = require("node:path");
const fs = require("node:fs");
const internals = require("@prisma/internals");
const { GeneratorProcess } = require("@prisma/generator-helper");

const root = process.cwd();
const schemaPath = path.join(root, "prisma/schema.prisma");
const clientVersion = require("@prisma/client/package.json").version;
const enginesVersion = require("@prisma/engines-version/package.json").version;
const outDir = path.join(root, "node_modules/.prisma/client");

(async () => {
  const dmmf = await internals.getDMMF({ datamodelPath: schemaPath });
  const datamodel = fs.readFileSync(schemaPath, "utf8");
  const config = await internals.getConfig({ datamodel, ignoreEnvVarErrors: true });
  const gen = config.generators.find((g) => g.name === "client");
  gen.output = { value: outDir, fromEnvVar: null };

  // فایل خالی موتور، فقط برای اینکه منتشرکنندهٔ کلاینت مسیر را پیدا کند؛ کپی نمی‌شود
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "libquery_engine.so.node"), "");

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
    binaryPaths: {
      libqueryEngine: {
        "debian-openssl-3.0.x": path.join(outDir, "libquery_engine.so.node"),
      },
    },
    generatorNames: [],
    uniqueNames: [],
    noEngine: false, // فقط برای اینکه copyEngine=true شود و آداپتور مجاز باشد
    postinstall: false,
    typedSql: [],
  });
  await gp.stop();

  // موتور WASM (sqlite) را کنار کلاینت کپی کن
  const runtimeDir = path.join(root, "node_modules/@prisma/client/runtime");
  const provider = config.datasources[0].activeProvider || "sqlite";
  fs.copyFileSync(
    path.join(runtimeDir, `query_engine_bg.${provider}.wasm`),
    path.join(outDir, "query_engine_bg.wasm"),
  );
  fs.copyFileSync(
    path.join(runtimeDir, `query_engine_bg.${provider}.js`),
    path.join(outDir, "query_engine_bg.js"),
  );

  // مسیر WASM را در runtime کتابخانه فعال کن (به جایش موتور بومی لازم نیست)
  const indexPath = path.join(outDir, "index.js");
  let src = fs.readFileSync(indexPath, "utf8");
  src = src.replace("config.engineWasm = undefined\n", "");
  if (!src.includes("query_engine_bg.wasm")) {
    const anchor = "defineDmmfProperty(exports.Prisma, config.runtimeDataModel)";
    if (!src.includes(anchor)) throw new Error("anchor not found in generated client");
    src = src.replace(
      anchor,
      `${anchor}
config.engineWasm = {
  getRuntime: () => require('./query_engine_bg.js'),
  getQueryEngineWasmModule: async () => {
    const fsMod = require('node:fs')
    const pathMod = require('node:path')
    return new WebAssembly.Module(fsMod.readFileSync(pathMod.join(__dirname, 'query_engine_bg.wasm')))
  }
}`,
    );
  }
  fs.writeFileSync(indexPath, src);
  // نشانه: db.ts با دیدن این فایل، آداپتور libSQL را فعال می‌کند
  fs.writeFileSync(path.join(outDir, ".offline-wasm"), "1\n");
  console.log("✔ client generated (wasm engine, no native binary) →", outDir);
})().catch((e) => {
  console.error("✖", e.message || e);
  process.exit(1);
});
