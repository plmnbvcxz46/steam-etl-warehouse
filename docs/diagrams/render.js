// 把 docs/diagrams/ 下的图渲染成 PNG（2 倍清晰度），给报告和 PPT 用。
// 用法（在仓库根目录）：node docs/diagrams/render.js architecture 架构图
const path = require('path');
const { chromium } = require('playwright');

(async () => {
  const [name, out] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  await page.goto('file://' + path.join(__dirname, `${name}.html`));
  await page.evaluate(() => document.fonts.ready);
  await page.locator('#fig').screenshot({ path: path.join(__dirname, `${out || name}.png`) });
  await browser.close();
})();
