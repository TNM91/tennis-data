import {playerMedals,personalMedalsHtml} from './player-medals'
import {bindChallenge,challengeDisclosure} from './partner-challenge'
import {firstPartyBuild} from './build-scope'
import {milestoneHtml} from './tiq-milestones-view'
import {localCalendarDate} from './calendar-data'
import {countedPractices,type CountedPractice} from './tiq-practice-progress'
import type {ReviewCard} from './tiq-match-review'
import {loadPersonalMatches} from './personal-match-data'
import {coachMedalsHtml} from './coach-medals'
import {monthlyMedal,mountMonthlyGoal,type GoalDrill} from './monthly-goal'
import {skillMonth} from './skill-month'
import {skillMonthTrophies} from './skill-month-view'
import {bindSeasonRecap} from './season-recap'
import {bindPlayerCard} from './player-profile-card'
import { weeklyMedal, weeklyHonors, weeklyChallenge } from './weekly-challenge'
import { loadTrainingHistory } from './level-up-data'
import { bindMedalCard, medalPreview } from './practice-medal-card'
import { type MedalTarget, nextPracticeMedal, teamPracticeMedal, medalHtml, practiceMilestone, weeklyStreak, weeklyStreakHtml, rememberPracticeAwards } from './practice-awards'
import { CapacitorHttp } from '@capacitor/core'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ACCOUNT_HELP_LINKS } from '../../lib/account-privacy'
import { competitionPlacements, readCompetitionTrophies, type CompetitionTrophy } from '../../lib/competition-trophies'
import { MEMBERSHIP_TIERS } from '../../lib/product-story'
import { tournamentDraftRevision } from '../../lib/native-tournament-draft-contract'
import { readSetupTracks, setupSteps, setupTracks, type SetupTrack } from '../../lib/setup-trophies'
import { openCompetitionTrophyShare } from './competition-trophy-share'
import { matchesTeamReleaseScope } from './first-party-team-transport'
import { html } from './match-details'
import { Browser } from './native-browser'
import { matchDate } from './recent-results'
import websiteUi from '../generated/website-ui.json'

export type SetupAction = 'scorecard' | 'training' | 'coach-workspace' | 'chats' | 'training-progress'

const actionLabels: Record<SetupAction, string> = {
  'training-progress': 'View training progress', scorecard: 'Open match log', training: 'Open Level Up', 'coach-workspace': 'Open Coach Hub', chats: 'Open Chats',
}

function trackHtml(track: SetupTrack) {
  const { award, steps } = setupTracks[track.tier]
  const next = steps.find(step => !track.done.includes(step))
  const nextStep = next ? setupSteps[next] : undefined
  const action = nextStep && 'action' in nextStep ? nextStep.action : undefined
  return `<article class="setup-trophy-card setup-milestone" data-unlocked="${!next}">
    <span class="setup-trophy-emblem" aria-hidden="true">${websiteUi.icons.tournaments}</span>
    <small>${MEMBERSHIP_TIERS[track.tier].name}</small><h3>${award}</h3>
    <p>${next ? `${track.done.length} of ${steps.length} complete` : 'Trophy unlocked'}</p>
    <progress value="${track.done.length}" max="${steps.length}" aria-label="${award} setup progress"></progress>
    <ol>${steps.map(step => `<li data-complete="${track.done.includes(step)}"><strong>${setupSteps[step].title}</strong>
      <small>${track.done.includes(step) ? 'Complete' : setupSteps[step].detail}</small></li>`).join('')}</ol>
    ${action ? `<button type="button" class="secondary" data-setup-action="${action}">${actionLabels[action]}</button>` : ''}
  </article>`
}

function readHonors(value: unknown) {
  try { return readCompetitionTrophies(value) } catch { return null }
}

