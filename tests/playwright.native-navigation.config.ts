import {defineConfig} from '@playwright/test'
import base from '../playwright.config'
import {navigationGroupFilters} from './fixtures/mobile-navigation-groups'

const groupFilters=navigationGroupFilters(process.env.PLAYWRIGHT_NAVIGATION_GROUP)

export default defineConfig({...base,testDir:'./e2e',webServer:undefined,
 projects:base.projects!.filter(project=>['mobile-chrome','mobile-webkit'].includes(project.name!))
  .map(project=>({...project,...groupFilters,testMatch:'**/mobile-navigation.e2e.ts'})),
})
