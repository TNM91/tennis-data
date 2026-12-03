import {CapacitorHttp} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import {playerPracticeCalendarPath} from '../../lib/player-practice-calendar'
import {practiceStamp,type PlayerPractice} from '../../lib/native-player-practice-contract'
import type {TeamScope} from './team-room-data'

export class PlayerPracticeCalendarError extends Error{
 constructor(public changed=false){super('Calendar file could not be prepared.')}
}
export type PracticeCalendarSend=typeof CapacitorHttp.post
export async function requestPlayerPracticeCalendar(client:SupabaseClient,owner:string,current:()=>boolean,scope:TeamScope,practice:PlayerPractice,send:PracticeCalendarSend=options=>CapacitorHttp.post(options)){
 const own=async()=>{const {data,error}=await client.auth.getSession();if(error||!current()||data.session?.user.id!==owner||!data.session.access_token)throw new PlayerPracticeCalendarError();return data.session}
 const session=await own()
 const result=await send({url:'https://www.tenaceiq.com'+playerPracticeCalendarPath+'?'+new URLSearchParams({team:scope.teamName,league:scope.leagueName,flight:scope.flight}),
  headers:{Authorization:'Bearer '+session.access_token,'Cache-Control':'no-store','Content-Type':'application/json'},
  data:{eventId:practice.id,eventUpdatedAt:practice.updatedAt},responseType:'json',disableRedirects:true,
  webFetchExtra:{cache:'no-store'},connectTimeout:12000,readTimeout:20000})
 await own()
 if(result.status!==200)throw new PlayerPracticeCalendarError([403,404,409].includes(result.status))
 const value=result.data
 if(value?.ok!==true||value.owner!==owner||value.eventId!==practice.id||value.eventUpdatedAt!==practice.updatedAt||!practiceStamp(value.expiresAt)||typeof value.icsUrl!=='string'||value.icsUrl.length>3300)throw new PlayerPracticeCalendarError()
 const url=new URL(value.icsUrl)
 if(url.origin!=='https://www.tenaceiq.com'||url.username||url.password||url.hash||url.pathname!==playerPracticeCalendarPath||
  url.searchParams.size!==1||url.searchParams.getAll('ticket').length!==1||!/^1\.[\w-]{16}\.[\w-]{1,2800}\.[\w-]{22}$/.test(url.searchParams.get('ticket')||''))throw new PlayerPracticeCalendarError()
 return url.href
}
