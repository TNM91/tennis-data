import type {SupabaseClient} from '@supabase/supabase-js'
import {maxTeamLineupCourts,readTeamLineupChange,type MatchLineupCourt} from '../../lib/team-match-lineup-contract'
import type {LineupAccessChange} from '../../lib/match-lineup-access'
import {matchDeskRequest,type MatchDesk} from './team-match-replies-data'
import {TeamNextMatchError,type TeamMatchRoom} from './team-room-data'
import {lineupNames,matchLineupFields,courtLabels} from './team-match-lineup'
import {lineupPublishComparison} from './team-lineup-publication'
import websiteUi from '../generated/website-ui.json'
import {html} from './html'

type Snapshot=Awaited<ReturnType<typeof matchDeskRequest>>
const editorName=(desk:MatchDesk)=>desk.grant.editor?lineupNames(desk.roster).get(desk.grant.editor)??'Teammate':''
function recentEdit(desk:MatchDesk) {
 const {edited,changes}=desk.grant
 if(!edited||edited!==desk.draft?.version||!changes.length)return ''
 return html(editorName(desk))+' updated '+(changes.length===1?'court ':'courts ')+changes.join(', ')
}

export function lineupAccessButton(desk:MatchDesk){
 const editing=desk.grant.mode==='editor'
 return `<button type="button" class="secondary lineup-access-button" data-lineup-access aria-haspopup="dialog">
  <span aria-hidden="true">${websiteUi.icons.leagues}</span>
  <span><strong>${editing?'Edit shared lineup':'Lineup access'}</strong><small>${editing?'Draft only · Captain publishes':
   recentEdit(desk)||(desk.grant.editor?'Editor · '+html(editorName(desk)):'Review changes &amp; editing permissions')}</small></span>
  <span aria-hidden="true">›</span></button>`
}

function preview(courts:MatchLineupCourt[],desk:MatchDesk){
 const labels=courtLabels(courts), names=lineupNames(desk.roster)
 return courts.map((court,i)=>`<div class="editor-court"><small>${labels[i]}</small>
  <strong>${court.players.map(id=>html(!id?'Open spot':names.get(id)??desk.draft?.names[id]??'Former teammate')).join(' &amp; ')}</strong></div>`).join('')
}

