// 验证巡演战场我方区域与共演同步：4 角色位 + 4 节目位 + 右侧场地/后台独立列。
// 用法：node scripts/verify-tour-layout.mjs   （同人版可用 PORT=5176 指定端口）
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const PORT = process.env.PORT || '5175';
const BASE = `http://127.0.0.1:${PORT}/`;
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
const errors = [];
const results = [];
function assert(name, cond, detail) {
  results.push({ name, ok: !!cond, detail });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}  ${detail || ''}`);
}

async function openTourBattle(page) {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await page.locator('.menu-tile--featured').click();
  await page.waitForTimeout(250);
  await page.getByRole('button', { name: /进入巡演准备/ }).click();
  await page.waitForTimeout(400);
  await page.locator('.tour-start-btn').click();
  await page.waitForTimeout(400);
  await page.locator('.tour-plan-card .primary-btn').first().click();
  await page.waitForTimeout(400);
  await page.locator('.tour-node.is-available').first().click();
  await page.waitForTimeout(500);
  const pm = page.locator('.tour-mulligan-modal .primary-btn');
  if (await pm.count()) {
    try { await pm.click({ timeout: 1500 }); } catch {}
    await page.waitForTimeout(500);
  }
  await page.waitForSelector('.tour-arena', { timeout: 5000 });
  await page.waitForTimeout(200);
  // 避免鼠标恰好停在 hand-row 触发 hover 上浮（-6px），影响间距测量
  await page.mouse.move(4, 4);
  await page.waitForTimeout(120);
}

const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
await openTourBattle(page);
await page.screenshot({ path: 'docs/screenshots/tour-layout-1440x900.png' });

const m = await page.evaluate(() => {
  const de = document.documentElement;
  const vh = innerHeight;
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height), inView: r.top >= -2 && r.bottom <= vh + 2 && r.left >= -2 && r.right <= innerWidth + 2 };
  };
  const q = (s) => rect(document.querySelector(s));
  const unitEls = [...document.querySelectorAll('.unit-row[aria-label="我方角色位"] .unit')];
  const unitRects = unitEls.map(rect);
  return {
    scrollH: de.scrollHeight,
    vh,
    unitCount: unitEls.length,
    programCount: document.querySelectorAll('.program-row--mine .mini-slot--program').length,
    centerlineFieldCount: document.querySelectorAll('.centerline .mini-slot--field').length,
    fieldAnchorCount: document.querySelectorAll('.unit-row[aria-label="我方角色位"] .field-anchor--mine').length,
    unitRow: q('.unit-row[aria-label="我方角色位"]'),
    firstUnit: unitRects[0] ?? null,
    lastUnit: unitRects[unitRects.length - 1] ?? null,
    fieldSlot: q('.field-anchor--mine .mini-slot--field'),
    fieldBox: q('.field-anchor--mine .mini-slot--field .mini-slot__box'),
    backstage: q('.field-anchor--mine .backstage-box'),
    backstageCount: document.querySelector('.field-anchor--mine .backstage-box__count')?.textContent ?? null,
    progRow: q('.program-row--mine'),
    progFirst: q('.program-row--mine .mini-slot--program:first-child'),
    progLast: q('.program-row--mine .mini-slot--program:last-child'),
    hand: q('.hand-card'),
    handRow: q('.hand-row'),
    centerline: q('.centerline'),
    progHit: (() => {
      const el = document.querySelector('.program-row--mine .mini-slot--program .mini-slot__box');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { hitProgram: !!hit && !!hit.closest('.program-row--mine'), tag: String(hit?.className || '') };
    })(),
  };
});
console.log('MEASURE', JSON.stringify(m, null, 2));

assert('页面无纵向滚动', m.scrollH <= m.vh + 2, `scrollH=${m.scrollH} vh=${m.vh}`);
assert('我方角色位恰为 4 格', m.unitCount === 4, `count=${m.unitCount}`);
assert('我方节目位恰为 4 格（与共演同步）', m.programCount === 4, `count=${m.programCount}`);
assert('场地 / 后台已移出中线，位于角色排独立列', m.centerlineFieldCount === 0 && m.fieldAnchorCount === 1, `centerField=${m.centerlineFieldCount} anchor=${m.fieldAnchorCount}`);
assert('场地格完整可见', m.fieldBox?.inView === true, JSON.stringify(m.fieldBox));
assert('后台格完整可见', m.backstage?.inView === true, JSON.stringify(m.backstage));
assert('后台格显示后台张数', m.backstageCount !== null && /^\d+$/.test(m.backstageCount), `count=${m.backstageCount}`);
assert('手牌卡完整可见', m.hand?.inView === true, JSON.stringify(m.hand));
assert('节目位区域完整可见（4 格）', m.progRow?.inView === true, JSON.stringify(m.progRow));
assert('节目位排位于角色位排下方（共演顺序）', m.progRow && m.unitRow && m.progRow.t >= m.unitRow.b - 2, JSON.stringify({ progTop: m.progRow?.t, unitBottom: m.unitRow?.b }));
assert('场地列与角色位排顶部对齐', m.fieldSlot && m.unitRow && Math.abs(m.fieldSlot.t - m.unitRow.t) <= 3, JSON.stringify({ fieldTop: m.fieldSlot?.t, unitTop: m.unitRow?.t }));
assert('场地/后台列在 4 格外侧且不重叠', m.lastUnit && m.fieldSlot && m.fieldSlot.l >= m.lastUnit.r, JSON.stringify({ fieldLeft: m.fieldSlot?.l, lastUnitRight: m.lastUnit?.r }));
assert('后台格紧接场地格下方（同列）', m.fieldSlot && m.backstage && Math.abs(m.fieldSlot.l - m.backstage.l) <= 2 && m.backstage.t >= m.fieldSlot.b - 1, JSON.stringify({ fieldL: m.fieldSlot?.l, backL: m.backstage?.l, backT: m.backstage?.t, fieldB: m.fieldSlot?.b }));
assert('后台列不遮挡 4 张节目位首尾格', m.progLast && m.backstage && m.progLast.r <= m.backstage.l, JSON.stringify({ progRight: m.progLast?.r, backLeft: m.backstage?.l }));
assert('空节目位可见可点（手牌/后台列不遮挡）', m.progHit?.hitProgram === true, JSON.stringify(m.progHit));

// 负控：临时隐藏节目位，验证「节目位可见可点」守卫确实会失败
await page.addStyleTag({ content: '.program-row--mine { display:none !important; }' });
const neg = await page.evaluate(() => {
  const el = document.querySelector('.program-row--mine .mini-slot--program .mini-slot__box');
  if (!el) return { hitProgram: false, tag: '' };
  const r = el.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { hitProgram: !!hit && !!hit.closest('.program-row--mine'), tag: String(hit?.className || '') };
});
console.log('NEGATIVE_CONTROL_PROGRAM', JSON.stringify(neg));
assert('负控：隐藏节目位后守卫应失败 [预期FAIL]', neg.hitProgram === true, JSON.stringify(neg));
await page.evaluate(() => {
  const s = [...document.querySelectorAll('style')].find((x) => x.textContent.includes('display:none !important'));
  s?.remove();
});
await page.waitForTimeout(80);

// 后台格点击弹出列表
await page.locator('.field-anchor--mine .backstage-box').click();
await page.waitForTimeout(250);
const modalOpen = await page.locator('.tour-pile-modal').count();
const modalHead = await page.locator('.tour-pile-modal .modal__head').innerText().catch(() => '');
console.log('MODAL', modalHead.replace(/\n/g, ' '));
assert('后台格点击弹出后台列表', modalOpen === 1 && modalHead.includes('后台'), `modal=${modalOpen} head=${modalHead.replace(/\n/g, ' ')}`);
await page.locator('.tour-pile-modal .icon-btn').click();
await page.waitForTimeout(150);
assert('关闭后台列表后弹窗消失', (await page.locator('.tour-pile-modal').count()) === 0, '');

// 负控：矮屏(700px)应触发纵向滚动，证明「一屏可见」断言不是永真
const small = await browser.newPage({ viewport: { width: 1440, height: 700 }, deviceScaleFactor: 1 });
const smallErrors = [];
small.on('pageerror', (e) => smallErrors.push(String(e)));
await openTourBattle(small);
const sm = await small.evaluate(() => ({ scrollH: document.documentElement.scrollHeight, vh: innerHeight }));
console.log('NEGATIVE_CONTROL_VIEWPORT', JSON.stringify(sm));
assert('负控：矮屏(700px)会触发滚动 [预期FAIL]', sm.scrollH <= sm.vh + 2, `scrollH=${sm.scrollH} vh=${sm.vh}`);
await small.close();

assert('无 JS 运行时错误', errors.length === 0, errors.join(' | '));
await browser.close();

const failed = results.filter((r) => !r.ok);
const negControls = results.filter((r) => r.name.startsWith('负控'));
const negUnexpected = negControls.filter((r) => r.ok);
const realFailed = failed.filter((r) => !r.name.startsWith('负控'));
console.log('\n==== SUMMARY ====');
console.log(`PASS ${results.length - failed.length}/${results.length}  (负控 ${negControls.length - negUnexpected.length}/${negControls.length} 如预期失败)`);
const verdict = realFailed.length === 0 && negUnexpected.length === 0
  ? 'ALL PASS'
  : 'HAS FAILURE: ' + [...realFailed.map((r) => r.name), ...negUnexpected.map((r) => `负控未触发:${r.name}`)].join(', ');
console.log(verdict);
fs.mkdirSync('docs/screenshots', { recursive: true });
process.exit(realFailed.length === 0 ? 0 : 1);
