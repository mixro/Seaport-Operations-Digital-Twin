import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';
const local = '/opt/pw-browsers/chromium';
export default defineConfig({
  testDir: 'tests/e2e', timeout: 90_000, workers: 3, fullyParallel: true, reporter: 'line',
  use: { baseURL: 'http://localhost:4173', serviceWorkers: 'block', // only offline.spec.ts tests it
    launchOptions: { executablePath: existsSync(local) ? local : undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } },
  webServer: { command: 'npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: true },
});
