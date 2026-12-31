import { defineConfig } from 'vitest/config'
import { readFileSync } from 'node:fs'
const version = JSON.parse(readFileSync('package.json','utf-8')).version
export default defineConfig({
  base: './', publicDir: 'assets',
  define: { __VERSION__: JSON.stringify(version) },
  build: { license: { fileName: 'THIRD_PARTY_LICENSES.md' }, target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 950 },
  server: { host: '127.0.0.1' }, preview: { host: '127.0.0.1' },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
})
