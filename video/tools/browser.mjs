// 录制脚本共用的浏览器：Playwright 不装进项目，从这几处找，找到哪个用哪个：
// 截图技能目录（云端 Linux）→ npm 全局 → pnpm 全局。
// 本机装了 Google Chrome 就直接用它，不用另下 Playwright 自带的 Chromium。

import { existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { execSync } from "node:child_process";
import { createRequire } from "node:module";

const SKILL_DIR = join(homedir(), ".claude/skills/browser-screenshot");
const HAS_SKILL = existsSync(join(SKILL_DIR, "node_modules/playwright"));

function globalRoot(cmd) {
  try {
    return execSync(`${cmd} root -g`, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return null;
  }
}

async function loadChromium() {
  if (HAS_SKILL) return (await import(join(SKILL_DIR, "node_modules/playwright/index.mjs"))).chromium;
  for (const cmd of ["npm", "pnpm"]) {
    const root = globalRoot(cmd);
    if (root && existsSync(join(root, "playwright"))) return createRequire(join(root, "_"))("playwright").chromium;
  }
  throw new Error("找不到 Playwright：pnpm add -g playwright");
}

export const chromium = await loadChromium();

const CHROME = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((p) => existsSync(p));

// GPU 参数只在本机 Chrome 上加：走 D3D11 画画布；双显卡笔记本默认用核显，
// --force_high_performance_gpu 让它用独显（chrome://gpu 的 GL_RENDERER 能看到是哪块）
export function launchOptions() {
  if (HAS_SKILL) return { env: { ...process.env, LD_LIBRARY_PATH: join(SKILL_DIR, "vendor-lib") } };
  if (CHROME) return { executablePath: CHROME, args: ["--use-angle=d3d11", "--enable-gpu-rasterization", "--ignore-gpu-blocklist", "--force_high_performance_gpu"] };
  return {};
}
