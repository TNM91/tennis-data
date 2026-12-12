import {defineConfig} from '@playwright/test'
import base from '../playwright.config'
import {tournamentGroupFilters} from './fixtures/mobile-tournament-groups'

const group=process.env.PLAYWRIGHT_TOURNAMENT_GROUP

export default defineConfig({...base,testDir:'./e2e',webServer:undefined,
 projects:base.projects!.filter(project=>['mobile-chrome','mobile-webkit'].includes(project.name!))
  // Chromium retains every draw case; eight Safari followups use the existing Match Day runner.
  .map(project=>({...project,...tournamentGroupFilters(group==='draw-main'&&project.name==='mobile-chrome'?'draw':group),testMatch:'**/mobile-tournaments.e2e.ts'})),
})
