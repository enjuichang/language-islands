import test from "node:test";
import assert from "node:assert/strict";
import {access, readdir, readFile} from "node:fs/promises";
import {dirname, join} from "node:path";
import {fileURLToPath} from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));

// Markdown links and images, minus fenced code. Web addresses and in-page anchors are skipped.
function targets(markdown) {
  const text = markdown.replace(/```[\s\S]*?```/g, "");
  return [...text.matchAll(/!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)].map(m => m[1])
    .filter(target => !/^[a-z][\w+.-]*:/i.test(target) && !target.startsWith("#"))
    .map(target => decodeURIComponent(target.split("#")[0]));
}

test("every relative link and image in the docs and README resolves", async () => {
  const pages = ["README.md", ...(await readdir(join(root, "docs"))).filter(n => n.endsWith(".md")).map(n => "docs/" + n)];
  const missing = [];
  for (const page of pages) {
    for (const target of targets(await readFile(join(root, page), "utf8"))) {
      await access(join(root, dirname(page), target)).catch(() => missing.push(page + " → " + target));
    }
  }
  assert.deepEqual(missing, []);
});
