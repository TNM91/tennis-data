import type {StrengthNote,StrengthChange} from '../../lib/match-strengths'
import {isStrength} from '../../lib/match-strengths'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import {html} from './html'
import type {SupabaseClient} from '@supabase/supabase-js'
import {loadPersonalMatches} from './personal-match-data'
import {loadCaptainScorecards} from './captain-court-data'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {tennisDna} from './tiq-dna'

const label=(value:string|null)=>tiqSkills.find(s=>s.id===value)?.skill??''

export function mountMatchStrength(slot:HTMLElement,client:SupabaseClient,owner:string,initial:StrengthNote,
 active:()=>boolean,save:(value:StrengthChange)=>Promise<StrengthNote>){
 let note=initial
 const paint=(message='')=>{
  slot.innerHTML=`<details class="pi-strength" ${message?'open':''}>
   <summary>${note.skill?'Shared strength · '+html(label(note.skill)):'Share a strength · Optional'}</summary>
   <p>Only adult captains and co-captains on this team can see your pick for this match. Changing your reply clears it. Your match reviews stay private.</p>
   <button type="button" class="secondary" data-dna-check>Check my Tennis DNA</button>
   <div data-strength-private role="status"></div>
   <label>My strength<select><option value="">Choose a skill</option>${tiqSkills.map(s=>`<option value="${s.id}" ${s.id===note.skill?'selected':''}>${html(s.skill)}</option>`).join('')}</select></label>
   <button type="button" disabled data-strength-share>${note.skill?'Update strength':'Share for this match'}</button>
   ${note.skill?'<button type="button" class="secondary" data-strength-stop>Stop sharing</button>':''}
   <div role="status">${html(message)}</div></details>`
  const select=slot.querySelector('select')!,share=slot.querySelector<HTMLButtonElement>('[data-strength-share]')!,stop=slot.querySelector<HTMLButtonElement>('[data-strength-stop]')
  select.onchange=()=>{share.disabled=!isStrength(select.value)||select.value===note.skill}
  const check=slot.querySelector<HTMLButtonElement>('[data-dna-check]')!
  const suggestions=slot.querySelector<HTMLElement>('[data-strength-private]')!
  check.onclick=async()=>{
   const current=()=>active()&&check.isConnected&&!select.disabled
   if(!current())return
   check.disabled=true
   suggestions.textContent='Checking your private reviews…'
   try{
    const [personal,team]=await Promise.all([loadPersonalMatches(client,owner,current),loadCaptainScorecards(client,owner,current)])
    if(!current())return
    const today=localCalendarDate(new Date())
    const partial=personal.more&&(personal.matches.at(-1)?.match_date??today)>=shiftCalendarDay(today,-89)
    if(partial){suggestions.textContent='Only part of your history loaded. Choose a skill yourself.';return}
    const cards=[...personal.matches,...team.scorecards]
    const choices=(['singles','doubles'] as const).flatMap(side=>{
     const skill=tennisDna(owner,cards,today,side).style
     return skill?[`<button type="button" class="secondary" data-skill="${skill.id}">${side==='singles'?'Singles':'Doubles'} · Use ${html(skill.skill.toLowerCase())}</button>`]:[]
    })
    suggestions.innerHTML=choices.length?'Only you can see these suggestions. Choose one to preview.'+choices.join(''):
      'No recurring strength yet. Pick a skill below or review more matches in My Lab.'
    for(const b of suggestions.querySelectorAll('button'))b.onclick=()=>{
     if(!current()||!isStrength(b.dataset.skill))return
     select.value=b.dataset.skill
     share.disabled=select.value===note.skill
     select.focus()
    }
   }catch{if(current()){suggestions.textContent='Private reviews unavailable. Choose a skill below.';check.disabled=false}}
  }
  const submit=async(skill:StrengthNote['skill'])=>{
   if(!active()||select.disabled||skill===note.skill)return
   check.disabled=share.disabled=select.disabled=true
   if(stop)stop.disabled=true
   const status=slot.querySelector<HTMLElement>('[role=status]')!
   status.textContent='Saving…'
   try{
    note=await save({id:crypto.randomUUID(),reply:note.reply,expected:note.version,skill})
    if(!active())return
    paint(skill?'Shared for this match.':'Sharing stopped.')
    slot.querySelector('summary')?.focus({preventScroll:true})
   }catch{if(active())status.textContent='Couldn’t verify this change. Reopen the match to check.'}
  }
  share.onclick=()=>{if(isStrength(select.value))void submit(select.value)}
  if(stop)stop.onclick=()=>void submit(null)
 }
 paint()
}
