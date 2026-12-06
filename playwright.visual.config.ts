import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir:'tests/visual',workers:1,timeout:30_000,
  snapshotPathTemplate:'docs/visual-review/v3/baselines/{arg}{ext}',
  reporter:'list',
  use:{browserName:'chromium',locale:'es-PE',reducedMotion:'reduce',viewport:{width:1440,height:900},trace:'off',screenshot:'off',video:'off'},
  expect:{toHaveScreenshot:{animations:'disabled',maxDiffPixelRatio:.008,scale:'css'}},
});
