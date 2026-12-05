import {useSyncExternalStore} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
declare global {interface Window {scheduleRoundtripAccount:{actor:string|null;captain:boolean;resource:string}}}
let actor=window.scheduleRoundtripAccount.actor
const listeners=new Set<()=>void>()
export function setRoundtripActor(value:string|null){actor=value;for(const listener of listeners)listener()}
export const roundtripActor=()=>actor
const session=()=>actor?{user:{id:actor,email:actor+'@example.test'},access_token:'roundtrip:'+actor}:null
export const supabase={auth:{getSession:async()=>({data:{session:session()}})}} as unknown as SupabaseClient
export function useAuth(){
 const owner=useSyncExternalStore(listener=>{listeners.add(listener);return ()=>{listeners.delete(listener)}},()=>actor,()=>null)
 return {authResolved:true,session:owner?session():null}
}
