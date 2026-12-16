import {chromium} from "playwright";
import {fileURLToPath} from "node:url";

// Renders docs/Density-Map.png from the interactive study: the Start step and the
// 駅そば step side by side at waterline 1.80, so the Rail–Meals bridge shows.
// Run with `npm run docs:images` after changing the study's palette or data.
const docs = new URL("../docs/", import.meta.url);
const browser = await chromium.launch();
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
} finally {
  await browser.close();
}
