import test from "node:test";
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {access, mkdtemp, readdir, readFile, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname, join} from "node:path";
import {promisify} from "node:util";
import {fileURLToPath} from "node:url";
import {relativeImports} from "../scripts/module-graph.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const run = promisify(execFile);

test("relative imports, re-exports, dynamic imports and workers are found", () => {
  const source = 'import a from "./a.js";\nimport "./side.js";\nexport {b} from "../b.js";\n' +
    'const c = await import("./c.js");\nnew Worker(new URL("./w.js", import.meta.url));\nimport x from "pkg";\n' +
    '// import {old} from "./old.js";\n/* import "./gone.js"; */';
  assert.deepEqual(relativeImports(source).sort(), ["../b.js", "./a.js", "./c.js", "./side.js", "./w.js"]);
});

test("every relative import in the built site resolves to a published file", async () => {
  const folder = await mkdtemp(join(tmpdir(), "kotoba-build-"));
  try {
    const out = join(folder, "dist");
    await run(process.execPath, [join(root, "scripts/build.mjs"), "--out", out]);
    const [hash] = await readdir(join(out, "assets"));
    const assets = join(out, "assets", hash);
    const files = (await readdir(assets, {recursive: true})).filter(name => name.endsWith(".js"));
    assert.ok(files.includes("app.js") && files.includes("history-worker.js") && files.includes("locales/ja.js"));
    for (const name of files) {
      for (const specifier of relativeImports(await readFile(join(assets, name), "utf8"))) {
        await access(join(assets, dirname(name), specifier)).catch(() => assert.fail(name + " imports missing " + specifier));
      }
    }
    for (const page of ["index.html", "ja/index.html", "zh-hant/index.html"]) {
      const html = await readFile(join(out, page), "utf8");
      for (const [, path] of html.matchAll(/(?:src|href)="(\.{1,2}\/[^"#?]*)"/g)) {
        if (path.endsWith("/")) continue;
        await access(join(out, dirname(page), path)).catch(() => assert.fail(page + " links to missing " + path));
      }
    }
  } finally {
    await rm(folder, {recursive: true, force: true});
  }
});

test("the build refuses an output folder that holds other files, even another Pages site", async () => {
  const folder = await mkdtemp(join(tmpdir(), "kotoba-guard-"));
  try {
    await writeFile(join(folder, "keep.txt"), "mine");
    await writeFile(join(folder, ".nojekyll"), "");
    await assert.rejects(run(process.execPath, [join(root, "scripts/build.mjs"), "--out", folder]), /--out must be/);
    assert.equal(await readFile(join(folder, "keep.txt"), "utf8"), "mine");
    // A missing parent folder is created.
    await run(process.execPath, [join(root, "scripts/build.mjs"), "--out", join(folder, "new/nested/dist")]);
    await access(join(folder, "new/nested/dist/.kotoba-build"));
  } finally {
    await rm(folder, {recursive: true, force: true});
  }
});
