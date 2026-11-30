// 把 FineBI 页面快照（finebi_snap.js 存的 build/finebi/*.html）按 1920×1080 截成图，给步骤镜 4-7、4-8 当画面。
// 截 1.5 倍像素（2880×1620）：镜头推近步骤栏时也清楚，八个浏览器同时录也不太占内存。
// 用法（仓库根目录）：node video/tools/shot_html.mjs video/build/finebi video/build/img [price-1 tag-3 …]
// 不给名字就截目录里全部快照，输出 img/fb-<名字>.jpg。
import { chromium, launchOptions } from "./browser.mjs";
import { pathToFileURL } from "node:url";
import { resolve, join, basename } from "node:path";
import { readdirSync } from "node:fs";

const [, , dir, outDir, ...names] = process.argv;
const files = names.length ? names.map((n) => `${n}.html`) : readdirSync(dir).filter((f) => f.endsWith(".html"));
const browser = await chromium.launch(launchOptions());
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1.5 });
for (const f of files) {
  await page.goto(pathToFileURL(resolve(dir, f)).href);
  await page.waitForTimeout(800);  // 等滚动位置还原、图片解码
  const out = join(outDir, `fb-${basename(f, ".html")}.jpg`);
  await page.screenshot({ path: out, type: "jpeg", quality: 92 });
  console.log(out);
}
await browser.close();
