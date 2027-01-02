/**
 * 联机浏览器端到端测试：两个独立浏览器上下文，真实走完建房 → 加入 → 调度 → 回合 → 21 点。
 *
 * 前置：npm run server（或 node server/dist/index.mjs --dist dist），默认 http://127.0.0.1:8787
 * 运行：node scripts/online-e2e.mjs
 */

import { chromium } from 'playwright-core';

const BASE = process.env.BASE ?? 'http://127.0.0.1:8787';
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function watch(page, label) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`[console] ${m.text()}`);
  });
  page.__errors = errors;
  page.__label = label;
}

async function openLobby(browser, label, mode) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  watch(page, label);
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /开始游戏/ }).click();
  if (mode === 'duel') {
    await page.getByRole('button', { name: /进入共演大厅/ }).click();
    await page.getByRole('tab', { name: /联机模式/ }).click();
  } else {
    await page.getByRole('button', { name: /进入休息室/ }).click();
    await page.getByRole('button', { name: /入座/ }).click();
    await page.waitForSelector('.bj-setup-screen');
    await page.getByRole('tab', { name: /联机模式/ }).click();
  }
  await page.getByRole('button', { name: /进入联机大厅/ }).click();
  await page.waitForSelector('.net-pill--open', { timeout: 15_000 });
  return { context, page };
}

async function fillProfile(page, name, heroIndex = 0) {
  const nameInput = page.getByLabel('昵称');
  await nameInput.fill(name);
  const heroes = page.locator('.net-hero');
  await heroes.nth(heroIndex).click();
}

let browserRef = null;

async function main() {
  const browser = await chromium.launch({ executablePath: EDGE, headless: true });
  browserRef = browser;
  const results = [];

  // ── 共演 ────────────────────────────────────────────────
  {
    const a = await openLobby(browser, 'A', 'duel');
    await fillProfile(a.page, '甲', 0);
    await a.page.getByRole('button', { name: '创建房间' }).click();
    await a.page.waitForSelector('.net-room-code strong', { timeout: 8000 });
    const code = (await a.page.locator('.net-room-code strong').textContent()).trim();

    const b = await openLobby(browser, 'B', 'duel');
    await fillProfile(b.page, '乙', 1);
    await b.page.getByLabel('房间码').fill(code);
    await b.page.getByRole('button', { name: '加入' }).click();
    await b.page.waitForSelector('.net-room-players li', { timeout: 8000 });

    await a.page.getByRole('button', { name: '开始对战' }).click();
    await a.page.waitForSelector('.game-root', { timeout: 8000 });
    await b.page.waitForSelector('.game-root', { timeout: 8000 });

    // 双方依次调度
    for (let i = 0; i < 6; i += 1) {
      let clicked = false;
      for (const p of [a.page, b.page]) {
        const reveal = p.getByRole('button', { name: /查看手牌并调度/ });
        if (await reveal.isVisible().catch(() => false)) {
          await reveal.click();
          await sleep(250);
        }
        const btn = p.getByRole('button', { name: /保留全部手牌/ });
        if (await btn.isVisible().catch(() => false)) {
          await btn.click();
          clicked = true;
          await sleep(400);
        }
      }
      if (!clicked) break;
    }

    await a.page.waitForFunction(() => !document.querySelector('.mulligan-stage'), null, {
      timeout: 8000,
    });
    await b.page.waitForFunction(() => !document.querySelector('.mulligan-stage'), null, {
      timeout: 8000,
    });

    // 找到当前行动方，结束回合
    const isActive = async (page) => {
      const cls = await page.locator('.end-turn-btn').first().getAttribute('class');
      return !!cls && !cls.includes('is-disabled');
    };
    let activePage = null;
    for (const p of [a.page, b.page]) {
      if (await isActive(p)) {
        activePage = p;
        break;
      }
    }
    if (!activePage) throw new Error('找不到可结束回合的一方');
    const activeLabel = activePage === a.page ? 'A' : 'B';
    await activePage.locator('.end-turn-btn').first().click();
    const confirm = activePage.getByRole('button', { name: '结束回合 →' });
    if (await confirm.isVisible().catch(() => false)) await confirm.click();

    // 对方应获得行动权
    const otherPage = activePage === a.page ? b.page : a.page;
    await otherPage.waitForFunction(
      () => {
        const el = document.querySelector('.end-turn-btn');
        return el && !el.className.includes('is-disabled');
      },
      null,
      { timeout: 8000 },
    );

    const hiddenCheck = await a.page.evaluate(() => {
      const text = document.querySelector('.log')?.textContent ?? '';
      return { len: text.length };
    });

    results.push({
      name: '共演联机',
      code,
      active: activeLabel,
      log: hiddenCheck.len > 0,
      errors: [...a.page.__errors, ...b.page.__errors],
    });
    await a.context.close();
    await b.context.close();
  }

  // ── 21 点 ───────────────────────────────────────────────
  {
    const a = await openLobby(browser, 'C', 'blackjack');
    await fillProfile(a.page, '丙', 0);
    await a.page.locator('.net-config select').first().selectOption('2');
    await a.page.getByRole('button', { name: '创建房间' }).click();
    await a.page.waitForSelector('.net-room-code strong', { timeout: 8000 });
    const code = (await a.page.locator('.net-room-code strong').textContent()).trim();

    const b = await openLobby(browser, 'D', 'blackjack');
    await fillProfile(b.page, '丁', 1);
    await b.page.getByLabel('房间码').fill(code);
    await b.page.getByRole('button', { name: '加入' }).click();
    await b.page.waitForSelector('.net-room-players li', { timeout: 8000 });

    await a.page.getByRole('button', { name: '开始牌局' }).click();
    await a.page.waitForSelector('.bj-screen', { timeout: 8000 });
    await b.page.waitForSelector('.bj-screen', { timeout: 8000 });

    // 房主发牌
    await a.page.getByRole('button', { name: /发牌 · 开始第 1 局/ }).click();
    await sleep(600);

    // 当前行动方停牌
    let acted = false;
    for (const p of [a.page, b.page]) {
      const stand = p.getByRole('button', { name: '停牌' });
      if (await stand.isVisible().catch(() => false)) {
        await stand.click();
        acted = true;
        break;
      }
    }
    if (!acted) throw new Error('21 点找不到可停牌的座位');
    await sleep(800);

    const guestSawWait = await b.page
      .getByText(/等待房主发牌|等待 .* 行动/)
      .count();

    results.push({
      name: '21 点联机',
      code,
      acted,
      guestSawWait: guestSawWait > 0,
      errors: [...a.page.__errors, ...b.page.__errors],
    });
    await a.context.close();
    await b.context.close();
  }

  await browser.close();

  let failed = false;
  for (const r of results) {
    const ok = r.errors.length === 0;
    if (!ok) failed = true;
    console.log(
      `${ok ? '通过' : '失败'} · ${r.name} · 房间 ${r.code}` + (ok ? '' : `\n  ${r.errors.join('\n  ')}`),
    );
  }
  if (failed) process.exit(1);
  console.log('\n浏览器联机 E2E 全部通过');
}

main().catch(async (e) => {
  console.error('E2E 失败：', e.message ?? e);
  if (browserRef) {
    for (const ctx of browserRef.contexts()) {
      for (const p of ctx.pages()) {
        console.error(`页面 ${p.__label ?? '?'} 错误：`, p.__errors ?? []);
      }
    }
    await browserRef.close().catch(() => undefined);
  }
  process.exit(1);
});