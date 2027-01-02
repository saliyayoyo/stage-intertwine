import { build } from 'esbuild';

/**
 * 把服务端（含共演 / 21 点引擎）打包成单个 ESM 文件：
 *   server/dist/index.mjs
 * ws 保持外部依赖，由 node_modules 解析。
 */
await build({
  entryPoints: ['server/index.ts'],
  outfile: 'server/dist/index.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external: ['ws'],
  sourcemap: false,
  logLevel: 'info',
});