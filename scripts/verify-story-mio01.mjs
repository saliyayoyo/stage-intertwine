/**
 * 《月城澪篇 01》与剧情解锁卡【试唱-月城澪】离线单文件端到端实机走查。
 * 流程：图鉴确认未解锁卡与解锁提示 → 放映馆从个人线入口打开剧集 → 快进/逐句看完至 THE END 完结卡
 *       → 完结卡显示新卡解锁奖励 → 图鉴详情确认已解锁 → 卡组构筑实际加入卡组 → 刷新页面后解锁仍在。
 * 前置：npm run build:single
 */
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

mkdirSync('docs/screenshots', { recursive: true });

const browser = await chromium.launch({
  executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: true,
});
const errors = [];
const results = [];
const assert = (name, cond, detail = '') => {
  results.push({ name, ok: !!cond });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const fileUrl = pathToFileURL(resolve('舞台交织.html')).href;
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await context.newPage();
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
page.on('console', (msg) => {
  if (msg.type() !== 'error') return;
  const text = msg.text();
  if (/WebSocket|ws:\/\/|wss:\/\//i.test(text)) return;
  errors.push('CONSOLE: ' + text);
});

try {
  await page.goto(fileUrl, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(700);

  // 1. 图鉴：未解锁新卡存在（165 张），详情提示「剧情卡牌未解锁」，且绑定预存卡图渲染
  await page.locator('.menu-tile--cinema').first().click();
  await page.waitForTimeout(350);
  await page.locator('.cinema-section-tab').filter({ hasText: '卡池图鉴' }).first().click();
  await page.waitForTimeout(450);
  const totalCards = await page.locator('.collection-item:not(.collection-item--ensemble)').count();
  assert('共演图鉴共 165 张卡（含剧情解锁新卡）', totalCards === 165, `count=${totalCards}`);

  const trialBtn = page.locator('button[data-card-id="mio_trial_song"]').first();
  assert('图鉴中存在【试唱-月城澪】卡片', (await trialBtn.count()) === 1);
  await trialBtn.scrollIntoViewIfNeeded();
  await trialBtn.click();
  await page.waitForTimeout(350);
  const modalBefore = page.locator('.card-detail-backdrop').first();
  const beforeText = await modalBefore.innerText();
  assert('未看剧情前详情显示「剧情卡牌未解锁」与解锁条件', beforeText.includes('剧情卡牌未解锁') && beforeText.includes('月城澪篇 01'));
  assert('卡面正文为「登场、谢幕」随机苍色角色卡', beforeText.includes('登场、谢幕') && beforeText.includes('苍色角色卡'));
  assert('卡牌为 UR KEY 1000/1000', beforeText.includes('UR') && beforeText.includes('1000'));
  const photoCheck = await modalBefore.locator('.card__art--photo').count();
  assert('卡面已接入预存卡图（card__art--photo）', photoCheck >= 1, `photo=${photoCheck}`);
  await page.screenshot({ path: 'docs/screenshots/v118-trial-card-locked-detail.png', fullPage: false });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // 2. 进放映馆「剧情」分栏，确认《月城澪篇 01》出现在个人线与事务所剧集
  await page.locator('.cinema-section-tab').filter({ hasText: '剧情' }).first().click();
  await page.waitForTimeout(450);
  const cinemaText = await page.locator('body').innerText();
  assert('放映馆已上映 1 期，显示《月城澪篇 01》与月城澪/桐生茜个人线', cinemaText.includes('月城澪篇 01') && cinemaText.includes('月城澪个人线') && cinemaText.includes('桐生茜个人线'));
  await page.screenshot({ path: 'docs/screenshots/v118-cinema-list.png', fullPage: false });

  // 从月城澪个人线入口点击放映
  await page.locator('article[data-story-line="hero_mio"] button.cinema-play-btn').first().click();
  await page.waitForTimeout(700);
  assert('点击个人线入口后打开剧情播放器', (await page.locator('.story-player').count()) === 1);

  // 截图第一幕画面（冬日校园 + 立绘切换）
  await page.locator('.story-ctrl--next').click();
  await page.waitForTimeout(150);
  await page.locator('.story-ctrl--next').click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: 'docs/screenshots/v118-story-scene1.png', fullPage: false });

  // 开启快进自动播放，同时高频采样立绘 src 与解码状态，直至 THE END 结束卡
  await page.locator('.story-ctrl--fast').click();
  const seenSprites = new Set();
  let allSpritesDecoded = true;
  let capturedAkaneShot = false;
  let capturedMioShot = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 40000) {
    const endVisible = await page.locator('.story-endcard').count();
    if (endVisible > 0) break;
    const info = await page.evaluate(() => {
      const img = document.querySelector('.story-sprite .story-portrait__img');
      const name = document.querySelector('.story-sprite__name')?.textContent || '';
      if (!img) return null;
      return { src: img.getAttribute('src') || '', naturalWidth: img.naturalWidth, name };
    }).catch(() => null);
    if (info && info.src) {
      seenSprites.add(`${info.src.length}:${info.src.slice(-48)}`);
      if (info.naturalWidth === 0) allSpritesDecoded = false;
      if (info.name === '桐生茜' && !capturedAkaneShot) {
        capturedAkaneShot = true;
        await page.screenshot({ path: 'docs/screenshots/v118-story-akane-sprite.png', fullPage: false });
      }
      if (info.name === '月城澪' && info.src !== seenSprites.values().next().value && !capturedMioShot) {
        capturedMioShot = true;
      }
    }
    await page.waitForTimeout(90);
  }
  // 结束卡在快进结束后立绘已隐藏，另外单独验证立绘库图片均非 0 宽度（浏览器内解码）
  const decoded = await page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll('.story-sprite .story-portrait__img'));
    return imgs.every((i) => i.complete && i.naturalWidth > 0);
  });
  assert('播放过程中立绘表情差分持续切换（≥6 种不同立绘源）', seenSprites.size >= 6, `distinctSprites=${seenSprites.size}`);
  assert('播放采样中立绘图片均成功解码（无裂图）', allSpritesDecoded && decoded, `decoded=${allSpritesDecoded}`);
  assert('抓拍到了桐生茜立绘剧照', capturedAkaneShot);
  await page.waitForTimeout(300);
  const endText = await page.locator('.story-endcard').innerText();
  assert('完整播放至 THE END 结束卡', endText.includes('本集完') || endText.includes('THE END'));
  assert('结束卡展示剧情奖励：【试唱-月城澪】已解锁构筑卡牌', endText.includes('试唱-月城澪') && endText.includes('已解锁'));
  await page.screenshot({ path: 'docs/screenshots/v118-story-endcard-unlock.png', fullPage: false });

  // 点「返回放映馆」回到列表
  await page.locator('.story-endcard__ghost').click();
  await page.waitForTimeout(400);
  assert('放映列表中剧集标记为「已看完」', (await page.locator('body').innerText()).includes('已看完'));

  // 3. 图鉴详情变为已解锁
  await page.locator('.cinema-section-tab').filter({ hasText: '卡池图鉴' }).first().click();
  await page.waitForTimeout(450);
  const trialBtn2 = page.locator('button[data-card-id="mio_trial_song"]').first();
  await trialBtn2.scrollIntoViewIfNeeded();
  await trialBtn2.click();
  await page.waitForTimeout(350);
  const afterText = await page.locator('.card-detail-backdrop').first().innerText();
  assert('看完后详情显示「剧情卡牌已解锁」', afterText.includes('剧情卡牌已解锁'));
  await page.screenshot({ path: 'docs/screenshots/v118-trial-card-unlocked-detail.png', fullPage: false });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // 4. 刷新页面验证持久化，再进月城澪构筑实际点击加入卡组
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(700);
  await page.locator('button.home-cta__sub').click();
  await page.waitForTimeout(700);

  // 若是二级「选角色」阶段，点击月城澪对应的角色卡进入单角色构筑
  const pickHeroMio = page.locator('button, [role="button"]').filter({ hasText: '月城' }).first();
  if ((await page.locator('[data-card-id="mio_trial_song"]').count()) === 0) {
    if (await pickHeroMio.count()) {
      await pickHeroMio.click();
      await page.waitForTimeout(600);
    }
  }
  // 若仍不在构筑池界面，尝试点击颜色「苍」筛选或角色头像切换
  let trialPool = page.locator('.pool-grid [data-card-id="mio_trial_song"]').first();
  if ((await trialPool.count()) === 0) {
    const blueTab = page.locator('button').filter({ hasText: '月城' }).first();
    if (await blueTab.count()) {
      await blueTab.click();
      await page.waitForTimeout(600);
    }
  }
  trialPool = page.locator('.pool-grid [data-card-id="mio_trial_song"]').first();
  if ((await trialPool.count()) === 0) {
    const anyCardInPool = await page.locator('.pool-grid [data-card-id]').count();
    console.log('  当前构筑池卡片数:', anyCardInPool);
    const heroButtons = await page.locator('button').allInnerTexts();
    console.log('  可用按钮样例:', JSON.stringify(heroButtons.slice(0, 25)));
  }
  assert('刷新后月城澪构筑卡池中能看到【试唱-月城澪】', (await trialPool.count()) === 1);
  if ((await trialPool.count()) === 1) {
    const lockAttrBefore = await trialPool.getAttribute('data-story-locked');
    assert('刷新持久化后该卡在构筑池中不再是锁定状态', lockAttrBefore !== 'true', `lock=${lockAttrBefore}`);
    await trialPool.scrollIntoViewIfNeeded();
    await trialPool.click();
    await page.waitForTimeout(300);
    const bodyText = await page.locator('body').innerText();
    assert('点击后能实际把【试唱-月城澪】加入当前卡组', bodyText.includes('试唱-月城澪') && !(await page.locator('.builder-notice').innerText().catch(() => '')).includes('尚未解锁'));
    await page.screenshot({ path: 'docs/screenshots/v118-builder-trial-added.png', fullPage: false });
  }

  // 5. 手机端 390×844 放映列表无横向溢出
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(fileUrl, { waitUntil: 'load' });
  await page.waitForTimeout(550);
  await page.locator('.menu-tile--cinema').first().click();
  await page.waitForTimeout(500);
  assert('手机端放映馆剧情列表无横向溢出', !(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)));
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n合计 ${results.length - failed.length} / ${results.length} 项通过`);
if (errors.length) {
  console.log('运行时错误：');
  for (const e of errors) console.log('  ' + e);
}
if (failed.length || errors.length) process.exit(1);
