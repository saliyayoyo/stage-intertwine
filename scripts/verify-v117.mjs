/**
 * 离线单文件版（舞台交织.html，file:// 直开）走查：V1.17.0 中立解牌 2 张 + 四色通用扩充 16 张（共 18 张新卡）。
 * 用法：先执行 npm run build:single，再执行 node scripts/verify-v117.mjs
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

  const homeText = await page.locator('body').innerText();
  assert('首页显示版本号 V1.18.0', homeText.includes('V1.18.0'));
  assert('首页显示 165 张卡池口径', homeText.includes('165'));

  await page.locator('.menu-tile--cinema').first().click();
  await page.waitForTimeout(350);
  await page.locator('.cinema-section-tab').filter({ hasText: '卡池图鉴' }).first().click();
  await page.waitForTimeout(450);

  const duelCount = await page.locator('.collection-item:not(.collection-item--ensemble)').count();
  assert('共演图鉴全量渲染 165 张卡', duelCount === 165, `count=${duelCount}`);

  const NEW_IDS = [
    'neutral_retire_order', 'neutral_temp_exit',
    'red_counter_stage', 'red_baton_touch', 'red_counter_bloom', 'red_maestro_rio',
    'yellow_flash_star', 'yellow_temp_troupe', 'yellow_overlimit_rei', 'yellow_overdrive_queen',
    'blue_spell_pulse', 'blue_spell_singer', 'blue_resonance_studio', 'blue_arcane_burst',
    'purple_backstage_offer', 'purple_stage_burial', 'purple_archivist_mei', 'purple_revive_encore',
  ];
  for (const id of NEW_IDS) {
    const cnt = await page.locator(`button[data-card-id="${id}"]`).count();
    assert(`图鉴中存在新卡 ${id}`, cnt >= 1, `count=${cnt}`);
  }

  const search = page.locator('input[placeholder*="搜索卡名"]').first();
  await search.fill('伴舞替身');
  await page.waitForTimeout(200);
  const hitBtns = page.locator('.collection-item:not(.collection-item--ensemble) button[data-card-id]');
  const hitCnt = await hitBtns.count();
  const hitIds = [];
  for (let i = 0; i < hitCnt; i += 1) hitIds.push(await hitBtns.nth(i).getAttribute('data-card-id'));
  assert(
    '「伴舞替身」无独立构筑卡（检索命中仅为召唤它的临时班底/超频主唱）',
    hitCnt >= 1 && hitIds.every((id) => id === 'yellow_temp_troupe' || id === 'yellow_overdrive_queen'),
    JSON.stringify(hitIds),
  );
  await search.fill('');
  await page.waitForTimeout(150);

  async function checkCard(id, terms, snippet, tourSnippet, shot) {
    const btn = page.locator(`button[data-card-id="${id}"]`).first();
    await btn.scrollIntoViewIfNeeded();
    await btn.click();
    await page.waitForTimeout(300);
    const modal = page.locator('.card-detail-backdrop').first();
    const glossary = await modal.locator('.card-detail__glossary').innerText().catch(() => '');
    assert(`${id} 词条解释包含 [${terms.join(' / ')}]`, terms.every((t) => glossary.includes(t)), glossary.slice(0, 80));
    const mt = await modal.innerText();
    assert(`${id} 卡面正文包含「${snippet}」`, mt.includes(snippet));
    const box = await modal.locator('.card').first().boundingBox();
    const ratio = box ? box.width / box.height : 0;
    assert(`${id} 卡框比例 720:1050`, Math.abs(ratio - 720 / 1050) < 0.03, ratio.toFixed(3));

    await modal.locator('button').filter({ hasText: '翻到巡演面' }).first().click();
    await page.waitForTimeout(250);
    const tourText = await modal.innerText();
    assert(`${id} 巡演面文本正确（含「${tourSnippet}」）`, tourText.includes(tourSnippet));
    if (shot) await page.screenshot({ path: `docs/screenshots/${shot}`, fullPage: false });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(160);
  }

  await checkCard('neutral_retire_order', ['谢幕'], '从游戏中除外', '1800 点声势伤害', 'v117-retire-order-detail.png');
  await checkCard('neutral_temp_exit', [], '弹回持有者的手牌', '抽 1 张牌', null);
  await checkCard('red_maestro_rio', ['发动'], '喝彩指示物合计不少于 4', '回复 600 点气场', null);
  await checkCard('yellow_flash_star', ['速演'], '1700', '速演', 'v117-flash-star-detail.png');
  await checkCard('blue_arcane_burst', [], '400 × 你本回合使用过的即兴法术数量', '1700 点声势伤害', 'v117-arcane-burst-detail.png');
  await checkCard('purple_revive_encore', [], '特殊登场', '后台选择 1 张角色卡', null);

  await page.locator('.collection-face-toggle button').filter({ hasText: '巡演面' }).first().click();
  await page.waitForTimeout(350);
  assert('巡演面图鉴全量 165 张', (await page.locator('.collection-item:not(.collection-item--ensemble)').count()) === 165);

  // 构筑页走查：从首页进构筑，搜索新卡能看到
  await page.goto(fileUrl, { waitUntil: 'load' });
  await page.waitForTimeout(500);
  await page.locator('button.home-cta__sub').click();
  await page.waitForTimeout(600);
  const bText1 = await page.locator('body').innerText();
  assert('构筑入口页正常打开', bText1.length > 50);
  // 找构筑池内或页面上的搜索框
  const bSearch = page.locator('input[placeholder*="搜索"]').first();
  if (await bSearch.count()) {
    // 若有颜色角色选择二级入口，先进入一位英雄构筑
    const enterBuilder = page.locator('button').filter({ hasText: /构筑|进入|和泉渚|编辑/ }).first();
    await enterBuilder.click().catch(() => {});
    await page.waitForTimeout(500);
    const bSearch2 = page.locator('input[placeholder*="搜索"]:visible').first();
    if (await bSearch2.count()) {
      await bSearch2.fill('清台指令');
      await page.waitForTimeout(300);
      assert('构筑页卡池检索「清台指令」可见', (await page.locator('body').innerText()).includes('清台指令'));
      await bSearch2.fill('返场安可');
      await page.waitForTimeout(300);
      assert('构筑页卡池检索「返场安可」可见', (await page.locator('body').innerText()).includes('返场安可'));
    }
  }

  // 五色卡色实测：卡框阵营色与类型栏底色在五张不同颜色卡上必须各不相同
  await page.goto(fileUrl, { waitUntil: 'load' });
  await page.waitForTimeout(550);
  await page.locator('.menu-tile--cinema').first().click();
  await page.waitForTimeout(350);
  await page.locator('.cinema-section-tab').filter({ hasText: '卡池图鉴' }).first().click();
  await page.waitForTimeout(450);
  const sampleCards = [
    ['桃', 'red_sweet_singer'],
    ['橙', 'yellow_dancer_aoi'],
    ['苍', 'blue_harmony_cheng'],
    ['堇', 'purple_weird_actor_sho'],
    ['白', 'white_trainee_rin'],
  ];
  const borders = [];
  const typebars = [];
  for (const [label, cid] of sampleCards) {
    const cardEl = page.locator(`button[data-card-id="${cid}"] .card`).first();
    await cardEl.scrollIntoViewIfNeeded();
    const colors = await cardEl.evaluate((el) => {
      const tb = el.querySelector('.card__typebar');
      const r = el.getBoundingClientRect();
      return {
        border: getComputedStyle(el).borderTopColor,
        typebar: tb ? getComputedStyle(tb).backgroundColor : '',
        ratio: r.width / r.height,
      };
    });
    console.log(`  五色实测 ${label} (${cid}): 卡框=${colors.border} 类型栏=${colors.typebar} 比例=${colors.ratio.toFixed(3)}`);
    borders.push(colors.border);
    typebars.push(colors.typebar);
  }
  assert('五色卡框外圈颜色互不相同（阵营色已恢复）', new Set(borders).size === 5, JSON.stringify(borders));
  assert('五色类型栏底色互不相同（阵营色已恢复）', new Set(typebars).size === 5, JSON.stringify(typebars));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(200);
  await page.screenshot({ path: 'docs/screenshots/v1171-faction-colors.png', fullPage: false });

  // 手机端 390×844 检查
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(fileUrl, { waitUntil: 'load' });
  await page.waitForTimeout(600);
  const mobOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert('手机端 390×844 首页无横向溢出', !mobOverflow);
  await page.screenshot({ path: 'docs/screenshots/v117-mobile-home.png', fullPage: false });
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
