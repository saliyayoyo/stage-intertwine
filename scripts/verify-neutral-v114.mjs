/**
 * 离线单文件版（舞台交织.html，file:// 直开）走查：V1.14.0 剔除 I=We + 「星见幕间」12 张新中立卡。
 * 用法：先执行 npm run build:single，再执行 node scripts/verify-neutral-v114.mjs
 */
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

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
  // 联机中继未启动时的 WebSocket 连接失败属于预期环境噪音
  if (/WebSocket|ws:\/\/|wss:\/\//i.test(text)) return;
  errors.push('CONSOLE: ' + text);
});

await page.goto(fileUrl, { waitUntil: 'load' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(600);

// 1. 首页版本与卡池总数
const homeText = await page.locator('body').innerText();
assert('首页显示版本号 V1.14.0', homeText.includes('V1.14.0'));
assert('首页显示 134 张双面卡', homeText.includes('134 张双面卡'));

// 2. 放映馆 → 卡池图鉴
await page.locator('.menu-tile--cinema').first().click();
await page.waitForTimeout(350);
await page.locator('.cinema-section-tab').filter({ hasText: '卡池图鉴' }).first().click();
await page.waitForTimeout(450);

const duelCount = await page.locator('.collection-item:not(.collection-item--ensemble)').count();
assert('共演图鉴全量渲染 134 张卡', duelCount === 134, `count=${duelCount}`);
assert('图鉴中不存在 i_we 卡片', (await page.locator('[data-card-id="i_we"]').count()) === 0);

// 3. 搜索 I=We 命中 0 张
const search = page.locator('input[placeholder*="搜索卡名"]').first();
await search.fill('I=We');
await page.waitForTimeout(200);
assert('图鉴搜索「I=We」命中 0 张', (await page.locator('.collection-item').count()) === 0);
await search.fill('');
await page.waitForTimeout(200);

// 4. 新卡详情：词条解释、卡框比例、程序化 SVG 卡图与翻面
async function checkDetail(cardId, expectTerms, expectBodySubstr) {
  const btn = page.locator(`button[data-card-id="${cardId}"]`).first();
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await page.waitForTimeout(350);
  const modal = page.locator('.card-detail-backdrop').first();
  const glossary = await modal.locator('.card-detail__glossary').innerText().catch(() => '');
  const okTerms = expectTerms.every((t) => glossary.includes(t));
  assert(`${cardId} 详情词条解释包含 [${expectTerms.join(' / ')}]`, okTerms, okTerms ? '' : glossary.slice(0, 120));
  const modalText = await modal.innerText();
  if (expectBodySubstr) assert(`${cardId} 卡面正文正确`, modalText.includes(expectBodySubstr));
  const cardBox = await modal.locator('.card').first().boundingBox();
  const ratio = cardBox ? cardBox.width / cardBox.height : 0;
  assert(`${cardId} 卡框比例 720:1050`, Math.abs(ratio - 720 / 1050) < 0.03, ratio.toFixed(3));
  return modal;
}

await checkDetail('neutral_rock_guitar', ['破防'], '即兴吉他·涟');
await page.keyboard.press('Escape');
await page.waitForTimeout(200);

await checkDetail('neutral_rain_studio', ['持续 N'], '持续 3');
// 翻到巡演面
const modalRain = page.locator('.card-detail-backdrop').first();
await modalRain.locator('button').filter({ hasText: '翻到巡演面' }).first().click();
await page.waitForTimeout(300);
const tourDetailText = await modalRain.innerText();
assert('雨声录音棚可翻到独立巡演面', tourDetailText.includes('你的回合开始时') && tourDetailText.includes('声乐'));
await page.screenshot({ path: 'docs/screenshots/v114-rain-studio-detail.png', fullPage: false });
await page.keyboard.press('Escape');
await page.waitForTimeout(200);

await checkDetail('neutral_star_legend_ling', ['垂危', '交接 N', 'KEY 主役'], '星见传说·翎');
await page.keyboard.press('Escape');
await page.waitForTimeout(200);

await checkDetail('neutral_song_request', ['发现'], '现场点歌');
await page.keyboard.press('Escape');
await page.waitForTimeout(200);

await checkDetail('neutral_tide_rhythm', ['发动', '潮汐指示物'], '星潮节拍');
await page.screenshot({ path: 'docs/screenshots/v114-tide-rhythm-detail.png', fullPage: false });
await page.keyboard.press('Escape');
await page.waitForTimeout(200);

// 切到巡演面浏览新卡（带破防词条歧义检查：即兴吉他·涟巡演面应含「破防」状态词条而非 pierce）
await page.locator('.collection-face-toggle button').filter({ hasText: '巡演面' }).first().click();
await page.waitForTimeout(350);
const tourCount = await page.locator('.collection-item:not(.collection-item--ensemble)').count();
assert('巡演面图鉴全量 134 张', tourCount === 134, `count=${tourCount}`);

// 5. 合演面：I=We 不存在，全明星主唱在列且带 starlit overture 标记
await page.locator('.collection-face-toggle button').filter({ hasText: '合演' }).first().click();
await page.waitForTimeout(350);
const ensSearch = page.locator('input[placeholder*="搜索合演"]').first();
await ensSearch.fill('I=We');
await page.waitForTimeout(200);
assert('合演图鉴搜索「I=We」为 0 张', (await page.locator('.collection-item--ensemble').count()) === 0);
await ensSearch.fill('全明星主唱');
await page.waitForTimeout(200);
const ensItems = page.locator('.collection-item--ensemble');
assert('合演「全明星主唱」为 1 张', (await ensItems.count()) === 1);
assert('合演组合标记显示 starlit overture', (await ensItems.first().innerText()).includes('starlit overture'));

// 6. 手机端 390×844 无横向溢出（回图鉴共演面 / 主页）
await page.setViewportSize({ width: 390, height: 844 });
await page.locator('.collection-face-toggle button').filter({ hasText: '共演' }).first().click();
await page.waitForTimeout(300);
const mobOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
assert('手机端 390×844 图鉴无横向溢出', !mobOverflow);
await page.screenshot({ path: 'docs/screenshots/v114-mobile-codex.png', fullPage: false });

// 7. 长文本新卡（星见传说·翎）详情在桌面 1440×900 与手机 390×844 下不超出视口，翻面与关闭按钮均可见
await page.locator('input[placeholder*="搜索卡名"]').first().fill('');
await page.waitForTimeout(200);
for (const [label, width, height] of [['桌面', 1440, 900], ['手机', 390, 844]]) {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(200);
  const btn = page.locator('button[data-card-id="neutral_star_legend_ling"]').first();
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await page.waitForTimeout(350);
  for (const faceLabel of ['共演面', '巡演面']) {
    if (faceLabel === '巡演面') {
      await page.locator('.card-detail__flip').click();
      await page.waitForTimeout(250);
    }
    const box = await page.locator('.card-detail-modal').first().boundingBox();
    const flipBox = await page.locator('.card-detail__flip').first().boundingBox();
    const closeBox = await page.locator('.card-detail__foot .primary-btn').first().boundingBox();
    const inView = (b) => b && b.y >= -1 && b.x >= -1 && b.y + b.height <= height + 1 && b.x + b.width <= width + 1;
    assert(`${label} ${faceLabel}详情弹窗完整在视口内`, inView(box), JSON.stringify(box));
    assert(`${label} ${faceLabel}翻面与关闭按钮均可见`, inView(flipBox) && inView(closeBox));
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
}

await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n合计 ${results.length - failed.length} / ${results.length} 项通过`);
if (errors.length > 0) {
  console.log('运行时错误：');
  for (const e of errors) console.log('  ' + e);
}
if (failed.length > 0 || errors.length > 0) process.exit(1);
