import {defineConfig} from '@playwright/test'
import base from '../playwright.config'
import {tournamentGroupFilters} from './fixtures/mobile-tournament-groups'

const groupFilters=tournamentGroupFilters(process.env.PLAYWRIGHT_TOURNAMENT_GROUP)

export default defineConfig({...base,testDir:'./e2e',webServer:undefined,
 projects:base.projects!.filter(project=>['mobile-chrome','mobile-webkit'].includes(project.name!))
  .map(project=>({...project,...groupFilters,testMatch:'**/mobile-tournaments.e2e.ts'})),
})
