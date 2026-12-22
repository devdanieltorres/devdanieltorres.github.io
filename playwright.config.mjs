import { defineConfig } from '@playwright/test';

const ci = !!process.env.CI;

export default defineConfig({
  testDir: 'testes',
  testMatch: '*.spec.mjs',
  fullyParallel: true,
  timeout: 20_000,
  workers: ci ? 2 : 4,
  reporter: ci ? [['github'], ['list']] : 'list',
  // usa o navegador já instalado: Edge no Windows, Chrome no GitHub Actions
  use: { baseURL: 'http://127.0.0.1:4174', channel: ci ? 'chrome' : 'msedge' },
  webServer: { command: 'node testes/servidor.mjs 4174', url: 'http://127.0.0.1:4174/', reuseExistingServer: !ci },
});
