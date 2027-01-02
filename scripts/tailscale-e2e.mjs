/**
 * Tailscale Funnel 集成自检：用假 tailscale.cmd 走完整 IPC / UI 流程。
 * 运行：EXE="..." node scripts/tailscale-e2e.mjs
 */
import { _electron as electron } from 'playwright-core';
import { resolve } from 'node:path';

const EXE = process.env.EXE || 'node_modules/electron/dist/electron.exe';
const ARGS = process.env.EXE ? [] : ['.'];
const fake = resolve('.workbuddy/tmp/tsfake/tailscale.cmd');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const app = await electron.launch({
  executablePath: EXE,
  args: ARGS,
  cwd: process.cwd(),
  env: { ...process.env, TAILSCALE_BIN: fake },
});
const page = await app.firstWindow({ timeout: 30_000 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});

await page.waitForSelector('.home-cta__main');
await page.getByRole('button', { name: /设置/ }).first().click();
await page.waitForSelector('.settings-screen');
const other = page.getByRole('button', { name: /其他/ }).first();
if (await other.isVisible().catch(() => false)) await other.click();
await sleep(400);

const initial = await page.evaluate(() => window.desktop.getState());
console.log('安装检测', initial.tailscaleInstalled, '通道', initial.tunnelProvider);

await page.getByRole('tab', { name: 'Tailscale' }).click();
await sleep(500);
const switched = await page.evaluate(() => window.desktop.getState());
console.log('切换后通道', switched.tunnelProvider);

await page.getByRole('button', { name: /开启 Funnel/ }).click();
let started = null;
for (let i = 0; i < 15; i += 1) {
  await sleep(1000);
  started = await page.evaluate(() => window.desktop.getState());
  if (started.tunnelUrl || (!started.tunnelBusy && started.error)) break;
}
console.log('Funnel 地址', started?.tunnelUrl, 'DNS', started?.tailscaleDns, '错误', started?.error);
await page.screenshot({ path: 'docs/screenshots/64-tailscale-funnel.png' });

await page.locator('.desktop-copy').getByRole('button', { name: '关闭' }).click();
await sleep(800);
const stopped = await page.evaluate(() => window.desktop.getState());
console.log('关闭后地址', stopped.tunnelUrl);

// 测试结束恢复默认通道，避免影响本机后续使用
await page.evaluate(() => window.desktop.setTunnelProvider('cloudflare'));
await sleep(300);

await app.close();
if (errors.length) {
  console.error(errors);
  process.exit(1);
}
if (started.tunnelUrl !== 'https://demo.tailnet.ts.net') {
  console.error('地址解析不符合预期');
  process.exit(1);
}
if (stopped.tunnelUrl !== null) {
  console.error('关闭后仍保留地址');
  process.exit(1);
}
console.log('Tailscale Funnel 集成自检通过');