function competitionHtml(trophies: CompetitionTrophy[] | null, profileLinked: unknown) {
  return trophies === null ? '<p>Couldn’t check competition honors. Refresh to try again.</p>' :
      trophies.length ? `<ul class="lab-competition-trophies">${trophies.map((trophy, index) => `<li class="setup-trophy-card competition-honor" data-placement="${trophy.placement}">
        <span class="honor-emblem" aria-hidden="true">${websiteUi.icons.tournaments}</span>
        <small class="honor-placement">${trophy.kind === 'league' ? 'League' : 'Tournament'} · ${competitionPlacements[trophy.placement]}</small>
        <strong class="honor-title">${html(trophy.name)}</strong>
        <small class="honor-details">${[trophy.division, matchDate(trophy.awardedOn)].filter(Boolean).map(html).join(' · ')}</small>
        <button type="button" class="secondary" data-share-honor="${index}" aria-label="Share honor for ${html(trophy.name)}">Share honor</button>
      </li>`).join('')}</ul>` : profileLinked === false ? `<p>Your account isn’t connected to a player profile. Trophies from app entries go to your TenAceIQ account. Support can help connect a player profile for other awards.</p>
        <button type="button" class="secondary" data-competition-help>Get help connecting your profile</button><p role="status" data-competition-help-status></p>` :
        `<p>No competition honors yet. If you expected an award, ask your organizer to check which account or player profile received it.</p>
        ${profileLinked === true ? '<button type="button" class="secondary" data-share-sample-honor>Try sharing a sample honor</button>' : ''}`
}

