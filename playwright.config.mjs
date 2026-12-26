import { defineConfig, devices } from '@playwright/test';

const ISOLATED_SUPABASE_URL = 'http://127.0.0.1:54321';
const ISOLATED_SUPABASE_ANON_KEY = 'test-isolated-anon-key-not-production';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: 'list',
  use: {
    trace: 'on-first-retry'
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] }
    }
  ],
  webServer: [
    {
      command: 'npm run dev --workspace=@cabanas/web -- --port 5173 --strictPort',
      url: 'http://localhost:5173',
      reuseExistingServer: false,
      timeout: 60000,
      env: {
        ...process.env,
        VITE_SUPABASE_URL: ISOLATED_SUPABASE_URL,
        VITE_SUPABASE_ANON_KEY: ISOLATED_SUPABASE_ANON_KEY
      }
    },
    {
      command: 'npm run dev --workspace=@cabanas/admin -- --port 5174 --strictPort',
      url: 'http://localhost:5174',
      reuseExistingServer: false,
      timeout: 60000,
      env: {
        ...process.env,
        VITE_SUPABASE_URL: ISOLATED_SUPABASE_URL,
        VITE_SUPABASE_ANON_KEY: ISOLATED_SUPABASE_ANON_KEY,
        VITE_PUBLIC_SITE_URL: 'http://localhost:5173'
      }
    }
  ]
});
