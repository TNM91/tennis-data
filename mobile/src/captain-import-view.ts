import type {SupabaseClient} from '@supabase/supabase-js'
import {mountReader} from '../scripts/file-reader/ui.mjs'
import {captainImporter} from './captain-import'
import type {TeamMatchRoom} from './team-room-data'
import type {SeasonHandoff} from './season-handoff'

export function openCaptainImport(client:SupabaseClient,owner:string,room:TeamMatchRoom&{canInviteTeammates?:boolean},current:()=>boolean,
  closed:(published:boolean,reviewDate?:string,plan?:SeasonHandoff,start?:'schedule'|'answers')=>void,openRoster=false){
  const dialog=document.createElement('dialog')
  dialog.className='captain-file-dialog'
  dialog.setAttribute('aria-label',openRoster?'Team roster':'Roster and schedule import')
  let published=false
  const active=()=>dialog.open&&dialog.isConnected&&current()
  const importer=captainImporter(client,owner,active,room,()=>{published=true})
  const dispose=()=>{importer.setup.dispose();dialog.close();dialog.remove()}
  const finish=(reviewDate?:string,plan?:SeasonHandoff,start?:'schedule'|'answers')=>{dispose();closed(published,reviewDate,plan,start)}
  const host=document.createElement('div')
  const root=host.attachShadow({mode:'open'})
  root.innerHTML=`<main>
    <header><span>Captain tools</span><button id="leave">Close</button></header>
    <div class="hero"><span class="timing"><img src="./brand/tennis/timing-v1.webp" alt=""><img class="dial" src="./brand/web/home-watermark.png" alt=""></span>
      <div><small>Roster &amp; schedule</small><h1></h1></div></div>
    <div id="app"></div><div id="message" role="alert"></div>
    <dialog aria-label="Review changes"></dialog>
  </main>`
  root.querySelector('h1')!.textContent=room.teamName
  const sheet=document.createElement('link')
  sheet.rel='stylesheet'
  sheet.href='./team-reader.css'
  host.hidden=true
  sheet.onload=()=>{host.hidden=false}
  sheet.onerror=()=>{
    host.hidden=false
    root.querySelector('#app')!.textContent='The import screen could not load. Reopen the app and try again.'
  }
  root.prepend(sheet)
  dialog.append(host)
  document.body.append(dialog)
  dialog.showModal()
  const back=mountReader(root,importer,finish,openRoster)
  const close=()=>{if(!importer.setup.closeReminder())back()}
  root.querySelector<HTMLButtonElement>('#leave')!.onclick=close
  dialog.oncancel=e=>{e.preventDefault();close()}
  return {close,dispose,isOpen:()=>dialog.open,keepWhileHidden:true}
}
