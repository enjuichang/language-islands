import {chromium} from "playwright";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {fileURLToPath} from "node:url";

// Renders two images. Run with `npm run docs:images` after changing the palette or data.
// - docs/Density-Map.png from the interactive study: the Start step and the 駅そば step
//   side by side at waterline 1.80, so the Rail–Meals bridge shows.
// - site/og-image.png, the 1200×630 link preview: the published atlas at Fit world.
// - site/icon-192.png and site/icon-512.png for the web app manifest.
const docs = new URL("../docs/", import.meta.url);
const browser = await chromium.launch();
const server = spawn(process.execPath, [fileURLToPath(new URL("serve.mjs", import.meta.url))],
  {env: {...process.env, PORT: "0"}, stdio: ["ignore", "pipe", "inherit"]});
try {
  const page = await browser.newPage({viewport: {width: 1440, height: 900}, deviceScaleFactor: 1});
  await page.goto(new URL("Density-Study.html", docs).href);
  await page.locator("#water").evaluate(input => {input.value = "1.80"; input.dispatchEvent(new Event("input", {bubbles: true}));});
  const panels = [];
  for (const [step, caption] of [[0, "Start · 16 words · Rail and Meals apart"], [3, "＋ 駅そば · 19 words · joined by land"]]) {
    await page.click(`#phases button[data-step="${step}"]`);
    await page.waitForTimeout(150);
    panels.push({image: (await page.locator("#map").screenshot()).toString("base64"), caption});
  }
  const sheet = await browser.newPage({viewport: {width: 1640, height: 600}, deviceScaleFactor: 1});
  await sheet.setContent(`<!doctype html><meta charset="utf-8"><style>
    body{margin:0;background:#f4ebd6;font:600 22px Georgia,"Noto Serif CJK JP",serif;color:#234853}
    main{display:flex;gap:24px;padding:24px;width:max-content}
    figure{margin:0;display:grid;gap:12px}img{width:784px;display:block;border:1px solid #c9b994}
    figcaption{text-align:center}</style><main>${panels.map(p =>
      `<figure><img src="data:image/png;base64,${p.image}"><figcaption>${p.caption}</figcaption></figure>`).join("")}</main>`);
  await sheet.locator("main").screenshot({path: fileURLToPath(new URL("Density-Map.png", docs))});
  console.log("Wrote docs/Density-Map.png");

  const [line] = await once(server.stdout, "data");
  const address = /http:\/\/\S+/.exec(String(line))[0];
  const preview = await browser.newPage({viewport: {width: 1200, height: 630}, deviceScaleFactor: 1});
  // The public snapshot, with the first-visit note dismissed and the map controls hidden.
  await preview.route("**/local/bunpro.json", route => route.fulfill({status: 404}));
  await preview.addInitScript(() => localStorage.setItem("kotoba-islands/coach/v1", "seen"));
  await preview.goto(address);
  await preview.waitForFunction(() => document.querySelector("#collection").value === "bunpro" && document.querySelectorAll("#marks .place").length > 0);
  await preview.evaluate(() => {
    for (const node of document.querySelectorAll(".map-furniture,.skip,#notice,nav,.language-switch")) node.style.setProperty("display", "none", "important");
  });
  await preview.waitForTimeout(400);
  await preview.screenshot({path: fileURLToPath(new URL("../site/og-image.png", import.meta.url))});
  console.log("Wrote site/og-image.png");

  // Home-screen icons for the web app manifest, drawn from the seal on the page color.
  const seal = await (await import("node:fs/promises")).readFile(new URL("../site/seal.svg", import.meta.url), "utf8");
  for (const size of [192, 512]) {
    const icon = await browser.newPage({viewport: {width: size, height: size}, deviceScaleFactor: 1});
    await icon.setContent(`<!doctype html><style>html,body{margin:0;background:#f9f8f1}svg{display:block;width:${size}px;height:${size}px}</style>${seal}`);
    await icon.screenshot({path: fileURLToPath(new URL(`../site/icon-${size}.png`, import.meta.url))});
    await icon.close();
  }
  console.log("Wrote site/icon-192.png and site/icon-512.png");
} finally {
  server.kill();
  await browser.close();
}
