import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/cli.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  outDir: 'dist',
  clean: true,
  dts: false,
  fixedExtension: false,
  deps: {
    alwaysBundle: [/^@aideck\//],
  },
  banner: {
    js: '#!/usr/bin/env node',
  },
});
