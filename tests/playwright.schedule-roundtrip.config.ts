import {defineConfig,devices} from '@playwright/test'
export default defineConfig({testDir:'./e2e',testMatch:'schedule-reminder-roundtrip.e2e.ts',outputDir:'../tmp/schedule-roundtrip-results',timeout:45000,workers:1,retries:0,maxFailures:1,reporter:'list',projects:[{name:'mobile-chrome',use:{...devices['Pixel 7']}},{name:'mobile-webkit',use:{...devices['iPhone 13']}}]})
