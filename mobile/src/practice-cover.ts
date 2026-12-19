import type {SupabaseClient} from '@supabase/supabase-js'
import {CapacitorHttp} from '@capacitor/core'
import {html} from './html'
import {practiceId} from '../../lib/native-player-practice-contract'

export type CoverOffer={reserve:string;absent:string;court:number;status:'pending'|'accepted'|'declined'|'expired'|'void'}
export async function coverRequest(client:SupabaseClient,owner:string,active:()=>boolean,eventId:string,intent:Record<string,unknown>){
 const before=await client.auth.getSession()
 const session=before.data.session
 if(!active()||before.error||session?.user.id!==owner)throw Error()
 const response=await CapacitorHttp.request({method:'POST',url:'https://www.tenaceiq.com/api/mobile/practices/cover',
  headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},data:{...intent,eventId},
  disableRedirects:true,responseType:'json',connectTimeout:12000,readTimeout:30000})
 const after=await client.auth.getSession()
 const data=response.data
 if(!active()||after.error||after.data.session?.user.id!==owner||response.status!==200||!data?.ok||data.owner!==owner||data.eventId!==eventId)throw Error()
 return data.result
}
export function coverList(rows:unknown):CoverOffer[]{
 if(!Array.isArray(rows)||rows.length>250||rows.some(x=>!practiceId(x?.reserve)||!practiceId(x.absent)||!Number.isInteger(x.court)||
  !['pending','accepted','declined','expired','void'].includes(x.status)))throw Error()
 return rows
}
export function openCoverReply(client:SupabaseClient,owner:string,current:()=>boolean,eventId:string,offerId:string,captain=false){
 const dialog=document.createElement('dialog')
 const previous=document.activeElement as HTMLElement|null
 dialog.className='captain-lineup-dialog training-dialog practice-roll practice-courts'
 dialog.setAttribute('aria-label','Practice cover')
 let timer:ReturnType<typeof setTimeout>|undefined
 const active=()=>current()&&dialog.open
 const dispose=()=>{clearTimeout(timer);dialog.close();dialog.remove();previous?.focus({preventScroll:true})}
 const render=(content:string)=>{
  dialog.innerHTML='<section class="court-readiness" aria-live="polite"><div class="court-check-title">Practice cover</div>'+content+
   '<button class="secondary" data-close>Back to updates</button></section>'
  dialog.querySelector('[data-close]')?.addEventListener('click',dispose)
 }
 async function load(action=captain?'reply':'read',reserve?:string){
  clearTimeout(timer)
  render('<p role="status">'+(action==='next'?'Sending private offer…':action==='reply'||action==='read'?'Checking court availability…':'Saving your reply…')+'</p>')
  try{
   const r=await coverRequest(client,owner,active,eventId,{action,offerId,reserve})
   if(!active())return
   if(!Number.isInteger(r?.court)||!Number.isInteger(r.round)||typeof r.team!=='string')throw Error()
   const details='<h2>Court '+r.court+' &middot; Round '+r.round+'</h2><p>'+html(r.team)+'</p>'
   if(captain){
    if(typeof r.player!=='string'||!['accepted','declined','expired','sent'].includes(r.status))throw Error()
    if(r.status==='accepted'||r.status==='sent'){
     render(details+'<p role="status">'+(r.status==='accepted'?html(r.player)+' accepted. Check in together before play.':'Private offer sent to '+html(r.player)+'. You’ll see their reply in Updates.')+'</p>')
     return
    }
    const message=details+'<p>'+html(r.player)+(r.status==='expired'?' didn’t reply within five minutes.':' declined.')+'</p>'
    if(!r.next){
     render(message+'<small>No new offer is available. Check attendance and the waitlist in practice courts.</small><button data-retry>Refresh</button>')
     dialog.querySelector('[data-retry]')?.addEventListener('click',()=>void load())
     return
    }
    if(!practiceId(r.next.id)||typeof r.next.name!=='string')throw Error()
    render(message+'<small>Next on the waitlist · Here</small><button data-next>Offer to '+html(r.next.name)+'</button><small>Private offer for this round. Five minutes to reply.</small>')
    dialog.querySelector('[data-next]')?.addEventListener('click',()=>void load('next',r.next.id),{once:true})
    return
   }
   if(!Number.isFinite(Date.parse(r.expires)))throw Error()
   const time=new Date(r.expires).toLocaleTimeString([],{hour:'numeric',minute:'2-digit',second:'2-digit'})
   if(r.status==='pending'){
    render(details+'<p>Can you fill in for this round?</p><small>Reply by '+html(time)+'. Your RSVP stays the same.</small><button data-answer="accept">Accept cover</button><button class="secondary" data-answer="decline">Decline</button>')
    dialog.querySelectorAll<HTMLButtonElement>('[data-answer]').forEach(b=>b.onclick=()=>void load(b.dataset.answer))
    timer=setTimeout(()=>{if(active())void load()},Math.min(301000,Math.max(5000,Date.parse(r.expires)-Date.now()+500)))
   }else render(details+'<p role="status">'+(r.status==='accepted'?'Accepted. Check in with your captain before playing.':r.status==='declined'?'You declined. Your RSVP is unchanged.':'This offer has expired.')+'</p>')
  }catch{
   if(active()){
    render('<p role="alert">'+(captain?'Could not confirm the latest offer. Refresh cover in practice courts.':'Could not confirm this offer. Check again or ask your captain.')+'</p><button data-retry>Check again</button>')
    dialog.querySelector('[data-retry]')?.addEventListener('click',()=>void load())
   }
  }
 }
 dialog.oncancel=e=>{e.preventDefault();dispose()}
 document.body.append(dialog);dialog.showModal();void load()
 return {dispose,back:dispose,isOpen:active}
}
