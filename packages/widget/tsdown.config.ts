import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  platform: 'browser',
  target: 'es2022',
  dts: true,
  minify: true,
  clean: true,
  outExtensions: () => ({ js: '.mjs', dts: '.d.mts' }),
})
