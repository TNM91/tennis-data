import {trainingContextLabel} from '../../lib/level-up/training-context'
import {tiqSkillLevels} from '../../lib/tiq-assessment-skills'
import type {TiqAssessment} from '../../lib/tiq-self-assessment'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {html} from './html'
import type {TrainingSession} from './level-up-data'
import {comparablePracticeDays,monthCoaching} from './month-coaching'
import {practiceGoals} from './practice-goal'
import {countedPractices,type CountedPractice} from './tiq-practice-progress'

// Take the last complete run for each skill, including setbacks. Two runs on the
// same court visit don't show how much carried over to another day.
export function monthSkillResults(owner:string,history:TrainingSession[],now:Date,assessments:TiqAssessment[]|null){
 const today=localCalendarDate(now)
 const start=today.slice(0,8)+'01'
 const practices=countedPractices(owner,history,now)
 const goals=practiceGoals(owner)
 const seen=new Set<string>()
 return practices.flatMap(latest=>{
  const {skill,day,context,result}=latest
  if(day<start||seen.has(skill.id))return []
  seen.add(skill.id)
  const cutoff=shiftCalendarDay(day,-28)
  const {prior,third}=comparablePracticeDays(practices,latest)
  const coaching=monthCoaching(latest,prior,third,today,goals.get(latest.sessionId))
  // A rating's calendar day has no reliable ordering within the day.
  const rating=(item?:TiqAssessment)=>item&&{date:item.date,level:tiqSkillLevels[item.answers[skill.id]]}
  const before=rating(assessments?.find(a=>a.date<day&&a.date>=cutoff))
  const after=rating(assessments?.find(a=>a.date>day&&a.date<=today))
  const snapshot=(p:CountedPractice)=>({day:p.day,clean:p.result.clean,attempts:p.result.attempts})
  // A monthly best needs a completed comparison day in this exact setup.
  const sameSetup=practices.filter(p=>p.day>=start&&p.skill.id===skill.id&&p.context===context&&
   p.result.version===result.version&&p.result.attempts===result.attempts&&p!==latest)
  const monthBest=sameSetup.some(p=>p.day<day)&&sameSetup.every(p=>p.time<latest.time&&p.result.clean<result.clean)
  return [{skill,context,mode:result.label,version:result.version,latest:snapshot(latest),coaching,monthBest,
   prior:prior&&snapshot(prior),third:third&&coaching.plateau?snapshot(third):undefined,
   before,after,current:rating(assessments?.[0]),ratingsAvailable:assessments!==null}]
 })
}

type SkillResult=ReturnType<typeof monthSkillResults>[number]
const stamp=(date:string)=>new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
const resultKey=(row:SkillResult)=>'week-pick-skill-'+row.skill.id

function headline(row:SkillResult){
 const {prior,latest}=row
 const change=prior?latest.clean-prior.clean:0
 const result=!prior?latest.clean+'/'+latest.attempts:!change?'Same score':(change>0?'+':'−')+Math.abs(change)+' clean '+(Math.abs(change)===1?'rep':'reps')
 return row.skill.skill+' · '+result
}

function scoreLine(value:SkillResult['latest']){
 return `<div class="month-reps"><time datetime="${value.day}">${stamp(value.day)}</time>
  <progress aria-hidden="true" max="${value.attempts}" value="${value.clean}"></progress>
  <b>${value.clean}/${value.attempts}</b></div>`
}

function skillRating({before,after,current}:SkillResult){
 if(before&&after)return `<div class="month-levels"><span>${stamp(before.date)}<b>${before.level}</b></span><span aria-hidden="true">→</span><span>${stamp(after.date)}<b>${after.level}</b></span></div>
  <span>Drill scores don’t change your self-rated TiQ.</span>`
 const prompt=before?'Rate your skill again on a day after this session to compare.':
  after?'Keep practicing and rate this skill again to compare.':
  current?'Compare ratings from the four weeks before practice and a later day.':'Complete a TiQ self-assessment to set a baseline.'
 return `${current?`<b>${current.level} · ${stamp(current.date)}</b>`:''}<span>${prompt}</span>`
}

function coachingHtml(row:SkillResult){
 const {coaching,skill}=row
 const change=coaching.version!==row.version
 const label=change?(coaching.version==='pressure'?'Try pressure':'Build control'):'Repeat'
 return `<div class="month-coaching">
   <small>Next practice</small>
   <b>${html(coaching.title)}</b>
   <span>${html([coaching.reason,coaching.target].filter(Boolean).join(' '))}</span>
   <button type="button" class="secondary" data-progress-control="${resultKey(row)}"
    data-history-version="${coaching.version}" data-repeat-setting="${html(row.context)}" data-skill-cue="${html(coaching.target)}"
    data-card="${skill.drill.id}" aria-label="${label}${change?' · ':' '}${html(skill.drill.title)}">${label}</button>
  </div>`
}

export function monthSkillsHtml(rows:SkillResult[]){
 if(!rows.length)return ''
 return `<details class="month-insight month-skills">
  <summary><span><small>Practice &amp; TiQ${rows.length>1?' · '+rows.length+' skills':''}</small><span data-skill-result aria-live="polite">${html(headline(rows[0]))}</span></span></summary>
  ${rows.length>1?`<label>Skill<select data-skill-select>${rows.map(({skill})=>`<option value="${skill.id}">${html(skill.skill)}</option>`).join('')}</select></label>`:''}
  ${rows.map((row,index)=>`<div class="month-skill" data-month-skill="${row.skill.id}" ${index?'hidden':''}>
   <div class="month-drill"><b>${html(row.skill.drill.title)}</b><span>${html(row.mode)} · ${html(trainingContextLabel(row.context))}</span></div>
   <small>Clean reps</small>
   <div>${row.third?scoreLine(row.third):''}${row.prior?scoreLine(row.prior):''}${scoreLine(row.latest)}</div>
   ${row.ratingsAvailable?`<small>Self-rated ${html(row.skill.skill)}</small>${skillRating(row)}`:''}
   ${coachingHtml(row)}
  </div>`).join('')}
 </details>`
}

export function bindMonthSkills(body:HTMLElement,rows:SkillResult[],returnTo:string){
 const panel=body.querySelector<HTMLDetailsElement>('.month-skills')
 if(!panel)return
 const select=panel.querySelector<HTMLSelectElement>('[data-skill-select]')
 const pick=(row:SkillResult)=>{
  if(select)select.value=row.skill.id
  panel.querySelector<HTMLElement>('[data-skill-result]')!.textContent=headline(row)
  panel.querySelectorAll<HTMLElement>('[data-month-skill]').forEach(el=>{el.hidden=el.dataset.monthSkill!==row.skill.id})
 }
 if(select)select.onchange=()=>pick(rows[select.selectedIndex]??rows[0])
 const previous=rows.find(row=>resultKey(row)===returnTo)
 if(previous){
  pick(previous)
  panel.open=true
 }
}
