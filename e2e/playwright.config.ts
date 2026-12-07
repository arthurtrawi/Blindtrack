/**
 * Testes E2E: um navegador real (Chromium) usando o front compilado, a API e um
 * PostgreSQL de verdade. O Playwright liga tudo sozinho em portas próprias (5174 e 3100),
 * então pode rodar com o `npm run dev` ligado (5173 e 3000) sem conflito.
 */
import { defineConfig, devices } from '@playwright/test';
import { E2E } from './dados.mjs';

const CI = !!process.env.CI;
const pastaFront = '../e2e/.saida/front';

export default defineConfig({
  testDir: 'tests',
  outputDir: '.saida/resultados',
  // Os testes compartilham um banco: um de cada vez, em ordem.
  workers: 1,
  fullyParallel: false,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  // Folgado de propósito: VMs com pouca CPU (bcrypt + navegador) são lentas.
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { outputFolder: '.saida/relatorio', open: 'never' }]],
  use: {
    baseURL: E2E.front,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node iniciar-api.mjs',
      url: `${E2E.api}/health`,
      timeout: 180_000,
      reuseExistingServer: false,
      stdout: 'pipe',
    },
    {
      // Build de produção (o que o usuário final recebe), servido pelo `vite preview`.
      command: `npx vite build --logLevel warn --outDir ${pastaFront} --emptyOutDir && npx vite preview --outDir ${pastaFront} --port ${E2E.portaFront} --strictPort`,
      cwd: '../frontend',
      env: { VITE_API_URL: E2E.api },
      url: E2E.front,
      timeout: 180_000,
      reuseExistingServer: false,
    },
  ],
});
