/**
 * 重新打包分享包：
 *  - 网页版 zip：以当前 zip 为基底，替换 舞台交织.html（保留 README/文档/联机中继/截图）
 *  - 桌面版 zip：从当前 桌面版/<产品名>_v<版本>_桌面版/ 全量打包
 * 用法：node scripts/repack-share.mjs [日期YYYYMMDD]
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const product = pkg.productName || pkg.name;
const ver = pkg.version;
const date = process.argv[2] || '20261222';
const share = join(root, '分享包');
const archive = join(share, '归档');
mkdirSync(archive, { recursive: true });

// 用 Python 处理 zip（标准库，跨平台可靠）
const py = (code) => execFileSync('python', ['-c', code], { encoding: 'utf8', cwd: root });

// ── 网页版 zip ──
const webNew = join(share, `舞台交织_原创版_v${ver}_${date}.zip`);
const validBase = (p) => existsSync(p) && p !== webNew && statSync(p).size > 1_000_000;
const webCandidates = [
  ...readdirSync(share).filter((f) => f.includes(`原创版_v${ver}`) && !f.includes('桌面版') && f.endsWith('.zip')).sort().reverse().map((f) => join(share, f)),
  ...readdirSync(archive).filter((f) => f.includes(`原创版_v${ver}`) && !f.includes('桌面版') && f.endsWith('.zip')).sort().reverse().map((f) => join(archive, f)),
  // 跨版本升级时以最近一份旧版网页 zip 为基底，并统一改写内部根目录名
  ...readdirSync(share).filter((f) => f.includes('原创版_v') && !f.includes('桌面版') && f.endsWith('.zip')).sort().reverse().map((f) => join(share, f)),
  ...readdirSync(archive).filter((f) => f.includes('原创版_v') && !f.includes('桌面版') && f.endsWith('.zip')).sort().reverse().map((f) => join(archive, f)),
];
const basePath = webCandidates.find(validBase);
if (!basePath) throw new Error('找不到网页版基底 zip');
// 防止把目标文件自身当基底（会先截断自己导致 zip 损坏）
const folderName = `舞台交织_原创版_v${ver}`;
const htmlName = `${folderName}/舞台交织.html`;
const readmePath = join(root, 'README.md');
const deskReadmePath = join(root, '桌面版', `${product}_v${ver}_桌面版`, '启动说明.txt');
py(`
import zipfile, os
src = r'''${basePath}'''
dst = r'''${webNew}'''
html = r'''${join(root, '舞台交织.html')}'''
readme = r'''${readmePath}'''
deskreadme = r'''${deskReadmePath}'''
folder = '''${folderName}'''
name = '''${htmlName}'''
with zipfile.ZipFile(src) as zin, zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as zout:
    for item in zin.infolist():
        fn = item.filename
        top, sep, rest = fn.partition('/')
        if sep and top.startswith('舞台交织_原创版_v'):
            fn = folder + '/' + rest
        data = zin.read(item.filename)
        if fn == name:
            data = open(html, 'rb').read()
        elif fn == folder + '/README.md' and os.path.exists(readme):
            data = open(readme, 'rb').read()
        elif fn == folder + '/桌面版说明.txt' and os.path.exists(deskreadme):
            data = open(deskreadme, 'rb').read()
        zout.writestr(fn, data)
print('WEB', os.path.getsize(dst))
`);
console.log('网页版 zip ->', webNew);

// ── 桌面版 zip ──
const deskDir = join(root, '桌面版', `${product}_v${ver}_桌面版`);
if (!existsSync(deskDir)) throw new Error('找不到桌面版目录: ' + deskDir);
const deskNew = join(share, `舞台交织_原创版_v${ver}_桌面版_${date}.zip`);
const rootName = `${product}_v${ver}_桌面版`;
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else files.push(p);
  }
};
walk(deskDir);
py(`
import zipfile, os
root = r'''${deskDir}'''
dst = r'''${deskNew}'''
prefix = '''${rootName}'''
files = [${files.map((f) => `r'''${f}'''`).join(',')}]
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for f in files:
        arc = prefix + '/' + os.path.relpath(f, root).replace(os.sep, '/')
        z.write(f, arc)
print('DESK', os.path.getsize(dst), len(files))
`);
console.log('桌面版 zip ->', deskNew);
