import type {SupabaseClient} from '@supabase/supabase-js'
import {growthCheckIn, growthReminderCalendar, readGrowthWrite, readPracticeBlock, type GrowthSnapshot, type GrowthWrite, type PracticeBlock, type GrowthPlan} from '../../lib/tiq-growth'
import {tiqSkills, tiqSkillLevels} from '../../lib/tiq-assessment-skills'
import type {TiqHistory} from '../../lib/tiq-self-assessment'
import type {CoachSend} from './coach-workspace-data'
import {loadTiqAccount} from './tiq-account-data'
import {clearGrowth, GrowthError, loadGrowth, pendingGrowth, rememberGrowth, writeGrowth} from './tiq-growth-data'
import {growthDay} from './coach-growth-overview'
import {html} from './match-details'
import {cancelCoachFile, exportCoachFile} from './native-coach-files'
import {loadTrainingCoachWork, type TrainingCoachWork} from './training-inbox-data'
import {openCoachCheckIn} from './coach-check-in-view'
import {growthNextStep, growthReviewChoices, growthReviewHtml} from './tiq-growth-review'
import {prepareGrowthPractice} from './tiq-practice-return'
import {loadTrainingHistory,type TrainingSession} from './level-up-data'
import {countedPractices} from './tiq-practice-progress'
import type {ReviewCard} from './tiq-match-review'
import {growthCoachContext, growthCoachHtml, growthCoachFollowup, growthCoachFollowupHtml, growthCoachBlocks, growthCoachBlocksHtml, growthCoachBlockTiming, planDate} from './tiq-growth-coach'
import {tiqAssessmentChoiceLabel} from './tiq-assessment-label'
import {developmentHtml,followupWeek,practiceMilestones,toggleWeekMode,type DevelopmentWeek} from './tiq-development'
import {fourWeekSchedule,planWeek} from './tiq-agenda'
import {fourWeekBlock,fourWeekPreview,fourWeekRows} from './tiq-four-week'
import {planReport,type PlanReport} from './tiq-plan-report'
import {planReportHtml} from './tiq-plan-report-view'
import {planCoachDraft,planCoachHighlights} from './tiq-plan-coach'
import {mountCoachSelection} from './tiq-coach-draft'
import {openPlanAgenda} from './tiq-agenda-view'

const coachBlockDateMessage='This coach block needs a new review date. Cancel this draft and refresh after your coach updates it.'

