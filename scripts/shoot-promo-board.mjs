import { chromium } from 'playwright-core';
const OUT='docs/screenshots/promo';
const browser=await chromium.launch({ executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless:true });
async function mk(){ return await browser.newPage({ viewport:{width:1440,height:900}, deviceScaleFactor:1 }); }
async function reset(p){ await p.goto('http://127.0.0.1:5175/',{waitUntil:'networkidle'}); await p.evaluate(()=>localStorage.clear()); await p.reload({waitUntil:'networkidle'}); await p.waitForTimeout(400); }
async function shot(p,n){ await p.screenshot({path:`${OUT}/${n}.png`}); console.log('shot',n); }
async function sc(l,t=1600){ try{await l.click({timeout:t});}catch{await l.evaluate(e=>e.click()).catch(()=>{});} }
async function toModes(p){ await p.locator('.menu-tile--featured').click(); await p.waitForTimeout(300); }

// ===== 21 点真实牌桌 =====
const b=await mk(); await reset(b); await toModes(b);
await b.getByRole('button',{name:/进入休息室/}).click(); await b.waitForTimeout(450);
await sc(b.getByRole('button',{name:/入座/})); await b.waitForTimeout(450);
// 点开始牌局
await sc(b.getByRole('button',{name:/开始牌局/})); await b.waitForTimeout(900);
await shot(b,'18-bj-table');
// 探测牌桌按钮
const bb=await b.evaluate(()=>[...document.querySelectorAll('button')].map(x=>(x.textContent||'').trim()).filter(Boolean).slice(0,40));
console.log('TABLE_BTNS',JSON.stringify(bb));
// 尝试 HIT 一次
const hit=b.getByRole('button',{name:/要牌|Hit|HIT|加牌/});
if(await hit.count()){ await sc(hit.first()); await b.waitForTimeout(500); await shot(b,'19-bj-hit'); }
await b.close();

// ===== 巡演日程/战斗 =====
const t=await mk(); await reset(t); await toModes(t);
await t.getByRole('button',{name:/进入巡演准备/}).click(); await t.waitForTimeout(450);
await sc(t.getByRole('button',{name:/开始巡演/})); await t.waitForTimeout(900);
await shot(t,'20-tour-map');
const tb=await t.evaluate(()=>[...document.querySelectorAll('button')].map(x=>(x.textContent||'').trim()).filter(Boolean).slice(0,40));
console.log('TOUR_MAP_BTNS',JSON.stringify(tb));
await t.close();
await browser.close();
