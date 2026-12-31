import {tiqSkills,type TiqSkillId} from '../../lib/tiq-assessment-skills'
import type {Format} from '../../lib/tiq-performance'
import {type CalendarOccurrence,shiftCalendarDay} from './calendar-data'
import {matchWarmup} from './match-warmup'
import {matchIQ,recordFor,rematchPlan,opponentLabel,adjustmentDetail,rematchChange} from './match-iq'
import {tennisDna} from './tiq-dna'
import {readMatchFocus,readTakeaway,takeawaySkill} from './tiq-match-focus'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import type {ReviewCard} from './tiq-match-review'
import {courtReplay,practiceProof} from './tiq-practice-impact'
import type {CountedPractice} from './tiq-practice-progress'
import type {PracticeForMatch} from './tiq-coach-loop'
import {plays} from './match-tactics'
import {matchPriorities} from './match-priorities'

export function playerProfile(owner:string,cards:readonly ReviewCard[],today:string,format:Format,
 practices:CountedPractice[],assessmentDrill?:string){
 const dna=tennisDna(owner,cards,today,format)
 const iq=matchIQ(owner,cards,format,today,practices)
 const {week,practice,focus,basis,later}=iq.coaching
 const recentFocus=focus&&basis!=='history'?focus:undefined
 const assessment=tiqSkills.find(s=>s.drill.id===assessmentDrill)
 const saved=readMatchFocus(owner,today,format)
 const skill=saved??recentFocus??dna.focus??assessment
 const source=saved?'Saved for today':recentFocus?basis==='practice'?'Latest drill':basis==='work'?'Review focus':'Recent strength':
  dna.focus?'Tennis DNA':assessment?'Self-assessment':''
 const transfer=!!skill&&skill===focus&&later
 const {wins,losses}=recordFor(iq.recent)
 const next=dna.missing??iq.recent.find(row=>!row.best&&!row.work)?.card
 const proof=skill&&practiceProof(owner,cards,practices,today,format,skill.drill.id)
 return {format,dna,skill,source,transfer,saved,wins,losses,next,proof,week:week.length,practice:practice.length,
  partners:iq.partners.length,recent:iq.recent.length}
}
export type PlayerProfile=ReturnType<typeof playerProfile>

// Include only chosen facts. The only free text is written later by the player
// in Coach Messages. No partner labels, opponents, coach notes or locations.
export function profileHighlights(p:PlayerProfile,loaded:boolean){
 const options:{id:string;label:string;text:string}[]=[]
 if(p.skill)options.push({id:'focus',label:'Focus · '+p.skill.skill,text:'I’m working on my '+p.skill.skill.toLowerCase()+'.'})
 if(p.dna.style)options.push({id:'style',label:'Strength · '+p.dna.style.skill,
  text:'My match reviews point to '+p.dna.style.skill.toLowerCase()+' as a strength.'})
 if(p.recent)options.push({id:'form',label:'Recent record · '+p.wins+'W · '+p.losses+'L',
  text:'My recent record is '+p.wins+'–'+p.losses+'.'})
 if(loaded&&p.practice){
  const count=p.practice+' drill'+(p.practice===1?'':'s')
  options.push({id:'practice',label:'Practice · '+count+' in 7 days',text:'I logged '+count+' in the last 7 days.'})
 }
 return options
}
export function profileDraft(p:PlayerProfile,loaded:boolean,checked:string[]){
 const lines=profileHighlights(p,loaded).filter(item=>checked.includes(item.id)).map(item=>item.text)
 return lines.length?['My '+p.format+' update',...lines,'What should I try next?'].join('\n'):''
}

