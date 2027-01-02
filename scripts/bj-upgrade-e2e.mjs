/**
 * 21 点强化 E2E：2 轮人机局，验证共同选择轮推进、轮末强化弹窗与选择后进入下一局。
 * 前置：node server/dist/index.mjs --dist dist --port 8787
 */
import { chromium } from 'playwright-core';

const BASE = process.env.BASE ?? 'http://127.0.0.1:8787';
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ executablePath: EDGE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(`[console] ${m.text()}`);
});

try {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /开始游戏/ }).click();
  await page.getByRole('button', { name: /进入休息室/ }).click();
  await page.getByRole('button', { name: /入座/ }).click();
  await page.waitForSelector('.bj-setup-screen');
  await page.getByRole('tab', { name: /人机练习/ }).click();
  await page.locator('.bj-choice-chip').filter({ hasText: '2 轮' }).click();
  await page.getByRole('button', { name: /开始人机练习/ }).click();
  await page.waitForSelector('.bj-screen', { timeout: 10_000 });

  let picked = 0;
  let options = 0;
  for (let i = 0; i < 90; i += 1) {
    const modal = page.locator('.bj-upgrade-modal');
    if (await modal.isVisible().catch(() => false)) {
      const cards = modal.locator('.bj-upgrade-card');
      options = await cards.count();
      const owner = await modal.locator('h2').innerText();
      console.log('强化弹窗：', owner.replace(/\s+/g, ' '), '· 选项', options);
      await cards.first().click();
      picked += 1;
      await page.waitForFunction(() => !document.querySelector('.bj-upgrade-modal'), null, { timeout: 10_000 });
      await page.waitForFunction(
        () => document.querySelector('.bj-round-pill')?.textContent?.includes('3 / 4'),
        null,
        { timeout: 10_000 },
      );
      await sleep(300);
      break;
    }
    const deal = page.getByRole('button', { name: /发牌 · 开始第/ });
    if (await deal.isVisible().catch(() => false)) {
      await deal.click();
      await sleep(500);
      continue;
    }
    const stand = page.getByRole('button', { name: '停牌' });
    if (await stand.isVisible().catch(() => false)) {
      await stand.click();
      await sleep(400);
      continue;
    }
    const next = page.getByRole('button', { name: /进入强化选择|下一局 · 第/ });
    if (await next.isVisible().catch(() => false)) {
      await next.click();
      await sleep(500);
      continue;
    }
    await sleep(350);
  }

  const roundText = (await page.locator('.bj-round-pill').first().innerText()).replace(/\s+/g, ' ');
  const chips = await page.locator('.bj-upgrades em').count();
  await page.screenshot({ path: 'docs/screenshots/64-bj-upgrade.png' });
  console.log('强化选择次数', picked, '· 选项数', options, '· 当前', roundText, '· 强化标记', chips);
  if (picked === 0) throw new Error('未出现强化弹窗');
  if (options !== 3) throw new Error(`强化选项不是 3 个：${options}`);
  if (!roundText.includes('3 / 4')) throw new Error(`强化后未进入第 3 局：${roundText}`);
  if (errors.length) throw new Error(errors.join('\n'));
  console.log('\n21 点强化 E2E 通过');
} finally {
  await ctx.close();
  await browser.close();
}