export function openLineupEditors(client:SupabaseClient,owner:string,room:TeamMatchRoom,revision:string,
 label:string,initial:MatchDesk,conflicted:boolean,current:()=>boolean,done:(updated?:Snapshot,useLatest?:boolean)=>void){
 const dialog=document.createElement('dialog')
 const editing=initial.grant.mode==='editor'
 const title=editing?'Edit shared lineup':'Lineup access'
 dialog.className='team-invite-dialog captain-courtside lineup-editors'
 dialog.setAttribute('aria-label',title)
 let latest:Snapshot|undefined
 let desk=initial, courts:MatchLineupCourt[]=[], busy=false, dirty=false, locked=false
 let message='', confirm:string|null|undefined, stale:MatchDesk|undefined, leaving=false
 const active=()=>dialog.open&&current()
 const dispose=()=>dialog.remove()
 const finish=(useLatest=false)=>{dispose();done(latest,useLatest)}
 function close(){
  if(busy)return
  if(dirty&&!leaving&&!locked){leaving=true;paint('[data-keep]');return}
  finish()
 }
 const accept=(updated:MatchDesk)=>{
  desk=updated;courts=structuredClone(desk.draft?.courts??[])
  dirty=false;stale=undefined;confirm=undefined
 }
 async function request(change?:LineupAccessChange){
  if(busy||!active())return
  busy=true
  message=change?'Saving…':'Checking the latest lineup…'
  paint()
  try{
   const result=await matchDeskRequest(client,owner,active,room,revision,change)
   if(!active())return
   latest=result
   const next=result.desk
   if(!next||next.grant.mode!==initial.grant.mode||editing&&next.grant.stamp!==initial.grant.stamp){
    locked=true;message='Lineup access changed. Close and reload the match.';return
   }
   if(editing&&dirty&&(!change||change.kind!=='save'||next.draft?.version!==change.version)){
    if(next.draft?.version!==desk.draft?.version){
     stale=next;message='Another captain saved a change. Your picks are below for comparison. Nothing was overwritten.'
    }else{
     desk=next;message='Availability refreshed. Your picks are still unsaved.'
    }
    return
   }
   accept(next)
   message=change?.kind==='save'?'Draft saved. Your captain can review it now.':
    change?.kind==='set'?(next.grant.editor!==change.editor?'Access changed again. Review the current editor.':
     next.grant.editor?'Editing access saved.':'Editing access removed.'):''
  }catch(error){
   if(!active())return
   if(error instanceof TeamNextMatchError&&error.status===409&&change){
    busy=false;confirm=undefined
    await request()
    if(!locked&&!stale&&latest)message=editing?'Check who is available before saving again.':'Access changed. Review the latest editor.'
    return
   }
   if(error instanceof TeamNextMatchError&&(error.status===403||error.status===409)){
    locked=true;latest=undefined;message='Match or permissions changed. Close and reload the match.'
   }else message='Couldn’t verify the lineup. Check for changes before continuing.'
  }finally{
   busy=false
   if(active())paint(message?'[role=status]':'h2')
  }
 }
 function captainControls(){
  const person=editorName(desk)
  const grant=desk.grant
  const changes=recentEdit(desk)
  const options=[...lineupNames(desk.roster)].filter(([id])=>id!==owner&&id!==grant.editor&&!grant.managers.includes(id))
   .sort((a,b)=>a[1].localeCompare(b[1]))
  const changed=conflicted||initial.draft?.version!==desk.draft?.version
  const updates=changed&&initial.draft&&desk.draft?
   lineupPublishComparison(desk.draft.courts,desk.roster,initial.draft).changes:[]
  return `<p>Captains and co-captains with Pro share a draft. Players see changes when you publish.</p>
   ${changes?`<strong class="editor-change">${changes}</strong>`:''}
   ${updates.length?`<div><h3>Since you opened the lineup</h3>${updates.map(row=>
    `<div class="editor-court"><small>${row.label}</small>${row.before?`<span>Was ${html(row.before)}</span>`:''}
    <strong>${row.status==='removed'?'Court removed':html(row.players)}</strong></div>`).join('')}</div>`:''}
   ${desk.draft?`<details ${!updates.length&&(changed||changes)?'open':''}><summary>Latest saved lineup</summary>${preview(desk.draft.courts,desk)}</details>`:'<p>No saved lineup yet.</p>'}
   ${changed?'<p>Loading this version replaces any unsaved picks on your screen.</p><button type="button" data-use-latest>Use latest lineup</button>':''}
   <div class="captain-channel"><h3>Match editor</h3>
    <strong>${person?html(person):'No extra editor'}</strong>
    ${grant.mode!=='lead'?'<p>The team captain manages editing access.</p>':
     confirm!==undefined?`<p>${confirm?'Give '+html(lineupNames(desk.roster).get(confirm)??'')+' editing access'+(person?' in place of '+html(person):'')+'?':
      'Remove editing access for '+html(person)+'? Saved changes will stay in the draft.'}</p>
      <button type="button" data-accept>${confirm?'Confirm access':'Confirm removal'}</button>
      <button type="button" class="secondary" data-cancel>Cancel</button>`:`
     <p>One teammate with Pro can see availability and edit courts for this match. They can’t publish or manage your team.</p>
     ${options.length?`<label>Teammate<select data-choose><option value="">Choose a teammate</option>
      ${options.map(([id,name])=>`<option value="${id}">${html(name)}</option>`).join('')}</select></label>
      <button type="button" data-grant disabled>${person?'Change editor':'Allow editing'}</button>`:person?'':'<p>Invite a teammate to join your team first.</p>'}
     ${person?'<button type="button" class="secondary" data-revoke>Remove editor</button>':''}`}
   </div>`
 }
 function editorControls(){
  if(stale)return `<div class="captain-channel"><h3>Your unsaved picks</h3>${preview(courts,desk)}
    <h3>Latest saved draft</h3>${preview(stale.draft?.courts??[],stale)}
    <button type="button" data-rebase>Discard my picks &amp; load latest</button></div>`
  return `${message?'':'<p>Change courts or swap players. Only captains can publish.</p>'}
   <form>${matchLineupFields(courts,desk.roster,true)}
    ${courts.length<maxTeamLineupCourts?`<button type="button" class="secondary" data-add="singles">Add singles court</button>
     <button type="button" class="secondary" data-add="doubles">Add doubles court</button>`:''}
    ${courts.length?`<button type="submit" data-save ${dirty?'':'disabled'}>Save shared draft</button>`:''}
   </form>`
 }
 function paint(focus?:string){
  dialog.innerHTML=`<div class="captain-head"><span aria-hidden="true">${websiteUi.icons.leagues}</span><small>Match Day</small>
   <h2 tabindex="-1">${title}</h2>${busy||leaving?'':'<button type="button" class="secondary" data-close-editor aria-label="Close lineup access">×</button>'}</div>
   <strong>${html(label)}</strong>
   <p role="status" tabindex="-1">${html(message)}</p>
   ${busy?'':leaving?`<p>Discard unsaved court changes?</p><button data-keep>Keep editing</button><button class="secondary" data-back>Discard changes</button>`:`
    ${locked||!latest?'':(editing?editorControls():captainControls())}
    ${!locked&&!stale&&confirm===undefined?'<button class="secondary" data-refresh>Check for changes</button>':''}
    <button class="secondary" data-back>Back to match</button>`}`
  const choose=dialog.querySelector<HTMLSelectElement>('[data-choose]')
  if(choose)choose.onchange=()=>{dialog.querySelector<HTMLButtonElement>('[data-grant]')!.disabled=!choose.value}
  for(const field of dialog.querySelectorAll<HTMLSelectElement>('[data-match-lineup-player]')){
   const [court,seat]=field.dataset.matchLineupPlayer!.split(':').map(Number)
   field.onchange=()=>{
    courts[court].players[seat]=field.value;dirty=true
    dialog.querySelector<HTMLButtonElement>('[data-save]')!.disabled=false
    dialog.querySelector<HTMLElement>('[role=status]')!.textContent=message=''
   }
  }
  const form=dialog.querySelector('form')
  if(form)form.onsubmit=event=>{
   event.preventDefault()
   if(busy||!dirty||!active()||!desk.grant.stamp)return
   const change=readTeamLineupChange({courts,expected:desk.draft?.version??null,version:crypto.randomUUID(),revision})
   if(!change){message='Fill every court and choose each teammate only once.';paint('[role=status]');return}
   void request({kind:'save',stamp:desk.grant.stamp,expected:change.expected,version:change.version,courts:change.courts})
  }
  if(focus)dialog.querySelector<HTMLElement>(focus)?.focus()
 }
 dialog.onclick=event=>{
  const b=event.target instanceof Element?event.target.closest('button'):null
  if(!active()||busy||!b||b.disabled)return
  const d=b.dataset
  if('back' in d){close();return}
  if('closeEditor' in d){if(!leaving)close();return}
  if('keep' in d){leaving=false;paint('h2');return}
  if('refresh' in d){void request();return}
  if('useLatest' in d){finish(true);return}
  if('rebase' in d&&stale){accept(stale);message='';paint('h2');return}
  if('grant' in d||'revoke' in d){
   confirm='grant' in d?dialog.querySelector<HTMLSelectElement>('[data-choose]')!.value:null
   message='';paint('[data-accept]');return
  }
  if('accept' in d&&confirm!==undefined){void request({kind:'set',stamp:desk.grant.stamp,editor:confirm});return}
  if('cancel' in d){confirm=undefined;paint('h2');return}
  if(d.add==='singles'||d.add==='doubles'){
   courts.push({format:d.add,players:d.add==='singles'?['']:['','']})
   dirty=true;message='';paint('[data-match-lineup-player="'+(courts.length-1)+':0"]')
  }
  if(d.removeLineupCourt!==undefined){
   courts.splice(Number(d.removeLineupCourt),1);dirty=true;message='';paint('[data-add]')
  }
 }
 dialog.oncancel=e=>{e.preventDefault();close()}
 document.body.append(dialog);dialog.showModal()
 void request()
 return {close,dispose}
}
