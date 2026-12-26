import { defineConfig } from '@playwright/test';

const ci = !!process.env.CI, porta = process.env.PORTA ?? 4174;

export default defineConfig({
  testDir: 'testes',
  testMatch: '*.spec.mjs',
  fullyParallel: true,
  timeout: ci ? 60_000 : 30_000, // sem placa de vídeo, no GitHub, cada captura demora
  workers: ci ? 2 : 4,
  reporter: ci ? [['github'], ['list']] : 'list',
  // usa o navegador já instalado: Edge no Windows, Chrome no GitHub Actions
  use: { baseURL: `http://127.0.0.1:${porta}`, channel: ci ? 'chrome' : 'msedge' },
  webServer: { command: `node testes/servidor.mjs ${porta}`, url: `http://127.0.0.1:${porta}/`, reuseExistingServer: !ci },
});
