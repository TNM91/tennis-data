import {tiqSkills, type TiqSkillId} from '../../lib/tiq-assessment-skills'
import {localCalendarDate} from './calendar-data'
import {html} from './html'
import {medalHtml} from './practice-awards'
import {skillMonth,skillMonthLabel,skillTier,type SkillMonth} from './skill-month'
import type {CountedPractice} from './tiq-practice-progress'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {TrainingCoachWork} from './training-inbox-data'
import {coachGoalOffers,coachGoalCaption} from './skill-month-coach'
import {mountSkillSync} from './skill-month-sync-view'

type Skill=typeof tiqSkills[number]
type Choice=SkillMonth['options'][number]
type Goal=NonNullable<SkillMonth['goal']>
const daysLabel=(count:number)=>count+(count===1?' day':' days')
const medal=(tier:string)=>medalHtml({id:'improvement',tier})

function milestones(target:number,count:number){
 const steps=[1,Math.max(2,Math.ceil(target/2)),target].filter((day,i)=>i===2||day<target)
 return `<div class="skill-month-tiers">${steps.map(day=>
  `<span data-earned="${count>=day}">${skillTier(day,target)} · ${daysLabel(day)}</span>`).join('')}</div>`
}

function progress(goal:Goal,month:string){
 const {skill,target,tier,count}=goal
 return `<div class="skill-month-lead">${medal(tier)}
   <div><small>${skillMonthLabel(month)} · ${tier||'Skill goal'}</small><h3>${html(skill.drill.title)}</h3></div>
  </div>
  <div class="skill-month-count"><strong>${count} / ${target}</strong> practice ${count===1&&target===1?'day':'days'}</div>
  <progress aria-label="Monthly skill days" value="${Math.min(count,target)}" max="${target}"></progress>
  ${milestones(target,count)}`
}

export function skillMonthTrophies(state:SkillMonth|null){
 if(!state)return ''
 const {goal,past,month}=state
 if(!goal&&!past.length)return ''
 return `<div class="skill-month">
  <div class="skill-month-heading">Monthly skill medals</div>
  ${goal?progress(goal,month):''}
  ${past.length?`<details><summary>Past skill medals · ${past.length}</summary>
   ${past.map(row=>`<div class="skill-month-lead">${medal(row.tier)}<div><small>${skillMonthLabel(row.month)} · ${row.tier}</small>
    <b>${html(row.skill.drill.title)}</b><p>${daysLabel(row.count)} practiced</p></div></div>`).join('')}</details>`:''}
 </div>`
}

function targetOptions(option:Choice,target:number){
 return Array.from({length:option.max-option.count},(_,i)=>{
  const days=option.count+i+1
  return `<option value="${days}" ${days===target?'selected':''}>${daysLabel(days)}</option>`
 }).join('')
}

