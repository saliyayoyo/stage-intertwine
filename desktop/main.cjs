// 舞台交织 · 桌面版主进程（Electron）
// 职责：内置静态页 + 联机中继、应用内开关、邀请地址、可选 cloudflared 公网隧道。

const { app, BrowserWindow, ipcMain, shell, clipboard } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const { execFileSync, spawn } = require('node:child_process');

const PORT_RANGE = [8787, 8788, 8789, 8790, 8791];
const APP_TITLE = '舞台交织';

let mainWindow = null;
let serving = null; // { kind: 'relay'|'static', port, proc?, server? }
let tunnel = null; // { provider: 'cloudflare'|'tailscale', proc?, url }
let tunnelBusy = false;
let tunnelProvider = 'cloudflare';
let tailscaleDns = null;
let tailscaleActionUrl = null;
let tailscaleOpenedAction = null;
let tailscaleChecked = false;
let tailscalePathCache = null;
let online = true;
let port = PORT_RANGE[0];
let lastError = '';
let quitting = false;

const appRoot = () => app.getAppPath();
const distDir = () => path.join(appRoot(), 'dist');
const relayPath = () => path.join(appRoot(), 'desktop', 'relay.cjs');
const stateFile = () => path.join(app.getPath('userData'), 'desktop.json');
const replayDir = () => path.join(app.getPath('userData'), '回放');

function loadConfig() {
  try {
    const raw = fs.readFileSync(stateFile(), 'utf8');
    const data = JSON.parse(raw);
    if (typeof data.online === 'boolean') online = data.online;
    if (Number.isInteger(data.port)) port = data.port;
    if (data.tunnelProvider === 'tailscale' || data.tunnelProvider === 'cloudflare') {
      tunnelProvider = data.tunnelProvider;
    }
  } catch {
    /* 首次运行 */
  }
}

function saveConfig() {
  try {
    fs.mkdirSync(path.dirname(stateFile()), { recursive: true });
    fs.writeFileSync(stateFile(), JSON.stringify({ online, port, tunnelProvider }, null, 2), 'utf8');
  } catch {
    /* ignore */
  }
}

function lanUrl() {
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const item of list || []) {
      if (item.family === 'IPv4' && !item.internal) {
        return `http://${item.address}:${port}`;
      }
    }
  }
  return null;
}

function bundledBin(name) {
  const packaged = path.join(appRoot(), 'bin', name);
  if (fs.existsSync(packaged)) return packaged;
  const dev = path.join(__dirname, 'bin', name);
  if (fs.existsSync(dev)) return dev;
  return null;
}

function hasCloudflared() {
  if (bundledBin('cloudflared.exe')) return true;
  try {
    execFileSync('where', ['cloudflared'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function tailscaleInstaller() {
  return bundledBin('tailscale-setup.exe') || bundledBin('tailscale-setup.msi');
}

function findTailscale() {
  if (tailscaleChecked) return tailscalePathCache;
  tailscaleChecked = true;
  const candidates = [
    process.env.TAILSCALE_BIN,
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Tailscale', 'tailscale.exe'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Tailscale', 'tailscale.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Tailscale', 'tailscale.exe'),
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        tailscalePathCache = candidate;
        return candidate;
      }
    } catch {
      /* ignore */
    }
  }
  try {
    const found = execFileSync('where', ['tailscale'], { encoding: 'utf8' })
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean);
    tailscalePathCache = found || null;
  } catch {
    tailscalePathCache = null;
  }
  return tailscalePathCache;
}

function state() {
  return {
    online,
    port,
    lanUrl: lanUrl(),
    tunnelUrl: tunnel?.url ?? null,
    tunnelProvider,
    tunnelBusy,
    hasCloudflared: hasCloudflared(),
    hasTailscaleInstaller: !!tailscaleInstaller(),
    tailscaleInstalled: !!findTailscale(),
    tailscaleDns,
    tailscaleActionUrl,
    error: lastError,
    version: app.getVersion(),
  };
}

function broadcast() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('desktop:state', state());
  }
}

function probePort(candidate) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(false));
    srv.once('listening', () => srv.close(() => resolve(true)));
    srv.listen(candidate, '0.0.0.0');
  });
}

