/** 自我练习回归：双人热座调度必须依次弹出两边的调度弹窗。 */
import { chromium } from 'playwright-core';

const BASE = process.env.BASE ?? 'http://127.0.0.1:8787';
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ executablePath: EDGE, headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});

await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.getByRole('button', { name: /开始游戏/ }).click();
await page.getByRole('button', { name: /进入共演大厅/ }).click();
await page.waitForSelector('.play-modes');
await page.getByRole('button', { name: /开场演出/ }).click();
await page.waitForSelector('.game-root');

let steps = 0;
for (let i = 0; i < 6; i += 1) {
  const reveal = page.getByRole('button', { name: /查看手牌并调度/ });
  if (await reveal.isVisible().catch(() => false)) {
    await reveal.click();
    await sleep(200);
    const keep = page.getByRole('button', { name: /保留全部手牌/ });
    if (await keep.isVisible().catch(() => false)) {
      await keep.click();
      steps += 1;
      console.log('完成一次调度', steps);
      await sleep(500);
    }
  } else {
    await sleep(400);
  }
  if ((await page.locator('.mulligan-stage').count()) === 0) break;
}

const stageText = await page.locator('.mulligan-stage p').textContent().catch(() => '');
console.log('调度次数', steps, '残留提示', stageText || '无');

await page.waitForFunction(() => !document.querySelector('.mulligan-stage'), null, { timeout: 10_000 });
console.log('已进入对局，回合文本', await page.locator('.topbar').first().textContent().catch(() => ''));
await browser.close();
if (steps < 2) {
  console.error('热座调度次数不足，可能仍卡在等待界面');
  process.exit(1);
}
if (errors.length) {
  console.error(errors);
  process.exit(1);
}
console.log('自我练习调度通过');