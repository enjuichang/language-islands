import {readFile} from "node:fs/promises";
import {dirname, join, normalize, relative, sep} from "node:path";

// Relative module specifiers a browser will request: static and dynamic imports,
// re-exports, and workers or other assets addressed with new URL("./x.js", import.meta.url).
const patterns=[
  /\bfrom\s*["'](\.{1,2}\/[^"']+)["']/g,
  /\bimport\s*["'](\.{1,2}\/[^"']+)["']/g,
  /\bimport\(\s*["'](\.{1,2}\/[^"']+)["']\s*\)/g,
  /new URL\(\s*["'](\.{1,2}\/[^"']+\.m?js)["']\s*,\s*import\.meta\.url\s*\)/g,
];
export function relativeImports(source) {
  const found=new Set();
  for (const pattern of patterns) for (const [,specifier] of source.matchAll(pattern)) found.add(specifier);
  return [...found];
}
// Every module reachable from the entries, as paths relative to root with forward slashes.
// A specifier that leaves root is an error, because the build could not publish it.
export async function moduleGraph(root,entries) {
  const seen=new Map(),queue=[...entries];
  while (queue.length) {
    const name=queue.shift();
    if (seen.has(name)) continue;
    const source=await readFile(join(root,name),"utf8");
    seen.set(name,source);
    for (const specifier of relativeImports(source)) {
      const target=relative(root,normalize(join(root,dirname(name),specifier))).split(sep).join("/");
      if (target.startsWith("../")) throw Error(name+" imports "+specifier+", which is outside "+root);
      queue.push(target);
    }
  }
  return [...seen.keys()].sort();
}
