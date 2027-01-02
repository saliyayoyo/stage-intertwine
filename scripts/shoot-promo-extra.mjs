import { chromium } from 'playwright-core';
const OUT = 'docs/screenshots/promo';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
async function mk() { return await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }); }
async function reset(page) {
  await page.goto('http://127.0.0.1:5175/', { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
}
async function shot(p, n) { await p.screenshot({ path: `${OUT}/${n}.png` }); console.log('shot', n); }
async function sc(loc, t=1800) { try { await loc.click({ timeout: t }); } catch { await loc.evaluate(e=>e.click()).catch(()=>{}); } }

// ===== 巡演：从准备页点开始巡演 → 日程 → 战斗 =====
const t = await mk();
await reset(t);
await t.locator('.menu-tile--featured').click();
await t.waitForTimeout(300);
await t.getByRole('button', { name: /进入巡演准备/ }).click();
await t.waitForTimeout(500);
await shot(t, '13-tour-setup');
await sc(t.getByRole('button', { name: /出发设置/ }));
await t.waitForTimeout(500);
const afterSetup = await t.evaluate(() => (document.body.innerText||'').slice(0,700));
console.log('AFTER_SETUP', JSON.stringify(afterSetup));
await shot(t, '14-tour-day');
// 探测页面上所有按钮
const btns = await t.evaluate(() => [...document.querySelectorAll('button')].map(b=>({t:(b.textContent||'').trim().slice(0,30),c:(b.className||'').toString().slice(0,40)})).filter(x=>x.t));
console.log('DAY_BTNS', JSON.stringify(btns));
await t.close();

// ===== 21点：入座 → 选偶像 → 牌桌 =====
const b = await mk();
await reset(b);
await b.locator('.menu-tile--featured').click();
await b.waitForTimeout(300);
await b.getByRole('button', { name: /进入休息室/ }).click();
await b.waitForTimeout(500);
await shot(b, '15-lounge-entry');
await sc(b.getByRole('button', { name: /入座/ }));
await b.waitForTimeout(500);
const seatBtns = await b.evaluate(() => [...document.querySelectorAll('button')].map(x=>(x.textContent||'').trim()).filter(Boolean).slice(0,50));
console.log('SEAT_BTNS', JSON.stringify(seatBtns));
await shot(b, '16-bj-seat');
await b.close();

// ===== 共演攻击画面（重开一局，专门抓攻击） =====
const g = await mk();
await reset(g);
await g.locator('.menu-tile--featured').click();
await g.waitForTimeout(250);
await g.getByRole('button', { name: /进入共演大厅/ }).click();
await g.waitForTimeout(400);
await sc(g.locator('.lobby-start'));
await g.waitForTimeout(350);
for (let step=0; step<3; step++) {
  const reveal = g.getByRole('button', { name: '查看手牌并调度' });
  if (await reveal.count()) await sc(reveal);
  await g.waitForTimeout(80);
  const pm = g.locator('.mulligan-modal .primary-btn');
  if (await pm.count()) await sc(pm);
  await g.waitForTimeout(150);
}
let gotAttack=false;
for (let step=0; step<140 && !gotAttack; step++) {
  await g.waitForTimeout(60);
  if (await g.locator('.gameover-modal').count()) break;
  const choice = g.locator('.choice-modal .choice-card');
  if (await choice.count()) { await sc(choice.first()); await g.waitForTimeout(100); continue; }
  if (await g.locator('.banner--pending').count()) {
    const u = g.locator('.unit.is-targetable .unit__card').first();
    const h = g.locator('.hero-bar.is-targetable').first();
    if (await u.count()) { await sc(u); await g.waitForTimeout(90); continue; }
    if (await h.count()) { await sc(h); await g.waitForTimeout(90); continue; }
  }
  const st = await g.evaluate(() => ({ attack: !!document.querySelector('.banner--attack'), modal:!!document.querySelector('.summon-modal'), banner:!!document.querySelector('.banner') }));
  if (st.attack) {
    const h = g.locator('.hero-bar.is-targetable');
    const u = g.locator('.unit--foe.is-targetable .unit__card').first();
    if (await h.count() || await u.count()) { await shot(g, '17-attack'); gotAttack=true; }
    if (await h.count()) await sc(h);
    else if (await u.count()) await sc(u);
    else await sc(g.locator('.banner__cancel'));
    continue;
  }
  const skill = g.locator('.skill-btn:not(.is-disabled)');
  if (await skill.count()) { await sc(skill); await g.waitForTimeout(130); continue; }
  const playable = g.locator('.hand-card.is-playable').first();
  if (await playable.count()) {
    await sc(playable); await g.waitForTimeout(150);
    if (await g.locator('.summon-modal').count()) {
      const chips = g.locator('.summon-modal .relay-chip');
      if (await chips.count() && !(await g.locator('.summon-modal .relay-chip.is-selected').count())) await sc(chips.first());
      const ok = g.locator('.summon-modal .primary-btn');
      if (await ok.isEnabled().catch(()=>false)) await sc(ok); else await sc(g.locator('.summon-modal .icon-btn'));
      await g.waitForTimeout(130);
    }
    continue;
  }
  const atk = g.locator('.unit--mine .unit-btn--atk:not(.is-cancel)').first();
  if (await atk.count()) { await sc(atk); await g.waitForTimeout(110); continue; }
  const end = g.locator('.end-turn-btn');
  if (await end.count()) { await sc(end); await g.waitForTimeout(150); if (await g.locator('.confirm-modal').count()) { await sc(g.locator('.confirm-modal .primary-btn')); await g.waitForTimeout(160); } continue; }
}
console.log('ATTACK_GOT', gotAttack);
await g.close();
await browser.close();
