import {defineConfig} from '@playwright/test'
import base from '../playwright.config'
import {tournamentGroupFilters} from './fixtures/mobile-tournament-groups'

const group=process.env.PLAYWRIGHT_TOURNAMENT_GROUP

export default defineConfig({...base,testDir:'./e2e',webServer:undefined,
 projects:base.projects!.filter(project=>['mobile-chrome','mobile-webkit'].includes(project.name!))
  // Keep the existing draw allocations; new knockout journeys use spare assessment capacity.
  .map(project=>({...project,...tournamentGroupFilters(group==='draw-main'&&project.name==='mobile-chrome'?'draw-main-chromium':group),testMatch:'**/mobile-tournaments.e2e.ts'})),
})
