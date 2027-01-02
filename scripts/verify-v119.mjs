/**
 * 离线单文件版（舞台交织.html，file:// 直开）走查：V1.19.0 十五项规则与卡池大更新。
 * 覆盖：175 卡池口径、10 张新卡入图鉴、五色卡框保留、新关键词「清透」词条、紫 UR 场地双方发动、
 * 以及在共演实战页面真实点击对手场上的【神秘对决式舞台】「发动」按钮与「清透」攻击结算。
 * 用法：先执行 npm run build:single，再执行 node scripts/verify-v119.mjs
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
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [];
const results = [];
const assert = (name, cond, detail = '') => {
  results.push({ name, ok: !!cond });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
page.on('console', (msg) => {
  if (msg.type() !== 'error') return;
  const text = msg.text();
  if (/WebSocket|ws:\/\/|wss:\/\//i.test(text)) return;
  errors.push('CONSOLE: ' + text);
});

const fileUrl = pathToFileURL(resolve('舞台交织.html')).href;

// 在页面内查找 GameScreen 的 localState hook 并派发新状态（通过 CDP 执行普通闭包，不依赖 eval）
async function updateLocalState(mode) {
  return page.evaluate((m) => {
    const anchor = document.querySelector('.arena') || document.querySelector('#root');
    if (!anchor) return { ok: false, reason: 'no arena/root element' };
    const fk = Object.keys(anchor).find((k) => k.startsWith('__reactFiber$'));
    if (!fk) return { ok: false, reason: 'no fiber key' };
    let fiber = anchor[fk];
    while (fiber) {
      let h = fiber.memoizedState;
      while (h) {
        const v = h.memoizedState;
        if (
          v && typeof v === 'object' && Array.isArray(v.players) && v.players.length === 2 &&
          typeof v.phase === 'string' && h.queue && typeof h.queue.dispatch === 'function'
        ) {
          const s = structuredClone(v);
          const mkUnit = (cardId, name, color, owner, uid, baseAtk, baseDef, position, keywords = [], text = '') => ({
            uid, cardId, name, color, isToken: false, owner,
            baseAtk, baseDef, atkMod: 0, defMod: 0, tempAtk: 0, tempDef: 0, marks: 0,
            position, enteredTurn: 0, fixedPosition: false, keywords: [...keywords],
            attacksUsed: 0, extraAttacks: 0, disabledUntilTurn: 0, positionChanged: false,
            text, icon: '★', rarity: 'R', isKey: false,
          });
          if (m === 'foeField') {
            s.phase = 'playing';
            s.pending = null;
            s.mulligan = null;
            s.winner = null;
            s.active = 1;
            s.turnNumber = Math.max(10, s.turnNumber);
            s.players[0].aura = 8000;
            s.players[1].aura = 8000;
            s.players[0].field = { uid: 'mystery-stage-test', cardId: 'purple_mystery_duel_stage', owner: 0 };
            s.players[1].field = null;
          } else if (m === 'clearflow') {
            s.phase = 'playing';
            s.pending = null;
            s.mulligan = null;
            s.winner = null;
            s.active = 0;
            s.turnNumber = Math.max(20, s.turnNumber);
            s.players[0].aura = 8000;
            s.players[1].aura = 8000;
            s.players[0].field = null;
            s.players[1].field = null;
            s.players[0].programs = [null, null, null, null];
            s.players[1].programs = [null, null, null, null];
            s.players[0].units = [
              mkUnit('neutral_grant_clearflow_u', '澄音试演者', 'blue', 0, 'clear-u1', 1500, 1000, 'attack', ['clearflow'], '清透'),
              null, null, null,
            ];
            s.players[1].units = [
              mkUnit('white_trainee_rin', '守备靶子', 'white', 1, 'def-t1', 400, 800, 'defense', []),
              mkUnit('white_trainee_rin', '攻击靶子', 'white', 1, 'atk-t2', 1000, 800, 'attack', []),
              null, null,
            ];
          }
          h.queue.dispatch(s);
          return { ok: true, turnNumber: s.turnNumber, active: s.active };
        }
        h = h.next;
      }
      fiber = fiber.return;
    }
    return { ok: false, reason: 'localState hook not found' };
  }, mode);
}

async function readLocalStateSummary() {
  return page.evaluate(() => {
    const anchor = document.querySelector('.arena') || document.querySelector('#root');
    const fk = Object.keys(anchor).find((k) => k.startsWith('__reactFiber$'));
    let fiber = anchor[fk];
    while (fiber) {
      let h = fiber.memoizedState;
      while (h) {
        const v = h.memoizedState;
        if (v && typeof v === 'object' && Array.isArray(v.players) && v.players.length === 2 && typeof v.phase === 'string') {
          return {
            phase: v.phase,
            active: v.active,
            turnNumber: v.turnNumber,
            aura0: v.players[0].aura,
            aura1: v.players[1].aura,
            foeFieldId: v.players[0].field?.cardId ?? null,
            foeFieldUsedTurn: v.players[0].field?.usedTurn ?? null,
            unit00Keywords: v.players[0].units[0]?.keywords ?? [],
            unit10Null: v.players[1].units[0] === null,
            backstageIds1: v.players[1].backstage.map((c) => c.uid),
            lastLogs: v.log.slice(-8).map((l) => l.text),
          };
        }
        h = h.next;
      }
      fiber = fiber.return;
    }
    return null;
  });
}

try {
  // ── 1. 首页版本与卡池口径 ──
  await page.goto(fileUrl, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(600);
  const homeText = await page.locator('body').innerText();
  assert('首页显示版本号 V1.19.0', homeText.includes('V1.19.0'));
  assert('首页显示 175 张卡池口径', homeText.includes('175'));

  // 规则弹窗检查（如首页/模式页有规则按钮则顺手核对新规则文本与清透词条）
  const ruleBtn = page.getByRole('button', { name: /规则/ }).first();
  if (await ruleBtn.count()) {
    try {
      await ruleBtn.click({ timeout: 2000 });
      await page.waitForTimeout(300);
      const rText = await page.locator('body').innerText();
      assert('规则弹窗包含攻对攻差值伤害与清透词条', rText.includes('攻方高时破坏目标并对其英雄造成差值') && rText.includes('清透'));
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      const closeBtn = page.locator('button').filter({ hasText: '明白了' }).first();
      if (await closeBtn.count()) await closeBtn.click().catch(() => {});
      await page.waitForTimeout(200);
    } catch {
      await page.keyboard.press('Escape').catch(() => {});
    }
  }

  // ── 2. 图鉴：175 张、10 张新卡、五色卡框、详情与词条 ──
  await page.locator('.menu-tile--cinema').first().click();
  await page.waitForTimeout(350);
  await page.locator('.cinema-section-tab').filter({ hasText: '卡池图鉴' }).first().click();
  await page.waitForTimeout(500);

  const duelCount = await page.locator('.collection-item:not(.collection-item--ensemble)').count();
  assert('共演图鉴全量渲染 175 张卡', duelCount === 175, `count=${duelCount}`);

  const NEW_CARDS = [
    ['blue_rain_blade', '冷雨锋刃'],
    ['blue_frost_recoil', '寒霜反震'],
    ['blue_tide_siphon', '潮息回流'],
    ['blue_ripple_draw', '涟漪余波'],
    ['yellow_sr_sac_heal', '激昂共鸣'],
    ['yellow_sr_sac_def', '同频共振'],
    ['neutral_grant_clearflow', '澄音加持'],
    ['neutral_destroy_max_atk', '破峰强音'],
    ['neutral_destroy_min_atk', '断弦弱音'],
    ['purple_mystery_duel_stage', '神秘对决式舞台'],
  ];
  for (const [id, name] of NEW_CARDS) {
    const cnt = await page.locator(`button[data-card-id="${id}"]`).count();
    assert(`图鉴中存在新卡 ${name}（${id}）`, cnt >= 1, `count=${cnt}`);
  }

  // 五色卡框 CSS 变量 --c-main 均非空且互不相同（验证未洗成纯白/单色）
  const colorVars = await page.evaluate(() => {
    const out = {};
    for (const col of ['red', 'yellow', 'blue', 'purple', 'white']) {
      const el = document.querySelector(`.collection-item:not(.collection-item--ensemble) .card--${col}`);
      if (el) out[col] = getComputedStyle(el).getPropertyValue('--c-main').trim();
    }
    return out;
  });
  const cVals = Object.values(colorVars);
  assert(
    '五色卡框 --c-main 五色齐全且互不相同',
    cVals.length === 5 && cVals.every(Boolean) && new Set(cVals).size === 5,
    JSON.stringify(colorVars),
  );

  async function checkDetail(id, snippets, glossaryTerms, tourSnippet, shot) {
    const btn = page.locator(`button[data-card-id="${id}"]`).first();
    await btn.scrollIntoViewIfNeeded();
    await btn.click();
    await page.waitForTimeout(300);
    const modal = page.locator('.card-detail-backdrop').first();
    const mt = await modal.innerText();
    assert(`${id} 详情正文包含指定文本`, snippets.every((s) => mt.includes(s)), snippets.filter((s) => !mt.includes(s)).join(','));
    if (glossaryTerms && glossaryTerms.length) {
      const glossary = await modal.locator('.card-detail__glossary').innerText().catch(() => '');
      assert(`${id} 详情词条解释包含 [${glossaryTerms.join(' / ')}]`, glossaryTerms.every((t) => glossary.includes(t)), glossary.slice(0, 120));
    }
    const box = await modal.locator('.card').first().boundingBox();
    const ratio = box ? box.width / box.height : 0;
    assert(`${id} 卡框比例 720:1050`, Math.abs(ratio - 720 / 1050) < 0.03, ratio.toFixed(3));

    if (tourSnippet) {
      await modal.locator('button').filter({ hasText: '翻到巡演面' }).first().click();
      await page.waitForTimeout(250);
      const tourText = await modal.innerText();
      assert(`${id} 巡演面文本包含「${tourSnippet}」`, tourText.includes(tourSnippet));
    }
    if (shot) await page.screenshot({ path: `docs/screenshots/${shot}`, fullPage: false });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(180);
  }

  await checkDetail(
    'purple_mystery_duel_stage',
    ['神秘对决式舞台', '双方玩家均可在自己的回合', '1000', '1500'],
    ['发动'],
    '1500',
    'v119-mystery-stage.png',
  );
  await checkDetail(
    'neutral_grant_clearflow',
    ['澄音加持', '清透'],
    ['清透', '守备表示', '差值'],
    '破防',
    'v119-clearflow-card.png',
  );
  await checkDetail('blue_arcane_burst', ['300 ×', '种类'], [], null, null);
  await checkDetail('blue_spell_pulse', ['200', '2、3 或 5'], [], null, null);
  await checkDetail('purple_finale_witch', ['交接 2', '舞台能力最高'], ['交接'], null, null);
  await checkDetail('yellow_overdrive_queen', ['交接 1', '2000', '2100'], ['交接'], null, null);
  await checkDetail('red_counter_bloom', ['迷人', '喝彩指示物'], ['迷人'], null, null);
  await checkDetail('ritsu_center_stage', ['速演', '快闪', '1000'], [], null, null);
  await checkDetail('nagisa_underwater_stage', ['5', '喝彩标记'], ['喝彩标记'], null, null);

  // 巡演面图鉴全量 175 张
  await page.locator('.collection-face-toggle button').filter({ hasText: '巡演面' }).first().click();
  await page.waitForTimeout(350);
  const tourCount = await page.locator('.collection-item:not(.collection-item--ensemble)').count();
  assert('巡演面图鉴全量 175 张', tourCount === 175, `count=${tourCount}`);
  await page.locator('.collection-face-toggle button').filter({ hasText: '共演' }).first().click();
  await page.waitForTimeout(200);

  // 手机端图鉴无横向溢出
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const mobOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert('手机端 390×844 图鉴无横向溢出', !mobOverflow);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(200);

  // ── 3. 共演实战 UI 实测（双人热座） ──
  await page.goto(fileUrl, { waitUntil: 'load' });
  await page.waitForTimeout(400);
  await page.locator('.menu-tile--featured').first().click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: /进入共演大厅/ }).first().click();
  await page.waitForTimeout(350);
  await page.locator('.lobby-start').first().click();
  await page.waitForTimeout(350);
  for (let step = 0; step < 4; step++) {
    const reveal = page.getByRole('button', { name: '查看手牌并调度' });
    if (await reveal.count()) { try { await reveal.click({ timeout: 1200 }); } catch {} }
    await page.waitForTimeout(100);
    const pm = page.locator('.mulligan-modal .primary-btn');
    if (await pm.count()) { try { await pm.click({ timeout: 1200 }); } catch {} }
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(400);

  // 局面 A：玩家 0 场上有紫 UR 场地，轮到玩家 1 回合 → 玩家 1 对对手场地点击「发动」
  const injA = await updateLocalState('foeField');
  assert('成功注入紫场地对手发动测试局面', injA.ok, JSON.stringify(injA));
  await page.waitForTimeout(350);

  const foeFieldText = await page.locator('.field-anchor--foe').innerText();
  const foeActBtn = page.locator('.field-anchor--foe .mini-activate-btn');
  assert('对手场地格显示神秘对决式舞台与发动按钮', foeFieldText.includes('神秘对决式舞台') && (await foeActBtn.count()) === 1);
  const btnClassBefore = (await foeActBtn.getAttribute('class')) ?? '';
  assert('对手场地发动按钮当前为可点击状态（无 is-disabled）', !btnClassBefore.includes('is-disabled'), btnClassBefore);

  // 真实点击对手场地上的「发动」按钮！
  await foeActBtn.click();
  await page.waitForTimeout(400);
  const stAfterClick = await readLocalStateSummary();
  assert('点击后引擎执行了神秘对决式舞台掷骰结算', !!stAfterClick && stAfterClick.lastLogs.some((t) => t.includes('神秘对决式舞台') && t.includes('掷出')), JSON.stringify(stAfterClick?.lastLogs));

  if (stAfterClick) {
    const a0 = stAfterClick.aura0;
    const a1 = stAfterClick.aura1;
    const validOutcome =
      (a0 === 8000 && a1 === 7000) || // 1-2 点：发动方（玩家 1）失去 1000
      (a0 === 7400 && a1 === 7400) || // 3-4 点：双方各失去 600
      (a0 === 6500 && a1 === 8000);   // 5-6 点：发动方的对手（玩家 0）失去 1500
    assert('扣血方向与发动方身份匹配（玩家 1 发动扣玩家 1 或双方或玩家 0）', validOutcome, `p0=${a0}, p1=${a1}`);

    // 同回合第二次不可发动：按钮带 is-disabled 与冷却提示
    const btnClassAfter = (await foeActBtn.getAttribute('class')) ?? '';
    const btnTitleAfter = (await foeActBtn.getAttribute('title')) ?? '';
    assert('同回合再次查看时发动按钮已锁定（每回合限 1 次）', btnClassAfter.includes('is-disabled') && btnTitleAfter.includes('已经使用过了'), btnTitleAfter);
  }
  await page.screenshot({ path: 'docs/screenshots/v119-foe-field-activate.png', fullPage: false });

  // 局面 B：「清透」角色实战攻击守备表示扣差值、日志与词条同步
  const injB = await updateLocalState('clearflow');
  assert('成功注入清透战斗测试局面', injB.ok, JSON.stringify(injB));
  await page.waitForTimeout(350);

  // 点击我方第一个角色进入攻击宣言，再点击对手第一个角色（守备 800）
  await page.locator('.unit-row[aria-label="我方角色位"] .unit').first().click();
  await page.waitForTimeout(250);
  await page.locator('.unit-row[aria-label="对手角色位"] .unit').first().click();
  await page.waitForTimeout(450);

  const stClear = await readLocalStateSummary();
  assert('清透攻击破坏守备 800 角色并扣差值 700 气场（1500−800）', !!stClear && stClear.aura1 === 7300, `aura1=${stClear?.aura1}`);
  assert('目标进入后台且战斗日志含清透说明', !!stClear && stClear.unit10Null && stClear.backstageIds1.includes('def-t1') && stClear.lastLogs.some((t) => t.includes('清透')), JSON.stringify(stClear?.lastLogs));
  assert('清透攻击未误扣己方气场（己方仍 8000）', !!stClear && stClear.aura0 === 8000, `aura0=${stClear?.aura0}`);
  await page.screenshot({ path: 'docs/screenshots/v119-clearflow-battle.png', fullPage: false });

  assert('全流程 0 console / page error', errors.length === 0, errors.join(' | '));
} catch (err) {
  assert('走查过程无异常中断', false, String(err && err.stack ? err.stack : err));
} finally {
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n合计 ${results.length - failed} / ${results.length} 项通过`);
  if (errors.length) console.log('ERRORS:\n' + errors.join('\n'));
  await browser.close();
  if (failed > 0) process.exit(1);
}
