import {useSyncExternalStore} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
export const scheduleOwner='10000000-0000-4000-8000-000000000011'
let owner=new URL(location.href).searchParams.has('signed-out')?null:scheduleOwner
const listeners=new Set<()=>void>()
export function setScheduleOwner(value:string|null){owner=value;for(const listener of listeners)listener()}
export const currentScheduleOwner=()=>owner
const session=()=>owner?{user:{id:owner},access_token:'synthetic-schedule-session'}:null
export const supabase={auth:{getSession:async()=>({data:{session:session()}})}} as unknown as SupabaseClient
export function useAuth(){
 const account=useSyncExternalStore(listener=>{listeners.add(listener);return ()=>{listeners.delete(listener)}},()=>owner,()=>null)
 return {authResolved:true,session:account?{user:{id:account}}:null}
}
