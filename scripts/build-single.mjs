// 把 dist/ 的构建产物内联成单个 HTML，双击即可在浏览器打开（file:// 下 ES module 会被 CORS 拦截，所以必须内联）。
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
let html = readFileSync(join(dist, 'index.html'), 'utf8');

// 内联 CSS
html = html.replace(
  /<link[^>]*rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/g,
  (_m, file) => `<style>\n${readFileSync(join(dist, file), 'utf8')}\n</style>`,
);

// 内联 JS：保留 type="module"（内联 module 在 file:// 下可执行，且天然 defer，避免脚本先于 #root 执行）
html = html.replace(
  /<script[^>]*src="\.\/([^"]+)"[^>]*><\/script>/g,
  (_m, file) => {
    const code = readFileSync(join(dist, file), 'utf8').replace(/<\/script/gi, '<\\/script');
    return `<script type="module">\n${code}\n</script>`;
  },
);

const out = join(root, '舞台交织.html');
writeFileSync(out, html, 'utf8');
console.log('single-file build ->', out, `(${(Buffer.byteLength(html) / 1024).toFixed(0)} KB)`);
