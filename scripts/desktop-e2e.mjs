/**
 * 桌面版 E2E：真实启动 Electron，验证内置联机服务开关与界面联动。
 * 运行：node scripts/desktop-e2e.mjs
 */

import { _electron as electron } from 'playwright-core';
import { mkdirSync } from 'node:fs';

mkdirSync('docs/screenshots', { recursive: true });

const ELECTRON = process.env.EXE || 'node_modules/electron/dist/electron.exe';
const ARGS = process.env.EXE ? [] : ['.'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let activePort = 8787;

async function health() {
  for (let i = 0; i < 20; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${activePort}/api/health`);
      if (res.ok) return await res.json();
    } catch {
      /* retry */
    }
    await sleep(200);
  }
  return null;
}

const app = await electron.launch({
  executablePath: ELECTRON,
  args: ARGS,
  cwd: process.cwd(),
  timeout: 60_000,
});

const errors = [];
const page = await app.firstWindow({ timeout: 30_000 });
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});

await page.waitForSelector('.home-cta__main', { timeout: 30_000 });
console.log('窗口标题', await page.title());
const initial = await page.evaluate(() => window.desktop.getState());
activePort = initial.port;
console.log('内置 cloudflared', initial.hasCloudflared);

// 进入共演大厅，确认模式内联机入口可用
await page.getByRole('button', { name: /开始游戏/ }).click();
await page.getByRole('button', { name: /进入共演大厅/ }).click();
await page.waitForSelector('.play-modes');
const onlineTab = page.getByRole('tab', { name: /联机模式/ });
console.log('开启状态 · 联机模式可点', !(await onlineTab.isDisabled()));

// 关闭联机服务
await page.evaluate(() => window.desktop.setOnline(false));
await sleep(1800);
console.log('关闭状态 · 联机模式禁用', await onlineTab.isDisabled());
const offHealth = await health();
console.log('关闭状态 · health', offHealth);

// 打开设置 → 其他，确认桌面版面板
await page.getByRole('button', { name: /返回主界面/ }).click();
await page.waitForSelector('.home-cta__main');
const settingsBtn = page.getByRole('button', { name: /设置/ }).first();
await settingsBtn.click();
await page.waitForSelector('.settings-screen');
const otherTab = page.getByRole('button', { name: /其他/ }).first();
if (await otherTab.isVisible().catch(() => false)) await otherTab.click();
await sleep(400);
console.log('设置面板', await page.getByText('桌面版 · 联机服务').count());
await page.screenshot({ path: 'docs/screenshots/61-desktop-online-switch.png' });

// 重新开启
await page.evaluate(() => window.desktop.setOnline(true));
await sleep(2000);
const onHealth = await health();
console.log('重新开启 · health', onHealth);

await app.close();

if (offHealth?.online !== false) {
  console.error('关闭后 health 仍显示在线');
  process.exit(1);
}
if (!onHealth?.ok) {
  console.error('重新开启后联机服务未就绪');
  process.exit(1);
}
if (!initial.hasCloudflared) {
  console.error('未检测到内置 cloudflared');
  process.exit(1);
}
if (errors.length > 0) {
  console.error('页面错误', errors);
  process.exit(1);
}
console.log('\n桌面版 E2E 通过');