import { chromium } from 'playwright-core';
import fs from 'node:fs';

const OUT = 'docs/screenshots/promo';
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
const errors = [];
async function makePage(viewport, scale = 1) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: scale });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
  return page;
}
async function reset(page) {
  await page.goto('http://127.0.0.1:5175/', { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(450);
}
async function shot(page, name) {
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('shot', name);
}
async function safeClick(loc, timeout = 1800) {
  try { await loc.click({ timeout }); }
  catch { await loc.evaluate((el) => el.click()).catch(() => {}); }
}
async function passMulligan(page) {
  for (let step = 0; step < 3; step++) {
    const reveal = page.getByRole('button', { name: '查看手牌并调度' });
    if (await reveal.count()) await safeClick(reveal);
    await page.waitForTimeout(90);
    const primary = page.locator('.mulligan-modal .primary-btn');
    if (await primary.count()) await safeClick(primary);
    await page.waitForTimeout(190);
  }
  await page.waitForTimeout(300);
}

// ============ 1440x900 desktop ============
const page = await makePage({ width: 1440, height: 900 });
await reset(page);

// 1. 首页（主舞台）
await shot(page, '01-home');
// 切换偶像展示台到不同角色（4 位）
const dots = page.locator('.home-showcase__dot');
for (let i = 0; i < 4; i++) {
  if (await dots.nth(i).count()) { await safeClick(dots.nth(i)); await page.waitForTimeout(350); await shot(page, `02-home-hero${i}`); }
}

// 2. 模式选择（桌面端三卡并排）
await page.locator('.menu-tile--featured').click();
await page.waitForTimeout(450);
await shot(page, '03-modes');

// 3. 卡池图鉴
await page.getByRole('button', { name: '返回主界面' }).click();
await page.waitForTimeout(300);
await page.locator('.menu-tile--collection').click();
await page.waitForTimeout(500);
await shot(page, '06-collection');

// 4. 共演对局
await page.getByRole('button', { name: '返回主界面' }).click();
await page.waitForTimeout(300);
await page.locator('.menu-tile--featured').click();
await page.waitForTimeout(300);
await page.getByRole('button', { name: /进入共演大厅/ }).click();
await page.waitForTimeout(450);
await shot(page, '07-lobby');
await page.locator('.lobby-start').click();
await page.waitForTimeout(400);
await passMulligan(page);
await shot(page, '08-board-start');

// 打到有几个单位在场
const gotBoard = { board: false, attack: false };
for (let step = 0; step < 120; step++) {
  await page.waitForTimeout(70);
  if (await page.locator('.gameover-modal').count()) break;
  // pending choice
  const choice = page.locator('.choice-modal .choice-card');
  if (await choice.count()) { await safeClick(choice.first()); await page.waitForTimeout(120); continue; }
  if (await page.locator('.banner--pending').count()) {
    const t = page.locator('.unit.is-targetable .unit__card').first();
    const h = page.locator('.hero-bar.is-targetable').first();
    if (await t.count()) { await safeClick(t); await page.waitForTimeout(100); continue; }
    if (await h.count()) { await safeClick(h); await page.waitForTimeout(100); continue; }
  }
  const st = await page.evaluate(() => ({
    mine: document.querySelectorAll('.unit--mine').length,
    foe: document.querySelectorAll('.unit--foe').length,
    filled: document.querySelectorAll('.mini-slot.is-filled').length,
    modal: !!document.querySelector('.summon-modal'),
    banner: !!document.querySelector('.banner'),
    attack: !!document.querySelector('.banner--attack'),
  }));
  if (!gotBoard.board && st.mine + st.foe >= 2 && st.filled >= 1 && !st.modal && !st.banner) {
    await shot(page, '09-board-play'); gotBoard.board = true;
  }
  if (!gotBoard.attack && st.attack) {
    const h = page.locator('.hero-bar.is-targetable');
    const u = page.locator('.unit--foe.is-targetable .unit__card').first();
    if (await h.count() || await u.count()) { await shot(page, '10-attack-mode'); gotBoard.attack = true; }
    if (await h.count()) await safeClick(h);
    else if (await u.count()) await safeClick(u);
    else await safeClick(page.locator('.banner__cancel'));
    await page.waitForTimeout(130);
    continue;
  }
  const skill = page.locator('.skill-btn:not(.is-disabled)');
  if (await skill.count()) { await safeClick(skill); await page.waitForTimeout(150); continue; }
  const playable = page.locator('.hand-card.is-playable').first();
  if (await playable.count()) {
    await safeClick(playable);
    await page.waitForTimeout(160);
    if (await page.locator('.summon-modal').count()) {
      const chips = page.locator('.summon-modal .relay-chip');
      if (await chips.count() && !(await page.locator('.summon-modal .relay-chip.is-selected').count())) await safeClick(chips.first());
      const ok = page.locator('.summon-modal .primary-btn');
      if (await ok.isEnabled().catch(() => false)) await safeClick(ok);
      else await safeClick(page.locator('.summon-modal .icon-btn'));
      await page.waitForTimeout(150);
    }
    continue;
  }
  const atk = page.locator('.unit--mine .unit-btn--atk:not(.is-cancel)').first();
  if (await atk.count()) { await safeClick(atk); await page.waitForTimeout(120); continue; }
  const end = page.locator('.end-turn-btn');
  if (await end.count()) {
    await safeClick(end); await page.waitForTimeout(160);
    if (await page.locator('.confirm-modal').count()) { await safeClick(page.locator('.confirm-modal .primary-btn')); await page.waitForTimeout(180); }
    continue;
  }
  if (gotBoard.board && gotBoard.attack) break;
}
console.log('GAME', JSON.stringify(gotBoard));
await page.close();

// ============ 巡演 ============
const t = await makePage({ width: 1440, height: 900 });
await reset(t);
await t.locator('.menu-tile--featured').click();
await t.waitForTimeout(300);
await t.getByRole('button', { name: /进入巡演准备/ }).click();
await t.waitForTimeout(500);
await shot(t, '11-tour-setup');
// 探测准备页按钮
const tourBtns = await t.evaluate(() => [...document.querySelectorAll('button')].map(b => (b.textContent||'').trim()).filter(Boolean).slice(0, 40));
console.log('TOUR_SETUP_BTNS', JSON.stringify(tourBtns));
await t.close();

// ============ 21点 ============
const b = await makePage({ width: 1440, height: 900 });
await reset(b);
await b.locator('.menu-tile--featured').click();
await b.waitForTimeout(300);
await b.getByRole('button', { name: /进入休息室/ }).click();
await b.waitForTimeout(500);
await shot(b, '12-lounge');
const loungeBtns = await b.evaluate(() => [...document.querySelectorAll('button')].map(x => (x.textContent||'').trim()).filter(Boolean).slice(0, 40));
console.log('LOUNGE_BTNS', JSON.stringify(loungeBtns));
await b.close();

console.log('ERRORS', JSON.stringify(errors));
await browser.close();