export function mountSetupTrophyCase(
  host: HTMLElement, client: SupabaseClient, owner: string, current: () => boolean,
  openAction: (action: SetupAction, trigger: HTMLButtonElement, drill?:GoalDrill & {medalTarget?:MedalTarget;onSaved:()=>void}) => void, reveal = false,
  openFeedback?: (trigger: HTMLButtonElement, assignmentId: string) => void,
  cards?:()=>readonly ReviewCard[],
  openSeasonPlan?:import('./tiq-season-view').SeasonPlan,
) {
  host.innerHTML = `<details class="lab-trophy-case" ${reveal ? 'open' : ''}>
    <summary><strong>Trophy Case</strong><span>Medals, awards & titles</span></summary>
    <section class="lab-next-medal" aria-label="Next medal" hidden></section>
    <p role="status" tabindex="-1" data-setup-status></p>
    <div data-player-profile-card></div>
    <section class="personal-medals"><button type="button" class="secondary trophy-action" aria-expanded="false"><span aria-hidden="true">${websiteUi.icons.tournaments}</span><span data-action-label>Monthly medals</span></button><div role="status" hidden></div></section>
    ${firstPartyBuild?challengeDisclosure(true):''}
    <div data-season-recap></div>
    <p role="status" data-medal-status hidden></p>
    <div data-coach-medals></div>
    <section aria-labelledby="lab-competition-trophies">
      <h3 id="lab-competition-trophies">Competition honors</h3>
      <p role="status" data-honors-status hidden></p>
      <div data-competition-awards></div>
      <div class="setup-trophy-card"><button type="button" class="secondary" data-open-trophy-claim
        aria-expanded="false" aria-controls="lab-trophy-claim">Claim doubles trophy</button>
        <form id="lab-trophy-claim" data-trophy-claim hidden>
          <p>Use the partner code from your tournament organizer.</p>
          <label>Partner code<input type="text" name="code" maxlength="36" required autocomplete="off" autocapitalize="off" spellcheck="false"></label>
          <button type="submit" class="secondary">Claim trophy</button>
          <p role="status" data-claim-status></p>
        </form>
      </div>
    </section>
    <section aria-label="Practice trophies" class="practice-honors">
      <h3>Practice trophies</h3>
      <div data-tiq-honors></div>
      <p role="status" data-practice-status></p>
      <div data-monthly-goal></div>
      <div data-skill-medals></div>
      <div data-practice-awards></div>
      <button type="button" class="secondary" data-practice-progress>View training progress</button>
    </section>
    <div data-setup-tracks></div>
    <button type="button" class="secondary" data-setup-refresh>Check Trophy Case</button>
  </details>`
  const disclosure = host.querySelector<HTMLDetailsElement>('details')!
  if(firstPartyBuild)bindChallenge(host,client,owner,()=>active()&&disclosure.open)
  const status = host.querySelector<HTMLElement>('[data-setup-status]')!
  const awards = host.querySelector<HTMLElement>('[data-competition-awards]')!
  const medals = host.querySelector<HTMLElement>('[data-coach-medals]')!
  const medalStatus = host.querySelector<HTMLElement>('[data-medal-status]')!
  medals.onclick = event => {
    const button = event.target instanceof Element && event.target.closest<HTMLButtonElement>('button')
    if (!button || !active()) return
    if (button.dataset.medalFeedback) return openFeedback?.(button,button.dataset.medalFeedback)
    const list = button.nextElementSibling
    if (!(list instanceof HTMLOListElement)) return
    list.hidden = !list.hidden
    button.setAttribute('aria-expanded', String(!list.hidden))
  }
  const honorsStatus = host.querySelector<HTMLElement>('[data-honors-status]')!
  const tracksList = host.querySelector<HTMLElement>('[data-setup-tracks]')!
  const claimForm = host.querySelector<HTMLFormElement>('[data-trophy-claim]')!
  const claimToggle = host.querySelector<HTMLButtonElement>('[data-open-trophy-claim]')!
  const claimButton = claimForm.querySelector<HTMLButtonElement>('button[type="submit"]')!
  const claimStatus = claimForm.querySelector<HTMLElement>('[data-claim-status]')!
  const refresh = host.querySelector<HTMLButtonElement>('[data-setup-refresh]')!
  const active = () => host.isConnected && current()
  let hasLoadedHonors = false
  let isOpen = disclosure.open

  async function claimTrophy() {
    if (!active() || claimButton.disabled) return
    const code = String(new FormData(claimForm).get('code') ?? '').trim().toLowerCase()
    if (!tournamentDraftRevision(code)) {
      claimStatus.textContent = 'Check the partner code and try again.'
      return
    }
    claimButton.disabled = true
    refresh.disabled = true
    claimStatus.textContent = 'Checking partner code…'
    try {
      const session = await client.auth.getSession()
      if (!active() || session.error || session.data.session?.user.id !== owner) throw Error('Account changed')
      const response = await CapacitorHttp.post({
        url: 'https://www.tenaceiq.com/api/mobile/first-party/tournaments/trophy/claim',
        headers: { Authorization: `Bearer ${session.data.session.access_token}`, 'Content-Type': 'application/json' },
        data: { code }, responseType: 'json', disableRedirects: true, connectTimeout: 12000, readTimeout: 15000,
      })
      const latest = await client.auth.getSession()
      if (!active() || latest.error || latest.data.session?.user.id !== owner) return
      if (response.status === 404 && response.data?.scope === 'first-party') {
        claimStatus.textContent = 'This code is unavailable. Ask your organizer to check it.'
        return
      }
      if (response.status !== 200 || response.data?.scope !== 'first-party' ||
          response.data.ok !== true || response.data.owner !== owner || typeof response.data.trophyId !== 'string') {
        throw Error('Claim unavailable')
      }
      claimForm.reset()
      claimForm.hidden = true
      claimToggle.setAttribute('aria-expanded', 'false')
      claimStatus.textContent = ''
      refresh.disabled = false
      const trophies = await load()
      if (active()) {
        status.textContent = trophies?.some(trophy => trophy.id === response.data.trophyId)
          ? 'Champion trophy added.' : 'Trophy claimed. Refresh to see it in your Trophy Case.'
        if (disclosure.open) status.focus()
      }
    } catch {
      if (active()) claimStatus.textContent = 'Couldn’t confirm the claim. Try the same partner code again.'
    } finally {
      if (active()) { claimButton.disabled = false; refresh.disabled = false }
    }
  }

  async function readTrophyCase() {
    const session = await client.auth.getSession()
    if (!active() || session.error || session.data.session?.user.id !== owner) throw Error('Account changed')
    const response = await CapacitorHttp.get({
      url: 'https://www.tenaceiq.com/api/mobile/first-party/setup',
      headers: { Authorization: `Bearer ${session.data.session.access_token}` },
      responseType: 'json', disableRedirects: true, connectTimeout: 12000, readTimeout: 30000,
    })
    const latest = await client.auth.getSession()
    const data = response.data
    if (!active() || latest.error || latest.data.session?.user.id !== owner || response.status !== 200 ||
        data?.ok !== true || !matchesTeamReleaseScope(data, owner)) throw Error('Trophy Case unavailable')
    return data
  }

  const practiceProgress = host.querySelector<HTMLButtonElement>('[data-practice-progress]')!
  practiceProgress.onclick = () => { if (active()) openAction('training-progress', practiceProgress) }
  let practiceRequest = 0
  function loadPractice() {
    const practice=readPractice()
    const collection=host.querySelector<HTMLElement>('.personal-medals')!
    const toggle=collection.querySelector('button')!
    const results=collection.querySelector('div')!
    const version=practiceRequest
    let revision=0
    const visible=()=>active()&&collection.isConnected&&!results.hidden&&version===practiceRequest
    const showMedals=async()=>{
      const ticket=++revision
      if(!visible())return
      results.textContent='Checking your month…'
      try{
        const [rows,log]=await Promise.all([practice,loadPersonalMatches(client,owner,visible)])
        if(!visible()||ticket!==revision)return
        if(!rows)throw Error('Unavailable')
        const now=new Date()
        results.innerHTML=personalMedalsHtml(playerMedals(owner,now,rows,log),now)
      }catch{if(visible()&&ticket===revision)results.textContent='Monthly medals unavailable. Refresh Trophy Case to retry.'}
    }
    toggle.onclick=()=>{
      results.hidden=!results.hidden
      toggle.setAttribute('aria-expanded',String(!results.hidden))
      toggle.querySelector('[data-action-label]')!.textContent=results.hidden?'Monthly medals':'Close monthly medals'
      void showMedals()
    }
    if(!results.hidden)void showMedals()
    return practice
  }
  let practices:CountedPractice[]|undefined
  function syncMilestones(){
    if(!cards||!active()||!practices)return
    const slot=host.querySelector<HTMLElement>('[data-tiq-honors]')!
    const open=slot.querySelector('details')?.open
    slot.innerHTML=milestoneHtml(owner,cards(),localCalendarDate(),practices)
    if(open)slot.querySelector('details')!.open=true
  }
  async function readPractice() {
    const request = ++practiceRequest
    const label = host.querySelector<HTMLElement>('[data-practice-status]')!
    const list = host.querySelector<HTMLElement>('[data-practice-awards]')!
    const next=host.querySelector<HTMLElement>('.lab-next-medal')!
    next.hidden=true
    label.textContent = 'Checking practice results…'
    try {
      const rows = await loadTrainingHistory(client, owner, active)
      if (!active() || request !== practiceRequest) return
      const medals = rememberPracticeAwards(owner, rows)
      practices=countedPractices(owner,rows,new Date())
      const skill=skillMonth(owner,practices)
      skill?.record()
      host.querySelector<HTMLElement>('[data-skill-medals]')!.innerHTML=skillMonthTrophies(skill)
      syncMilestones()
      const pick=nextPracticeMedal(owner,rows,medals)
      if(pick){
        const {medal,title,cue}=pick
        const best=medal.id==='precision'?'Best session':medal.id==='streak'?'Best streak':medal.id==='rhythm'?'Best week':'Best progress'
        const progress=`${best} · ${medal.count} of ${medal.goal} ${medal.id==='precision'?'rounds':medal.goal===1?'day':'days'}`
        next.innerHTML=`${medalHtml({id:medal.id,tier:medal.next})}
          <div><small>Next medal · ${medal.next}</small><h4>${medal.name}</h4></div>
          <div class="medal-progress">
           <span>${progress}</span>
           <progress value="${medal.count}" max="${medal.goal}" aria-label="${medal.name} · ${progress}"></progress>
          </div>
          <p>${html(cue)}</p>
          <button type="button" class="secondary">Open ${html(title)}${pick.pressure?' · Pressure':''}</button>`
        const button=next.querySelector('button')!
        button.onclick=()=>{
          if(active()&&disclosure.open&&request===practiceRequest)
            openAction('training',button,{...pick,medalTarget:pick,onSaved:()=>{if(active())void loadPractice()}})
        }
        next.hidden=false
      }
      mountMonthlyGoal(host.querySelector<HTMLElement>('[data-monthly-goal]')!,owner,rows,active,
        (button,pick)=>openAction('training',button,{...pick,onSaved:()=>{if(active())void loadPractice()}}))
      label.textContent = medals.reduce((sum, item) => sum + item.rank, 0) + ' of ' + medals.length*3 + ' medals earned'
      weeklyChallenge(owner, rows)
      list.innerHTML = practiceMilestone(owner, rows) + weeklyStreakHtml(weeklyStreak(owner, rows)) + teamPracticeMedal(owner) + weeklyHonors(owner) + medals.map(item => `<article data-practice-id="${item.id}" data-earned="${item.rank > 0}">
        ${medalHtml(item)}
        <div><h4>${item.name}</h4><small>${item.tier || 'Bronze challenge'}</small></div>
        ${item.rank ? `<p class="medal-earned">${item.achievement}</p>` : ''}
        ${item.next ? `<p><strong>Next · ${item.next} · ${item.count} of ${item.goal}</strong>${item.detail}</p>
        <progress value="${item.count}" max="${item.goal}" aria-label="${item.name} progress toward ${item.next}"></progress>` : '<p><strong>Gold earned · All tiers complete</strong></p>'}
      </article>`).join('')
      const preview=(panel:HTMLElement|null,award:{name:string;tier:string})=>{
        if(!panel)return
        panel.insertAdjacentHTML('beforeend',medalPreview)
        panel.querySelector('summary')!.setAttribute('aria-label','Preview medal graphic for '+award.name)
        bindMedalCard(panel,owner,()=>active()&&disclosure.open&&host.contains(panel),[award])
      }
      for(const medal of medals)if(medal.rank)preview(list.querySelector('[data-practice-id="'+medal.id+'"]'),medal)
      preview(list.querySelector('[data-weekly-honor]'),weeklyMedal)
      preview(host.querySelector('[data-monthly-goal] .monthly-progress[data-earned=true]'),monthlyMedal)
      return rows
    } catch {
      if(active()&&request===practiceRequest){practices??=[];syncMilestones()}
      if (active() && request === practiceRequest) label.textContent = list.childElementCount ?
        'Showing your last practice results. Refresh to retry.' : 'Practice results unavailable. Refresh to retry.'
    }
  }

  let waitingForCard=false
  function previewCard(){
    if(!active())return
    const button=host.querySelector<HTMLButtonElement>('[data-player-profile-card]>button')
    if(disclosure.open&&button){
      waitingForCard=false
      if(button.getAttribute('aria-expanded')!=='true')button.click()
      button.focus({preventScroll:true})
      button.scrollIntoView({block:'start'})
      return
    }
    waitingForCard=true
    if(!disclosure.open)disclosure.open=true
    else if(!refresh.disabled)void load()
    disclosure.querySelector('summary')?.focus()
  }
  async function load() {
    if (!active() || refresh.disabled) return
    refresh.disabled = true
    const recap=host.querySelector<HTMLElement>('[data-season-recap]')!
    const playerCard=host.querySelector<HTMLElement>('[data-player-profile-card]')!
    playerCard.replaceChildren()
    recap.replaceChildren()
    const practice=loadPractice()
    claimButton.disabled = true
    status.textContent = 'Checking your Trophy Case…'
    try {
      const data = await readTrophyCase()
      if (!active()) return
      const tracks = readSetupTracks(data.tracks)
      const stale = data.coachMedals === null && medals.querySelector('.coach-medal')
      medalStatus.hidden = !stale
      medalStatus.textContent = stale ? 'Couldn’t refresh coach medals. Showing your last loaded awards.' : ''
      if (!stale) medals.innerHTML = coachMedalsHtml(data.coachMedals,Boolean(openFeedback))
      const trophies = readHonors(data.competitionTrophies)
      if(disclosure.open)bindPlayerCard(playerCard,client,owner,active,trophies??[],async()=>readCompetitionTrophies((await readTrophyCase()).competitionTrophies))
      if(waitingForCard&&disclosure.open)previewCard()
      bindSeasonRecap(recap,client,owner,active,practice,{trophies,medals:data.coachMedals},cards??(()=>[]),
        (button,pick)=>openAction('training',button,{...pick,onSaved:()=>{if(active())void load()}}),openSeasonPlan)
      if (trophies !== null || !hasLoadedHonors) {
        awards.innerHTML = competitionHtml(trophies, data.competitionProfileLinked)
        hasLoadedHonors = trophies !== null
        bindAwards(trophies)
      }
      honorsStatus.hidden = trophies !== null || !hasLoadedHonors
      honorsStatus.textContent = honorsStatus.hidden ? '' : 'Couldn’t check competition honors. Showing your last loaded awards.'
      tracksList.innerHTML = '<h3>Setup trophies</h3>' + tracks.map(trackHtml).join('')
      for (const button of tracksList.querySelectorAll<HTMLButtonElement>('[data-setup-action]')) {
        button.onclick = () => { if (active()) openAction(button.dataset.setupAction as SetupAction, button) }
      }
      status.textContent = ''
      refresh.textContent = 'Refresh Trophy Case'
      return trophies
    } catch {
      if (active()) {
        status.textContent = hasLoadedHonors ? 'Couldn’t refresh your Trophy Case. Showing your last loaded awards.' :
          'Couldn’t check your Trophy Case. Try again.'
      }
    } finally {
      if (active()) { claimButton.disabled = false; refresh.disabled = false }
    }
  }

  function bindAwards(trophies: CompetitionTrophy[] | null) {
    for (const button of awards.querySelectorAll<HTMLButtonElement>('[data-share-honor]')) {
      const trophy = trophies?.[Number(button.dataset.shareHonor)]
      if (trophy) button.onclick = () => openCompetitionTrophyShare(host, button, active, {
        kind: 'earned', trophy, owner,
        read: async () => {
          const fresh = readCompetitionTrophies((await readTrophyCase()).competitionTrophies)
          return fresh.find(honor => honor.id === trophy.id)
        },
      })
    }
    const sample = awards.querySelector<HTMLButtonElement>('[data-share-sample-honor]')
    if (sample) sample.onclick = () => openCompetitionTrophyShare(host, sample, active, { kind: 'sample' })
    const help = awards.querySelector<HTMLButtonElement>('[data-competition-help]')
    const helpStatus = awards.querySelector<HTMLElement>('[data-competition-help-status]')
    if (help && helpStatus) help.onclick = async () => {
      if (!active() || help.disabled) return
      help.disabled = true
      helpStatus.textContent = ''
      try { await Browser.open({ url: ACCOUNT_HELP_LINKS.support }) }
      catch { if (active()) helpStatus.textContent = 'Couldn’t open support. Email support@tenaceiq.com for help.' }
      finally { if (active()) help.disabled = false }
    }
  }

  claimForm.onsubmit = (event) => { event.preventDefault(); void claimTrophy() }
  claimToggle.onclick = () => {
    claimForm.hidden = !claimForm.hidden
    claimToggle.setAttribute('aria-expanded', String(!claimForm.hidden))
    if (!claimForm.hidden) claimForm.querySelector('input')?.focus()
  }
  refresh.onclick = () => { void load() }
  disclosure.ontoggle = () => {
    if(!disclosure.open)waitingForCard=false
    const partner=host.querySelector<HTMLDetailsElement>('[data-partner-week]')
    if(partner&&!disclosure.open)partner.open=false
    if(!disclosure.open)host.querySelector('[data-season-recap]')?.replaceChildren()
    if(!disclosure.open)host.querySelector('[data-player-profile-card]')?.replaceChildren()
    const reopened = disclosure.open && !isOpen
    isOpen = disclosure.open
    if (reopened) void load()
  }
  if (reveal) {
    disclosure.querySelector<HTMLElement>('summary')?.focus()
    void load()
  }
  return Object.assign(syncMilestones,{previewCard})
}
