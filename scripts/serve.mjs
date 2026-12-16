import http from "node:http";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {resolve, extname, sep} from "node:path";
import {bunproBase} from "../site/bunpro-fetch.js";
import {localeFromPath, localizeHtml} from "../site/i18n.js";

const root = fileURLToPath(new URL("../site/", import.meta.url));
const mime = {".html":"text/html", ".js":"application/javascript", ".css":"text/css", ".svg":"image/svg+xml", ".png":"image/png", ".csv":"text/csv", ".json":"application/json"};
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    const port = server.address().port;
    const allowedHosts = ["127.0.0.1:" + port, "localhost:" + port];
    const local = req.method === "GET" && allowedHosts.includes(req.headers.host) &&
      ["same-origin", "none", undefined].includes(req.headers["sec-fetch-site"]);
    // Localhost-only Bunpro relay for "Your Bunpro map": the key goes browser → 127.0.0.1 → Bunpro.
    // Nothing is logged or stored, and only the two read-only routes the import uses are forwarded.
    const relay = url.pathname.match(/^\/bunpro\/(srs_level_overview|srs_level_details)$/);
    if (relay) {
      if (!local || !req.headers.authorization) { res.writeHead(403).end(); return; }
      const upstream = await fetch(new URL(relay[1] + url.search, bunproBase), {
        method:"GET", redirect:"error", signal:AbortSignal.timeout(15000),
        headers:{Accept:"application/json", Authorization:req.headers.authorization},
      }).catch(() => null);
      if (!upstream) { res.writeHead(502).end(); return; }
      const headers = {"content-type":"application/json; charset=utf-8", "cache-control":"no-store",
        "cross-origin-resource-policy":"same-origin", "x-content-type-options":"nosniff"};
      if (upstream.headers.get("retry-after")) headers["retry-after"] = upstream.headers.get("retry-after");
      res.writeHead(upstream.status, headers);
      res.end(Buffer.from(await upstream.arrayBuffer())); return;
    }
    if (url.pathname === "/local/bunpro.json") {
      if (!local) { res.writeHead(403).end(); return; }
      const bytes = await readFile(new URL("../.private/bunpro-atlas.json", import.meta.url));
      res.writeHead(200, {"content-type":"application/json; charset=utf-8", "cache-control":"no-store",
        "cross-origin-resource-policy":"same-origin", "x-content-type-options":"nosniff"});
      res.end(bytes); return;
    }
    // Language folders are rendered from index.html, as the build does.
    const code = localeFromPath(url.pathname);
    if (code) {
      const html = localizeHtml(await readFile(resolve(root, "index.html"), "utf8"), code);
      res.writeHead(200, {"content-type":"text/html; charset=utf-8", "cache-control":"no-store"});
      res.end(html); return;
    }
    const path = resolve(root, "." + decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname));
    if (!path.startsWith(resolve(root) + sep)) throw new Error();
    const bytes = await readFile(path);
    res.writeHead(200, {"content-type": (mime[extname(path)] ?? "application/octet-stream") + "; charset=utf-8", "cache-control":"no-store"});
    res.end(bytes);
  } catch {
    if (!res.headersSent) res.writeHead(404).end("File not found");
  }
});
server.listen(Number(process.env.PORT ?? 4173), "127.0.0.1", () => {
  console.log("Kotoba Islands is running at http://127.0.0.1:" + server.address().port + "/");
});
