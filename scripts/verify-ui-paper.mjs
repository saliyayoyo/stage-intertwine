/**
 * UI「清透纸面」主题层（styles-paper.css）实机量化与可读性走查。
 * 前置：npm run build:single
 * 用法：node scripts/verify-ui-paper.mjs
 * 输出：
 *  - docs/screenshots/ui-paper/*.png（桌面浅色 / 桌面暗场 / 手机浅色）
 *  - docs/screenshots/ui-paper/metrics.json（改前基准对比、页面指标、低对比度文字清单、横向溢出）
 */
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const shotDir = 'docs/screenshots/ui-paper';
mkdirSync(shotDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: true,
});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
page.on('console', (m) => {
  if (m.type() !== 'error') return;
  const t = m.text();
  if (/WebSocket|ws:\/\/|wss:\/\//i.test(t)) return;
  errors.push('CONSOLE: ' + t);
});

const url = pathToFileURL(resolve('舞台交织.html')).href;

async function measurePage(label) {
  return page.evaluate((label) => {
    function parseColor(str) {
      const m = str.match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const parts = m[1].split(',').map((v) => parseFloat(v.trim()));
      return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
    }
    function lum({ r, g, b }) {
      const f = (v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    }
    function blend(fg, bg) {
      const a = fg.a + bg.a * (1 - fg.a);
      if (a === 0) return { r: 255, g: 255, b: 255, a: 1 };
      return {
        r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a,
        g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a,
        b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a,
        a,
      };
    }
    function effectiveBg(el) {
      let cur = el;
      let acc = { r: 255, g: 255, b: 255, a: 0 };
      const layers = [];
      while (cur && cur.nodeType === 1) {
        const cs = getComputedStyle(cur);
        const bg = parseColor(cs.backgroundColor);
        if (bg && bg.a > 0) layers.push(bg);
        if (cs.backgroundImage && cs.backgroundImage.includes('gradient')) {
          // 对 CSS 渐变取其中最亮的不透明颜色作保守底色估算，避免把渐变层漏掉误报
          const rgbMatches = [...cs.backgroundImage.matchAll(/rgba?\([^)]+\)/g)]
            .map((m) => parseColor(m[0]))
            .filter(Boolean);
          const hexMatches = [...cs.backgroundImage.matchAll(/#[0-9a-fA-F]{6}\b/g)].map((m) => {
            const h = m[0].slice(1);
            return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
          });
          const all = [...rgbMatches, ...hexMatches];
          if (all.length) {
            all.sort((a, b) => lum(b) - lum(a));
            layers.push(all[0]);
          }
        }
        if (cs.backgroundImage && cs.backgroundImage.includes('url(')) {
          // 有插画底图的不做强判，避免误报立绘上的标签
          return null;
        }
        cur = cur.parentElement;
      }
      layers.push({ r: 255, g: 255, b: 255, a: 1 });
      // 从底往上合成
      for (let i = layers.length - 1; i >= 0; i -= 1) acc = blend(layers[i], acc);
      return acc;
    }

    const els = Array.from(document.querySelectorAll('body *')).filter((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 2 && r.height > 2 && cs.display !== 'none' && cs.visibility !== 'hidden';
    });
    const radii = new Set();
    const textColors = new Set();
    const gradClassMap = new Map();
    let gradCount = 0, blurCount = 0, shadowCount = 0, roundFontCount = 0;
    for (const el of els) {
      const cs = getComputedStyle(el);
      if (cs.backgroundImage.includes('gradient')) {
        gradCount++;
        const key = String(el.className || el.tagName).trim().split(/\s+/).slice(0, 2).join('.') || el.tagName;
        gradClassMap.set(key, (gradClassMap.get(key) || 0) + 1);
      }
      if (cs.backdropFilter && cs.backdropFilter !== 'none') blurCount++;
      if (cs.boxShadow && cs.boxShadow !== 'none') shadowCount++;
      if (/YouYuan|Yuanti|Rounded/i.test(cs.fontFamily)) roundFontCount++;
      radii.add(cs.borderRadius);
      if (el.children.length === 0 && (el.textContent || '').trim()) textColors.add(cs.color);
    }

    // 文字对比度检查（跳过 aria-hidden 装饰、SVG 内部、script/style）
    const lowContrast = [];
    for (const el of els) {
      if (el.closest('svg, script, style, [aria-hidden="true"]')) continue;
      const txt = Array.from(el.childNodes)
        .filter((n) => n.nodeType === 3)
        .map((n) => n.textContent)
        .join('')
        .trim();
      if (!txt) continue;
      const cs = getComputedStyle(el);
      const fg = parseColor(cs.color);
      if (!fg) continue;
      const bg = effectiveBg(el);
      if (!bg) continue;
      const fgSolid = fg.a < 1 ? blend(fg, bg) : fg;
      const ratio = (Math.max(lum(fgSolid), lum(bg)) + 0.05) / (Math.min(lum(fgSolid), lum(bg)) + 0.05);
      const fontSize = parseFloat(cs.fontSize);
      const bold = parseInt(cs.fontWeight, 10) >= 700;
      const minReq = fontSize >= 18 || (bold && fontSize >= 14) ? 3 : 4.5;
      if (ratio < minReq - 0.1) {
        lowContrast.push({
          tag: el.tagName.toLowerCase(),
          cls: String(el.className || el.parentElement?.className || '').slice(0, 70),
          text: txt.slice(0, 24),
          fg: cs.color,
          bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`,
          ratio: Number(ratio.toFixed(2)),
          minReq,
        });
      }
    }

    return {
      label,
      topGradients: [...gradClassMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12),
      elements: els.length,
      gradientElements: gradCount,
      blurElements: blurCount,
      shadowedElements: shadowCount,
      roundedFontElements: roundFontCount,
      distinctRadii: radii.size,
      distinctTextColors: textColors.size,
      lowContrastCount: lowContrast.length,
      lowContrastSample: lowContrast.slice(0, 18),
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  }, label);
}

const report = { lightDesktop: [], darkDesktop: [], mobile: [], errors, baseline: null };
const baselinePath = resolve(process.env.TEMP || '.', 'ui-baseline.json');
if (existsSync(baselinePath)) {
  report.baseline = JSON.parse(readFileSync(baselinePath, 'utf8'));
}

async function gotoHome() {
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(550);
}

await page.goto(url, { waitUntil: 'load' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(700);

// ── 浅色桌面 ──
report.lightDesktop.push(await measurePage('01-home'));
await page.screenshot({ path: `${shotDir}/light-01-home.png` });

await page.locator('button.home-cta__main').click();
await page.waitForTimeout(450);
report.lightDesktop.push(await measurePage('02-modes'));
await page.screenshot({ path: `${shotDir}/light-02-modes.png` });

await gotoHome();
await page.locator('button.home-cta__sub').click();
await page.waitForTimeout(500);
report.lightDesktop.push(await measurePage('03-builder'));
await page.screenshot({ path: `${shotDir}/light-03-builder.png` });

await gotoHome();
await page.locator('.menu-tile--cinema').first().click();
await page.waitForTimeout(400);
await page.locator('.cinema-section-tab').filter({ hasText: '卡池图鉴' }).first().click();
await page.waitForTimeout(450);
report.lightDesktop.push(await measurePage('05-codex'));
await page.screenshot({ path: `${shotDir}/light-05-codex.png` });

// 尝试进入共演对局桌面
await gotoHome();
await page.locator('button.home-cta__main').click();
await page.waitForTimeout(400);
const enterDuel = page.locator('.mode-card__enter').first();
if (await enterDuel.count()) {
  await enterDuel.click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${shotDir}/light-06-lobby.png` });
const startBtn = page.locator('button:visible').filter({ hasText: /开始对战|开始对局|开始演出|出击|进入对局/ }).first();
  if ((await startBtn.count()) && (await startBtn.isEnabled())) {
    await startBtn.click();
    await page.waitForTimeout(700);
    report.lightDesktop.push(await measurePage('07-duel'));
    await page.screenshot({ path: `${shotDir}/light-07-duel.png` });
  }
}
// 直接走大厅 .lobby-start 进入共演
await gotoHome();
await page.locator('button.home-cta__main').click();
await page.waitForTimeout(350);
if (await enterDuel.count()) {
  await enterDuel.click();
  await page.waitForTimeout(500);
  const ls = page.locator('button.lobby-start');
  if ((await ls.count()) && (await ls.isEnabled())) {
    await ls.click();
    await page.waitForTimeout(700);
    const mull = page.locator('button:visible').filter({ hasText: /保留全部手牌|确认调度/ }).first();
    if (await mull.count()) {
      await mull.click();
      await page.waitForTimeout(600);
    }
    report.lightDesktop.push(await measurePage('07-duel'));
    await page.screenshot({ path: `${shotDir}/light-07-duel.png` });
  }
}

// ── 暗场桌面（强制切 data-theme='dark' 检验 token 覆盖） ──
await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
await page.waitForTimeout(250);
await gotoHome();
await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
await page.waitForTimeout(200);
report.darkDesktop.push(await measurePage('dark-01-home'));
await page.screenshot({ path: `${shotDir}/dark-01-home.png` });

await page.locator('button.home-cta__main').click();
await page.waitForTimeout(400);
await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
await page.waitForTimeout(200);
report.darkDesktop.push(await measurePage('dark-02-modes'));
await page.screenshot({ path: `${shotDir}/dark-02-modes.png` });

await gotoHome();
await page.locator('.menu-tile--cinema').first().click();
await page.waitForTimeout(400);
await page.locator('.cinema-section-tab').filter({ hasText: '卡池图鉴' }).first().click();
await page.waitForTimeout(400);
await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
await page.waitForTimeout(200);
report.darkDesktop.push(await measurePage('dark-05-codex'));
await page.screenshot({ path: `${shotDir}/dark-05-codex.png` });

// ── 手机 390×844 浅色 ──
await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
await page.setViewportSize({ width: 390, height: 844 });
await gotoHome();
await page.waitForTimeout(400);
report.mobile.push(await measurePage('m-01-home'));
await page.screenshot({ path: `${shotDir}/m-01-home.png` });

await page.locator('button.home-cta__main').click();
await page.waitForTimeout(450);
report.mobile.push(await measurePage('m-02-modes'));
await page.screenshot({ path: `${shotDir}/m-02-modes.png` });

await gotoHome();
await page.locator('.menu-tile--cinema').first().click();
await page.waitForTimeout(350);
await page.locator('.cinema-section-tab').filter({ hasText: '卡池图鉴' }).first().click();
await page.waitForTimeout(450);
report.mobile.push(await measurePage('m-05-codex'));
await page.screenshot({ path: `${shotDir}/m-05-codex.png` });

await browser.close();

writeFileSync(`${shotDir}/metrics.json`, JSON.stringify(report, null, 2), 'utf8');

console.log('=== 改前 vs 改后（浅色桌面） ===');
for (const m of report.lightDesktop) {
  const b = report.baseline?.find((x) => x.label === m.label);
  if (b) {
    console.log(
      `${m.label}: 渐变 ${b.gradientElements}→${m.gradientElements} | 毛玻璃 ${b.blurElements}→${m.blurElements} | 阴影 ${b.shadowedElements}→${m.shadowedElements} | 圆体字 ${b.roundedFontElements}→${m.roundedFontElements} | 圆角种类 ${b.distinctRadii}→${m.distinctRadii} | 文字色 ${b.distinctTextColors}→${m.distinctTextColors} | 低对比文本 ${m.lowContrastCount}`,
    );
  } else {
    console.log(`${m.label}: 渐变 ${m.gradientElements} | 模糊 ${m.blurElements} | 阴影 ${m.shadowedElements} | 圆体字 ${m.roundedFontElements} | 低对比文本 ${m.lowContrastCount} | 横向溢出 ${m.horizontalOverflow}`);
  }
  if (m.lowContrastSample.length) {
  for (const lc of m.lowContrastSample.slice(0, 8)) {
      console.log(`   [低对比] ${lc.cls} "${lc.text}" ratio=${lc.ratio} (需>=${lc.minReq}) fg=${lc.fg} bg=${lc.bg}`);
    }
  if (m.topGradients?.length) console.log('   [剩余渐变类] ' + JSON.stringify(m.topGradients));
  }
}

for (const group of ['darkDesktop', 'mobile']) {
  console.log(`=== ${group} ===`);
  for (const m of report[group]) {
    console.log(`${m.label}: 低对比 ${m.lowContrastCount} | 横向溢出 ${m.horizontalOverflow}`);
    for (const lc of m.lowContrastSample.slice(0, 10)) {
      console.log(`   [低对比] ${lc.cls} "${lc.text}" ratio=${lc.ratio} (需>=${lc.minReq}) fg=${lc.fg} bg=${lc.bg}`);
    }
  }
}

console.log(`\n运行时错误数：${errors.length}`);
for (const e of errors) console.log('  ' + e);
const mobileOverflow = report.mobile.some((m) => m.horizontalOverflow);
if (errors.length || mobileOverflow) process.exit(1);
