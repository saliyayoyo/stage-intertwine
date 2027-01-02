// 验证一屏战场布局：1440×900 无滚动、手牌/后台区/角落血条完整可见。
// 用法：node scripts/verify-board-layout.mjs
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
const errors = [];
const results = [];
function assert(name, cond, detail) {
  results.push({ name, ok: !!cond, detail });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}  ${detail || ''}`);
}

async function openGame(page) {
  await page.goto('http://127.0.0.1:5175/', { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await page.locator('.menu-tile--featured').click();
  await page.waitForTimeout(250);
  await page.getByRole('button', { name: /进入共演大厅/ }).click();
  await page.waitForTimeout(350);
  await page.locator('.lobby-start').click();
  await page.waitForTimeout(350);
  for (let step = 0; step < 3; step++) {
    const reveal = page.getByRole('button', { name: '查看手牌并调度' });
    if (await reveal.count()) { try { await reveal.click({ timeout: 1200 }); } catch {} }
    await page.waitForTimeout(80);
    const pm = page.locator('.mulligan-modal .primary-btn');
    if (await pm.count()) { try { await pm.click({ timeout: 1200 }); } catch {} }
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(400);
}

const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
await openGame(page);
await page.screenshot({ path: 'docs/screenshots/layout-1440x900.png' });

const m = await page.evaluate(() => {
  const de = document.documentElement;
  const vh = innerHeight;
  const vis = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, height: r.height, inView: r.top >= -2 && r.bottom <= vh + 2 };
  };
  return {
    scrollH: de.scrollHeight,
    vh,
    arenaH: document.querySelector('.arena')?.getBoundingClientRect().height,
    hand: vis('.hand'),
    handCard: vis('.hand-card'),
    foeMini: vis('.arena-corner--foe .hero-mini'),
    mineMini: vis('.arena-corner--mine .hero-mini'),
    backstageFoe: vis('.field-anchor--foe .backstage-box'),
    backstageMine: vis('.field-anchor--mine .backstage-box'),
    foeField: vis('.field-anchor--foe .mini-slot--field'),
    myField: vis('.field-anchor--mine .mini-slot--field'),
    myProgram: vis('.program-row--mine .mini-slot--program .mini-slot__box'),
    duelists: !!document.querySelector('.topbar-duelists'),
    // 敌我 4 格垂直对齐：角色位/节目位首格左右边界与宽度应一致
    align: (() => {
      const first = (s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), w: Math.round(r.width) }; };
      return {
        unitFoe: first('.unit-row[aria-label="对手角色位"] .unit'),
        unitMine: first('.unit-row[aria-label="我方角色位"] .unit'),
        progFoe: first('.program-row--foe .mini-slot--program:first-child'),
        progMine: first('.program-row--mine .mini-slot--program:first-child'),
        foeField: first('.field-anchor--foe .mini-slot--field'),
        foeUnitRowTop: first('.unit-row[aria-label="对手角色位"]')?.t,
        myField: first('.field-anchor--mine .mini-slot--field'),
        myUnitRowTop: first('.unit-row[aria-label="我方角色位"]')?.t,
      };
    })(),
    // 节目位中心点是否被手牌遮住：elementFromPoint 命中节目位内部才算可见可点
    myProgramHit: (() => {
      const el = document.querySelector('.program-row--mine .mini-slot--program .mini-slot__box');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { hit: !!hit && !!hit.closest('.program-row--mine'), tag: hit?.className || '' };
    })(),
  };
});
console.log('MEASURE', JSON.stringify(m, null, 2));

assert('页面无纵向滚动', m.scrollH <= m.vh + 2, `scrollH=${m.scrollH} vh=${m.vh}`);
assert('角落血条-敌 可见', m.foeMini?.inView === true, JSON.stringify(m.foeMini));
assert('角落血条-我 可见', m.mineMini?.inView === true, JSON.stringify(m.mineMini));
assert('后台区-敌 完整可见', m.backstageFoe?.inView === true, JSON.stringify(m.backstageFoe));
assert('后台区-我 完整可见', m.backstageMine?.inView === true, JSON.stringify(m.backstageMine));
assert('场地格-敌 完整可见', m.foeField?.inView === true, JSON.stringify(m.foeField));
assert('场地格-我 完整可见', m.myField?.inView === true, JSON.stringify(m.myField));
assert('手牌卡 完整可见', m.handCard?.inView === true, JSON.stringify(m.handCard));
assert('我方节目位区域在视口内', m.myProgram?.inView === true, JSON.stringify(m.myProgram));
assert('顶栏双方偶像名存在', m.duelists === true, '');
// 敌我 4 格对齐：取两方的角色位首格与节目位首格，左右边界应一致（±2px）
const a = m.align;
const near = (x, y) => x && y && Math.abs(x.l - y.l) <= 2 && Math.abs(x.w - y.w) <= 2;
console.log('ALIGN', JSON.stringify(a));
assert('敌我角色位 4 格垂直对齐', near(a.unitFoe, a.unitMine), JSON.stringify({ foe: a.unitFoe, mine: a.unitMine }));
assert('敌我节目位 4 格垂直对齐', near(a.progFoe, a.progMine), JSON.stringify({ foe: a.progFoe, mine: a.progMine }));
// 场地列与角色位排顶部对齐（±3px），且在 4 格外侧不重叠
assert('敌方场地列与角色位排对齐', a.foeField && Math.abs(a.foeField.t - a.foeUnitRowTop) <= 3, JSON.stringify({ fieldTop: a.foeField?.t, rowTop: a.foeUnitRowTop }));
assert('我方场地列与角色位排对齐', a.myField && Math.abs(a.myField.t - a.myUnitRowTop) <= 3, JSON.stringify({ fieldTop: a.myField?.t, rowTop: a.myUnitRowTop }));
assert('敌方场地列在4格外侧不重叠', a.foeField && a.unitFoe && a.foeField.r <= a.unitFoe.l, JSON.stringify({ fieldRight: a.foeField?.r, unitLeft: a.unitFoe?.l }));
assert('我方场地列在4格外侧不重叠', a.myField && a.unitMine && a.myField.l >= a.unitMine.r, JSON.stringify({ fieldLeft: a.myField?.l, unitRight: a.unitMine?.r }));

// 节目位策略：空位让位给手牌（手牌完整可见）；一旦放入节目卡（is-filled）必须压过手牌可见可点
const probeProgram = async (filled) => page.evaluate((filled) => {
  const el = document.querySelector('.program-row--mine .mini-slot--program');
  if (filled) el.classList.add('is-filled');
  else el.classList.remove('is-filled');
  const r = el.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  const res = { hitProgram: !!hit && !!hit.closest('.program-row--mine'), cls: String(hit?.className || '') };
  el.classList.remove('is-filled'); // 无论初始状态，测试后都恢复为空位
  return res;
}, filled);
const emptyProbe = await probeProgram(false);
const filledProbe = await probeProgram(true);
console.log('PROGRAM_EMPTY', JSON.stringify(emptyProbe), 'PROGRAM_FILLED', JSON.stringify(filledProbe));
assert('空节目位可见可点（手牌不再遮挡）', emptyProbe.hitProgram === true, JSON.stringify(emptyProbe));
assert('有卡节目位可见可点', filledProbe.hitProgram === true, JSON.stringify(filledProbe));

// 负控：临时隐藏节目位，验证「节目位可见可点」守卫确实会失败（证明断言不是永真）
await page.addStyleTag({ content: '.program-row--mine { display:none !important; }' });
const negProbe = await probeProgram(false);
console.log('NEGATIVE_CONTROL_PROGRAM', JSON.stringify(negProbe));
assert('负控：隐藏节目位后守卫应失败 [预期FAIL]', negProbe.hitProgram === true, JSON.stringify(negProbe));
await page.evaluate(() => {
  const s = [...document.querySelectorAll('style')].find((x) => x.textContent.includes('display:none !important'));
  s?.remove();
});
await page.waitForTimeout(80);

// 后台弹窗交互测试
await page.locator('.field-anchor--mine .backstage-box').click();
await page.waitForTimeout(250);
const modalOpen = await page.locator('.backstage-modal').count();
assert('后台区点击弹出列表', modalOpen === 1, `modal=${modalOpen}`);
const modalText = await page.locator('.backstage-modal__head').innerText().catch(() => '');
console.log('MODAL', modalText.replace(/\n/g, ' '));
await page.keyboard.press('Escape');
await page.waitForTimeout(150);
assert('Esc 关闭后台弹窗', (await page.locator('.backstage-modal').count()) === 0, '');

// 负控：故意把视口高度压到 700，验证守卫确实会失败（证明断言不是永真）
const small = await browser.newPage({ viewport: { width: 1440, height: 700 }, deviceScaleFactor: 1 });
await openGame(small);
const sm = await small.evaluate(() => ({ scrollH: document.documentElement.scrollHeight, vh: innerHeight }));
console.log('NEGATIVE_CONTROL', JSON.stringify(sm));
assert('负控：矮屏(700px)会触发滚动 [预期FAIL]', sm.scrollH <= sm.vh + 2, `scrollH=${sm.scrollH} vh=${sm.vh}`);
await small.close();

assert('无 JS 运行时错误', errors.length === 0, errors.join(' | '));
await browser.close();

const failed = results.filter((r) => !r.ok);
const negControls = results.filter((r) => r.name.startsWith('负控'));
// 负控预期就是 FAIL；它们必须真的失败，否则说明断言是永真、守卫无效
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