export function skillMonthEditor(client:SupabaseClient){
 let editing:{skill:TiqSkillId;target:number;month:string;offer?:string}|undefined
 return (host:HTMLElement,owner:string,practices:readonly CountedPractice[],suggestion:Skill|undefined,
  active:()=>boolean,start:(button:HTMLButtonElement,skill:Skill)=>void,work:TrainingCoachWork|null,
  openAssignment:(button:HTMLButtonElement,id:string)=>void)=>{
  const valid=()=>active()&&host.isConnected
  function draw(notice='',focus=false){
   if(!valid())return
   const state=skillMonth(owner,practices)
   if(!state){
    host.innerHTML='<p role="status">Monthly goals need storage on this device.</p>'
    return
   }
   state.record()
   const {month,goal,options}=state
   const offers=coachGoalOffers(work)
   const recommended=suggestion??practices[0]?.skill??tiqSkills.find(s=>s.id==='rally')!
   if(editing?.month!==month||goal?.tier==='Gold')editing=undefined
   const choice=options.find(row=>row.skill.id===(editing?.skill??goal?.skill.id??recommended.id))!
   const {skill,count,max,suggested}=choice
   const fromCoach=offers.find(offer=>offer.id===editing?.offer&&offer.skill.id===skill.id)
   const target=editing?.target??goal?.target??suggested
   const canSet=max>count
   const picked=target>count&&target<=max?target:suggested
   const title='<div class="skill-month-heading">Monthly skill goal</div>'
   host.innerHTML=title+(editing?`
    ${fromCoach?coachGoalCaption(fromCoach)+'<p>Set your own practice days. Your coach’s session target and check-in stay separate.</p>':''}
    <p>${skillMonthLabel(month)} · Finish every round of your drill. Each date counts once, including days already logged.</p>
    <label>Focus drill<select data-month-drill data-progress-key="month-drill">
     ${options.map(row=>`<option value="${row.skill.id}" ${row.skill===skill?'selected':''}>${html(row.skill.drill.title)}</option>`).join('')}
    </select></label>
    <p>${html(skill.target)}</p>
    ${canSet?`<label>Practice days this month<select data-month-days data-progress-key="month-days">${targetOptions(choice,picked)}</select></label>
     <p>${daysLabel(count)} logged · ${daysLabel(picked-count)} to go</p>
     ${milestones(picked,count)}
     <button type="button" data-month-save>Save skill goal</button>`:'<p>You’ve logged this drill every available day. Pick another drill or come back next month.</p>'}
    <button type="button" class="secondary" data-month-cancel>Cancel</button>
    ${goal?'<button type="button" class="secondary" data-month-clear>Remove goal</button>':''}
   `:goal?`
    ${progress(goal,month)}
    <p>${goal.tier==='Gold'?'Gold earned · Find your medal in Trophy Case.':goal.target>goal.max?'Adjust your target to fit the days left this month.':
     (goal.days.includes(state.today)?'Today logged · ':'')+daysLabel(goal.target-goal.count)+' to go. Finish all rounds to count a day.'}</p>
    <div class="skill-month-actions">
     <button type="button" data-month-start data-progress-key="month-start">Open goal drill</button>
     ${goal.tier==='Gold'?'':'<button type="button" class="secondary" data-month-edit data-progress-key="month-edit">Edit goal</button>'}
    </div>
    <p>Want feedback? Select this goal under Ask my coach in your weekly report.</p>
   `:`
    <div class="skill-month-lead">${medal('')}<div><small>${skillMonthLabel(month)}</small><h3>${html(skill.drill.title)}</h3></div></div>
    <p>${canSet?'Aim for '+daysLabel(suggested)+' this month. ':''}Earn medals for days you finish every round.</p>
    <button type="button" class="secondary" data-month-edit data-progress-key="month-edit">Set a skill goal</button>
   `)+`<p role="status" tabindex="-1" data-month-notice>${html(notice)}</p>`+
    (!editing?`${offers.length?`<details class="skill-coach-offers"><summary>From your coach · ${offers.length}</summary>
     ${offers.map((offer,index)=>`${coachGoalCaption(offer)}
      ${offer.skill.id===goal?.skill.id?'<p>You’re tracking this drill.</p>':
       goal?.tier==='Gold'?'':`<button type="button" data-month-offer-${index}>Use this drill for my goal</button>`}
      <button type="button" class="secondary" data-month-review-${index} data-progress-key="month-review-${index}">View assignment</button>`).join('')}
     </details>`:''}<div data-month-sync></div>`:'')
   const status=host.querySelector<HTMLElement>('[data-month-notice]')!
   const button=(key:string,action:(el:HTMLButtonElement)=>void)=>{
    const el=host.querySelector<HTMLButtonElement>('[data-month-'+key+']')
    if(el)el.onclick=()=>{
     if(!valid())return
     if(localCalendarDate()!==state.today){editing=undefined;draw('The date changed. Review this month’s goal.',true);return}
     action(el)
    }
   }
   button('start',el=>start(el,skill))
   if(!editing){
    mountSkillSync(host.querySelector<HTMLElement>('[data-month-sync]')!,client,owner,practices,valid,
     message=>{draw(message,!!message);if(!message)host.querySelector<HTMLElement>('.skill-sync summary')?.focus()})
    offers.forEach((offer,index)=>{
     button('offer-'+index,()=>{
      const row=options.find(option=>option.skill.id===offer.skill.id)!
      editing={month,skill:offer.skill.id,offer:offer.id,target:Math.min(row.max,Math.max(row.count+1,offer.block.sessions))}
      draw('',true)
     })
     button('review-'+index,el=>openAssignment(el,offer.id))
    })
   }
   button('edit',()=>{editing={skill:skill.id,target:picked,month};draw('',true)})
   button('cancel',()=>{editing=undefined;draw('',true)})
   const commit=(remove:boolean)=>{
    if(!(remove?state.clear():state.set(skill.id,picked))){
     status.textContent='Couldn’t update this goal. Refresh progress and try again.'
     return
    }
    editing=undefined
    draw(remove?'Goal removed. Your practice history is unchanged.':'Goal saved on this device.',true)
   }
   button('save',()=>commit(false))
   button('clear',el=>{
    el.textContent='Confirm removal'
    status.textContent='This removes the goal from this device. Your saved drills and any account copy stay in place.'
    el.onclick=()=>{
     if(!valid())return
     if(localCalendarDate()!==state.today){editing=undefined;draw('The date changed. Review this month’s goal.',true);return}
     commit(true)
    }
   })
   for(const select of host.querySelectorAll<HTMLSelectElement>('select')){
    select.onchange=()=>{
     if(!valid())return
     const row=options.find(item=>item.skill.id===select.value)
     editing=row?{month,skill:row.skill.id,target:row.suggested}:{month,skill:skill.id,target:Number(select.value),offer:fromCoach?.id}
     const selector=select.hasAttribute('data-month-drill')?'[data-month-drill]':'[data-month-days]'
     draw()
     host.querySelector<HTMLElement>(selector)?.focus({preventScroll:true})
    }
   }
   if(focus)(notice?status:host.querySelector<HTMLElement>('select,button'))?.focus()
  }
  draw()
 }
}
