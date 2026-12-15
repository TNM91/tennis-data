import { defineConfig, devices } from '@playwright/test'

const PORT = Number(process.env.PORT || 3000)
const externalBaseURL = process.env.PLAYWRIGHT_BASE_URL?.trim()
const baseURL = externalBaseURL || `http://localhost:${PORT}`

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.e2e.ts',
  outputDir: '.next/playwright-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  webServer: externalBaseURL
    ? undefined
    : {
        command: `npm run dev -- --port ${PORT}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mobile-chrome',
      use: { ...devices['Pixel 7'] },
    },
    {
      name: 'mobile-webkit',
      testMatch: ['**/mobile-apple-memberships.e2e.ts','**/mobile-google-memberships.e2e.ts','**/mobile-google-event-workspaces.e2e.ts','**/mobile-chat-poll-sheets.e2e.ts','**/mobile-chat-experience.e2e.ts','**/mobile-chat-management.e2e.ts','**/mobile-captain-workspace.e2e.ts','**/mobile-lab-scoreboard.e2e.ts','**/mobile-insights.e2e.ts','**/mobile-import-corrections.e2e.ts','**/mobile-competitions.e2e.ts','**/mobile-competition-readiness.e2e.ts','**/mobile-tournaments.e2e.ts','**/mobile-coach-workspace.e2e.ts','**/mobile-coach-tactics.e2e.ts','**/mobile-coach-complete.e2e.ts'],
      use: { ...devices['iPhone 13'] },
    },
  ],
})
