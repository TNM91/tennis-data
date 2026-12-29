import {CapacitorHttp} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import {challengeBest,readChallenge,type ChallengeState,type PartnerVote} from '../../lib/partner-challenge'
import {scenarioOwner} from './captain-scenarios-data'
import {medalHtml} from './practice-awards'

type Ref=Pick<PartnerVote,'practice'|'event'>
const tiers=[
 {weeks:1,tier:'Bronze',title:'First rally',id:'weekly'},
 {weeks:3,tier:'Silver',title:'Practice partners',id:'consistency'},
 {weeks:6,tier:'Gold',title:'Court regulars',id:'streak'}
] as const
const weeks=(n:number)=>n+' week'+(n===1?'':'s')
const summary=(best:number)=>tiers.filter(t=>t.weeks<=best).at(-1)
export function partnerMedalsHtml(best:number){
 return `<p>Best streak with one partner · <strong>${weeks(best)}</strong></p>
 <ol>${tiers.map(t=>`<li>${medalHtml({...t,tier:best>=t.weeks?t.tier:'Locked'})}
  <div><strong>${t.title}</strong><small>${t.tier} · ${best>=t.weeks?'Earned':weeks(t.weeks)+' together'}</small></div></li>`).join('')}</ol>
 <p>Open a confirmed practice in player chat. Both players choose “Count this practice” to earn a week together. Weeks start Monday (CT).</p>`
}

export function partnerProgressHtml(s:ChallengeState){
 const medal=summary(s.best),next=tiers.find(t=>t.weeks>s.best)
 const paired=s.mine&&s.partner
 const title=paired?'Counted together':s.status==='closed'?'Counting closed for this practice':s.mine?'Waiting for your partner':s.partner?'Your partner counted this':'One practice together'
 const hint=s.status==='closed'&&!paired?'Only practices you both counted earn credit.':s.mine?'':s.status==='early'?'Come back after you practice.':
  s.status==='finish'?'Log a session on practice day and confirm completion in your drill.':
  s.status==='used'?'You already counted this session with a partner.':''
 return `<div class="partner-week-score">
  ${medalHtml(medal??{id:'streak',tier:'Locked'})}
  <div><strong>${weeks(s.streak)}</strong><small>Current streak · Best ${s.best}</small></div>
 </div>
 <p class="partner-week-flag">${s.thisWeek?'Weekly goal reached':s.streak?'Keep your streak going this week':s.best?'Start a new streak this week':'This week · 0 of 1'}</p>
 <p><strong>${title}</strong>${hint?' '+hint:''}</p>
 ${next?`<div class="partner-week-track" aria-hidden="true">${Array.from({length:next.weeks},(_,i)=>`<i ${i<s.streak?'data-filled':''}></i>`).join('')}</div>`:''}
 <p>${medal?medal.tier+' earned. ':''}${next?next.tier+' at '+weeks(next.weeks)+' in a row.':'All three partner medals earned.'}</p>
 <p>Count the same practice together. One credit per week, Monday to Sunday (CT).</p>
 ${!s.mine&&s.status==='ready'?'<p>Your partner will see that you counted this practice. Scores and notes stay private.</p><button type="button" data-week-vote="count">Count this practice</button>':''}
 ${s.mine?'<p>Removing your credit can change the streak and medals for both players.</p><button type="button" data-week-vote="remove" class="secondary">Remove my credit</button>':''}`
}

export function challengeDisclosure(medals=false){
 return `<details class="partner-week" data-partner-week>
 <summary>${medalHtml({id:'streak',tier:'Monthly'})}<span>${medals?'Partner medals':'Weekly challenge'}</span></summary>
 <div class="partner-week-body"><div data-week-result></div><p role="status" data-partner-week-status></p>
 <button type="button" class="secondary" data-week-reload>Check progress</button></div></details>`
}

// Only request progress when opened. Never treat a click or a lost response as
// a successful vote, and never reapply an old vote after a newer withdrawal.
export function bindChallenge(root:HTMLElement,client:SupabaseClient,owner:string,current:()=>boolean,ref?:Ref){
 const fold=root.querySelector<HTMLDetailsElement>('[data-partner-week]')
 if(!fold)return
 const area=fold.querySelector<HTMLElement>('[data-week-result]')!
 const status=fold.querySelector<HTMLElement>('[data-partner-week-status]')!
 const reload=fold.querySelector<HTMLButtonElement>('[data-week-reload]')!
 const present=()=>current()&&fold.isConnected&&root.contains(fold)
 let busy=false
 async function check(vote?:PartnerVote){
  if(!present()||busy||!fold!.open)return
  busy=true
  reload.disabled=true
  area.replaceChildren()
  status.textContent=vote?'Updating challenge…':'Checking progress…'
  try{
   const session=await scenarioOwner(client,owner,present)
   const options={url:'https://www.tenaceiq.com/api/mobile/first-party/partner-challenge'+(vote?'':'?'+new URLSearchParams(ref??{medals:'1'})),
    headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json','Cache-Control':'no-store'},
    webFetchExtra:{cache:'no-store' as const},responseType:'json' as const,disableRedirects:true,connectTimeout:12000,readTimeout:20000}
   const response=await (vote?CapacitorHttp.post({...options,data:vote}):CapacitorHttp.get(options))
   await scenarioOwner(client,owner,present)
   if(!present()||!fold!.open)return
   const data=response.data
   if(response.status===404&&!ref){status.textContent='Partner medals aren’t available yet. Your other medals are still in the Trophy Case.';return}
   if(response.status===409){status.textContent='Practice changed. Check progress before trying again.';return}
   if(response.status===403){status.textContent='This challenge is no longer available.';return}
   if(response.status!==200||!data?.ok||data.owner!==owner||data.releaseScope!=='first-party')throw Error()
   if(!ref)area.innerHTML=partnerMedalsHtml(challengeBest(data))
   else{
    if(data.practice!==ref.practice||data.event!==ref.event)throw Error()
    const state=readChallenge(data.challenge)
    if(vote&&state.mine!==(vote.action==='count'))throw Error()
    area.innerHTML=partnerProgressHtml(state)
    const button=area.querySelector<HTMLButtonElement>('[data-week-vote]')
    if(button)button.onclick=()=>{if(button.isConnected&&area.contains(button))void check({...ref,action:state.mine?'remove':'count',revision:state.revision})}
   }
   status.textContent=vote?(vote.action==='count'?'Your choice was saved.':'Your credit was removed.'):''
   if(vote){const heading=fold!.querySelector('summary')!;heading.focus({preventScroll:true});heading.scrollIntoView({block:'nearest'})}
  }catch{
   if(present())status.textContent=vote?'Couldn’t confirm the change. Check progress before trying again.':'Couldn’t load progress. Try again.'
  }finally{
   busy=false
   reload.disabled=false
  }
 }
 reload.onclick=()=>void check()
 fold.ontoggle=()=>{
  if(fold.open)void check()
  else{area.replaceChildren();status.textContent=''}
 }
}
