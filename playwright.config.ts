import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './test/browser',
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4180/discobot-mirrorball/',
    trace: 'retain-on-failure', screenshot: 'only-on-failure',
    // GitHub's machines have no graphics card: the browser draws WebGL on the processor.
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] },
  },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'] } }, { name: 'phone', use: { ...devices['Pixel 7'] } }],
  webServer: { command: 'npx vite build && npx vite preview --host 127.0.0.1 --port 4180 --strictPort', url: 'http://127.0.0.1:4180/discobot-mirrorball/', timeout: 120_000 },
});
