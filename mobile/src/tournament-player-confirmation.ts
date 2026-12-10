import type {SupabaseClient} from '@supabase/supabase-js'
import {ackSelection,readScheduleAcknowledgement} from '../../lib/native-schedule-acknowledgement'
import {scenarioOwner,type ScenarioSend} from './captain-scenarios-data'

/** Read-only: opening a match card never confirms it or writes a receipt. */
export async function readTournamentPlayerConfirmation(client:SupabaseClient,owner:string,current:()=>boolean,resource:string,send:ScenarioSend){
 return readPlayerConfirmation(client,owner,current,'tournament',resource,send)
}
export async function readLeaguePlayerConfirmation(client:SupabaseClient,owner:string,current:()=>boolean,resource:string,send:ScenarioSend){
 return readPlayerConfirmation(client,owner,current,'league',resource,send)
}
async function readPlayerConfirmation(client:SupabaseClient,owner:string,current:()=>boolean,source:'league'|'tournament',resource:string,send:ScenarioSend){
 ackSelection(source,resource)
 const session=await scenarioOwner(client,owner,current)
 const response=await send({url:'https://www.tenaceiq.com/api/mobile/first-party/competitions/acknowledgement?'+new URLSearchParams({source,resource}),method:'GET',headers:{Authorization:'Bearer '+session.access_token,'Cache-Control':'no-store','X-TenAceIQ-Schedule-Changes':'1'},responseType:'json',disableRedirects:true,webFetchExtra:{cache:'no-store'},connectTimeout:12000,readTimeout:15000})
 await scenarioOwner(client,owner,current)
 if(response.status!==200||response.data?.scope!=='first-party'||response.data.ok!==true)throw Error('Confirmation unavailable')
 const result=readScheduleAcknowledgement(response.data.confirmation,owner,source,resource)
 if('round' in result)throw Error('Choose the current match')
 return result
}
