/**
 * 离线单文件版（舞台交织.html，file:// 直开）21 点偶像初始特长实机走查（原创版 / 同人版通用）。
 * 用法：在本版本目录先执行 npm run build:single，再执行 node scripts/verify-bj-perks.mjs
 */
import { chromium } from 'playwright-core';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const isOriginal = pkg.name === 'stage-intertwine-original';
const expectHeroCount = isOriginal ? 5 : 6;
const expectVer = isOriginal ? 'V1.15.0' : 'V1.7.0';
const foreignNames = isOriginal ? ['樱木真乃', '藤田琴音'] : ['天隙凛音', '和泉渚'];
const activeHeroFilter = isOriginal ? '月城' : '桐谷'; // 原创版测月城澪「月下低语」，同人版测桐谷遥「星之指引」
const expectPerkName = isOriginal ? '月下低语' : '星之指引';

mkdirSync('docs/screenshots', { recursive: true });
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = await chromium.launch({ executablePath: EDGE, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
const results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const assert = (name, cond, detail = '') => {
  results.push({ name, ok: !!cond });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
page.on('console', (m) => {
  if (m.type() !== 'error') return;
  const text = m.text();
  if (/WebSocket|ws:\/\/|wss:\/\//i.test(text)) return;
  errors.push(`[console] ${text}`);
});

try {
  const fileUrl = pathToFileURL(resolve('舞台交织.html')).href;
  await page.goto(fileUrl, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await sleep(600);

  assert(`首页显示版本标识 ${expectVer}`, (await page.locator('body').innerText()).includes(expectVer));

  await page.getByRole('button', { name: /开始游戏/ }).first().click();
  await sleep(250);
  await page.getByRole('button', { name: /进入休息室/ }).first().click();
  await sleep(250);
  await page.getByRole('button', { name: /入座/ }).first().click();
  await page.waitForSelector('.bj-setup-screen', { timeout: 10_000 });
  await sleep(300);

  // 1. 入座页：默认 2 个座位各显示所选偶像的特长卡
  assert('入座页为每个座位展示特长预览卡（默认 2 张）', (await page.locator('.bj-seat-perk').count()) === 2);
  const beforePerk = await page.locator('.bj-seat-perk').nth(0).getAttribute('data-perk-id');
  const firstSeatPicks = page.locator('.bj-setup-seat').nth(0).locator('.bj-hero-pick');
  const pickCount = await firstSeatPicks.count();
  assert(`座位可选偶像按钮数量为本版英雄数（${expectHeroCount}）`, pickCount === expectHeroCount, `count=${pickCount}`);
  // 点击座位 0 的另一个非激活按钮验证特长卡跟随切换
  const firstActiveIdx = await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('.bj-setup-seat')[0].querySelectorAll('.bj-hero-pick'));
    return btns.findIndex((b) => b.getAttribute('aria-pressed') === 'true');
  });
  await firstSeatPicks.nth(firstActiveIdx === 0 ? 1 : 0).click();
  await sleep(200);
  const afterPerk = await page.locator('.bj-seat-perk').nth(0).getAttribute('data-perk-id');
  assert('切换座位偶像后特长卡实时切换', beforePerk !== afterPerk, `${beforePerk} -> ${afterPerk}`);

  // 规则一览只列本版偶像
  const setupList = page.locator('[data-perk-rule-list="setup"]');
  assert(`入座页特长一览为 ${expectHeroCount} 位本版偶像`, (await setupList.locator('li').count()) === expectHeroCount);
  const setupListText = await setupList.innerText();
  assert('特长一览不含另一版专属偶像名', foreignNames.every((n) => !setupListText.includes(n)));
  await page.screenshot({ path: 'docs/screenshots/bj-perks-setup.png', fullPage: false });

  // 手机端 390×844 入座页无横向溢出
  await page.setViewportSize({ width: 390, height: 844 });
  await sleep(250);
  const mobileSetupOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert('手机端 390×844 入座页无横向溢出', !mobileSetupOverflow);
  await page.setViewportSize({ width: 1440, height: 900 });
  await sleep(200);

  // 选自我练习（无 AI 定时器干扰，手动精准推进），座位 0 选主动特长偶像
  await page.getByRole('tab', { name: /自我练习/ }).click();
  await page.locator('.bj-setup-seat').nth(0).locator('.bj-hero-pick').filter({ hasText: activeHeroFilter }).first().click();
  await sleep(200);
  assert(
    `座位 0 已选到「${expectPerkName}」所属偶像`,
    (await page.locator('.bj-seat-perk').nth(0).innerText()).includes(expectPerkName),
  );

  // 2. 进入牌桌，测试主动特长按钮 + 弹窗选择闭环（月城澪有约 8% 概率抽完直接满 21 不弹窗，最多重试 4 局消除偶发）
  let modalVerified = false;
  for (let attempt = 1; attempt <= 5 && !modalVerified; attempt += 1) {
    await page.locator('.bj-setup-start').click();
    await page.waitForSelector('.bj-screen', { timeout: 10_000 });
    await sleep(300);

    // 规则弹窗特长一览
    if (attempt === 1) {
      await page.locator('.bj-topbar button').filter({ hasText: '规则' }).first().click();
      await sleep(250);
      const modalList = page.locator('[data-perk-rule-list="modal"]');
      assert('牌桌规则弹窗展示本店全部本版特长一览', (await modalList.locator('li').count()) === expectHeroCount);
      await page.getByRole('button', { name: '明白了' }).click();
      await sleep(200);
      assert('牌桌庄家与闲家名牌都显示初始特长标签', (await page.locator('.bj-seat-perk-line').count()) === 2);
    }

    // 发牌
    await page.getByRole('button', { name: /发牌 · 开始第/ }).click();
    await sleep(350);
    // 座位 1（闲家先行动）停牌 → 轮到座位 0（玩家 0 庄家）
    const stand = page.getByRole('button', { name: '停牌' });
    if (await stand.isVisible().catch(() => false)) {
      await stand.click();
      await sleep(350);
    }

    const useBtn = page.locator('[data-action="USE_PERK"]');
    const btnVisible = await useBtn.isVisible().catch(() => false);
    if (!btnVisible) {
      throw new Error('座位 0 主动回合未显示「发动特长」按钮');
    }
    if (attempt === 1) {
      assert('主动特长在右侧显示名称与可点击的发动按钮', await useBtn.isEnabled());
      assert('座位 0 右侧特长卡显示对应特长名', (await page.locator('.bj-turn-perk').innerText()).includes(expectPerkName));
    }
    await useBtn.click();
    await sleep(400);

    const perkModal = page.locator('.bj-perk-modal');
    if (await perkModal.isVisible().catch(() => false)) {
      const cardBtns = perkModal.locator('.bj-perk-card-btn');
      const n = await cardBtns.count();
      assert(`特长弹窗展示可选牌面按钮（数量 ${n} 张）`, n >= 2);
      // 牌面图片全部加载成功（naturalWidth > 0）
      const imgsOk = await perkModal.locator('img.playing-card').evaluateAll((imgs) =>
        imgs.every((im) => im.complete && im.naturalWidth > 0),
      );
      assert('特长弹窗中的扑克牌图片全部成功加载', imgsOk);
      await page.screenshot({ path: 'docs/screenshots/bj-perks-modal.png', fullPage: false });
      // 点击选择（星之指引选第 2 张测 options[1]；月下低语点第 1 张放回牌堆底）
      await cardBtns.nth(isOriginal ? 0 : 1).click();
      await sleep(450);
      assert('提交特长选择后弹窗关闭且状态继续流转', !(await perkModal.isVisible().catch(() => false)));
      assert('牌桌日志记录初始特长的发动过程', (await page.locator('.bj-log').innerText()).includes(expectPerkName));
      modalVerified = true;
    }
  }
  assert('主动特长与选择弹窗完整闭环已验证', modalVerified);

  // 手机端牌桌无横向溢出
  await page.setViewportSize({ width: 390, height: 844 });
  await sleep(300);
  const mobileTableOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert('手机端 390×844 牌桌无横向溢出', !mobileTableOverflow);
} catch (err) {
  errors.push('SCRIPT: ' + (err instanceof Error ? err.message : String(err)));
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n合计 ${results.length - failed.length} / ${results.length} 项通过`);
if (errors.length) {
  console.log('错误：');
  for (const e of errors) console.log('  ' + e);
}
if (failed.length || errors.length) process.exit(1);
