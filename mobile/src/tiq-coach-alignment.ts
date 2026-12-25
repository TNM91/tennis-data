import type {SupabaseClient} from '@supabase/supabase-js'
import type {NativeCoachStudent, NativeCoachSnapshot} from '../../lib/native-coach-contract'
import {readCoachCreate} from '../../lib/native-coach-contract'
import type {CoachAssessment} from '../../lib/native-coach-assessment-contract'
import type {TiqHistory} from '../../lib/tiq-self-assessment'
import {formatCalendarDay} from '../../lib/calendar-date'
import {checkSkill} from './tiq-decisions'
import {tiqSkills, tiqSkillLevels} from '../../lib/tiq-assessment-skills'
import type {PracticeBlock} from '../../lib/tiq-growth'
import {loadTiqAccount} from './tiq-account-data'
import {loadCoachAssessments} from './coach-assessments-data'
import {assignCoachPractice, type CoachSend} from './coach-workspace-data'
import {bindPracticeSkill, defaultPracticeBlock, practiceBlockDraft, practiceBlockFields, practiceBlockFrom} from './tiq-growth-view'
import {html} from './match-details'
import {tiqAssessmentChoiceLabel} from './tiq-assessment-label'
import {coachAssessmentChoiceLabel} from './coach-assessment-label'
import {growthCoachBlockTiming,planDate} from './tiq-growth-coach'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'

function practiceDateMessage(block:PracticeBlock){
  const timing=growthCoachBlockTiming(block)
  return timing==='ready'?'':timing==='future'?'Choose a nearer review date so your player can start this block.':'Choose a current review date so your player can start this block.'
}