export function competitionWindow(events:readonly CalendarOccurrence[],today:string){
 const until=shiftCalendarDay(today,6)
 return events.filter(event=>event.source==='competition'&&event.competitionMatch&&event.readiness==='Available'&&
  !event.matchNeedsReply&&event.date>=today&&event.date<=until)
  .sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
}
// Match focus is keyed by date and format. Do not imply it identifies
// a particular court if another fixture might use that same prompt.
export function canSaveOpener(events:readonly CalendarOccurrence[],event:CalendarOccurrence,today:string){
 if(!event.scorecardFormat||!competitionWindow([event],today).length)return false
 const matches=events.filter(row=>row.source==='competition'&&row.date===event.date&&
  (!row.scorecardFormat||row.scorecardFormat===event.scorecardFormat))
 return matches.length===1&&matches[0].key===event.key&&matches[0].scorecardFormat===event.scorecardFormat&&
  matches[0].time===event.time&&matches[0].timeZone===event.timeZone&&matches[0].title===event.title&&
  matches[0].competitionMatch?.opponent===event.competitionMatch?.opponent&&!!competitionWindow(matches,today).length
}
// Match the recorded opponent label only. Never infer a person from a draw
// slot, partial name or a team label.
export function eventBrief(owner:string,cards:readonly ReviewCard[],today:string,event:CalendarOccurrence,format:Format,
 practices:CountedPractice[],practiceForMatch?:PracticeForMatch){
 if(!competitionWindow([event],today).length||event.scorecardFormat&&event.scorecardFormat!==format)return
 const iq=matchIQ(owner,cards,format,today,practices)
 const label=opponentLabel(event.competitionMatch?.opponent??'')
 const prior=label&&event.scorecardFormat===format?
  iq.opponents.find(group=>group.label.toLowerCase()===label.toLowerCase()):undefined
 const look=prior&&rematchPlan(prior.entries)
 const record=prior&&recordFor(prior.entries)
 const rival=label&&event.scorecardFormat===format?{
  label,record,lastChange:prior&&rematchChange(owner,prior.entries),
  keep:look?.keep?{value:look.keep.value,days:look.keep.days}:undefined,
  adjust:look?.adjust?{value:look.adjust.value,days:look.adjust.days}:undefined,
  cue:adjustmentDetail(owner,look?.adjust)?.court
 }:undefined
 const saved=readMatchFocus(owner,event.date,format)
 // Use the same explicit warm-up as today's Match Day plan. Never suggest a
 // different coached drill over a player's scorecard choice.
 const latest=iq.recent[0]?.card
 const key=event.scorecardFormat===format&&latest&&latest.match_date>=shiftCalendarDay(today,-27)?readTakeaway(owner,latest.id):null
 const selected=takeawaySkill(key,format)
 const chosen=selected&&(!saved||saved.id===selected)?tiqSkills.find(s=>s.id===selected):undefined
 const personal=saved??chosen??look?.strength??look?.work
 const reviewed=!chosen&&event.scorecardFormat===format?practiceForMatch?.(event.date,format):undefined
 const attempt=!chosen&&event.scorecardFormat===format?courtReplay(owner,cards,practices,today,format,event.date):undefined
 const replay=attempt&&(!personal||personal.id===attempt.skill.id)?attempt:undefined
 const carry=!replay&&reviewed&&reviewed.date===event.date&&reviewed.format===format&&(!personal||personal===reviewed.skill)?reviewed:undefined
 const focus=personal??replay?.skill??carry?.skill??iq.coaching.focus??look?.focus??tiqSkills.find(s=>s.id==='return')!
 const basis=replay?(saved?'Saved focus':'From practice')+' · '+replay.detail.label:saved?'Saved focus':chosen?'Your last warm-up choice':look?.strength?'Strength in this matchup':look?.work?'Practice pick in this matchup':
  carry?'After practice · '+carry.summary:iq.coaching.focus?'Your recent focus':'Suggested opener'
 const drill=(chosen&&LEVEL_UP_CARDS.find(c=>c.id===key))??focus.drill
 const proof=replay?.proof??(event.scorecardFormat?practiceProof(owner,cards,practices,today,format,drill.id,event.date):undefined)
 const {warm,priorities}=matchPriorities(owner,cards,today,format,focus.id,replay?.detail)
 const routine=matchWarmup({format,skill:focus,warm,first:priorities[0].cue,follow:priorities[1],reset:priorities[2].cue,rival})
 return {focus,drill,record,label,basis,proof,carry,replay,priorities,warm,rival,routine,opener:priorities[0].cue,reset:priorities[2].cue,
  partner:format==='doubles'?priorities[1].cue:undefined}
}

export function pairStrategy(a:TiqSkillId,b:TiqSkillId){
 const has=(id:TiqSkillId)=>a===id||b===id
 if(has('serve')&&has('net'))return 'Serve down the T. Signal the poach before the toss and cover the open side.'
 if(has('return')&&has('net'))return 'Return low crosscourt. Have the net player close on the first floating reply.'
 if(has('movement'))return 'Shift together on the first deep ball. Call the switch early on a lob.'
 if(has('points'))return 'Agree on a first play at 30–30 and use the middle as your reset.'
 return plays[has('rally')?'rally':a].doubles+' '+plays[b].pair
}
