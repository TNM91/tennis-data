import {medalReceipts} from './coach-medals'
import {openFamily} from './family-access'
import {clearWorkspaceChoices,watchWorkspaces,workspaceState} from './workspaces'
import {workspaceMenu} from './workspace-menu'
import {challengeStore} from './weekly-challenge'
import {clearMonthlyGoal} from './monthly-goal'
import {clearPracticeAwards} from './practice-awards'
import {nativeActionIcon} from './native-action-icons'
import websiteUi from '../generated/website-ui.json'
import {focusSection} from './section-focus'
import {clearCoachDeviceData} from './coach-device-cleanup'
import {clearMoreShortcuts} from './more-tools'
import {mountStoreMemberships,storeMembershipLabel,storeCancellationNotice} from './store-memberships'
import {firstWeek} from './first-week'
import {clearTournamentDraft} from './tournament-draft'
import {clearStarterTiq} from './starter-tiq'
import {firstPartyBuild} from './build-scope'
import {mountBiometricSettings,forgetBiometricSignIn} from './biometric-sign-in'
import type {SupabaseClient} from '@supabase/supabase-js'
import {Browser} from './native-browser'
import {mountAccountAccess} from './account-access'
import {html} from './match-details'
import {accountLinksHtml,bindAccountLinks,showPasswordRecovery} from './account-actions'
import {showEmailAuth} from './email-auth'
import {loadBillingPortal,readAccountSettings,type AccountSettings} from './account-settings-data'
import {mountOpeningScreenSettings} from './opening-screen-settings'
import {openingPreferences} from './opening-screen'
export function openAccountSettings(client:SupabaseClient,owner:string,current:()=>boolean,logOut:()=>Promise<void>,opener?:HTMLElement,openTrophies?:()=>void,clearScoreDrafts?:()=>Promise<void>,mountNotifications?:(host:HTMLElement)=>{dispose:()=>void},managementOnly=false){
 const previous=opener??(document.activeElement instanceof HTMLElement?document.activeElement:null),dialog=document.createElement('dialog'),host=document.createElement('div'),close=document.createElement('button')
 host.className='account-settings-body';dialog.className='account-settings-dialog';dialog.setAttribute('aria-label','Account settings');close.type='button';close.className='secondary account-dialog-close';close.textContent='Done';close.setAttribute('aria-label','Close account settings');const toolbar=document.createElement('div'),logout=document.createElement('button'),logoutError=document.createElement('p');toolbar.className='account-settings-toolbar';logout.type='button';logout.className='secondary';logout.textContent='Log out';logout.dataset.accountLogout='';logoutError.setAttribute('role','alert');logoutError.dataset.accountLogoutError='';toolbar.append(close,logout);dialog.append(toolbar,logoutError,host)
 const sectionPrefix='account-'+crypto.randomUUID()
 let requestedSection=managementOnly?undefined:opener?.dataset.moreSection
 const sections=document.createElement('button')
 sections.type='button';sections.className='secondary account-back-to-sections'
 sections.setAttribute('aria-label','Back to account sections')
 sections.innerHTML=nativeActionIcon('down')+'<span>Sections</span>'
 sections.hidden=true
 logout.before(sections)
 let disposed=false,signingOut=false,request=0,pane='settings',data:AccountSettings|null=null,child:ReturnType<typeof showEmailAuth>|ReturnType<typeof showPasswordRecovery>|null=null
 let accessPanel:ReturnType<typeof mountAccountAccess>|null=null
 let applePanel:ReturnType<typeof mountStoreMemberships>|null=null
 let lockPanel:ReturnType<typeof mountBiometricSettings>|null=null
 let openingPanel:ReturnType<typeof mountOpeningScreenSettings>|null=null
 let notificationsPanel:{dispose:()=>void}|null=null
 let closeFamily:(()=>void)|undefined
 const valid=()=>!disposed&&current()&&dialog.isConnected
 const clearDeviceData=()=>Promise.allSettled([forgetBiometricSignIn(owner),clearCoachDeviceData(owner),openingPreferences(owner).clear(),clearWorkspaceChoices(owner),clearScoreDrafts?.(),clearMoreShortcuts(owner),
  ...(firstPartyBuild?[firstWeek.clear(owner),clearTournamentDraft(owner),clearStarterTiq(owner),clearPracticeAwards(owner),challengeStore(owner).clear(),clearMonthlyGoal(owner),medalReceipts(owner).clear()]:[])])
 const signOut=async()=>{if(!valid()||signingOut)return;signingOut=true;logout.disabled=true;logout.textContent='Logging out…';logoutError.textContent='';host.inert=true;host.setAttribute('aria-busy','true');try{await logOut();dispose()}catch{if(valid()){logoutError.textContent='Couldn’t log out. Check your connection and try again.';logoutError.focus({preventScroll:true})}}finally{if(valid()){signingOut=false;logout.disabled=false;logout.textContent='Log out';host.inert=false;host.removeAttribute('aria-busy')}}}
 logoutError.tabIndex=-1;logout.onclick=()=>{void signOut()}
 let stopWorkspaces:(()=>void)|undefined
 const clearChild=()=>{host.onscroll=null;sections.onclick=null;sections.hidden=true;stopWorkspaces?.();stopWorkspaces=undefined;closeFamily?.();closeFamily=undefined;child?.dispose();child=null;accessPanel?.dispose();accessPanel=null;applePanel?.dispose();applePanel=null;lockPanel?.dispose();lockPanel=null;openingPanel?.dispose();openingPanel=null;notificationsPanel?.dispose();notificationsPanel=null}
 const dispose=()=>{if(disposed)return;disposed=true;request++;clearChild();dialog.remove();if(current()&&previous?.isConnected)previous.focus({preventScroll:true})}
 const back=()=>{if(disposed)return false;if(signingOut){dispose();return true}if(pane!=='settings'){void load();return true}dispose();return true}
 close.onclick=dispose;dialog.oncancel=e=>{e.preventDefault();back()};document.body.append(dialog);dialog.showModal()
 function render(){
  if(!valid()||!data)return;clearChild();request++;pane='settings'
  const pending=data.request
  host.innerHTML=`<header class="account-overview"><h1 tabindex="-1">Your account</h1><p class="account-email">${html(data.email)}</p></header><nav class="account-section-links" aria-label="Account sections"></nav><section class="account-access-panel" data-account-access data-account-section="tools" aria-label="Your tennis tools"></section><section class="apple-membership-panel" data-apple-membership data-account-section="membership" aria-label="Apple membership"></section><section class="account-controls" data-account-section="controls" aria-label="Account controls"><h2>Account controls</h2><div class="account-action-list"><button type="button" class="secondary" data-password><span>Reset password</span>${nativeActionIcon('down')}</button><button type="button" class="secondary" data-billing><span>Manage existing web billing</span>${nativeActionIcon('down')}</button><button type="button" class="secondary" data-delete><span>${pending?'Deletion request status':'Delete account'}</span>${nativeActionIcon('down')}</button></div><p role="alert" data-account-error></p>${pending?requestHtml(pending):''}</section>${accountLinksHtml}`
  const tools=host.querySelector<HTMLElement>('[data-account-access]')!
  if(managementOnly)tools.remove()
  else accessPanel=mountAccountAccess(tools,client,owner,()=>valid()&&pane==='settings')
  if(!pending){
   const overview=host.querySelector('.account-overview')!
   const settings=document.createElement('button')
   settings.type='button';settings.className='secondary family-entry';settings.textContent='Workspaces'
   const family=document.createElement('button')
   family.type='button';family.className='secondary family-entry';family.textContent='Schools · Family links'
   family.onclick=()=>{if(valid())closeFamily=openFamily(client,owner,valid,family)}
   settings.onclick=()=>{
    if(valid())closeFamily=workspaceMenu(owner,settings,{settings:true,links:()=>family.click(),select:()=>{}})
   }
   const sync=()=>{
    const {spaces,pending:request,visible}=workspaceState(owner)
    if(spaces.length){if(!settings.isConnected)overview.append(settings)}else settings.remove()
    if(request||visible.length){if(!family.isConnected)overview.append(family)}else family.remove()
   }
   stopWorkspaces=watchWorkspaces(sync);sync()
  }
  if(openTrophies&&!pending){
   const trophyButton=document.createElement('button')
   trophyButton.type='button';trophyButton.className='secondary';trophyButton.textContent='Open Trophy Case'
   trophyButton.setAttribute('data-trophy-link','')
   trophyButton.onclick=()=>{if(valid())openTrophies()}
   host.querySelector('.account-overview')!.append(trophyButton)
  }
  const membershipHost=host.querySelector<HTMLElement>('[data-apple-membership]')!
  membershipHost.setAttribute('aria-label',storeMembershipLabel)
  applePanel=mountStoreMemberships(membershipHost,client,owner,()=>valid()&&pane==='settings',()=>accessPanel?.refresh(),undefined,managementOnly)
  if(!pending){
   if(mountNotifications){
    const notifications=document.createElement('section'),controls=document.createElement('div');notifications.className='account-access-panel';notifications.setAttribute('aria-label','Notifications');notifications.dataset.accountSection='notifications';notifications.append(controls)
    host.querySelector('[data-account-section=membership]')!.before(notifications);notificationsPanel=mountNotifications(controls)
   }
   if(!managementOnly){
    const openingHost=document.createElement('section');openingHost.className='account-access-panel opening-screen-settings';openingHost.setAttribute('aria-label','Opening screen');openingHost.dataset.accountSection='opening';host.querySelector('[data-account-section=controls]')!.before(openingHost)
    openingPanel=mountOpeningScreenSettings(openingHost,owner,()=>valid()&&pane==='settings')
   }
   const lockHost=document.createElement('section');lockHost.className='account-access-panel';lockHost.setAttribute('aria-label','Face ID sign-in');lockHost.dataset.accountSection='signin';host.querySelector('[data-account-section=controls]')!.before(lockHost)
   lockPanel=mountBiometricSettings(lockHost,client,owner,()=>valid()&&pane==='settings')
  }else{void clearDeviceData()}
  const direct=bindSections()
  bindReceipt();bindAccountLinks(host)
  if(direct)direct.click()
  else host.querySelector<HTMLElement>('h1')!.focus()
  host.querySelector<HTMLButtonElement>('[data-password]')!.onclick=()=>{clearChild();request++;pane='recovery';child=showPasswordRecovery(host,client,()=>{void load()});host.querySelector<HTMLButtonElement>('#back-login')!.textContent='Back to account'}
  host.querySelector<HTMLButtonElement>('[data-delete]')!.onclick=()=>deletion()
  host.querySelector<HTMLButtonElement>('[data-billing]')!.onclick=async()=>{const b=host.querySelector<HTMLButtonElement>('[data-billing]')!,error=host.querySelector<HTMLElement>('[data-account-error]')!;if(b.disabled||!valid())return;const visit=++request;b.disabled=true;error.textContent='';try{const url=await loadBillingPortal(client,owner,()=>valid()&&visit===request);if(valid()&&visit===request)await Browser.open({url})}catch(e){if(valid()&&visit===request)error.textContent=e instanceof Error&&e.message==='billing_not_found'?'No existing web billing account was found.':'Couldn’t open billing. Check your connection and try again.'}finally{if(valid()&&visit===request&&b.isConnected)b.disabled=false}}
 }
 function bindSections(){
  const nav=host.querySelector<HTMLElement>('.account-section-links')!
  let direct:HTMLButtonElement|undefined,previousLink:HTMLButtonElement|undefined
  const icons:Record<string,keyof typeof websiteUi.icons>={tools:'lab',notifications:'alerts',opening:'explore',signin:'account',controls:'catalog',membership:'progress'}
  host.onscroll=()=>{
   if(nav.isConnected)sections.hidden=nav.getBoundingClientRect().bottom>=host.getBoundingClientRect().top
  }
  sections.onclick=event=>{
   if(!valid()||signingOut||pane!=='settings'||!nav.isConnected)return
   const link=previousLink??nav.querySelector('button')
   if(link)focusSection(link,event)
   host.scrollTop=0
   sections.hidden=true
  }
  for(const [key,label]of [['tools','Your tools'],['notifications','Notifications'],['membership','Membership'],['opening','Opening screen'],['signin','Saved sign-in'],['controls','Account controls']]){
   const section=host.querySelector<HTMLElement>(`[data-account-section="${key}"]`)
   if(!section||section.hidden)continue
   section.id=sectionPrefix+'-'+key;section.tabIndex=-1
   const button=document.createElement('button');button.type='button';button.className='secondary';button.setAttribute('aria-controls',section.id)
   button.innerHTML='<span class="account-shortcut-icon" aria-hidden="true">'+websiteUi.icons[icons[key]]+'</span><span>'+html(label)+'</span>'
   button.onclick=event=>{
    if(!valid()||signingOut||pane!=='settings'||!section.isConnected)return
    previousLink=button
    focusSection(section,event)
    section.scrollIntoView({block:'start',behavior:'instant'})
    sections.hidden=false
   }
   nav.append(button)
   if(requestedSection===key){
    // Keep the target above panels that can grow while the account loads.
    nav.after(section)
    direct=button
   }
  }
  requestedSection=undefined
  return direct
 }
 function requestHtml(item:NonNullable<AccountSettings['request']>){const date=(v:string)=>new Date(v).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});return `<section class="account-request-status"><h2>Permanent deletion requested</h2><p>${item.status==='requested'?'Your account is queued for automatic deletion.':item.status==='reviewing'?'Your account is being deleted automatically.':item.status==='erased'?'Erasure has been verified. Your completion email is pending.':'Your request is complete.'}</p><p>Requested ${html(date(item.requestedAt))}. Completion due ${html(date(item.dueAt))}.</p><p>You will be signed out as deletion begins. We will email you when removal is complete.</p><small>Reference ${html(item.id)}</small><button type="button" class="secondary" data-erasure-signout>Finish and sign out</button></section>`}
 function bindReceipt(){const button=host.querySelector<HTMLButtonElement>('[data-erasure-signout]');if(button)button.onclick=()=>{void signOut()}}
 function deletion(){
  if(!valid()||!data)return;clearChild();request++;pane='delete'
  if(data.request){host.innerHTML=`<h1 tabindex="-1">Deletion request</h1>${requestHtml(data.request)}<button type="button" class="secondary" data-return>Back to account</button><button type="button" class="secondary" data-status-refresh>Refresh request status</button>`;host.querySelector<HTMLButtonElement>('[data-return]')!.onclick=()=>render();host.querySelector<HTMLButtonElement>('[data-status-refresh]')!.onclick=()=>{void load(true)};host.querySelector<HTMLElement>('h1')!.focus();bindReceipt();return}
  host.innerHTML=`<h1 tabindex="-1">Delete your account</h1><p>Request permanent deletion of your account and associated personal data. Deletion runs automatically within ${data.reviewDays} days. We will email you when it is done.</p><p>You will be signed out as deletion begins. This cannot be undone. Public tennis records collected independently may remain. Records required for legal or financial retention are handled under the Privacy policy.</p><p>Existing TenAceIQ web subscriptions will be canceled as part of deletion. This does not issue a refund. ${html(storeCancellationNotice)}</p>${data.verificationRequired?'<p>Verify your email to confirm it’s you.</p><button type="button" data-verify-identity>Verify email</button>':'<form data-deletion-form><label class="account-consent"><input type="checkbox" name="automatic-consent" required><span>I want my account and private data permanently deleted and my existing TenAceIQ web subscription canceled.</span></label><label>Type DELETE to confirm<input name="confirmation" autocomplete="off" maxlength="6" pattern="DELETE" required></label><button type="submit" class="account-delete-button">Permanently delete my account</button></form>'}<p role="alert" data-delete-error></p><button type="button" class="secondary" data-return>Keep my account</button>`
  host.querySelector<HTMLElement>('h1')!.focus();host.querySelector<HTMLButtonElement>('[data-return]')!.onclick=render
  const verify=host.querySelector<HTMLButtonElement>('[data-verify-identity]');if(verify)verify.onclick=()=>{if(!data||!valid())return;request++;pane='verify';child=showEmailAuth(host,client,valid,()=>{void load(true)},{owner,email:data.email,verified:()=>{void load(true)}})}
  const form=host.querySelector<HTMLFormElement>('[data-deletion-form]');if(form)form.onsubmit=async event=>{event.preventDefault();if(!valid()||!form.reportValidity()||form.querySelector<HTMLButtonElement>('button')!.disabled)return;const button=form.querySelector<HTMLButtonElement>('button')!,error=host.querySelector<HTMLElement>('[data-delete-error]')!,visit=++request;button.disabled=true;host.querySelector<HTMLButtonElement>('[data-return]')!.disabled=true;error.textContent='';try{data=await readAccountSettings(client,owner,()=>valid()&&visit===request,true);if(data.request){await clearDeviceData()}if(valid()&&visit===request)deletion()}catch(e){if(!valid()||visit!==request)return;if(e instanceof Error&&e.message==='verification_required'){data={...data!,verificationRequired:true};deletion()}else{const messages:Record<string,string>={deletion_ownership:'Transfer your club ownership before deleting this account.',deletion_last_admin:'Add another platform administrator before deleting this account.',deletion_billing:'Your billing details need to be resolved before automatic deletion can start.'};const backButton=host.querySelector<HTMLButtonElement>('[data-return]')!;backButton.disabled=false;backButton.textContent='Back to account';error.textContent=messages[e instanceof Error?e.message:'']||'Couldn’t confirm your request. Refresh account status before trying again.';const retry=document.createElement('button');retry.type='button';retry.className='secondary';retry.textContent='Refresh account status';retry.onclick=()=>{void load(true)};error.after(retry)}}}
 }
 async function load(showDeletion=false){if(!valid())return;clearChild();pane='settings';const visit=++request;data=null;host.innerHTML='<h1 tabindex="-1">Your account</h1><div class="account-load-state"><p role="status">Loading account settings…</p></div>';host.querySelector<HTMLElement>('h1')!.focus();try{const result=await readAccountSettings(client,owner,()=>valid()&&visit===request);if(!valid()||visit!==request)return;data=result;if(showDeletion)deletion();else render()}catch{if(!valid()||visit!==request)return;host.innerHTML='<h1 tabindex="-1">Your account</h1><div class="account-load-state"><p role="alert" tabindex="-1">Account settings could not be loaded. Check your connection and try again.</p><button type="button" class="secondary">Retry account settings</button></div>';host.querySelector<HTMLElement>('[role=alert]')!.focus();host.querySelector<HTMLButtonElement>('button')!.onclick=()=>{void load(showDeletion)}}}
 void load();return {dispose,back,isOpen:()=>!disposed}
}
