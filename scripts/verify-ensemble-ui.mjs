// 验证合演模式卡面与共演 / 巡演统一：图鉴 60 面、商店、场上、手牌全部使用 .card(CardFace)。
// 用法：node scripts/verify-ensemble-ui.mjs（需先在 PORT=5179 启动 vite preview）
import { chromium } from 'playwright-core';

const PORT = process.env.PORT || '5179';
const BASE = `http://127.0.0.1:${PORT}/`;
const browser = await chromium.launch({
  executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: true,
});
const errors = [];
const results = [];
function assert(name, cond, detail) {
  results.push({ name, ok: !!cond });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}  ${detail || ''}`);
}
const ratio = (r) => r && r.height > 0 ? r.width / r.height : 0;

const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(400);

// 1. 放映馆 → 卡池图鉴 → 合演面
await page.locator('.menu-tile--cinema').click();
await page.waitForTimeout(300);
await page.locator('.cinema-section-tab').filter({ hasText: '卡池图鉴' }).first().click();
await page.waitForTimeout(300);
await page.locator('.face-toggle button, .face-pill, .collection-face-toggle button').filter({ hasText: '合演' }).first().click();
await page.waitForTimeout(400);
const codexCards = page.locator('.collection-item--ensemble .ens-codex-card .card');
const codexCount = await codexCards.count();
const codexFirst = await codexCards.first().boundingBox();
const codexRatio = ratio(codexFirst);
assert('图鉴【合演】面 60 张统一卡框', codexCount === 60, `count=${codexCount}`);
assert('图鉴合演面 720:1050 卡框比例', Math.abs(codexRatio - 720 / 1050) < 0.02, `ratio=${codexRatio.toFixed(3)}`);
assert('图鉴合演面标注「合演面」', (await page.locator('.collection-item--ensemble .card__face-note').first().textContent())?.includes('合演面'));
await page.screenshot({ path: 'docs/screenshots/ensemble-unified-codex.png', fullPage: false });
await page.locator('.collection-item--ensemble .pool-card--ensemble').first().click();
await page.waitForTimeout(250);
assert('图鉴合演面可打开统一详情弹窗', (await page.locator('.card-detail-modal .card').count()) === 1);
await page.locator('.card-detail-modal .icon-btn').click();

// 2. 模式选择 → 合演 → 开始对局
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForTimeout(300);
await page.locator('.menu-tile--featured').click();
await page.waitForTimeout(300);
await page.locator('.mode-card--ensemble .mode-card__enter').click();
await page.waitForTimeout(300);
await page.locator('.ens-hero-card').first().click();
await page.getByRole('button', { name: /开始合演/ }).click();
await page.waitForTimeout(400);

const shopCards = page.locator('.ens-shopcard .card');
const shopCount = await shopCards.count();
const shopFirst = await shopCards.first().boundingBox();
const shopRatio = ratio(shopFirst);
assert('商店 5 格全部使用统一 CardFace', shopCount === 5, `count=${shopCount}`);
assert('商店卡框 720:1050 比例', Math.abs(shopRatio - 720 / 1050) < 0.02, `ratio=${shopRatio.toFixed(3)}`);

// 3. 购买 1 张并上场，检查场上 / 手牌
await page.locator('.ens-shopcard:not(:disabled)').first().click();
await page.waitForTimeout(300);
const benchCard = page.locator('.ens-bench__list .ens-minicard .card');
assert('手牌角色使用统一 CardFace', (await benchCard.count()) >= 1, `count=${await benchCard.count()}`);
await page.locator('.ens-bench__list .ens-minicard').first().click();
await page.waitForTimeout(150);
await page.locator('.ens-slot').first().click();
await page.waitForTimeout(300);
const fieldCard = page.locator('.ens-slot .ens-unit .card');
const fieldFirst = await fieldCard.first().boundingBox();
assert('场上角色使用统一 CardFace', (await fieldCard.count()) === 1, `count=${await fieldCard.count()}`);
assert('场上卡框 720:1050 比例', Math.abs(ratio(fieldFirst) - 720 / 1050) < 0.02, `ratio=${ratio(fieldFirst).toFixed(3)}`);
await page.mouse.move(2, 2);
await page.screenshot({ path: 'docs/screenshots/ensemble-unified-recruit.png', fullPage: true });

// 4. 移动端
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(250);
const mobileRatio = ratio(await shopCards.first().boundingBox());
assert('移动端商店卡框仍为 720:1050', Math.abs(mobileRatio - 720 / 1050) < 0.02, `ratio=${mobileRatio.toFixed(3)}`);
await page.screenshot({ path: 'docs/screenshots/ensemble-unified-mobile.png', fullPage: true });

assert('无运行时错误', errors.length === 0, errors.join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} PASS`);
if (failed.length) process.exit(1);
