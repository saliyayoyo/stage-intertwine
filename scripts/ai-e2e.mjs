/**
 * AI 练习 E2E：共演人机 + 21 点人机，验证模式入口、AI 自动行动与调度详情。
 * 前置：node server/dist/index.mjs --dist dist --port 8787
 */

import { chromium } from 'playwright-core';

const BASE = process.env.BASE ?? 'http://127.0.0.1:8787';
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ executablePath: EDGE, headless: true });
const errors = [];

async function newPage() {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`[console] ${m.text()}`);
  });
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /开始游戏/ }).click();
  await page.waitForSelector('.modes-grid');
  return { ctx, page };
}

// ── 共演人机 ──────────────────────────────────────────────
{
  const { ctx, page } = await newPage();
  await page.getByRole('button', { name: /进入共演大厅/ }).click();
  await page.waitForSelector('.play-modes');
  await page.getByRole('tab', { name: /人机练习/ }).click();
  await page.getByRole('button', { name: /开始人机练习/ }).click();
  await page.waitForSelector('.game-root', { timeout: 10_000 });

  // 调度：人类点开并保留；AI 由脚本自动完成
  for (let i = 0; i < 6; i += 1) {
    const reveal = page.getByRole('button', { name: /查看手牌并调度/ });
    if (await reveal.isVisible().catch(() => false)) {
      await reveal.click();
      await sleep(200);
      // 顺手验证调度阶段的详情：右键第一张手牌
      const card = page.locator('.mulligan-card').first();
      if (await card.isVisible().catch(() => false)) {
        await card.click({ button: 'right' });
        await sleep(300);
        const detail = await page.locator('.card-detail-modal, .modal').filter({ hasText: '调度' }).count();
        console.log('调度详情弹窗', detail);
        const close = page.getByRole('button', { name: /关闭|✕/ }).last();
        if (await close.isVisible().catch(() => false)) await close.click();
      }
      const keep = page.getByRole('button', { name: /保留全部手牌/ });
      if (await keep.isVisible().catch(() => false)) await keep.click();
    }
    await sleep(500);
    if ((await page.locator('.mulligan-stage').count()) === 0) break;
  }
  await page.waitForFunction(() => !document.querySelector('.mulligan-stage'), null, { timeout: 15_000 });
  console.log('共演：进入对局');

  let sawAi = false;
  for (let i = 0; i < 6; i += 1) {
    if ((await page.locator('.ai-thinking').count()) > 0) sawAi = true;
    const end = page.locator('.end-turn-btn').first();
    const cls = await end.getAttribute('class');
    if (cls && !cls.includes('is-disabled')) {
      await end.click();
      const confirm = page.getByRole('button', { name: '结束回合 →' });
      if (await confirm.isVisible().catch(() => false)) await confirm.click();
    }
    await sleep(1400);
  }
  console.log('共演：AI 提示出现', sawAi);
  await page.screenshot({ path: 'docs/screenshots/62-ai-duel.png' });
  await ctx.close();
}

// ── 21 点人机 ─────────────────────────────────────────────
{
  const { ctx, page } = await newPage();
  await page.getByRole('button', { name: /进入休息室/ }).click();
  await page.getByRole('button', { name: /入座/ }).click();
  await page.waitForSelector('.bj-setup-screen');
  await page.getByRole('tab', { name: /人机练习/ }).click();
  await page.getByRole('button', { name: /开始人机练习/ }).click();
  await page.waitForSelector('.bj-screen', { timeout: 10_000 });
  await page.getByRole('button', { name: /发牌 · 开始第 1 局/ }).click();
  await sleep(2200);
  const stand = page.getByRole('button', { name: '停牌' });
  if (await stand.isVisible().catch(() => false)) {
    await stand.click();
    await sleep(1200);
  }
  console.log('21 点：AI 自动行动后仍在牌桌', (await page.locator('.bj-screen').count()) > 0);
  await page.screenshot({ path: 'docs/screenshots/63-ai-blackjack.png' });
  await ctx.close();
}

await browser.close();
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('\nAI 练习 E2E 通过');