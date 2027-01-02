import { build } from 'esbuild';

/**
 * 把联机中继打包成 CommonJS，供 Electron utilityProcess 直接 fork：
 *   desktop/relay.cjs
 * ws 保持外部依赖（随应用 node_modules 一起分发）。
 */
await build({
  entryPoints: ['server/index.ts'],
  outfile: 'desktop/relay.cjs',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  external: ['ws'],
  sourcemap: false,
  logLevel: 'info',
});