async function pickPort() {
  if (await probePort(port)) return port;
  for (const candidate of PORT_RANGE) {
    if (await probePort(candidate)) {
      port = candidate;
      saveConfig();
      return port;
    }
  }
  throw new Error('没有可用的本地端口（8787–8791）');
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ogg': 'audio/ogg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function startStatic() {
  return new Promise((resolve, reject) => {
    const root = distDir();
    const server = http.createServer((req, res) => {
      const url = new URL(req.url || '/', 'http://localhost');
      if (url.pathname.startsWith('/ws')) {
        res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('联机服务已关闭。可在「设置 → 桌面版」重新开启。');
        return;
      }
      if (url.pathname === '/api/health') {
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, online: false, desktop: true, version: app.getVersion() }));
        return;
      }
      let pathname = decodeURIComponent(url.pathname);
      if (pathname === '/') pathname = '/index.html';
      const target = path.resolve(root, `.${pathname}`);
      if (!target.startsWith(root)) {
        res.writeHead(403).end('Forbidden');
        return;
      }
      fs.stat(target, (err, stat) => {
        if (err || !stat.isFile()) {
          if (pathname !== '/index.html') {
            res.writeHead(200, { 'content-type': MIME['.html'] });
            fs.createReadStream(path.join(root, 'index.html')).pipe(res);
            return;
          }
          res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
          res.end('未找到页面');
          return;
        }
        res.writeHead(200, {
          'content-type': MIME[path.extname(target).toLowerCase()] || 'application/octet-stream',
          'cache-control': 'no-cache',
        });
        fs.createReadStream(target).pipe(res);
      });
    });
    server.once('error', reject);
    server.listen(port, '0.0.0.0', () => {
      serving = { kind: 'static', port, server };
      resolve();
    });
  });
}

function waitHealth(timeoutMs = 8000) {
  const end = Date.now() + timeoutMs;
  return new Promise((resolve) => {
    const tick = () => {
      const req = http.get(
        { host: '127.0.0.1', port, path: '/api/health', timeout: 800 },
        (res) => {
          res.resume();
          if (res.statusCode === 200) resolve(true);
          else retry();
        },
      );
      req.on('error', retry);
      req.on('timeout', () => {
        req.destroy();
        retry();
      });
    };
    const retry = () => {
      if (Date.now() > end) {
        resolve(false);
        return;
      }
      setTimeout(tick, 150);
    };
    tick();
  });
}

function startRelay() {
  return new Promise((resolve, reject) => {
    const proc = require('electron').utilityProcess.fork(
      relayPath(),
      ['--dist', distDir(), '--port', String(port), '--replays', replayDir(), '--host', '0.0.0.0'],
      { stdio: 'pipe', serviceName: 'stage-intertwine-relay' },
    );
    let done = false;
    proc.stdout?.on('data', () => {});
    proc.stderr?.on('data', (buf) => {
      lastError = String(buf).trim().slice(0, 200);
    });
    proc.once('exit', (code) => {
      if (!done) {
        done = true;
        reject(new Error(`联机服务启动失败（退出码 ${code}）`));
      }
      if (serving?.proc === proc) serving = null;
    });
    waitHealth().then((ok) => {
      if (done) return;
      done = true;
      if (!ok) {
        try {
          proc.kill();
        } catch {
          /* ignore */
        }
        reject(new Error('联机服务未在预期时间内就绪'));
        return;
      }
      serving = { kind: 'relay', port, proc };
      resolve();
    });
  });
}

async function stopServing() {
  const current = serving;
  serving = null;
  if (!current) return;
  if (current.kind === 'static') {
    await new Promise((resolve) => current.server.close(() => resolve()));
    return;
  }
  await new Promise((resolve) => {
    const proc = current.proc;
    const done = () => resolve();
    proc.once('exit', done);
    try {
      proc.kill();
    } catch {
      resolve();
    }
    setTimeout(done, 2000);
  });
}

async function applyOnline() {
  lastError = '';
  await stopServing();
  // 端口释放可能有极短延迟
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      if (online) await startRelay();
      else await startStatic();
      lastError = '';
      return;
    } catch (e) {
      lastError = e.message || String(e);
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  if (online) {
    online = false;
    await startStatic().catch(() => undefined);
  }
}

function runTailscale(args, timeoutMs = 25_000) {
  return new Promise((resolve) => {
    const bin = findTailscale();
    if (!bin) {
      resolve({ code: -1, stdout: '', stderr: '未检测到 Tailscale' });
      return;
    }
    const isScript = /\.(cmd|bat)$/i.test(bin);
    let child;
    try {
      child = isScript
        ? spawn(`"${bin}" ${args.map((arg) => `"${arg}"`).join(' ')}`, {
            shell: true,
            windowsHide: true,
          })
        : spawn(bin, args, { windowsHide: true });
    } catch (e) {
      resolve({ code: -1, stdout: '', stderr: e.message });
      return;
    }
    let stdout = '';
    let stderr = '';
    let done = false;
    const finish = (code) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    };
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        /* ignore */
      }
      finish(-2);
    }, timeoutMs);
    child.stdout?.on('data', (buf) => {
      stdout += String(buf);
    });
    child.stderr?.on('data', (buf) => {
      stderr += String(buf);
    });
    child.on('error', (e) => {
      stderr += e.message;
      finish(-1);
    });
    child.on('close', (code) => finish(code ?? -1));
  });
}

