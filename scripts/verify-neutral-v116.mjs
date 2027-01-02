/**
 * 离线单文件版（舞台交织.html，file:// 直开）走查：V1.16.0「星见风物与群像」12 张新中立卡（5 场地 + 7 角色）。
 * 用法：先执行 npm run build:single，再执行 node scripts/verify-neutral-v116.mjs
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
  await page.waitForTimeout(600);

  // 1. 首页版本与卡池
  const homeText = await page.locator('body').innerText();
  assert('首页显示版本号 V1.19.0', homeText.includes('V1.19.0'));
  assert('首页含 175 张卡池口径', homeText.includes('175'));

  // 2. 进入放映馆 → 卡池图鉴
  await page.locator('.menu-tile--cinema').first().click();
  await page.waitForTimeout(350);
  await page.locator('.cinema-section-tab').filter({ hasText: '卡池图鉴' }).first().click();
  await page.waitForTimeout(450);

  const duelCount = await page.locator('.collection-item:not(.collection-item--ensemble)').count();
  assert('共演图鉴全量渲染 175 张卡', duelCount === 175, `count=${duelCount}`);

  const search = page.locator('input[placeholder*="搜索卡名"]').first();
  const NEW_IDS = [
    'neutral_rooftop_practice',
    'neutral_weekend_street',
    'neutral_old_port_depot',
    'neutral_tv_tower',
    'neutral_star_grand_theater',
    'neutral_stagehand_trainee',
    'neutral_keyboard_seiwa',
    'neutral_bassist_kure',
    'neutral_chorus_mentor',
    'neutral_composer_kanade',
    'neutral_stage_foreman',
    'neutral_star_conductor',
  ];
  for (const id of NEW_IDS) {
    const cnt = await page.locator(`button[data-card-id="${id}"]`).count();
    assert(`图鉴中存在新卡 ${id}`, cnt >= 1, `count=${cnt}`);
  }

  // 3. 逐张核对详情词条、正文、卡框比例与巡演面翻面
  async function checkCard(id, terms, snippet, shot, tourSnippet) {
    const btn = page.locator(`button[data-card-id="${id}"]`).first();
    await btn.scrollIntoViewIfNeeded();
    await btn.click();
    await page.waitForTimeout(320);
    const modal = page.locator('.card-detail-backdrop').first();
    const glossary = await modal.locator('.card-detail__glossary').innerText().catch(() => '');
    assert(`${id} 词条解释包含 [${terms.join(' / ')}]`, terms.every((t) => glossary.includes(t)), glossary.slice(0, 100));
    const mt = await modal.innerText();
    assert(`${id} 卡面正文包含「${snippet}」`, mt.includes(snippet));
    const box = await modal.locator('.card').first().boundingBox();
    const ratio = box ? box.width / box.height : 0;
    assert(`${id} 卡框比例 720:1050`, Math.abs(ratio - 720 / 1050) < 0.03, ratio.toFixed(3));

    await modal.locator('button').filter({ hasText: '翻到巡演面' }).first().click();
    await page.waitForTimeout(260);
    const tourText = await modal.innerText();
    assert(`${id} 巡演面文本正确（含「${tourSnippet}」）`, tourText.includes(tourSnippet));
    if (shot) await page.screenshot({ path: `docs/screenshots/${shot}`, fullPage: false });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(180);
  }

  await checkCard('neutral_rooftop_practice', [], '天台练习场', null, '高扬');
  await checkCard('neutral_old_port_depot', [], '双方玩家各自结算', null, '回复 500 点气场');
  await checkCard('neutral_tv_tower', [], '当前回合玩家场上所有攻击表示的角色', 'v116-tv-tower-detail.png', '对敌方造成 600 点声势伤害');
  await checkCard('neutral_star_grand_theater', ['KEY 主役'], '双方偶像各增加 500 点气场', null, '对敌方造成 1000 点声势伤害');
  await checkCard('neutral_bassist_kure', ['迷人'], '贝斯手·暮川', null, '迷人');
  await checkCard('neutral_composer_kanade', ['发动'], '编曲家·奏太', null, '速演');
  await checkCard('neutral_stage_foreman', ['交接 N', '聚光', '谢幕'], '场务主任·铁也', null, '替补');
  await checkCard('neutral_star_conductor', ['交接 N', '聚光', '发动', 'KEY 主役'], '星见指挥·朔', 'v116-star-conductor-detail.png', '舞台能力与舞台经验 +500');

  // 4. 搜索新卡角色名与场地名
  await search.fill('奏太');
  await page.waitForTimeout(200);
  assert('图鉴搜索「奏太」命中编曲家·奏太', (await page.locator('.collection-item:not(.collection-item--ensemble)').count()) === 1);
  await search.fill('');

  // 5. 巡演面图鉴总数 175
  await page.locator('.collection-face-toggle button').filter({ hasText: '巡演面' }).first().click();
  await page.waitForTimeout(350);
  const tourCount = await page.locator('.collection-item:not(.collection-item--ensemble)').count();
  assert('巡演面图鉴全量 175 张', tourCount === 175, `count=${tourCount}`);

  // 6. 手机端 390×844 无横向溢出与详情弹窗适配
  await page.locator('.collection-face-toggle button').filter({ hasText: '共演' }).first().click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const mobOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert('手机端 390×844 图鉴无横向溢出', !mobOverflow);
  await page.screenshot({ path: 'docs/screenshots/v116-mobile-codex.png', fullPage: false });

  const shuoBtn = page.locator('button[data-card-id="neutral_star_conductor"]').first();
  await shuoBtn.scrollIntoViewIfNeeded();
  await shuoBtn.click();
  await page.waitForTimeout(350);
  const mbox = await page.locator('.card-detail-modal').first().boundingBox();
  assert(
    '手机端星见指挥·朔详情弹窗不超出视口',
    !!mbox && mbox.x >= -2 && mbox.x + mbox.width <= 392,
    mbox ? `x=${mbox.x.toFixed(1)} right=${(mbox.x + mbox.width).toFixed(1)}` : 'no box',
  );
  await page.screenshot({ path: 'docs/screenshots/v116-mobile-shuo-detail.png', fullPage: false });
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