export function practiceBlockFields(block: PracticeBlock,four=false) {
  return `<label>Skill<select name="skill">${tiqSkills.map(skill => `<option value="${skill.id}" ${block.skill === skill.id ? 'selected' : ''}>${skill.skill}</option>`).join('')}</select></label>
    <label>Measurable target<textarea name="target" rows="3" maxlength="240" required>${html(block.target)}</textarea></label>
    ${four?`<label>Weekly pace<select name="sessions">${[1,2,3].map(n=>`<option value="${n*4}" ${block.sessions===n*4?'selected':''}>${n} ${n===1?'practice':'practices'} per week</option>`).join('')}</select></label>
      <input name="reviewDate" type="hidden" value="${block.reviewDate}"><div data-roadmap aria-live="polite">${fourWeekPreview(block)}</div>`:
    `<div class="tiq-growth-fields"><label>Practices<input name="sessions" type="number" min="1" max="12" value="${block.sessions}" required></label><label>Review date<input name="reviewDate" type="date" value="${block.reviewDate}" required></label></div>`}`
}
export function defaultPracticeBlock(): PracticeBlock {
  const date = new Date(); date.setDate(date.getDate()+7)
  return {version:1, skill:'serve', target:tiqSkills[0].target, sessions:3, reviewDate:growthDay(date)}
}
export function practiceBlockFrom(form: HTMLFormElement) {
  return readPracticeBlock(practiceBlockDraft(form))
}
export function practiceBlockDraft(form: HTMLFormElement): PracticeBlock {
  const data = new FormData(form)
  return {version:1, skill:String(data.get('skill')) as PracticeBlock['skill'], target:String(data.get('target')), sessions:Number(data.get('sessions')), reviewDate:String(data.get('reviewDate'))}
}
export function bindPracticeSkill(form: HTMLFormElement,week?:DevelopmentWeek,recommended?:PracticeBlock) {
  const select=form.querySelector<HTMLSelectElement>('[name=skill]')!,target=form.querySelector<HTMLTextAreaElement>('[name=target]')!
  const roadmap=form.querySelector<HTMLElement>('[data-roadmap]')
  if(roadmap)form.addEventListener('change',e=>{
    if(e.target instanceof HTMLSelectElement&&['sessions','skill'].includes(e.target.name))roadmap.innerHTML=fourWeekPreview(practiceBlockDraft(form))
  })
  let previous=select.value
  select.addEventListener('change',()=>{
    const goal=(id:string)=>recommended?.skill===id?recommended.target:roadmap?fourWeekBlock(id as PracticeBlock['skill'],growthDay()).target:week?.block.skill===id?week.block.target:tiqSkills.find(s=>s.id===id)!.target
    if(target.value===goal(previous)){target.value=goal(select.value);target.dispatchEvent(new Event('input',{bubbles:true}))}
    previous=select.value
  })
}
export function openGrowthPlan(client: SupabaseClient, owner: string, current: () => boolean, trigger: HTMLElement,
  options: {retake: () => void; drill: (id: string, plan:Pick<GrowthPlan,'id'|'target'>) => void;planId?:string;practice?:TrainingSession|null;week?:DevelopmentWeek;season?:{skill?:PracticeBlock['skill']};matches?:()=>readonly ReviewCard[];updated?:(snapshot:GrowthSnapshot|null,pendingId:string|null,pendingUnavailable:boolean)=>void;restoreFocus?:()=>void
    coachMessage?:(trigger:HTMLElement,id:string,name:string,body:string)=>{isOpen:()=>boolean;back:()=>void;dispose:()=>void}
  }, send?: CoachSend) {
  const dialog = document.createElement('dialog'); dialog.className = 'captain-lineup-dialog coach-workspace-dialog tiq-growth-dialog'; dialog.setAttribute('aria-label','My improvement plan')
  let disposed = false, busy = false, dirty = false, leaving = false, view: 'plan'|'new'|'confirm'|'share' = 'plan', notice = '', generation = 0
  let snapshot: GrowthSnapshot | null = null, ratings: TiqHistory | null = null, work: TrainingCoachWork | null = null, workError = false
  let draft: GrowthWrite | null = null, pending: GrowthWrite | null = null, fields = defaultPracticeBlock(), baseline = '', source: string | null = null
  let checkIn: ReturnType<typeof openCoachCheckIn> | null = null
  let message:ReturnType<NonNullable<typeof options.coachMessage>>|undefined
  let agenda: ReturnType<typeof openPlanAgenda> | undefined
  let logDate=growthDay(),logNote=''
  let lastHeading=''
  let leaveAction:(()=>void)|null=null
  let cancelNew=false,newPlanValues:Record<string,string>|null=null,newPlanFocus:string|null=null
  type NewPlanOrigin='create'|'four'|'followup'|{assignment:string}
  let requestedSeason=options.season,seasonHint=''
  let report:PlanReport|undefined,reportSeed:PracticeBlock|undefined
  let newPlanOrigin:NewPlanOrigin='create'
  let week=options.week
  let continuingPlanId:string|undefined
  const newPlanNames=['baseline','skill','target','sessions','reviewDate'] as const
  let pendingCorrupt=false
  let selectedPlanId=options.planId??null,returning=Boolean(options.planId),returnPractice=options.practice??null
  let preparedPracticeId:string|null=null,focusPreparedPractice=false,focusCurrent=false
  let share:{plan:GrowthPlan;context:Extract<ReturnType<typeof growthCoachContext>,{state:'ready'}>;notes:string[]}|null=null
  let followup:ReturnType<typeof growthCoachFollowup>=null
  const actionDefaults=new WeakMap<HTMLButtonElement|HTMLSelectElement,boolean>()
  const blockAction=(control:HTMLButtonElement|HTMLSelectElement,blocked:boolean)=>{
    const disabled=actionDefaults.get(control)??control.disabled
    actionDefaults.set(control,disabled)
    control.disabled=disabled||blocked
  }
  const syncEditControls=()=>{
    if(view!=='plan')return
    dialog.querySelectorAll<HTMLButtonElement|HTMLSelectElement>('[data-week-mode],[data-next-week],[data-previous-week],[data-agenda],[data-drill],[data-retake],[data-remind],[data-checkin],[data-coach-followup],[data-archive],[data-select],[data-open-current],[data-block-refresh],[data-adopt],[data-earlier],[data-growth-next],[data-review] button,[data-review] select').forEach(b=>blockAction(b,Boolean(busy||pending||pendingCorrupt||dirty)))
    const refresh=dialog.querySelector<HTMLButtonElement>('[data-refresh]')
    if(refresh)blockAction(refresh,busy||dirty)
  }
  const active = () => !disposed && current()
  function dispose() {if(disposed)return; disposed=true; generation++; message?.dispose();message=undefined;report=undefined;reportSeed=undefined;agenda?.dispose(); checkIn?.dispose(); void cancelCoachFile(owner); snapshot=null;ratings=null;work=null;draft=null;pending=null;share=null;followup=null;returnPractice=null;preparedPracticeId=null;focusCurrent=false;logNote='';newPlanValues=null;newPlanFocus=null;newPlanOrigin='create';cancelNew=false;leaveAction=null;dialog.close();dialog.remove();if(current()){if(options.restoreFocus)options.restoreFocus();else if(trigger.isConnected)trigger.focus({preventScroll:true})}}
  function focusCurrentPlan(){if(!active())return;const target=dialog.querySelector<HTMLElement>('[data-current-focus]')??dialog.querySelector<HTMLElement>('h2');target?.focus({preventScroll:true});target?.scrollIntoView({block:'start'})}
  function beginNewPlan(origin:NewPlanOrigin){newPlanValues=null;newPlanFocus=null;newPlanOrigin=origin;cancelNew=false;leaveAction=null;dirty=false}
  function beginFourWeeks(recommendation?:PracticeBlock){
    if(!snapshot||pending||pendingCorrupt||!ratings?.head||snapshot.plans.some(row=>row.state==='active'))return
    fields=fourWeekBlock(recommendation?.skill??options.season?.skill??week?.block.skill??snapshot.selected?.skill??'serve',growthDay())
    reportSeed=recommendation
    if(recommendation)fields={...fields,target:recommendation.target,sessions:recommendation.sessions}
    source=null;followup=null;notice='';baseline=ratings.head.id
    beginNewPlan('four');view='new'
  }
  function keepEditing(){
    if(!active()||busy)return
    leaving=false;cancelNew=false;leaveAction=null;render()
    if(view==='new'){const target=dialog.querySelector<HTMLElement>('[data-new] [name="'+(newPlanFocus??'target')+'"]');target?.focus({preventScroll:true});target?.scrollIntoView({block:'nearest'})}
  }
  function cancelNewPlan(){
    if(!active()||busy||pending||pendingCorrupt)return
    const origin=newPlanOrigin
    draft=null;share=null;followup=null;source=null;fields=defaultPracticeBlock();baseline=ratings?.head?.id??''
    newPlanValues=null;newPlanFocus=null;newPlanOrigin='create';dirty=false;leaving=false;cancelNew=false;leaveAction=null;view='plan';notice='';render()
    const target=typeof origin==='object'?[...dialog.querySelectorAll<HTMLButtonElement>('[data-adopt]')].find(button=>button.dataset.adopt===origin.assignment)
      :dialog.querySelector<HTMLElement>(origin==='followup'?'[data-coach-followup]':origin==='four'?'[data-new-four]':'[data-create]')
    if(target){const disclosure=target.closest('details');if(disclosure)disclosure.open=true;target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'})}
    else dialog.querySelector<HTMLElement>('h2')?.focus({preventScroll:true})
  }
  function reviewCancelNewPlan(){
    if(!active()||busy||pending||pendingCorrupt)return
    if(dirty){cancelNew=true;leaveAction=null;leaving=true;render()}else cancelNewPlan()
  }
  function back() {
    if (message?.isOpen()) {message.back(); return true}
    if (agenda?.isOpen()) {agenda.back(); return true}
    if (checkIn?.isOpen()) {checkIn.back(); return true}
    if(busy)return true
    if(leaving){keepEditing();return true}
    if(dirty||view==='confirm'){cancelNew=false;leaveAction=null;leaving=true;render();return true}
    if(view==='new'){view='plan';render();return true}
    dispose();return true
  }
  async function load(id: string | null = selectedPlanId,continueFrom?:GrowthPlan) {
    if(busy||!active())return
    selectedPlanId=id
    const visit=++generation;busy=true;snapshot=null;ratings=null;report=undefined;work=null;workError=false;notice='Loading your plan…';render()
    try {
      pendingCorrupt=false
      const [plan, history, saved] = await Promise.all([loadGrowth(client,owner,active,id,send),loadTiqAccount(client,owner,active,{},send),pendingGrowth(owner).catch(()=>{pendingCorrupt=true;return null})])
      if(!active()||visit!==generation)return
      snapshot=plan;ratings=history;pending=saved;notice=saved?'An update needs confirmation. Retry it before changing this plan.':pendingCorrupt?'Device retry details couldn’t load. Discard those retry details and refresh your account plan before editing.':''
      options.updated?.(plan,saved?.id??null,pendingCorrupt)
      if(continueFrom||saved||pendingCorrupt||plan.plans.some(row=>row.state==='active'))week=undefined
      if(snapshot.selected)selectedPlanId=snapshot.selected.id
      if(returning){
        returning=false
        if(!pending&&!pendingCorrupt){
          if(returnPractice){
            const prepared=prepareGrowthPractice(owner,options.planId??'',snapshot.selected,returnPractice)
            if(prepared.state==='ready'){
              preparedPracticeId=prepared.session.id;logDate=prepared.session.date;logNote=prepared.session.note;dirty=true;focusPreparedPractice=true
              notice='Training session saved. Review this date and note, then confirm to add one practice to your plan.'+(prepared.shortened?' The training note was shortened to fit; you can edit it.':'')
            }else notice=prepared.state==='already-logged'?'That saved practice is already logged in this plan.':'That session can’t be added to this plan. Your current plan is shown.'
          }else notice=snapshot.selected?.state==='active'?'Back to your plan. Add a court result after you practice.':snapshot.selected?'Your saved plan is shown. Practice logs can be added only to an active plan.':'That plan is no longer available. Open your active plan to continue.'
        }
        returnPractice=null
      }
      baseline=history.head?.id??''
      seasonHint=''
      if(requestedSeason){
        requestedSeason=undefined
        if(!saved&&!pendingCorrupt){
          if(plan.plans.some(row=>row.state==='active'))seasonHint='You have a plan in progress. Finish or archive it before starting another.'
          else if(!history.head)seasonHint='Save a self-assessment to set your starting point for the next four weeks.'
          else beginFourWeeks()
        }
      }
      const selected=plan.selected
      const reviewed=selected?.state==='reviewed'?fourWeekSchedule(selected):[]
      const continuing=continueFrom&&options.matches&&!saved&&!pendingCorrupt&&!plan.plans.some(row=>row.state==='active')
        &&selected?.id===continueFrom.id&&!selected.sourceAssignment&&selected.state!=='active'
      const [coach,rows]=await Promise.all([
        loadTrainingCoachWork(client,owner,active,send?o=>send('GET',o):undefined).catch(()=>null),
        continuing||reviewed[3]?.logs.length?loadTrainingHistory(client,owner,active).catch(()=>null):[]
      ])
      if(!active()||visit!==generation)return
      work=coach;workError=!coach
      if(selected&&(continuing||reviewed.length)){
        const now=new Date()
        const matches=options.matches?.()??[]
        report=planReport(selected,reviewed,owner,plan.baseline,plan.reassessment,matches,rows,now)
        if(continuing){
          week=followupWeek(owner,matches,countedPractices(owner,rows??[],now),growthDay(now),selected.skill)
          continuingPlanId=selected.id
          if(!rows)notice='Practice history couldn’t load. Start with a fresh baseline or refresh later.'
        }
      }
    } catch(error) {snapshot=null;ratings=null;notice=error instanceof Error?error.message:'Your plan couldn’t load.';if(active()&&visit===generation)options.updated?.(null,null,false)}
    finally {if(active()&&visit===generation){busy=false;render();if(continueFrom&&week)focusWeek()}}
  }
  function focusWeek(){
    const heading=dialog.querySelector<HTMLElement>('.tiq-week h3')
    if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});heading.closest('section')?.scrollIntoView({block:'start'})}
  }
  async function save() {
    const write=pending??draft
    if(!write||busy||!active())return
    if(!pending&&write.kind==='new'&&newPlanOrigin==='four'){
      const reviewDate=fourWeekBlock(write.block.skill,growthDay()).reviewDate
      if(write.block.reviewDate!==reviewDate){
        fields={...write.block,reviewDate};newPlanValues=null;draft=null;view='new'
        notice='A new day has started. Review the updated dates before saving.';render();return
      }
    }
    if(!pending&&write.kind==='new'&&write.sourceAssignment&&growthCoachBlockTiming(write.block)!=='ready'){draft=null;view='new';notice=coachBlockDateMessage;render();return}
    busy=true;notice='Saving your plan…';render()
    try {
      await rememberGrowth(owner,write);pending=write
      await writeGrowth(client,owner,active,write,send)
      if(!active())return
      await clearGrowth(owner);pending=null;draft=null;followup=null;dirty=false;logNote='';logDate=growthDay();preparedPracticeId=null;view='plan';busy=false
      await load(write.id)
    } catch(error) {if(active()){busy=false;options.updated?.(snapshot,pending?.id??null,pendingCorrupt);notice=(error instanceof GrowthError?error.message:'Save wasn’t confirmed.')+' Retry the same update to check it.';render()}}
  }
  const selectWrite = (write: GrowthWrite) => {draft=readGrowthWrite(write);view='confirm';dirty=true;notice='';render()}
  async function sendCheckIn(openEditor=false) {
    const plan=snapshot?.selected,chosen=share
    if(!plan?.sourceAssignment||busy||!active()||openEditor&&!chosen)return
    busy=true;notice='Checking your plan and coach assignment…';render()
    try {
      const [fresh,coachWork]=await Promise.all([loadGrowth(client,owner,active,plan.id,send),loadTrainingCoachWork(client,owner,active,send?o=>send('GET',o):undefined)])
      if(!active())return
      snapshot=fresh;work=coachWork;workError=false
      options.updated?.(fresh,pending?.id??null,pendingCorrupt)
      const latest=fresh.selected,context=latest?growthCoachContext(latest,coachWork):null
      if(!latest||latest.id!==plan.id||latest.state!=='active'||context?.state!=='ready'
        ||openEditor&&chosen&&(latest.revision!==chosen.plan.revision||context.assignment.updatedAt!==chosen.context.assignment.updatedAt||context.link.status!==chosen.context.link.status)){
        share=null;dirty=false;view='plan';busy=false;notice='Your plan or coach assignment changed. Review the latest details before preparing a check-in.';render();return
      }
      if(!openEditor){share={plan:latest,context,notes:[]};dirty=true;view='share';busy=false;notice='';render();return}
      const prefill=growthCheckIn(latest,chosen!.notes)
      if(prefill.evidence.length>300)throw Error('Choose fewer practice notes to fit your check-in.')
      busy=false;notice='';render()
      checkIn=openCoachCheckIn(client,owner,active,context.assignment,context.link,saved=>{
        checkIn=null
        if(!active())return
        if(saved){share=null;dirty=false;view='plan';void load(latest.id)}
        else{view='share';notice='Check-in not sent. Your practice-note choices are kept.';render()}
      },undefined,prefill,'Discard recap')
    }catch(error){if(active()){busy=false;notice=error instanceof Error?error.message:'Coach assignment unavailable.';render()}}
  }
  async function startCoachFollowup() {
    const origin=snapshot?.selected
    if(!origin||busy||dirty||pending||pendingCorrupt||!active())return
    const before=growthCoachFollowup(origin,work)
    if(!before)return
    busy=true;notice='Checking your plan and coach feedback…';render()
    try {
      const [fresh,history,coachWork]=await Promise.all([loadGrowth(client,owner,active,origin.id,send),loadTiqAccount(client,owner,active,{},send),loadTrainingCoachWork(client,owner,active,send?o=>send('GET',o):undefined)])
      if(!active())return
      snapshot=fresh;ratings=history;work=coachWork;workError=false
      options.updated?.(fresh,null,false)
      const latest=fresh.selected,seed=latest?growthCoachFollowup(latest,coachWork):null
      if(fresh.plans.some(row=>row.state==='active')){notice='You already have an active plan. Open it before starting another.';return}
      if(!latest||latest.id!==origin.id||!seed){notice='This coach feedback is no longer available. Your saved plan is still in your account.';return}
      if(latest.revision!==origin.revision||JSON.stringify(seed)!==JSON.stringify(before)){notice='Your plan or coach feedback changed. Review the latest details, then choose Plan next practice again.';return}
      if(!history.head){notice='Save a self-assessment before starting your next plan.';return}
      followup=seed;fields={...defaultPracticeBlock(),skill:seed.skill,target:seed.target};source=null;baseline=history.head.id;beginNewPlan('followup');view='new';notice=''
    }catch(error){if(active()){work=null;workError=true;notice=error instanceof Error?error.message:'Your coach feedback couldn’t be confirmed. Refresh your plan to try again.'}}
    finally{if(active()){busy=false;render()}}
  }
  function render() {
    if(!active())return
    const proposed=draft?.kind==='new'?draft.block:null
    const plan=snapshot?.selected, skill=tiqSkills.find(s=>s.id===plan?.skill), locked=busy||Boolean(pending)||pendingCorrupt
    const assessments=ratings?.items??[]
    const reviewChoices=plan?growthReviewChoices(plan,snapshot?.baseline??null,assessments):[]
    const next=plan?growthNextStep(plan,reviewChoices,growthDay()):null
    const calendarWeek=plan&&planWeek(plan)
    const course=plan?fourWeekSchedule(plan):[]
    const summary=view==='plan'&&!week&&plan?.state==='reviewed'?report:undefined
    const four=newPlanOrigin==='four'
    const reviewId=draft?.kind==='review'?draft.assessment:null
    const proposedReview=reviewChoices.find(row=>row.id===reviewId)??null
    let body=''
    if(leaving)body=cancelNew?'<p>Your new plan has not been saved. Discard it to return to your saved plans.</p><button type="button" data-keep>Keep editing</button><button type="button" class="secondary" data-leave>Discard new plan</button>':'<p>Your unsaved edits will be discarded. An update already sent may still be saved in your account.</p><button type="button" data-keep>Keep editing</button><button type="button" class="secondary" data-leave>Leave plan</button>'
    else if(view==='share'&&share){
      const preview=growthCheckIn(share.plan,share.notes)
      body=`<p>Choose notes to add to your recap. Review and edit before sending.</p><p class="coach-written">${html(preview.recap)}</p>
        <form data-share><fieldset ${busy?'disabled':''}><legend>Practice notes to include</legend>${[...share.plan.logs].reverse().map(log=>`<label class="tiq-growth-note"><input type="checkbox" name="practice" value="${log.id}" ${share!.notes.includes(log.id)?'checked':''}><span><time datetime="${log.date}">${html(new Date(log.date+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}))}</time><span>${html(log.note||'Practice completed')}</span></span></label>`).join('')||'<p>No practice notes logged yet. You can write a recap in the next step.</p>'}</fieldset>
        <p data-share-count aria-live="polite"></p><p data-share-proof class="coach-written"></p><p>Your coach receives this recap and chosen notes. Sending completes the assignment.</p><button type="submit" ${busy||preview.evidence.length>300?'disabled':''}>Continue to check-in</button></form>`
    }
    else if(view==='new')body=`<p>${four?'Choose your goal and pace. Your private plan starts today. Pick practice dates after saving.':followup?'Turn your coach’s focus into a measurable court target. This follow-up plan is private.':'Choose one skill, a court target and when to review it. Only you can see this plan.'}</p>${followup?growthCoachFollowupHtml(followup):source?'<p>Using your coach’s practice block. Your assessment and practice logs stay private.</p>':''}
      <form data-new><label>Starting assessment<select name="baseline" required>${assessments.map(row=>`<option value="${row.id}" ${baseline===row.id?'selected':''}>${html(tiqAssessmentChoiceLabel(row,assessments))}</option>`).join('')}</select></label>
      ${practiceBlockFields(fields,four)}<button type="submit" ${locked?'disabled':''}>Review plan</button></form>`
    else if(view==='confirm'&&draft)body=draft.kind==='new'?`<h3>${html(tiqSkills.find(s=>s.id===proposed?.skill)?.skill??'Practice')}</h3><p>${html(draft.block.target)}</p><p>${draft.block.sessions} practices · Review ${html(planDate(draft.block.reviewDate))}</p><p>Your baseline and logs stay private. Practice completion does not change your TiQ.</p><button type="button" data-save ${busy?'disabled':''}>Save improvement plan</button>`
      :`<p>${draft.kind==='log'?`Log practice on ${html(planDate(draft.session.date))}?` : draft.kind==='archive'?'Archive this plan? Your saved practice history stays in your account.':'Compare these assessments, then confirm to complete this plan.'}</p>${draft.kind==='log'?`<p class="coach-written">${html(draft.session.note)}</p>`:draft.kind==='review'&&plan?growthReviewHtml(plan,snapshot?.baseline??null,proposedReview):''}<button type="button" data-save ${busy||draft.kind==='review'&&!proposedReview?'disabled':''}>Confirm ${draft.kind==='log'?'practice':draft.kind==='archive'?'archive':'review'}</button>`
    else if(snapshot) {
      const activePlan=snapshot.plans.find(row=>row.state==='active')
      const now=new Date()
      const offer=summary&&growthCoachBlocks(work,activePlan?.sourceAssignment,now).length>0
      const blocks=growthCoachBlocksHtml(work,activePlan,locked||dirty,Boolean(ratings?.items.length),now,{report:!!offer,coaches:ratings?.coaches??[]})
      body=`${offer?`<div class="report-offer">${blocks}</div>`:''}${summary?planReportHtml(summary,!activePlan&&!!ratings?.head,locked):''}
        ${offer?'':blocks}${week&&!activePlan?developmentHtml(week):plan&&skill?`${summary?'<details><summary>Plan &amp; weekly recaps</summary>':''}
        <section class="tiq-growth-focus"><small class="stat-eyebrow">${plan.state==='active'?'Your practice focus':plan.state==='reviewed'?'Reviewed plan':'Archived plan'}</small><h3${plan.state==='active'?' tabindex="-1" data-current-focus':''}>${skill.skill}</h3><p>${html(plan.target)}</p><p><strong>${plan.logs.length} / ${plan.sessions}</strong> practices · Review ${html(planDate(plan.reviewDate))}</p><progress max="${plan.sessions}" value="${Math.min(plan.logs.length,plan.sessions)}" aria-label="Planned practices completed"></progress>
        ${practiceMilestones(plan)}
        ${fourWeekRows(course,growthDay(),locked)}
        ${calendarWeek?`<button type="button" class="secondary" data-agenda ${locked?'disabled':''}>${calendarWeek.active&&growthDay()<=calendarWeek.end?'Practice calendar':'Weekly recap'}</button>`:''}
        ${plan.state!=='reviewed'?`<p>Baseline · ${snapshot.baseline?`${html(planDate(snapshot.baseline.date))} · ${tiqSkillLevels[snapshot.baseline.answers[plan.skill]]}`:'Assessment removed'}</p>`:''}
        ${next?`<section class="tiq-growth-next" aria-label="Next practice step"><small class="stat-eyebrow">Up next</small><h4>${next.title}</h4><p>${html(next.copy)}</p><button type="button" data-growth-next ${locked?'disabled':''}>${next.label}</button></section>`:''}
        ${next?.action!=='drill'?`<button type="button" class="secondary" data-drill ${locked?'disabled':''}>Open ${skill.drill.title}</button>`:''}</section>
        ${plan.state==='reviewed'?growthReviewHtml(plan,snapshot.baseline,snapshot.reassessment):''}
        ${summary?'</details>':''}
        ${options.matches&&!activePlan&&!plan.sourceAssignment&&plan.state!=='active'&&ratings?.items.length?`<button type="button" class="secondary" data-next-week ${locked?'disabled':''}>Plan next week</button>`:''}
        ${growthCoachHtml(plan,work,locked,!activePlan&&Boolean(ratings?.items.length))}
        ${plan.state==='active'?`<form data-log><h3>${preparedPracticeId?'Review saved practice':'Log a practice'}</h3>${preparedPracticeId?'<p>From your private training history. Review the date and note before adding one practice to this plan.</p>':''}<label>Practice date<input type="date" name="date" value="${growthDay()}" required ${locked?'disabled':''}></label><label>What happened on court?<textarea name="note" maxlength="160" rows="2" placeholder="For example: 7 of 10 second serves in" ${locked?'disabled':''}></textarea></label><button type="submit" ${locked||plan.logs.length>=24?'disabled':''}>Review practice log</button></form>
          <section><h3>Review your progress</h3><button type="button" class="secondary" data-retake ${locked?'disabled':''}>Retake self-assessment</button>
          <form data-review><label>New self-assessment<select name="assessment" required><option value="">Choose a new assessment</option>${reviewChoices.map(row=>`<option value="${row.id}">${html(tiqAssessmentChoiceLabel(row,assessments))}</option>`).join('')}</select></label><button type="submit" ${locked||!reviewChoices.length?'disabled':''}>Review completed plan</button></form></section>
          <details><summary>Review reminder</summary><p>Add one review to your calendar. Your calendar controls its alert.</p><label>Time<input type="time" data-time value="18:00"></label><button type="button" class="secondary" data-remind ${locked?'disabled':''}>Add review to calendar</button></details>
          <button type="button" class="secondary" data-archive ${locked?'disabled':''}>Archive plan</button>`:''}
        <details><summary>Practice history (${plan.logs.length})</summary>${plan.logs.map(log=>`<p><strong>${html(planDate(log.date))}</strong> · ${html(log.note||'Practice completed')}</p>`).join('')||'<p>No practices logged yet.</p>'}</details>`:'<p>Make your next practice count. Start with a saved assessment and one measurable court target.</p>'}
        ${!activePlan?`<button type="button" ${summary?'class="secondary" ':''}data-create ${locked||!ratings?.items.length?'disabled':''}>${week?'Customize my week':'Create improvement plan'}</button>${!ratings?.items.length?'<button type="button" class="secondary" data-retake>Save a self-assessment first</button>':summary?'':`<button type="button" class="secondary" data-new-four ${locked?'disabled':''}>Plan four weeks</button>`}`:activePlan.id!==plan?.id?`<button type="button" class="secondary" data-select="${activePlan.id}">Open active plan</button>`:''}
        ${workError?'<p>Coach practice blocks couldn’t load. Refresh to check them.</p>':''}
        ${week&&plan?`<button type="button" class="secondary" data-previous-week ${locked?'disabled':''}>Back to saved plan</button>`:''}
        <details><summary>Saved plans (${snapshot.plans.length}${snapshot.more?'+':''})</summary>${snapshot.plans.map(row=>`<button type="button" class="secondary" data-select="${row.id}">${html(tiqSkills.find(s=>s.id===row.skill)?.skill??'Practice')} · ${html(planDate(row.reviewDate))} · ${row.state} · ${row.completed} practices</button>`).join('')}${snapshot.more?'<p>Showing your latest 25 plans.</p>':''}</details>
        ${ratings?.next?'<button type="button" class="secondary" data-earlier>Load earlier self-assessments</button>':''}`
    }
    if(seasonHint&&!leaving&&view==='plan')body=`<p>${html(seasonHint)}</p>`+body
    const heading=leaving?cancelNew?'Discard new plan?':'Leave plan?':view==='share'?'Prepare check-in':view==='new'?four?'Four-week game plan':followup?'Next practice plan':'Create a plan':view==='confirm'
      ?draft?.kind==='review'?'Review progress':draft?.kind==='log'?'Confirm practice':draft?.kind==='archive'?'Archive plan':'Review plan'
      :summary?'Progress report':'Your practice plan'
    dialog.innerHTML=`<header class="coach-workspace-header"><small>Your TiQ</small><h2 tabindex="-1">${heading}</h2><button type="button" class="secondary" data-close ${busy?'disabled':''}>Close</button></header>${body}<p role="status">${html(notice)}</p>
      ${pending?`<button type="button" data-retry ${busy?'disabled':''}>Retry pending update</button>`:''}${pending||pendingCorrupt?`<button type="button" class="secondary" data-forget ${busy?'disabled':''}>Discard retry and refresh</button>`:''}${!leaving&&view==='plan'?`<button type="button" class="secondary" data-refresh ${busy?'disabled':''}>Refresh plan</button>`:!leaving?`<button type="button" class="secondary" data-edit ${locked?'disabled':''}>${view==='confirm'&&draft?.kind==='new'?'Edit plan':view==='new'?'Cancel new plan':'Back to plan'}</button>`:''}`
    const button=(selector:string,action:()=>void)=>{dialog.querySelector(selector)?.addEventListener('click',action)}
    syncEditControls()
    const coachHost=dialog.querySelector<HTMLElement>('[data-report-coach]')
    const compose=options.coachMessage
    if(coachHost&&compose&&summary&&plan&&snapshot&&!locked&&!dirty){
      const saved=snapshot
      mountCoachSelection(coachHost,client,owner,()=>active()&&snapshot===saved&&!busy&&!dirty&&!message?.isOpen(),
        planCoachHighlights(summary),checked=>planCoachDraft(summary,checked),(id,name,body)=>{
          message=compose(coachHost.querySelector('summary')!,id,name,body)
          coachHost.querySelector('details')!.open=false
        },async valid=>{
          const latest=await loadGrowth(client,owner,valid,plan.id,send)
          return latest.selected?.id===plan.id&&latest.selected.state==='reviewed'&&latest.selected.revision===plan.revision&&
            latest.baseline?.id===saved.baseline?.id&&latest.reassessment?.id===saved.reassessment?.id
        })
    }
    button('[data-next-week]',()=>{if(active()&&plan&&!busy&&!locked&&!dirty)void load(plan.id,plan)})
    button('[data-week-mode]',()=>{
      if(!active()||!week?.alternative||locked||dirty)return
      week=toggleWeekMode(week);render()
      dialog.querySelector<HTMLButtonElement>('[data-week-mode]')?.focus({preventScroll:true})
      dialog.querySelector<HTMLElement>('.tiq-week-goal')?.scrollIntoView({block:'nearest'})
    })
    button('[data-previous-week]',()=>{
      if(!active()||locked||dirty)return
      week=undefined;notice='';render()
      dialog.querySelector<HTMLButtonElement>('[data-next-week]')?.focus()
    })
    for(const schedule of dialog.querySelectorAll<HTMLButtonElement>('[data-agenda]')){
      const selected=schedule.dataset.agenda?course[Number(schedule.dataset.agenda)-1]:calendarWeek
      if(selected&&plan)schedule.onclick=()=>{
        if(!active()||dirty||locked||agenda?.isOpen())return
        agenda=openPlanAgenda(client,owner,active,schedule,selected,async()=>{
          const fresh=await loadGrowth(client,owner,active,plan.id,send)
          return fresh.selected?.id===plan.id&&fresh.selected.state===plan.state&&fresh.selected.revision===plan.revision
        })
      }
    }
    button('[data-close]',back);button('[data-keep]',keepEditing);button('[data-leave]',()=>{if(!active()||busy)return;if(cancelNew){cancelNewPlan();return}const action=leaveAction;dispose();if(current())action?.()})
    button('[data-refresh]',()=>{void load(plan?.id??selectedPlanId,week&&plan?.id===continuingPlanId?plan??undefined:undefined)})
    button('[data-save]',()=>{void save()});button('[data-retry]',()=>{void save()})
    button('[data-forget]',()=>{void clearGrowth(owner).then(()=>{if(active()){pending=null;draft=null;followup=null;dirty=false;view='plan';void load()}}).catch(()=>{notice='Retry details couldn’t be cleared.';render()})})
    button('[data-edit]',()=>{if(busy||pending||pendingCorrupt)return;if(view==='new'){reviewCancelNewPlan();return}if(draft?.kind==='new'){draft=null;dirty=true;view='new';notice='';render();return}const editingLog=draft?.kind==='log';draft=null;share=null;followup=null;dirty=editingLog&&Boolean(logNote||preparedPracticeId||logDate!==growthDay());view='plan';notice='';render()})
    button('[data-new-four]',()=>{if(active()&&!locked&&!dirty){beginFourWeeks(summary?.next.block);render()}})
    button('[data-create]',()=>{
      if(!active()||locked||!ratings?.items.length||snapshot?.plans.some(row=>row.state==='active'))return
      fields=week?{...week.block}:defaultPracticeBlock()
      source=null;followup=null;beginNewPlan('create');view='new';render()
    })
    button('[data-coach-followup]',()=>{void startCoachFollowup()})
    const openDrill=()=>{if(skill&&plan&&!locked&&!dirty){const selected={id:plan.id,target:plan.target};dispose();options.drill(skill.drill.id,selected)}}
    button('[data-retake]',()=>{dispose();options.retake()});button('[data-drill]',openDrill)
    button('[data-growth-next]',()=>{
      if(locked||dirty||!plan||!next)return
      if(next.action==='review'&&reviewChoices[0])selectWrite({kind:'review',id:plan.id,operation:crypto.randomUUID(),expected:plan.revision,assessment:reviewChoices[0].id})
      else if(next.action==='retake'){dispose();options.retake()}
      else if(next.action==='drill')openDrill()
      else if(next.action==='log'){const form=dialog.querySelector<HTMLElement>('[data-log]');form?.scrollIntoView({block:'start'});form?.querySelector<HTMLElement>('[name=note]')?.focus({preventScroll:true})}
    })
    button('[data-checkin]',()=>{void sendCheckIn()})
    const shareForm=dialog.querySelector<HTMLFormElement>('[data-share]')
    if(shareForm&&share){
      const updateProof=()=>{
        if(!share)return
        const proof=growthCheckIn(share.plan,share.notes).evidence
        shareForm.querySelector('[data-share-count]')!.textContent=`${share.notes.length} ${share.notes.length===1?'note':'notes'} selected · ${proof.length} of 300 characters${proof.length>300?' · Choose fewer notes to continue.':''}`
        shareForm.querySelector('[data-share-proof]')!.textContent=proof||'Only your practice count and target are included.'
        shareForm.querySelector<HTMLButtonElement>('[type=submit]')!.disabled=busy||proof.length>300
      }
      shareForm.onchange=()=>{if(share&&!busy){share.notes=new FormData(shareForm).getAll('practice').map(String);dirty=true;updateProof()}}
      shareForm.onsubmit=e=>{e.preventDefault();if(share&&growthCheckIn(share.plan,share.notes).evidence.length<=300)void sendCheckIn(true)}
      updateProof()
    }
    button('[data-archive]',()=>{if(plan)selectWrite({kind:'archive',id:plan.id,operation:crypto.randomUUID(),expected:plan.revision})})
    button('[data-remind]',()=>{if(!plan||busy)return;const time=dialog.querySelector<HTMLInputElement>('[data-time]')!.value;busy=true;notice='Preparing calendar review…';render();void Promise.resolve().then(()=>growthReminderCalendar(plan,time,owner)).then(ics=>exportCoachFile(owner,active,new Blob([ics],{type:'text/calendar'}),'tiq-progress-review.ics')).then(()=>{notice='Finish adding the review in your calendar. Your calendar controls the alert.'}).catch(error=>{notice=error instanceof Error?error.message:'Calendar export unavailable.'}).finally(()=>{if(active()){busy=false;render()}})})
    dialog.querySelectorAll<HTMLButtonElement>('[data-select]').forEach(b=>b.onclick=()=>{if(!busy&&!dirty){week=undefined;void load(b.dataset.select)}})
    button('[data-open-current]',()=>{if(!active()||busy||dirty||pending||pendingCorrupt)return;const currentPlan=snapshot?.plans.find(row=>row.state==='active');if(!currentPlan)return;if(snapshot?.selected?.id===currentPlan.id){focusCurrentPlan();return}focusCurrent=true;void load(currentPlan.id)})
    button('[data-block-refresh]',()=>{if(active()&&!busy&&!dirty&&!pending&&!pendingCorrupt&&view==='plan')void load(plan?.id??selectedPlanId)})
    dialog.querySelectorAll<HTMLButtonElement>('[data-adopt]').forEach(b=>b.onclick=()=>{if(!active()||busy||pending||pendingCorrupt||dirty||view!=='plan'||snapshot?.plans.some(row=>row.state==='active')||!ratings?.items.length)return;const selected=growthCoachBlocks(work).find(row=>row.assignment.id===b.dataset.adopt);if(selected){if(selected.timing!=='ready'){notice='This coach block needs a new review date. Ask your coach to update it, then refresh your plan.';render();return}fields={...selected.block};source=selected.assignment.id;followup=null;beginNewPlan({assignment:source});view='new';render()}else{notice='This practice block is unavailable.';render()}})
    const form=dialog.querySelector<HTMLFormElement>('[data-new]')
    if(form){bindPracticeSkill(form,newPlanOrigin==='create'?week:undefined,four?reportSeed:undefined);if(source)form.querySelectorAll<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>('[name]:not([name=baseline])').forEach(el=>el.disabled=true)}
    if(form){
      const control=(name:typeof newPlanNames[number])=>form.querySelector<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>('[name="'+name+'"]')!
      if(newPlanValues)for(const name of newPlanNames)control(name).value=newPlanValues[name]
      const rememberFocus=(event:Event)=>{if(!active()||leaving)return;const target=event.target;if((target instanceof HTMLInputElement||target instanceof HTMLTextAreaElement||target instanceof HTMLSelectElement)&&newPlanNames.some(name=>name===target.name))newPlanFocus=target.name}
      const capture=(event?:Event)=>{if(!active()||busy||leaving)return;if(event)rememberFocus(event);newPlanValues=Object.fromEntries(newPlanNames.map(name=>[name,control(name).value]));dirty=true;baseline=newPlanValues.baseline;if(!source)fields=practiceBlockDraft(form)}
      form.addEventListener('focusin',rememberFocus);form.oninput=capture;form.onchange=capture
      form.onsubmit=e=>{e.preventDefault();capture();try{if(source&&growthCoachBlockTiming(fields)!=='ready')throw Error(coachBlockDateMessage);selectWrite({kind:'new',id:crypto.randomUUID(),operation:crypto.randomUUID(),expected:null,baseline:String(new FormData(form).get('baseline')),sourceAssignment:source,block:source?fields:practiceBlockFrom(form)})}catch(error){notice=(error as Error).message;dialog.querySelector('[role=status]')!.textContent=notice}}
    }
    const log=dialog.querySelector<HTMLFormElement>('[data-log]');if(log){log.querySelector<HTMLInputElement>('[name=date]')!.value=logDate;log.querySelector<HTMLTextAreaElement>('[name=note]')!.value=logNote;log.oninput=()=>{const data=new FormData(log);logDate=String(data.get('date'));logNote=String(data.get('note'));dirty=Boolean(logNote||preparedPracticeId||logDate!==growthDay());syncEditControls()};log.onsubmit=e=>{e.preventDefault();if(!plan)return;const data=new FormData(log);try{selectWrite({kind:'log',id:plan.id,operation:crypto.randomUUID(),expected:plan.revision,session:{id:preparedPracticeId??crypto.randomUUID(),date:String(data.get('date')),note:String(data.get('note')).trim()}})}catch(error){notice=(error as Error).message;dialog.querySelector('[role=status]')!.textContent=notice}}}
    const review=dialog.querySelector<HTMLFormElement>('[data-review]');if(review)review.onsubmit=e=>{e.preventDefault();if(plan)selectWrite({kind:'review',id:plan.id,operation:crypto.randomUUID(),expected:plan.revision,assessment:String(new FormData(review).get('assessment'))})}
    button('[data-earlier]',()=>{if(!ratings?.next||busy)return;busy=true;render();void loadTiqAccount(client,owner,active,{cursor:ratings.next},send).then(page=>{if(active()&&ratings){ratings={...ratings,items:[...ratings.items,...page.items.filter(a=>!ratings!.items.some(b=>b.id===a.id))],next:page.next};notice='Earlier assessments loaded.'}}).catch(()=>{notice='Earlier assessments couldn’t load.'}).finally(()=>{if(active()){busy=false;render()}})})
    if(dialog.open&&heading!==lastHeading){lastHeading=heading;dialog.scrollTop=0;dialog.querySelector<HTMLElement>('h2')?.focus({preventScroll:true})}
    if(focusCurrent&&!busy&&view==='plan'){focusCurrent=false;focusCurrentPlan()}
    if(focusPreparedPractice&&!busy&&view==='plan'&&log){focusPreparedPractice=false;log.scrollIntoView({block:'start'});log.querySelector<HTMLElement>('[name=note]')?.focus({preventScroll:true})}
  }
  dialog.oncancel=e=>{e.preventDefault();back()};document.body.append(dialog);dialog.showModal();void load()
  return {dispose,back,isOpen:()=>!disposed,requestLeave:(action?:()=>void)=>{
    if(busy)return
    if(message?.isOpen()){message.back();return}
    if(checkIn?.isOpen()){checkIn.back();return}
    if(agenda?.isOpen()){agenda.back();return}
    if(dirty||view==='confirm'){cancelNew=false;leaving=true;leaveAction=action??null;render()}else{dispose();action?.()}
  }}
}
