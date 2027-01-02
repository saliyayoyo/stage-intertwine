import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    // 不自动清空 dist：部分环境禁止目录删除；产物文件名带哈希，不会覆盖冲突
    emptyOutDir: false,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
