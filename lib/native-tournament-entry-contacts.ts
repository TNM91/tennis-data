import type {SupabaseClient} from '@supabase/supabase-js'
import {courtAccountId} from './native-court-result-contract'
import {eventDayFromRaw} from './native-tournament-operations'

/** Bounded owner-authorized contact evidence. Never match accounts by player/partner names. */
export async function loadTournamentEntryContacts(db:SupabaseClient,raw:unknown,owner:string,event:string,signal:AbortSignal){
 const first=eventDayFromRaw(raw,owner,event)
 const entries=first.plan.divisions.flatMap(d=>d.status==='completed'?[]:
  (d.id===first.plan.division?first:eventDayFromRaw(raw,owner,event,d.id)).entries)
 const checked=(r:{data:unknown;error:unknown},max:number)=>{if(r.error||!Array.isArray(r.data)||r.data.length>max)throw Error('Entry contacts unavailable');return r.data as Record<string,unknown>[]}
 const ids=[...new Set(entries.flatMap(e=>e.entryId?[e.entryId]:[]))]
 const chunks=<T>(list:T[])=>Array.from({length:Math.ceil(list.length/100)},(_,i)=>list.slice(i*100,i*100+100))
 const saved:Record<string,unknown>[]=[]
 // Process at most four requests together; every query shares the caller's cancellation budget.
 const batches=chunks(ids)
 for(let i=0;i<batches.length;i+=4){
  const replies=await Promise.all(batches.slice(i,i+4).map(async batch=>checked(await db.from('tiq_tournament_entries')
   .select('id,tournament_id,player_name,status,submitted_by_user_id,native_registration')
   .in('id',batch).in('tournament_id',first.plan.divisions.map(d=>d.id)).limit(batch.length).abortSignal(signal),batch.length)))
  saved.push(...replies.flat())
 }
 if(new Set(saved.map(e=>e.id)).size!==saved.length||saved.some(e=>!ids.includes(String(e.id))||!first.plan.divisions.some(d=>d.id===e.tournament_id)))throw Error('Entry contacts changed')
 const accounts=[...new Set(saved.flatMap(e=>courtAccountId(e.submitted_by_user_id)?[e.submitted_by_user_id]:[]))]
 const live=new Set<string>(),accountBatches=chunks(accounts)
 for(let i=0;i<accountBatches.length;i+=2){
  await Promise.all(accountBatches.slice(i,i+2).map(async batch=>{
   const [people,removed]=await Promise.all([
    db.from('profiles').select('id').in('id',batch).limit(batch.length).abortSignal(signal),
    db.from('account_deletion_requests').select('account_id,status').in('account_id',batch).neq('status','completed').limit(batch.length+1).abortSignal(signal),
   ])
   const profiles=checked(people,batch.length),deletions=checked(removed,batch.length)
   if(profiles.some(p=>!batch.includes(String(p.id)))||deletions.some(p=>!batch.includes(String(p.account_id))||p.status==='completed'))throw Error('Entry accounts changed')
   for(const p of profiles)if(!deletions.some(d=>d.account_id===p.id))live.add(String(p.id))
  }))
 }
 const contacts=new Map<string,boolean>()
 for(const e of entries){
  const status=e.status==='confirmed'?'approved':e.status==='pending'?'pending':'declined'
  const record=e.entryId?saved.find(row=>row.id===e.entryId&&row.tournament_id===e.division&&row.player_name===e.name&&row.status===status):undefined
  const registration=record?.native_registration as Record<string,unknown>|undefined
  // Organizer-adjusted pairs keep the applicant as a contact, not proof of the new partner's account.
  contacts.set(e.id,Boolean(record&&registration?.version==='1'&&(e.id===e.entryId||registration.registrationId===e.id)&&live.has(String(record.submitted_by_user_id))))
 }
 return contacts
}
