import {tiqSkills,type TiqSkillId} from '../../lib/tiq-assessment-skills'
import {shiftCalendarDay} from './calendar-data'
import {courtStory} from './court-recap'
import {plays} from './match-tactics'
import {readReview,reviewFingerprint,scorecardRecommendation,type ReviewCard} from './tiq-match-review'
import {partnerNoteKey} from './tiq-progress-keys'
import {strategyLabel,timelineEvents} from './match-timeline'
import {fitsPractice,progressMatches,type CountedPractice} from './tiq-practice-progress'

type Skill=typeof tiqSkills[number]
type Side=ReviewCard['format']
type Partner={label:string;strength?:TiqSkillId}
const skill=(value:unknown)=>tiqSkills.find(s=>s.id===value)
const clean=(text:unknown)=>typeof text==='string'?text.trim().replace(/\s+/g,' '):''

// A nickname is a private grouping hint on one device. It is never used to
// resolve accounts, message another player, or change a submitted score.
export function savePartner(owner:string,card:ReviewCard,label:string,strength?:string){
 const name=clean(label)
 if(!owner||!card.id||card.format!=='doubles'||name.length>32||strength&&!skill(strength))return false
 try{
  const key=partnerNoteKey(owner,card.id)
  if(name)localStorage.setItem(key,JSON.stringify({match:reviewFingerprint(card),label:name,strength:strength||undefined}))
  else localStorage.removeItem(key)
  return true
 }catch{return false}
}
function readPartner(owner:string,card:ReviewCard):Partner|undefined{
 if(card.format!=='doubles')return
 try{
  const data=JSON.parse(localStorage.getItem(partnerNoteKey(owner,card.id))??'null')
  const label=clean(data?.label)
  if(label&&label.length<=32&&data.match===reviewFingerprint(card))return {label,strength:skill(data.strength)?.id}
 }catch{/* Optional local memory. */}
}
export type IqEntry={
 card:ReviewCard;sets:NonNullable<ReturnType<typeof courtStory>>['sets'];best?:Skill;work?:Skill;partner?:Partner;opponent:string;tight:boolean
 mixed?:Skill;strategy?:{label:string;result:'best'|'work'}
}
export function recordFor(rows:IqEntry[]){
 const wins=rows.filter(r=>r.card.outcome==='Won').length
 return {wins,losses:rows.length-wins}
}
// Equal counts are displayed together. Only a unique lead on separate
// dates qualifies as a repeated pattern. Skipped answers never count.
export function signals(rows:IqEntry[],field:'best'|'work'){
 const votes=rows.flatMap(r=>r[field]?[{day:r.card.match_date,value:r[field]}]:[])
 const tally=tiqSkills.map(value=>{
  const picked=votes.filter(v=>v.value.id===value.id)
  return {value,hits:picked.length,days:new Set(picked.map(v=>v.day)).size}
 }).filter(t=>t.hits).sort((a,b)=>b.hits-a.hits)
 const lead=tally[0]?.hits!==tally[1]?.hits?tally[0]:undefined
 return {total:votes.length,tally,lead,pattern:lead&&lead.days>=2?lead.value:undefined}
}
function byName(rows:IqEntry[],name:(row:IqEntry)=>string){
 const groups=new Map<string,{label:string;entries:IqEntry[]}>()
 for(const row of rows){
  const label=name(row)
  if(!label)continue
  const k=label.toLowerCase()
  const group=groups.get(k)??{label,entries:[]}
  group.entries.push(row)
  groups.set(k,group)
 }
 return Array.from(groups.values())
}
function latestPick(rows:IqEntry[],field:'work'|'best'){
 const answered=rows.filter(r=>r[field])
 return signals(answered.filter(r=>r.card.match_date===answered[0]?.card.match_date),field).lead?.value
}

// Draw placeholders describe a slot, never an opponent. Names are private
// log labels. Only case and whitespace are normalized, never parts of names.
export function opponentLabel(value:string){
 const name=clean(value)
 return /^(?:bye|tbd|tba|unknown|to be (?:announced|determined|confirmed)|opponent|winner of .+|loser of .+|[-–—?]+)$/i.test(name)?'':name
}

// Each day has one vote per question. An opposite review retires older
// answers for that skill. Do not order conflicting answers on the same day.
function matchupPick(rows:IqEntry[],field:'best'|'work'){
 const other=field==='best'?'work':'best'
 const picks=tiqSkills.flatMap(value=>{
  const reset=rows.find(row=>row[other]===value)?.card.match_date??''
  const hits=rows.filter(row=>row[field]===value&&row.card.match_date>reset)
  if(!hits.length)return []
  const date=hits[0].card.match_date
  const last=rows.filter(row=>row.card.match_date===date).length===1?hits[0].card:undefined
  return [{value,days:new Set(hits.map(row=>row.card.match_date)).size,date,last}]
 }).sort((a,b)=>b.days-a.days||b.date.localeCompare(a.date))
 const [lead,second]=picks
 if(!lead||second&&second.days===lead.days&&second.date===lead.date)return
 // If two patterns tie, only cite the most recent unambiguous pick.
 if(second?.days===lead.days)return lead.last?{...lead,days:1}:undefined
 return lead
}

