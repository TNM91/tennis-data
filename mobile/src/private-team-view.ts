import {CapacitorHttp} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import {privateTeamLeagueKey,privateTeamRoomId,readPrivateTeamInput,type PrivateTeamInput} from '../../lib/private-team-contract'
import {firstPartyTeamRooms,matchesTeamReleaseScope} from './first-party-team-transport'
import {html} from './match-details'
import {loadCaptainChatSetup,type TeamScope} from './team-room-data'
import {APP_STORY} from '../../lib/product-story'

export type TeamSetupAction='invite'|'chat'|'roster'|'match'
type CreatedTeam={scope:TeamScope;roomId:string}

export function openPrivateTeam(client:SupabaseClient,owner:string,current:()=>boolean,created:(team:CreatedTeam,action:TeamSetupAction)=>void,closed:()=>void,openAccount?:()=>void){
 const dialog=document.createElement('dialog')
 dialog.className='team-invite-dialog private-team-setup'
 dialog.setAttribute('aria-label','Create a team')
 document.body.append(dialog)
 let disposed=false,busy=false,notice='',pending:PrivateTeamInput|null=null,result:CreatedTeam|null=null
 let existing:CreatedTeam|null=null,atLimit=false,free=false,checking=true
 let fields={teamName:'',leagueLabel:'',flight:''}
 const active=()=>!disposed&&current()
 const dispose=()=>{disposed=true;dialog.remove()}
 const enter=(action:TeamSetupAction)=>{if(!result||!active())return;dispose();created(result,action)}
 const close=()=>{if(busy||disposed)return;if(result){enter('chat');return}dispose();closed()}
 const focus=(selector:string)=>dialog.querySelector<HTMLElement>(selector)?.focus({preventScroll:true})
 const checkPlan=async()=>{
  const setup=await loadCaptainChatSetup(client,owner,active,'team-plan')
  if(!active())return
  free=!!setup.freeTeam
  atLimit=setup.freeTeam==='in-use'
  const scope=setup.inviteTeams[0],roomId=scope&&privateTeamRoomId(scope.leagueName)
  existing=atLimit&&roomId?{scope,roomId}:null
 }
 const create=async(input:PrivateTeamInput)=>{
  if(busy||!active())return
  busy=true;pending=input;notice='Creating your team…';render()
  try{
   const {data,error}=await client.auth.getSession()
   if(!active())return
   if(error||data.session?.user.id!==owner){pending=null;notice='Sign in again to create a team.';return}
   const response=await CapacitorHttp.post({
    url:firstPartyTeamRooms,headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},
    data:{action:'create_private_team',...input},responseType:'json',disableRedirects:true,connectTimeout:12000,readTimeout:15000,
   })
   if(!active())return
   if([400,401,403,409,429].includes(response.status)){
    pending=null
    if(response.status===403&&response.data?.code==='free_team_limit'&&response.data.releaseScope==='first-party'){
     atLimit=true;free=true;notice=''
     // Another device may have created the team since the form opened.
     await checkPlan().catch(()=>{})
     return
    }
    notice=response.status===403?'Check your account access before creating a team.':
     response.status===409?'A team with these details may already exist. Check Your teams.':
     response.status===429?'Your account has reached the team limit.':
     response.status===401?'Sign in again to create a team.':'Check the team name, league, and flight.'
    return
   }
   const reply=response.data,scope={teamName:input.teamName,leagueName:privateTeamLeagueKey(input.id),leagueLabel:input.leagueLabel,flight:input.flight}
   if(response.status!==200||reply?.ok!==true||reply.roomId!==input.id||!matchesTeamReleaseScope(reply,owner)||
      Object.entries(scope).some(([key,value])=>reply.team?.[key]!==value))throw Error()
   free=reply.captainPlan==='free'||free;pending=null;notice='';result={scope,roomId:input.id}
  }catch{notice='The team could not be confirmed. Retry to check the same team.'}
  finally{if(active()){busy=false;render();focus(result||atLimit||!notice?'h2':'[role="status"]')}}
 }
 const render=()=>{
  dialog.innerHTML=`<header class="team-invite-heading"><h2 tabindex="-1">${result?'Your team is ready':atLimit?'Your free team':'Create a team'}</h2>
    ${result?'':`<button type="button" class="secondary" data-create-close ${busy?'disabled':''}>Close</button>`}</header>
   ${result?`<div class="team-start-card captain-plan-card"><small>${free?'Free · Captain':'Captain setup'}</small><strong>${html(result.scope.teamName)}</strong>
     <p>Invite your team to chat and reply to matches. See who’s joined in your roster.</p></div>
    <button type="button" data-create-invite>Invite teammates</button>
    <div class="team-start-actions">
     <button type="button" class="secondary" data-create-roster>View roster</button>
     <button type="button" class="secondary" data-create-match>Plan first match</button>
    </div>
    <button type="button" class="secondary" data-create-open>Open team chat</button>`:
    checking?'<p role="status">Checking your teams…</p>':
    atLimit?`<div class="team-start-card captain-plan-card">
     <small>Free · Team captain</small>
     <strong>${html(existing?.scope.teamName??'Your team is set up')}</strong>
     <p>Your plan includes one team. Join other teams as a player anytime.</p>
    </div>
    ${existing?'<button type="button" data-existing-team>Open my team</button>':''}
    <div class="captain-pro-note"><strong>Need a second team?</strong><p>${html(APP_STORY.pro)}</p>
     ${openAccount?'<button type="button" class="secondary" data-captain-pro>View Pro in Account</button>':''}</div>`:
    pending?'':`${free?`<div class="team-start-card captain-plan-card"><small>Captain</small>
      <strong>${html(APP_STORY.captainStart)}</strong><p>${html(APP_STORY.freeTeam)}</p></div>`:
      '<p>Set up a private chat for any team you captain. Enter the details you want your teammates to see.</p>'}
    <form>
     <label>Team name<input name="teamName" value="${html(fields.teamName)}" required maxlength="100" autocomplete="off" enterkeyhint="${free?'go':'next'}" placeholder="e.g. Weekend Aces"></label>
     ${free?'<details class="free-team-details" '+(fields.leagueLabel||fields.flight?'open':'')+'><summary>League and flight (optional)</summary>':''}
     <label>League or group (optional)<input name="leagueLabel" value="${html(fields.leagueLabel)}" maxlength="100" autocomplete="off"></label>
     <label>Flight (optional)<input name="flight" value="${html(fields.flight)}" maxlength="60" autocomplete="off"></label>
     ${free?'</details>':''}
     <button type="submit">Create team</button>
    </form>`}
   <p role="status" tabindex="-1" data-invite-feedback>${html(notice)}</p>
   ${pending&&!busy?'<button type="button" data-create-retry>Retry same team</button>':''}`
  dialog.querySelector('[data-existing-team]')?.addEventListener('click',()=>{
   if(!existing||!active())return
   dispose();created(existing,'chat')
  })
  dialog.querySelector('[data-captain-pro]')?.addEventListener('click',()=>{
   if(!active())return
   close();openAccount?.()
  })
  dialog.querySelector('form')?.addEventListener('submit',event=>{
   event.preventDefault()
   const data=new FormData(event.currentTarget as HTMLFormElement)
   fields={teamName:String(data.get('teamName')??''),leagueLabel:String(data.get('leagueLabel')??''),flight:String(data.get('flight')??'')}
   const input=readPrivateTeamInput({id:crypto.randomUUID(),...fields})
   if(input){void create(input);return}
   dialog.querySelector('[role="status"]')!.textContent='Enter a team name with a letter or number.'
   focus('[role="status"]')
  })
  dialog.querySelector('[data-create-retry]')?.addEventListener('click',()=>{if(pending)void create(pending)})
  dialog.querySelector('[data-create-close]')?.addEventListener('click',close)
  dialog.querySelector('[data-create-invite]')?.addEventListener('click',()=>enter('invite'))
  dialog.querySelector('[data-create-open]')?.addEventListener('click',()=>enter('chat'))
  dialog.querySelector('[data-create-roster]')?.addEventListener('click',()=>enter('roster'))
  dialog.querySelector('[data-create-match]')?.addEventListener('click',()=>enter('match'))
 }
 dialog.addEventListener('cancel',event=>{event.preventDefault();close()})
 render();dialog.showModal();focus('h2')
 // A lookup avoids asking a captain to complete a form they can't submit.
 // Creation is independently checked under a database lock on every attempt.
 void checkPlan().catch(()=>{ /* the creation endpoint can still check access */ }).finally(()=>{
  if(!active())return
  checking=false;render();focus('h2')
 })
 return {isOpen:()=>!disposed,close,dispose,get keepWhileHidden(){return !!pending||!!dialog.querySelector('form')}}
}
