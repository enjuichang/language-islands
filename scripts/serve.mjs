import http from "node:http";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {resolve, extname, sep} from "node:path";

const root = fileURLToPath(new URL("../site/", import.meta.url));
const mime = {".html":"text/html", ".js":"application/javascript", ".css":"text/css", ".svg":"image/svg+xml", ".csv":"text/csv", ".json":"application/json"};
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/local/bunpro.json") {
      const port = server.address().port;
      const allowedHosts = ["127.0.0.1:" + port, "localhost:" + port];
      if (req.method !== "GET" || !allowedHosts.includes(req.headers.host) ||
          req.headers["sec-fetch-site"] === "cross-site") {
        res.writeHead(403).end(); return;
      }
      const bytes = await readFile(new URL("../.private/bunpro-atlas.json", import.meta.url));
      res.writeHead(200, {"content-type":"application/json; charset=utf-8", "cache-control":"no-store",
        "cross-origin-resource-policy":"same-origin", "x-content-type-options":"nosniff"});
      res.end(bytes); return;
    }
    const path = resolve(root, "." + decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname));
    if (!path.startsWith(resolve(root) + sep)) throw new Error();
    const bytes = await readFile(path);
    res.writeHead(200, {"content-type": (mime[extname(path)] ?? "application/octet-stream") + "; charset=utf-8", "cache-control":"no-store"});
    res.end(bytes);
  } catch {
    res.writeHead(404).end("File not found");
  }
});
server.listen(Number(process.env.PORT ?? 4173), "127.0.0.1", () => {
  console.log("Kotoba Islands is running at http://127.0.0.1:" + server.address().port + "/");
});
