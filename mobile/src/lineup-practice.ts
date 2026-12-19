import {CapacitorHttp} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {PracticePair} from '../../lib/practice-season'
import type {TeamMatchRoom} from './team-room-data'

export async function loadPracticePairs(client:SupabaseClient,owner:string,room:TeamMatchRoom,roster:string[],valid:()=>boolean){
 const session=(await client.auth.getSession()).data.session
 if(!valid()||session?.user.id!==owner)throw Error()
 const res=await CapacitorHttp.post({url:'https://www.tenaceiq.com/api/mobile/captain/practices/season',
  headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json','Cache-Control':'no-store'},
  webFetchExtra:{cache:'no-store'},disableRedirects:true,responseType:'json',connectTimeout:12000,readTimeout:30000,
  data:{team:room.teamName,league:room.leagueName,flight:room.flight,roster}})
 const pairs:PracticePair[]=res.data?.pairs
 if((await client.auth.getSession()).data.session?.user.id!==owner||!valid()||res.status!==200||
  !res.data?.ok||res.data.owner!==owner||!Array.isArray(pairs)||!pairs.every(p=>
   Array.isArray(p.ids)&&p.ids.length===2&&p.ids[0]!==p.ids[1]&&p.ids.every(id=>roster.includes(id))&&
   [p.played,p.wins,p.losses,p.ties,p.won,p.total].every(n=>Number.isSafeInteger(n)&&n>=0)&&
   p.played===p.wins+p.losses+p.ties&&p.total>0&&p.won<=p.total))throw Error()
 return pairs
}
