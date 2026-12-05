import {defineConfig,devices} from '@playwright/test'
export default defineConfig({testDir:'./e2e',testMatch:'schedule-confirmation-links.e2e.ts',outputDir:'../tmp/schedule-confirmation-browser',timeout:45000,workers:1,retries:0,reporter:'list',use:{trace:'retain-on-failure'},projects:[{name:'mobile-chrome',use:{...devices['Pixel 7']}},{name:'mobile-webkit',use:{...devices['iPhone 13']}}]})