export function rematchPlan(rows:IqEntry[]){
 const keep=matchupPick(rows,'best'),adjust=matchupPick(rows,'work')
 const strength=keep?.value,work=adjust?.value
 const tight=rows.filter(r=>r.tight).length
 const focus=strength??work??skill(tight?'points':'return')!
 return {strength,work,keep,adjust,tight,focus}
}

// Share only the selected court cue with the warm-up. A scorecard or a
// private note never needs to follow a player onto the clock.
export function adjustmentDetail(owner:string,adjust:ReturnType<typeof rematchPlan>['adjust']){
 const last=adjust?.last
 const pick=last&&scorecardRecommendation(owner,last,[last])
 return pick&&pick.next===adjust?.value&&pick.debrief?.answer==='work'?pick.debrief.selected:undefined
}

// Only carry an adjustment from the most recent meeting. Same-day
// matches have no reliable order. Never send the review to the game card.
export function rematchChange(owner:string,rows:IqEntry[]){
 const latest=rows[0]?.card
 if(!latest||latest.match_date===rows[1]?.card.match_date)return
 const review=readReview(owner,latest)
 const change=review?.change
 if(!change)return
 const pick=scorecardRecommendation(owner,latest,[latest],review)
 if(pick.next?.id!==change.area||pick.debrief?.answer!==change.result)return
 return {id:change.area,helped:change.result==='best',cue:pick.debrief.selected?.court}
}

// Only the selected group supplies score and review evidence. Set scores
// are already oriented to the player, including winner-first imports.
export function opponentReport(owner:string,model:MatchIQ,index:number){
 const group=model.opponents[index]
 if(!group)return
 const rows=group.entries
 const {format}=model
 const {keep,adjust,tight,focus}=rematchPlan(rows)
 const openerWins=rows.filter(({sets:[first]})=>first.us>first.them).length
 const deciders=rows.filter(r=>r.sets.length===3)
 const deciderWins=recordFor(deciders).wins
 const detail=adjustmentDetail(owner,adjust)
 const drill=adjust?.value.drill
 const indices=new Map(model.history.map((row,i)=>[row.card,i]))
 return {label:group.label,record:recordFor(rows),count:rows.length,openerWins,tight,lastChange:rematchChange(owner,rows),
  deciders:deciders.length,deciderWins,keep,adjust,focus,drill,detail,
  opening:plays[focus.id][format],change:detail?.court??(adjust?plays[adjust.value.id].reset:undefined),
  meetings:rows.map(({card,sets,best,work})=>({index:indices.get(card)!,
   day:card.match_date,outcome:card.outcome,best:best?.skill,work:work?.skill,
   score:sets.map(s=>s.breaker?'['+s.us+'–'+s.them+']':s.us+'–'+s.them).join(' ')}))}
}

export function chemistry(rows:IqEntry[]){
 const mine=signals(rows,'best').pattern??latestPick(rows,'best')
 const partner=latestPick(rows.map(r=>({...r,best:skill(r.partner?.strength)})),'best')
 const work=signals(rows,'work').pattern??latestPick(rows,'work')
 return {mine,partner,work}
}

export function matchIQ(owner:string,cards:readonly ReviewCard[],format:Side,today:string,practices:CountedPractice[]){
 const history:IqEntry[]=progressMatches(cards,today).flatMap(card=>{
  if(card.format!==format)return []
  const score=courtStory(card.score,card.outcome)
  if(!score)return []
  const review=readReview(owner,card),mixed=review?.work&&review.work===review.best
  return [{card,sets:score.sets,tight:score.tight,opponent:opponentLabel(card.opponent??''),partner:readPartner(owner,card),
   work:mixed?undefined:review?.work,best:mixed?undefined:review?.best,mixed:mixed?review?.best:undefined,
   strategy:review?.change?{label:strategyLabel(review.change,format,review.detail),result:review.change.result}:undefined}]
 })
 const recent=history.slice(0,10)
 const best=signals(recent,'best'),work=signals(recent,'work')
 const start=shiftCalendarDay(today,-6)
 const week=history.filter(r=>r.card.match_date>=start)
 const practice=practices.filter(p=>p.day>=start&&p.day<=today&&fitsPractice(p,format)).sort((a,b)=>b.time-a.time)
 const need=signals(week,'work').pattern??latestPick(week,'work')
 const hold=signals(week,'best').pattern??latestPick(week,'best')
 const focus=need??hold??practice[0]?.skill??work.pattern??best.pattern??latestPick(recent,'work')??latestPick(recent,'best')
 const picked=focus?week.filter(r=>r.work===focus||r.best===focus):[]
 const votes=need?week.filter(r=>r.work===need).length:hold?week.filter(r=>r.best===hold).length:0
 const last=practice.find(p=>p.skill.id===focus?.id)
 const later=!!last&&!!picked.length&&last.day>picked[0].card.match_date
 const basis=need?'work':hold?'best':practice.length?'practice':'history'
 const partners=byName(history,r=>r.partner?.label??'')
 const opponents=byName(history,r=>r.opponent)
 // Dates group simultaneous results without suggesting a sequence.
 const compatible=practices.filter(p=>p.day<=today&&fitsPractice(p,format)).sort((a,b)=>b.time-a.time)
 return {format,recent,history,best,work,opponents,partners,
  // Match prep also uses this model. Only assemble the full history on demand.
  get events(){return timelineEvents(history,compatible)},
  coaching:{week,practice,focus,basis,last,later,votes}}
}
export type MatchIQ=ReturnType<typeof matchIQ>