function parseTailscaleStatus(stdout) {
  try {
    const data = JSON.parse(stdout);
    const dns = data?.Self?.DNSName;
    return {
      backend: data?.BackendState || '',
      dns: dns ? String(dns).replace(/\.$/, '') : null,
    };
  } catch {
    return { backend: '', dns: null };
  }
}

function tailscaleAction(text) {
  const raw = (text || '').trim();
  const match = raw.match(/https:\/\/login\.tailscale\.com\/[^\s)"']+/i);
  if (match) return match[0];
  if (/TLS cert|does not support getting|certificate|HTTPS cert/i.test(raw)) {
    return 'https://login.tailscale.com/admin/dns';
  }
  return null;
}

function tailscaleFailure(text) {
  const raw = (text || '').trim();
  if (/funnel.*(not enabled|disabled)|not have funnel|funnel node attribute|enable funnel/i.test(raw)) {
    return 'Tailscale Funnel 未启用。请在已打开的 Tailscale 页面点击启用，然后回来点「重新开启」；只需为这个 tailnet 配置一次。';
  }
  if (/not logged in|logged out|needslogin|login required/i.test(raw)) {
    return 'Tailscale 未登录。请先打开 Tailscale 客户端登录账号。';
  }
  if (/TLS cert|does not support getting|certificate|HTTPS cert|https.*(not enabled)/i.test(raw)) {
    return 'Tailscale 账号未启用 HTTPS 证书。请在已打开的 DNS 页面开启 HTTPS Certificates，然后回来点「重新开启」。';
  }
  if (/access denied|permission|not permitted|tailnet/i.test(raw)) {
    return `Tailscale 拒绝了 Funnel：${raw.slice(0, 200)}`;
  }
  return raw ? `Tailscale Funnel 启动失败：${raw.slice(0, 240)}` : 'Tailscale Funnel 启动失败';
}

async function disableTailscaleFunnel() {
  const off = await runTailscale(['funnel', '--bg', 'off']);
  if (off.code !== 0) await runTailscale(['funnel', 'reset']);
  tailscaleDns = null;
}

async function stopTunnel() {
  const current = tunnel;
  tunnel = null;
  tunnelBusy = false;
  if (!current) return;
  if (current.provider === 'tailscale') {
    await disableTailscaleFunnel();
    return;
  }
  try {
    current.proc?.kill();
  } catch {
    /* ignore */
  }
}

async function startTailscale() {
  const bin = findTailscale();
  if (!bin) {
    lastError = '未检测到 Tailscale。请先安装并登录 Tailscale 客户端，再回来开启 Funnel。';
    tunnelBusy = false;
    broadcast();
    return state();
  }
  tunnelBusy = true;
  lastError = '';
  tailscaleActionUrl = null;
  broadcast();

  const status = await runTailscale(['status', '--json']);
  const parsed = parseTailscaleStatus(status.stdout);
  if (parsed.backend && parsed.backend !== 'Running') {
    lastError =
      parsed.backend === 'NeedsLogin' || parsed.backend === 'Stopped'
        ? 'Tailscale 未登录或未运行。请先打开 Tailscale 客户端登录。'
        : `Tailscale 状态异常：${parsed.backend}`;
    tunnelBusy = false;
    broadcast();
    return state();
  }

  // --yes：首次启用时 CLI 会等待交互确认，必须显式跳过；短超时避免界面一直转圈
  let run = await runTailscale(['funnel', '--bg', '--yes', String(port)], 12_000);
  if (run.code !== 0) {
    const raw = `${run.stderr || ''}\n${run.stdout || ''}`;
    let failureRaw = raw;
    tailscaleActionUrl = tailscaleAction(raw);
    lastError =
      run.code === -2 && !raw.trim()
        ? 'Tailscale Funnel 没有响应。请确认 Tailscale 已登录，然后重试。'
        : tailscaleFailure(raw);
    if (tailscaleActionUrl && tailscaleActionUrl !== tailscaleOpenedAction) {
      tailscaleOpenedAction = tailscaleActionUrl;
      try {
        await shell.openExternal(tailscaleActionUrl);
      } catch {
        /* 打不开就让用户手动点按钮 */
      }
    }
    // 已打开启用页：在后台等用户点完，期间自动重试，成功后无需再手动操作
    if (tailscaleActionUrl) {
      lastError = '已打开 Tailscale 启用页，等待开启 Funnel 与 HTTPS 证书…开启后会自动继续。';
      broadcast();
      for (let i = 0; i < 12; i += 1) {
        await new Promise((r) => setTimeout(r, 4000));
        const retry = await runTailscale(['funnel', '--bg', '--yes', String(port)], 10_000);
        if (retry.code === 0) {
          run = retry;
          break;
        }
        failureRaw = `${retry.stderr || ''}\n${retry.stdout || ''}`;
      }
    }
    if (run.code !== 0) {
      lastError = tailscaleActionUrl
        ? '仍未检测到 Funnel 启用。请在 Tailscale 页面完成开启后点「重新开启」。'
        : tailscaleFailure(failureRaw);
      tunnelBusy = false;
      broadcast();
      return state();
    }
  }

  tailscaleActionUrl = null;
  let dns = parsed.dns;
  if (!dns) {
    const again = await runTailscale(['status', '--json']);
    dns = parseTailscaleStatus(again.stdout).dns;
  }
  if (!dns) {
    const funnelStatus = await runTailscale(['funnel', 'status']);
    const match = `${funnelStatus.stdout}\n${funnelStatus.stderr}`.match(
      /https:\/\/([a-z0-9.-]+\.ts\.net)/i,
    );
    if (match) dns = match[1];
  }
  if (!dns) {
    lastError = 'Funnel 已开启，但未能解析 *.ts.net 地址。请在 Tailscale 管理后台确认设备已启用 HTTPS。';
    tunnelBusy = false;
    broadcast();
    return state();
  }

  tailscaleDns = dns;
  tunnel = { provider: 'tailscale', url: `https://${dns}` };
  tunnelBusy = false;
  lastError = '';
  broadcast();
  return state();
}

const cfLogPath = () => path.join(app.getPath('userData'), 'cloudflared.log');
let cfTail = [];
let cfBuffer = '';

function recordCloudflared(text) {
  const clean = text.replace(/\x1b\[[0-9;]*m/g, '');
  cfBuffer += clean;
  const lines = cfBuffer.split(/\r?\n/);
  cfBuffer = lines.pop() || '';
  for (const line of lines) {
    if (!line.trim()) continue;
    cfTail.push(line);
    if (cfTail.length > 40) cfTail.shift();
    try {
      fs.appendFileSync(cfLogPath(), `${new Date().toISOString()} ${line}\n`, 'utf8');
    } catch {
      /* ignore */
    }
  }
}

function cloudflaredFailure(code) {
  const text = cfTail.join('\n');
  const last = [...cfTail].reverse().find((l) => /ERR|error|failed|429/i.test(l)) || cfTail[cfTail.length - 1] || '';
  if (/429|Too Many Requests/i.test(text)) {
    return 'Cloudflare 临时隧道被限流（429）。这是无账号快速隧道的服务端限制，请稍后重试，或改用命名隧道。';
  }
  if (/failed to request quick Tunnel/i.test(text)) {
    return `Cloudflare 拒绝创建临时隧道：${last.slice(0, 160)}`;
  }
  if (/no such host|network is unreachable|context deadline exceeded|i\/o timeout|timeout/i.test(text)) {
    return '无法连接 Cloudflare 边缘节点，请检查网络或代理后重试。';
  }
  return `cloudflared 已退出（代码 ${code}）${last ? `：${last.slice(0, 160)}` : ''}。日志：${cfLogPath()}`;
}

function startTunnel() {
  if (!online) {
    lastError = '请先开启联机服务';
    broadcast();
    return Promise.resolve(state());
  }
  if (tunnel?.url) return Promise.resolve(state());
  if (tunnelBusy) return Promise.resolve(state());
  if (tunnelProvider === 'tailscale') return startTailscale();
  const bundled = bundledBin('cloudflared.exe');
  const exe = bundled || 'cloudflared';
  tunnelBusy = true;
  lastError = '';
  cfTail = [];
  cfBuffer = '';
  try {
    fs.appendFileSync(cfLogPath(), `\n===== ${new Date().toISOString()} ${exe} =====\n`, 'utf8');
  } catch {
    /* ignore */
  }
  broadcast();
  return new Promise((resolve) => {
    let proc;
    try {
      proc = spawn(exe, ['tunnel', '--url', `http://127.0.0.1:${port}`, '--no-autoupdate'], {
        windowsHide: true,
      });
    } catch (e) {
      tunnelBusy = false;
      lastError = `无法启动内置 cloudflared：${e.message}`;
      broadcast();
      resolve(state());
      return;
    }
    let settled = false;
    const finish = (url, error) => {
      if (settled) return;
      settled = true;
      tunnelBusy = false;
      if (url) {
        tunnel = { provider: 'cloudflare', proc, url };
        lastError = '';
      } else {
        lastError = error || '公网隧道启动失败';
        try {
          proc.kill();
        } catch {
          /* ignore */
        }
      }
      broadcast();
      resolve(state());
    };
    const onData = (buf) => {
      const text = String(buf);
      recordCloudflared(text);
      const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
      if (match) finish(match[0]);
    };
    proc.on('error', (e) => {
      lastError = `无法启动内置 cloudflared：${e.message}。请确认应用目录下 bin/cloudflared.exe 存在。`;
      tunnelBusy = false;
      broadcast();
      resolve(state());
    });
    proc.stdout?.on('data', onData);
    proc.stderr?.on('data', onData);
    proc.once('exit', (code) => {
      if (!settled) {
        finish(null, cloudflaredFailure(code));
      } else if (tunnel?.proc === proc) {
        tunnel = null;
        lastError = '公网隧道已断开，可重新生成。';
        broadcast();
      }
    });
    setTimeout(() => finish(null, `公网隧道 25 秒内未就绪。日志：${cfLogPath()}`), 25_000);
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 720,
    title: APP_TITLE,
    backgroundColor: '#fdf6fb',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadURL(`http://127.0.0.1:${port}/`);
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('desktop:state', () => state());

ipcMain.handle('desktop:set-online', async (_e, value) => {
  const next = !!value;
  if (next === online && serving) return state();
  online = next;
  saveConfig();
  await applyOnline();
  if (!online) await stopTunnel();
  broadcast();
  return state();
});

ipcMain.handle('desktop:tunnel-start', () => startTunnel());
ipcMain.handle('desktop:tunnel-stop', async () => {
  await stopTunnel();
  broadcast();
  return state();
});
ipcMain.handle('desktop:set-tunnel-provider', async (_e, value) => {
  const next = value === 'tailscale' ? 'tailscale' : 'cloudflare';
  if (next === tunnelProvider) return state();
  tunnelProvider = next;
  saveConfig();
  await stopTunnel();
  tailscaleChecked = false;
  lastError = '';
  broadcast();
  return state();
});
ipcMain.handle('desktop:install-tailscale', async () => {
  const installer = tailscaleInstaller();
  if (!installer) {
    lastError = '未找到内置的 Tailscale 安装包（bin/tailscale-setup.exe）。';
    broadcast();
    return state();
  }
  const err = await shell.openPath(installer);
  if (err) lastError = `无法启动 Tailscale 安装程序：${err}`;
  else lastError = '';
  broadcast();
  return state();
});
ipcMain.handle('desktop:refresh-tailscale', () => {
  tailscaleChecked = false;
  tailscalePathCache = null;
  broadcast();
  return state();
});
ipcMain.handle('desktop:open-tunnel-setup', async () => {
  if (!tailscaleActionUrl || !/^https:\/\/login\.tailscale\.com\//i.test(tailscaleActionUrl)) return false;
  try {
    await shell.openExternal(tailscaleActionUrl);
    return true;
  } catch {
    return false;
  }
});
ipcMain.handle('desktop:copy', (_e, text) => {
  clipboard.writeText(String(text || ''));
  return true;
});
ipcMain.handle('desktop:open', (_e, url) => {
  if (/^https?:/i.test(String(url))) shell.openExternal(String(url));
  return true;
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    loadConfig();
    try {
      await pickPort();
      await applyOnline();
    } catch (e) {
      lastError = e.message || String(e);
    }
    const smoke = process.argv.includes('--smoke');
    if (smoke) {
      console.log(`[smoke] online=${online} port=${port} error=${lastError}`);
      const ok = await waitHealth(6000);
      console.log(`[smoke] health=${ok ? 'ok' : 'fail'} url=http://127.0.0.1:${port}/`);
      app.quit();
      return;
    }
    createWindow();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('before-quit', async () => {
    quitting = true;
    await stopTunnel();
    await stopServing();
  });
}

void quitting;