export function openTiqCoachAlignment(client: SupabaseClient, owner: string, current: () => boolean, trigger: HTMLElement,
  options: {student?: NativeCoachStudent; assigned?: (snapshot:NativeCoachSnapshot)=>void;fromChat?:boolean}, send?: CoachSend) {
  const fromChat=options.fromChat&&options.student?.linked&&options.student.status!=='paused'
  const dialog=document.createElement('dialog');dialog.className='captain-lineup-dialog coach-workspace-dialog tiq-alignment-dialog';dialog.setAttribute('aria-label','Player and coach view')
  let disposed=false,busy=false,dirty=false,leaving=false,attempted=false,notice='',lastHeading='',history:TiqHistory|null=null,observations:CoachAssessment[]=[],selfId='',coachId=''
  let view:'compare'|'plan'|'confirm'|'saved'='compare',block:PracticeBlock=defaultPracticeBlock(),draft:Extract<ReturnType<typeof readCoachCreate>,{kind:'assignment'}>|null=null,latest:NativeCoachSnapshot|null=null
  let receipt:{title:string;block:PracticeBlock}|null=null
  const blockNames=['skill','target','sessions','reviewDate'] as const
  let blockValues:Record<string,string>|null=null,blockFocus:typeof blockNames[number]|null=null
  let dateError=''
  const active=()=>!disposed&&current()
  function clearBlock(){block=defaultPracticeBlock();blockValues=null;blockFocus=null;draft=null;dateError=''}
  function restoreBlockFocus(){if(!active())return;const selector=view==='plan'?'[data-block] [name="'+(blockFocus??'target')+'"]':view==='confirm'?'[data-assign]':'[data-plan]';const target=dialog.querySelector<HTMLElement>(selector);target?.focus({preventScroll:true});target?.scrollIntoView({block:view==='plan'&&dateError?'center':'nearest'})}
  function keepEditing(){if(!active()||busy)return;leaving=false;render();restoreBlockFocus()}
  function dispose(){if(disposed)return;disposed=true;history=null;observations=[];receipt=null;clearBlock();dialog.close();dialog.remove();if(current()&&trigger.isConnected)trigger.focus();if(current()&&latest)options.assigned?.(latest)}
  function back(){if(!active()||busy)return true;if(leaving){keepEditing();return true}if(dirty){leaving=true;render();return true}if(fromChat||view==='saved'){dispose();return true}if(view!=='compare'){view='compare';clearBlock();render();restoreBlockFocus();return true}dispose();return true}
  async function load(){if(busy)return;busy=true;history=null;observations=[];notice='Loading shared assessments…';render()
    try{const [page,rows]=await Promise.all([loadTiqAccount(client,owner,active,{student:options.student?.id},send),loadCoachAssessments(client,owner,active,options.student?.id??null,send)]);if(!active())return;history=page;observations=rows;selfId=page.items.some(x=>x.id===selfId)?selfId:page.items[0]?.id??'';coachId=rows.some(x=>x.id===coachId)?coachId:rows[0]?.id??'';notice=''}
    catch{history=null;observations=[];notice='Assessments couldn’t load. Refresh to check the current coach connection.'}finally{if(active()){busy=false;render()}}}
  async function assign(){if(!active()||!draft||busy)return;if(!attempted){const issue=practiceDateMessage(draft.tiqGrowth!);if(issue){dateError=issue;draft=null;view='plan';notice='';blockFocus='reviewDate';render();restoreBlockFocus();return}}const sending=draft;busy=true;attempted=true;notice='Assigning practice block…';render();try{latest=await assignCoachPractice(client,owner,active,sending,send);if(active()){receipt={title:sending.title,block:sending.tiqGrowth!};dirty=false;attempted=false;clearBlock();view='saved';notice='Practice block assigned.'}}catch(error){notice=(error instanceof Error?error.message:'Assignment wasn’t confirmed.')+' Retry this same block to check it.'}finally{if(active()){busy=false;render()}}}
  function render(){if(!active())return
    const assessments=history?.items??[]
    const self=assessments.find(row=>row.id===selfId),coach=observations.find(row=>row.id===coachId),student=options.student
    const gap=self&&coach?checkSkill(self.answers,coach.observation.skills):undefined
    let body=''
    if(leaving)body='<p>Your unsent practice block will be discarded. If you already tried assigning it, refresh the student’s assignments to check whether it saved.</p><button type="button" data-keep>Keep editing</button><button type="button" class="secondary" data-discard>Discard edits</button>'
    else if(view==='plan')body=`<p>Give ${html(student?.name??'your player')} one measurable focus. ${fromChat?'Choose the total practices and review date. Your player decides whether to start it in My Lab.':'Their assessment and practice logs remain private unless they share them.'}</p><form data-block>${practiceBlockFields(block)}<p id="coach-practice-date-error" role="alert" ${dateError?'':'hidden'}>${html(dateError)}</p><button type="submit">Review practice block</button></form>`
    else if(view==='confirm'&&draft)body=`<h3>${html(draft.title)}</h3><p>${html(draft.tiqGrowth!.target)}</p>
      <p>${draft.tiqGrowth!.sessions} ${draft.tiqGrowth!.sessions===1?'practice':'practices'} · Review <time datetime="${html(draft.dueDate!)}">${html(fromChat?planDate(draft.dueDate!):draft.dueDate!)}</time></p>
      <p>${fromChat?`${html(student!.name)} can review this plan in My Lab before starting it.`:`Shares this assignment with ${html(student?.name??'your player')}. It does not change their TiQ.`}</p>
      <button type="button" data-assign ${busy?'disabled':''}>${notice?'Retry same practice block':'Assign practice block'}</button>`
    else if(view==='saved'&&receipt)body=`<section aria-label="Assigned practice block"><h3>${html(receipt.title)}</h3><p class="coach-written">${html(receipt.block.target)}</p><p>${receipt.block.sessions} ${receipt.block.sessions===1?'practice':'practices'} · Review <time datetime="${html(receipt.block.reviewDate)}">${html(formatCalendarDay(receipt.block.reviewDate))}</time></p><p>Assigned to ${html(student?.name??'your player')}.</p>${practiceDateMessage(receipt.block)?'<p>The review date needs updating. Open the assignment in Coach workspace and choose Edit practice block. Completed blocks keep their recorded details.</p>':'<p>They can start it in My Lab → My improvement plan → Coach practice blocks. Their current plan and practice notes stay private.</p>'}<button type="button" data-done>Done</button></section>`
    else body=`<p>Compare how the player sees their game with what a coach observed. Different dates and court situations can explain different answers.</p>${history?`
      <label>Player self-assessment<select data-self ${self?'aria-describedby="tiq-alignment-player-context"':''} ${busy?'disabled':''}><option value="">${student?'No shared self-assessment':'No saved self-assessment'}</option>${assessments.map(row=>`<option value="${row.id}" ${row.id===selfId?'selected':''}>${html(tiqAssessmentChoiceLabel(row,assessments))}</option>`).join('')}</select></label>
      ${student?'<p>Only assessments the player has shared with you appear here.</p>':''}
      <label>Coach observation<select data-coach ${coach?'aria-describedby="tiq-alignment-coach-context"':''} ${busy?'disabled':''}><option value="">No shared coach observation</option>${observations.map(row=>`<option value="${row.id}" ${row.id===coachId?'selected':''}>${html(coachAssessmentChoiceLabel(row,observations))}</option>`).join('')}</select></label>
      ${self||coach?`<p class="tiq-alignment-context">${self?`<span id="tiq-alignment-player-context"><strong>Player:</strong> ${html(tiqAssessmentChoiceLabel(self,assessments))}<br>Saved ${html(new Date(self.createdAt).toLocaleString())}</span>`:''}${self&&coach?'<br>':''}${coach?`<span id="tiq-alignment-coach-context"><strong>Coach observation:</strong> ${html(coachAssessmentChoiceLabel(coach,observations))}<br>Recorded ${html(new Date(coach.createdAt).toLocaleString())}</span>`:''}</p>`:''}
      ${self&&coach?`<div class="tiq-alignment-table" role="table" aria-label="Player and coach skill comparison"><div role="row"><span role="columnheader">Skill</span><span role="columnheader">Player</span><span role="columnheader">Coach</span></div>${tiqSkills.map(skill=>{const observed=coach.observation.skills[skill.id];return `<div role="row"><strong role="rowheader">${skill.skill}</strong><span role="cell">${tiqSkillLevels[self.answers[skill.id]]}</span><span role="cell">${observed===undefined?'Not observed':tiqSkillLevels[observed]}</span></div>`}).join('')}</div>
        <p>${tiqSkills.filter(s=>coach.observation.skills[s.id]===self.answers[s.id]).length} matching · ${tiqSkills.filter(s=>coach.observation.skills[s.id]!==undefined&&coach.observation.skills[s.id]!==self.answers[s.id]).length} different · ${tiqSkills.filter(s=>coach.observation.skills[s.id]===undefined).length} not observed</p><p>These are observations, not a verified rating. Discuss a difference and use a court check to choose what to practise.</p>`:'<p>Select a player assessment and a coach observation to compare the six skills.</p>'}
      ${gap?`<aside class="tiq-advice"><small>Compare on court</small><strong>${gap.skill}</strong><p>${gap.check}</p>
       ${student?.linked&&student.status!=='paused'?`<button type="button" class="secondary" data-gap>Plan a ${gap.skill.toLowerCase()} check</button>`:''}</aside>`:''}
      ${coach?.observation.note?`<p class="coach-written">${html(coach.observation.note)}</p>`:''}
      ${coach?.observation.focus?`<p><strong>Coach’s practice priority:</strong> ${html(tiqSkills.find(s=>s.id===coach.observation.focus)!.skill)}</p>`:''}
      ${student?.linked&&student.status!=='paused'?'<button type="button" data-plan>Plan practice block</button>':''}
      ${history.next?'<button type="button" class="secondary" data-earlier>Load earlier self-assessments</button>':''}<p>Coach observations show the latest 12 shared assessments.</p>`:''}`
    dialog.innerHTML=`<header class="coach-workspace-header"><small>${student?html(student.name):'Your TiQ'}</small><h2 tabindex="-1">${leaving?'Leave practice block?':view==='compare'?'Player & coach view':view==='plan'?'Plan practice block':view==='saved'?'Practice block assigned':'Review practice block'}</h2><button type="button" class="secondary" data-close ${busy?'disabled':''}>Close</button></header>${body}<p role="status"${view==='saved'?' class="sr-only"':''}>${html(notice)}</p>${view==='compare'&&!leaving?`<button type="button" class="secondary" data-refresh ${busy?'disabled':''}>Refresh shared assessments</button>`:!leaving?`<button type="button" class="secondary" data-back ${busy||attempted?'disabled':''}>${view==='saved'?'Back to comparison':'Back'}</button>`:''}`
    const on=(selector:string,fn:()=>void)=>dialog.querySelector(selector)?.addEventListener('click',()=>{if(active())fn()})
    if(fromChat&&view==='saved')dialog.querySelector('[data-back]')?.remove()
    on('[data-close]',back);on('[data-done]',()=>{if(!busy&&view==='saved')dispose()});on('[data-back]',()=>{if(busy||attempted)return;if(view==='saved'){receipt=null;view='compare';notice='';render();restoreBlockFocus()}else if(draft){draft=null;view='plan';render();restoreBlockFocus()}else back()});on('[data-keep]',keepEditing);on('[data-discard]',()=>{if(busy)return;if(fromChat){dispose();return}dirty=false;leaving=false;attempted=false;clearBlock();view='compare';notice='';render();restoreBlockFocus()})
    on('[data-refresh]',()=>{void load()});on('[data-assign]',()=>{void assign()})
    for(const [selector,change] of [['[data-self]',(v:string)=>{selfId=v}],['[data-coach]',(v:string)=>{coachId=v}]] as const){const select=dialog.querySelector<HTMLSelectElement>(selector);if(select)select.onchange=()=>{change(select.value);render();dialog.querySelector<HTMLElement>(selector)?.focus()}}
    const plan=(skill:typeof gap)=>{
      if(busy||!student?.linked||student.status==='paused')return
      receipt=null;clearBlock()
      if(skill)block={...block,skill:skill.id,target:skill.target}
      view='plan';notice='';render();restoreBlockFocus()
    }
    on('[data-plan]',()=>plan(tiqSkills.find(s=>s.id===coach?.observation.focus)))
    on('[data-gap]',()=>plan(gap))
    const form=dialog.querySelector<HTMLFormElement>('[data-block]');if(form){
      const control=(name:typeof blockNames[number])=>form.querySelector<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>('[name="'+name+'"]')!
      if(blockValues)for(const name of blockNames)control(name).value=blockValues[name]
      const showDateError=()=>{const date=control('reviewDate'),message=form.querySelector<HTMLElement>('#coach-practice-date-error')!;message.hidden=!dateError;message.textContent=dateError;if(dateError){date.setAttribute('aria-invalid','true');date.setAttribute('aria-describedby','coach-practice-date-error')}else{date.removeAttribute('aria-invalid');date.removeAttribute('aria-describedby')}}
      showDateError()
      form.addEventListener('focusin',event=>{if(!active())return;const target=event.target;if(target instanceof HTMLInputElement||target instanceof HTMLTextAreaElement||target instanceof HTMLSelectElement){const name=blockNames.find(name=>name===target.name);if(name)blockFocus=name}})
      const capture=(event?:Event)=>{if(!active()||busy||leaving)return;if(event?.target instanceof HTMLInputElement&&event.target.name==='reviewDate'){dateError='';showDateError()}blockValues=Object.fromEntries(blockNames.map(name=>[name,control(name).value]));dirty=true;block=practiceBlockDraft(form)}
      form.oninput=capture;form.onchange=capture
      form.onsubmit=e=>{e.preventDefault();if(!active()||busy||leaving||!student)return;capture();try{const reviewed=practiceBlockFrom(form),issue=practiceDateMessage(reviewed);if(issue){dateError=issue;notice='';dialog.querySelector('[role=status]')!.textContent='';blockFocus='reviewDate';showDateError();restoreBlockFocus();return}dateError='';block=reviewed;const skill=tiqSkills.find(s=>s.id===block.skill)!;const parsed=readCoachCreate({kind:'assignment',id:crypto.randomUUID(),student:student.id,expectedUpdatedAt:student.updatedAt,title:skill.skill+' practice block',focus:skill.skill,dueDate:block.reviewDate,instructions:block.target,evidence:'Bring your practice count and court results.',status:'assigned',assessmentDrill:skill.id,tiqGrowth:block});if(parsed.kind==='assignment'){draft=parsed;dirty=true;view='confirm';notice='';render()}}catch(error){notice=(error as Error).message;dialog.querySelector('[role=status]')!.textContent=notice}}
    }
    on('[data-earlier]',()=>{if(!history?.next||busy)return;busy=true;render();void loadTiqAccount(client,owner,active,{student:student?.id,cursor:history.next},send).then(page=>{if(active()&&history)history={...history,items:[...history.items,...page.items.filter(row=>!history!.items.some(old=>old.id===row.id))],next:page.next}}).catch(()=>{notice='Earlier assessments couldn’t load.'}).finally(()=>{if(active()){busy=false;render()}})})
    if(form)bindPracticeSkill(form)
    const heading=dialog.querySelector<HTMLElement>('h2')!;if(dialog.open&&heading.textContent!==lastHeading){lastHeading=heading.textContent??'';dialog.scrollTop=0;heading.focus({preventScroll:true})}
  }
  dialog.oncancel=e=>{e.preventDefault();back()};document.body.append(dialog);dialog.showModal()
  if(fromChat){
    view='plan';block={...block,sessions:8,reviewDate:shiftCalendarDay(localCalendarDate(),28)}
    render()
  }else void load()
  return {dispose,back,isOpen:()=>!disposed}
}
