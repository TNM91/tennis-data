import type {SupabaseClient} from '@supabase/supabase-js'
import {html} from './html'
import {practiceGoals} from './practice-goal'
import {challengeDisclosure,bindChallenge} from './partner-challenge'
import {practiceInvitation} from './weekly-practice-invite'
import {partnerNextDrill,partnerNextHtml,partnerNextSeed,type PartnerContext} from './partner-next'
import {openCalendar} from './calendar-view'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {formatWeekdayDate} from '../../lib/captain-formatters'
import {practiceCourtDisplayLocation} from './practice-court'
import {practiceCompletionRequest} from './practice-completion-data'
import type {PracticeCompletionWrite,PracticeSession} from '../../lib/practice-completion-contract'
import {notifyCalendarWeeklyRepChange} from './calendar-weekly-reps'
import {openPracticeCoachCheckIn} from './practice-coach-view'
import type {PlayerCalendarItem} from '../../lib/player-calendar-items'
type Snapshot=Awaited<ReturnType<typeof practiceCompletionRequest>>
export function openPracticeCompletion(client:SupabaseClient,owner:string,current:()=>boolean,eventId:string,trigger:HTMLElement|(()=>HTMLElement|null),onClose:(changed:boolean,completed:boolean,coachWorkStale:boolean,nextPractice?:PlayerCalendarItem)=>void,preferred='',partner?:PartnerContext){
 const dialog=document.createElement('dialog');dialog.className='captain-lineup-dialog practice-completion-dialog';dialog.setAttribute('aria-label','Practice completion')
 let disposed=false,busy=false,changed=false,calendarChanged=false,coachWorkStale=false,checkedMissing=false,notice='',value:Snapshot|null=null,choice=preferred,step:'choose'|'review'|'receipt'|'uncertain'='choose',intent:PracticeCompletionWrite|null=null
 let nextCalendar:ReturnType<typeof openCalendar>|null=null
 let coachView:ReturnType<typeof openPracticeCoachCheckIn>|null=null
 let nextPractice:PlayerCalendarItem|undefined
 let planned:PlayerCalendarItem|undefined,invited=false
 let composer:ReturnType<typeof import('./player-chats-view').openPlayerChats>|undefined
 const active=()=>!disposed&&current(),selected=()=>value?.candidates.find(row=>row.id===choice)
 const dispose=()=>{
  if(disposed)return
  const complete=value?.completion?.state==='completed',next=nextPractice;nextPractice=undefined;disposed=true;composer?.dispose();composer=undefined;planned=undefined;nextCalendar?.dispose();nextCalendar=null;coachView?.dispose();coachView=null;value=null;intent=null;choice='';dialog.close();dialog.remove()
  if(current()){const target=typeof trigger==='function'?trigger():trigger;if(target?.isConnected)target.focus({preventScroll:true});onClose(changed,complete,coachWorkStale,next);if(calendarChanged)notifyCalendarWeeklyRepChange(owner,true)}
 }
 const back=()=>{if(composer?.isOpen()){composer.back();return}if(coachView?.isOpen()){coachView.back();return}if(nextCalendar?.isOpen()){nextCalendar.back();return}if(!busy)dispose()}
 const savedHtml=(row:PracticeSession)=>`<section class="practice-session-result" aria-label="Saved session"><h3>${html(row.drillTitle)}</h3><p>${html(new Date(row.completedAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}))}</p><dl><div><dt>Self-rated session proof</dt><dd>${row.rating} / 5</dd></div><div><dt>Timed practice</dt><dd>${Math.floor(row.elapsedSeconds/60)}m ${row.elapsedSeconds%60}s</dd></div></dl>${row.note?`<p class="practice-session-notes">${html(row.note)}</p>`:'<p>No session notes saved.</p>'}</section>`
 const render=()=>{
  if(!active())return
  const item=value?.item,record=value?.completion,row=record?value?.session:selected()
  const pick=partner&&item&&record?.state==='completed'&&row
   ?partnerNextDrill(partner.session,item,row,practiceGoals(owner).get(row.id)):undefined
  const heading=step==='review'?'Review completion':record?.state==='completed'?'Completed practice':record?.state==='changed'?'Practice changed':'Practice completion'
  dialog.innerHTML=`<header class="practice-completion-heading"><h2 tabindex="-1">${heading}</h2><button type="button" class="secondary" data-pc-close ${busy?'disabled':''}>Back</button></header><div class="practice-completion-body"><p role="status" data-pc-notice>${html(notice)}</p>
   ${pick?partnerNextHtml(pick,planned,invited,!!partner?.playerId):''}
   ${partner&&record?.state==='completed'&&partner.session.myEvent===item?.id?challengeDisclosure():''}
   ${item?`<section aria-label="Scheduled practice"><h3>${html(item.title)}</h3><p>${html(formatWeekdayDate(item.date))}${item.time?' · '+html(item.time.slice(0,5)):''}</p><p>${html(practiceCourtDisplayLocation(item.location)||'Location not set')}</p><p><strong>Scheduled target</strong><br>${html(item.practiceFocus!.target)}</p></section>`:''}
   ${record?.state==='changed'?'<p role="alert">This schedule changed after completion. The saved session below belongs to the earlier practice.</p>':record?.state==='unavailable'?'<p role="alert">The completion’s saved session is unavailable. Refresh to check it.</p>':''}
   ${row?savedHtml(row):''}
   ${record?.state==='completed'&&row?'<section class="practice-completion-coach"><h3>Review with your coach</h3><p>Choose a current assignment and the practice details you want to include.</p><button type="button" class="secondary" data-pc-coach>Prepare coach check-in</button></section>':''}
   ${item&&!record&&step==='choose'?value!.candidates.length?`<label>Saved session<select data-pc-session><option value="">Choose a completed session</option>${value!.candidates.map(row=>`<option value="${html(row.id)}" ${choice===row.id?'selected':''}>${html(new Date(row.completedAt).toLocaleString())} · ${row.rating}/5</option>`).join('')}</select></label><p>Showing up to 10 recent private sessions for this drill. Choose the session you completed for this practice.</p>`:'<p>No saved session for this drill is available yet. Complete a session, then return here.</p>':''}
   ${item?'<p class="practice-completion-private">Saved privately. Practice completion does not change TiQ or share a coach check-in.</p>':''}</div><footer class="practice-completion-actions">
   ${!value?'<button type="button" class="secondary" data-pc-refresh '+(busy?'disabled':'')+'>Retry</button>':''}
   ${item&&!record&&step==='choose'&&selected()?'<button type="button" data-pc-review '+(busy?'disabled':'')+'>Review completion</button>':''}
   ${step==='review'&&selected()?'<button type="button" data-pc-confirm '+(busy?'disabled':'')+'>Confirm completed practice</button><button type="button" class="secondary" data-pc-edit '+(busy?'disabled':'')+'>Keep reviewing</button>':''}
   ${intent?'<button type="button" class="secondary" data-pc-check '+(busy?'disabled':'')+'>Check saved completion</button>':''}
   ${intent&&checkedMissing&&step==='uncertain'&&value&&!record?'<button type="button" class="secondary" data-pc-retry '+(busy?'disabled':'')+'>Retry same confirmation</button>':''}
   ${record?'<button type="button" class="secondary" data-pc-refresh '+(busy?'disabled':'')+'>Refresh saved result</button>':''}
   ${record&&record.state!=='unavailable'?'<button type="button" class="secondary" data-pc-again '+(busy?'disabled':'')+'>'+(pick?'Repeat original drill':'Schedule again')+'</button>':''}</footer>`
  // After confirmation the primary action is in the drill card. Keep the
  // secondary actions in the scroll area so they don't cover it at larger sizes.
  if(pick)dialog.querySelector('.practice-completion-body')!.append(dialog.querySelector('.practice-completion-actions')!)
  if(partner)bindChallenge(dialog,client,owner,active,{practice:partner.session.id,event:eventId})
  const valid=(element:Element)=>active()&&!busy&&!composer?.isOpen()&&element.isConnected&&dialog.contains(element)&&!nextCalendar?.isOpen()&&!coachView?.isOpen()
  const on=(selector:string,run:()=>void)=>{const button=dialog.querySelector<HTMLButtonElement>(selector);button?.addEventListener('click',()=>{if(valid(button))run()})}
  on('[data-pc-close]',back)
  dialog.querySelector<HTMLSelectElement>('[data-pc-session]')?.addEventListener('change',event=>{if(!valid(event.currentTarget as Element)||intent)return;choice=(event.target as HTMLSelectElement).value;render();dialog.querySelector<HTMLElement>('[data-pc-session]')?.focus({preventScroll:true})})
  on('[data-pc-review]',()=>{if(!selected()||intent)return;step='review';render();focus()})
  on('[data-pc-edit]',()=>{if(intent)return;step='choose';render();focus()})
  on('[data-pc-confirm]',()=>{if(!value||!selected()||step!=='review')return;intent={eventId,sessionId:choice,expectedUpdatedAt:value.item.updatedAt};void send()})
  on('[data-pc-refresh]',()=>{void load()})
  on('[data-pc-check]',()=>{void load()})
  on('[data-pc-retry]',()=>{if(intent&&checkedMissing)void send()})
  on('[data-next-plan]',()=>{
   if(!partner||!pick||planned)return
   const button=dialog.querySelector<HTMLButtonElement>('[data-next-plan]')!
   nextCalendar=openCalendar(client,owner,active,button,{
    practiceTitle:pick.title,practiceFocus:pick.focus,practiceSeed:partnerNextSeed(partner.session),
    onPracticeSaved:saved=>{if(active()&&saved.practiceFocus?.cardId===pick.focus.cardId&&saved.id!==eventId)planned=saved},
    onClose:saved=>{
     nextCalendar=null
     if(!active())return
     if(saved&&planned){nextPractice=planned;changed=true;calendarChanged=true;notice=''}
     render()
     const target=dialog.querySelector<HTMLElement>('[data-next-invite],[data-next-plan]')
     if(target){target.scrollIntoView({block:'nearest'});target.focus({preventScroll:true})}
     else focus()
    }
   })
  })
  on('[data-next-invite]',()=>{
   if(!partner?.playerId||!planned||!pick||invited)return
   const invite=practiceInvitation(client,owner,active,planned)
   if(!invite){notice='Check your next practice in Calendar before inviting.';render();focus();return}
   const button=dialog.querySelector<HTMLButtonElement>('[data-next-invite]')!
   button.disabled=true
   void import('./player-chats-view').then(({openPlayerChats})=>{
    if(!valid(button))return
    composer=openPlayerChats(client,owner,active,()=>{
     composer=undefined
     if(!active())return
     render()
     dialog.querySelector<HTMLElement>(invited?'[data-pc-close]':'[data-next-invite]')?.focus({preventScroll:true})
    },{compose:true,closeToSource:true,partnerId:partner.playerId,practiceInvite:invite,
     onPracticeSent:()=>{if(active()){invited=true;partner.onInvited()}}})
   }).catch(()=>{if(valid(button)){notice='Couldn’t open the invite. Try again.';render();focus()}})
    .finally(()=>{button.disabled=false})
  })
  on('[data-pc-coach]',()=>{
   if(value?.completion?.state!=='completed'||!value.session)return
   coachView=openPracticeCoachCheckIn(client,owner,active,eventId,value.session.id,()=>dialog.querySelector('[data-pc-coach]'),refresh=>{
    coachView=null;if(!active())return
    if(refresh){coachWorkStale=true;calendarChanged=true;changed=true}
    void load('[data-pc-coach]')
   })
  })
  on('[data-pc-again]',()=>{
   if(!active()||busy||!value?.completion||nextCalendar?.isOpen())return
   const item=value.item,button=dialog.querySelector<HTMLButtonElement>('[data-pc-again]')!
   nextCalendar=openCalendar(client,owner,active,button,{practiceTitle:item.title,practiceFocus:item.practiceFocus,practiceSeed:{date:shiftCalendarDay(localCalendarDate(),1),time:item.time,location:item.location},onPracticeSaved:item=>{if(active())nextPractice=item},onClose:saved=>{nextCalendar=null;if(!active())return;if(saved){changed=true;notice='New practice saved. The completed practice is unchanged.'}render();dialog.querySelector<HTMLElement>('[data-pc-again]')?.focus({preventScroll:true})}})
  })
 }
 const focus=()=>dialog.querySelector<HTMLElement>('h2')?.focus({preventScroll:true})
 const load=async(focusControl='h2')=>{
  if(!active()||busy)return
  busy=true;notice='Checking the saved practice and session…';render()
  try{
   const result=await practiceCompletionRequest(client,owner,active,eventId,intent?.sessionId||preferred)
   if(!active())return
   if(value&&JSON.stringify(value.completion)!==JSON.stringify(result.completion))changed=true
   value=result
   if(result.completion){if(intent){changed=true;calendarChanged=true;notice=result.session?.id===intent.sessionId?'Saved completion confirmed.':'This practice already has a saved completion.'}else notice='';intent=null;step='receipt'}
   else if(intent){step='uncertain';checkedMissing=true;notice='No saved completion was found. Retry this same confirmation when connected.'}
   else{step='choose';notice=''}
  }catch{if(active()){value=null;notice='Practice completion is unavailable. Your saved session is unchanged.'}}
  finally{if(active()){busy=false;render();const target=dialog.querySelector<HTMLElement>(focusControl);if(target){if(focusControl!=='h2')target.scrollIntoView({block:'nearest'});target.focus({preventScroll:true})}else focus()}}
 }
 const send=async()=>{
  if(!active()||busy||!intent)return
  busy=true;checkedMissing=false;step='uncertain';notice='Confirming this completed practice…';render()
  try{const result=await practiceCompletionRequest(client,owner,active,eventId,'',intent);if(active()){value=result;intent=null;step='receipt';changed=true;calendarChanged=true;notice=result.completion?.state==='completed'?'Practice marked completed.':'The schedule changed. Review the earlier completion below.'}}
  catch{if(active())notice='Check the saved completion before trying again.'}
  finally{if(active()){busy=false;render();focus()}}
 }
 dialog.oncancel=event=>{event.preventDefault();back()};document.body.append(dialog);dialog.showModal();render();focus();void load()
 return {dispose,isOpen:()=>!disposed&&dialog.open,back}
}
