import { defineConfig } from '@playwright/test'

const baseURL = process.env.TAD_QA_BASE_URL ?? 'http://127.0.0.1:3000'

export default defineConfig({
  testDir: './tad-qa',
  workers: 1,
  fullyParallel: false,
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  webServer: process.env.TAD_QA_BASE_URL
    ? undefined
    : [
        {
          command: 'npm run server',
          port: 5116,
          reuseExistingServer: true,
          env: {
            PORT: '5116',
            STOCKPILE_RESEED: '1',
          },
        },
        {
          command: 'npm run preview -- --port 3000',
          port: 3000,
          reuseExistingServer: true,
        },
      ],
})
