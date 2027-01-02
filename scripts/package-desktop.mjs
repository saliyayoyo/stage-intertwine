/**
 * 离线组装桌面便携版（不依赖 electron-builder / 外网）：
 *   桌面版/<产品名>_v<版本>_桌面版/
 * 依赖已安装的 node_modules/electron/dist 与 desktop/relay.cjs。
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** 递归复制目录（逐文件 copyFileSync；部分 Node 版本在 Windows 上对大目录使用 cpSync 会异常退出） */
function copyDir(src, dst) {
  mkdirSync(dst, { recursive: true });
  for (const name of readdirSync(src)) {
    const from = join(src, name);
    const to = join(dst, name);
    if (statSync(from).isDirectory()) copyDir(from, to);
    else copyFileSync(from, to);
  }
}

function copyFile(src, dst) {
  mkdirSync(join(dst, '..'), { recursive: true });
  copyFileSync(src, dst);
}

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const product = pkg.productName || pkg.name;
const outDir = join('桌面版', `${product}_v${pkg.version}_桌面版`);
/** --refresh：目标目录已存在但部分系统文件被占用时，原地补齐 / 覆盖运行文件（跳过被锁定的 default_app.asar） */
const refresh = process.argv.includes('--refresh');

if (existsSync(outDir) && !refresh) {
  console.error(`目标已存在：${outDir}（请先改名或移走，脚本不会覆盖）`);
  process.exit(1);
}
if (!existsSync(join('node_modules', 'electron', 'dist', 'electron.exe'))) {
  console.error('缺少 Electron 运行时：node_modules/electron/dist');
  process.exit(1);
}
if (!existsSync(join('desktop', 'relay.cjs'))) {
  console.error('缺少 desktop/relay.cjs，请先执行 npm run desktop:relay');
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
if (refresh) {
  // 原地覆盖 Electron 运行时文件；default_app.asar 可能被系统占用，保留原文件不动
  for (const name of readdirSync(join('node_modules', 'electron', 'dist'))) {
    if (name === 'default_app.asar' && existsSync(join(outDir, 'resources', 'default_app.asar'))) continue;
    const from = join('node_modules', 'electron', 'dist', name);
    const to = join(outDir, name);
    if (statSync(from).isDirectory()) copyDir(from, to);
    else copyFile(from, to);
  }
  if (existsSync(join(outDir, 'electron.exe'))) renameSync(join(outDir, 'electron.exe'), join(outDir, `${product}.exe`));
} else {
  copyDir(join('node_modules', 'electron', 'dist'), outDir);
  renameSync(join(outDir, 'electron.exe'), join(outDir, `${product}.exe`));
}

const appDir = join(outDir, 'resources', 'app');
mkdirSync(join(appDir, 'desktop'), { recursive: true });
mkdirSync(join(appDir, 'node_modules'), { recursive: true });

for (const file of ['main.cjs', 'preload.cjs', 'relay.cjs']) {
  copyFile(join('desktop', file), join(appDir, 'desktop', file));
}
copyDir('dist', join(appDir, 'dist'));
if (existsSync(join('desktop', 'bin'))) {
  copyDir(join('desktop', 'bin'), join(appDir, 'bin'));
}
copyDir(join('node_modules', 'ws'), join(appDir, 'node_modules', 'ws'));

writeFileSync(
  join(appDir, 'package.json'),
  JSON.stringify(
    {
      name: pkg.name,
      version: pkg.version,
      productName: product,
      description: pkg.description,
      main: 'desktop/main.cjs',
      type: 'module',
    },
    null,
    2,
  ),
  'utf8',
);

writeFileSync(
  join(outDir, '启动说明.txt'),
  `${product} V${pkg.version} · 桌面版
=================================

启动
----
双击「${product}.exe」。

内置联机服务
------------
应用自带中继，不需要另开终端。
「设置 → 其他 → 桌面版 · 联机服务」可以：
- 开启 / 关闭本机联机服务（关闭后隐藏联机入口，好友无法连入）
- 复制局域网邀请地址（同一 Wi-Fi 好友直接在浏览器打开）
- 公网通道：内置 cloudflared；Tailscale Funnel 已内置安装包，设置里可直接安装（需管理员权限与联网）

跨地区
------
1. 在「桌面版 · 联机服务」里点「生成公网地址」；
2. 把得到的 https 地址发给好友；
3. 好友在联机大厅「服务器」填 wss://…/ws，再输入房间码加入。


存档位置
--------
%APPDATA%\\${product}\\
- desktop.json   联机开关与端口
- 回放\\          联机战报

注意
----
- 双方必须使用同一版本（V${pkg.version}）；原创版与同人版卡池不同，不能互连。
- 房间码就是权限，适合朋友 / 网友约战，没有账号与匹配。
- 首次启动 Windows 防火墙询问时，请允许「专用网络」。
`,
  'utf8',
);

console.log(`桌面版已生成：${outDir}`);
console.log(`可执行文件：${join(outDir, `${product}.exe`)}`);